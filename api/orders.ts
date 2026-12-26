import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  canCreate,
  canEdit,
  isPlanner,
  nextStages,
  type OrderDetails,
  type OrderEvent,
  type SavedOrder,
  type Team,
} from '../shared/orders.ts';
import { PLACES } from '../shared/places.ts';
import { clock, firstFree, judge } from '../web/board/plan.ts';
import { insider, Refused } from './auth.ts';
import { driversFor, ordersOn, planning } from './board.ts';
import { nowOn } from './clock.ts';
import { inCompany, type Tx } from './db.ts';
import { NewOrder, NewStage, OrderSearch } from './forms.ts';
import { order, orderEvent, user } from './schema.ts';

const Id = z.object({ id: z.coerce.number().int().min(1).max(2_147_483_647) });
const idOf = (req: FastifyRequest) => Id.parse(req.params).id;

const { companyId: _c, createdAt: _d, ...columns } = getTableColumns(order);
const select = (tx: Tx) =>
  tx
    .select({ ...columns, driver: user.name })
    .from(order)
    .leftJoin(user, eq(user.id, order.driverId));

/** Reads an order and holds it, so two people cannot change it at the same moment. */
async function take(tx: Tx, id: number): Promise<SavedOrder> {
  await tx.select({ id: order.id }).from(order).where(eq(order.id, id)).for('update');
  const [found] = await select(tx).where(eq(order.id, id));
  if (!found) throw new Refused(404, 'not_found');
  return found;
}

/** An account named in a form must belong to this company, be open, and have the right role. */
async function check(tx: Tx, id: string, role: 'driver' | 'customer') {
  const [found] = await tx
    .select({ name: user.name })
    .from(user)
    .where(and(eq(user.id, id), eq(user.role, role), eq(user.active, true)));
  if (!found) throw new Refused(400, 'invalid');
  return found.name;
}

type Insider = Awaited<ReturnType<typeof insider>>;

/** What was sent, with a customer always writing about themselves. */
async function details(tx: Tx, me: Insider, body: unknown): Promise<OrderDetails> {
  const sent = NewOrder.parse(body);
  if (me.role === 'customer') return { ...sent, customer: me.name, customerId: me.id };
  if (sent.customerId) await check(tx, sent.customerId, 'customer');
  return sent;
}

export function orderRoutes(server: FastifyInstance) {
  server.get('/api/orders', async (req): Promise<{ orders: SavedOrder[]; more: boolean }> => {
    const me = await insider(req);
    const { find, stage, sort, down } = OrderSearch.parse(req.query);
    const by = sort === 'driver' ? user.name : sort === 'stage' ? order.stage : order[sort];
    const way = down ? desc : asc;
    const like = `%${find.replace(/[\\%_]/g, '\\$&')}%`;
    // Someone reading Arabic searches for the Arabic name of a place.
    const towns = Object.keys(PLACES).filter((t) => find && PLACES[t]?.ar.includes(find));
    return inCompany(me, async (tx) => {
      const LIMIT = 100; // shortcut: no pages yet, add them when a company searches past this
      const orders = await select(tx)
        .where(
          and(
            stage && eq(order.stage, stage),
            find
              ? or(
                  sql`${order.id}::text like ${like}`,
                  ilike(order.customer, like),
                  ilike(order.town, like),
                  ilike(order.address, like),
                  ilike(order.goods, like),
                  ilike(user.name, like),
                  inArray(order.town, towns),
                )
              : undefined,
          ),
        )
        .orderBy(way(by), asc(order.day), asc(order.from), asc(order.id))
        .limit(LIMIT + 1);
      return { orders: orders.slice(0, LIMIT), more: orders.length > LIMIT };
    });
  });

  server.get('/api/orders/:id', async (req): Promise<SavedOrder & { events: OrderEvent[] }> => {
    const me = await insider(req);
    const id = idOf(req);
    return inCompany(me, async (tx) => {
      const [found] = await select(tx).where(eq(order.id, id));
      if (!found) throw new Refused(404, 'not_found');
      const { at, who, what, note } = orderEvent;
      const events = await tx
        .select({ at, who, what, note })
        .from(orderEvent)
        .where(eq(orderEvent.orderId, id))
        .orderBy(orderEvent.id);
      return { ...found, events: events.map((e) => ({ ...e, at: e.at.toISOString() })) };
    });
  });

  server.post('/api/orders', async (req, reply) => {
    const me = await insider(req);
    if (!canCreate(me.role)) throw new Refused(403, 'forbidden');
    const id = await inCompany(me, async (tx) => {
      const values = { ...(await details(tx, me, req.body)), companyId: me.companyId };
      const [made] = await tx.insert(order).values(values).returning({ id: order.id });
      const { id } = made as { id: number };
      await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: 'created' });
      return id;
    });
    return reply.code(201).send({ id });
  });

  server.put('/api/orders/:id', async (req) => {
    const me = await insider(req);
    const id = idOf(req);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if (!canEdit(me.role, was.stage)) throw new Refused(403, 'forbidden');
      const now = await details(tx, me, req.body);
      await tx.update(order).set(now).where(eq(order.id, id));
      await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: 'edited' });
      // A heavier order, a longer stop or another day may no longer fit where it was planned.
      if (was.stage === 'assigned' && was.start !== null) {
        const orders = await ordersOn(tx, now.day);
        const driver = (await driversFor(tx, orders)).find((d) => d.id === was.driverId);
        const slot = { id, start: was.start };
        if (
          !driver ||
          judge(orders, [slot], driver, was.day === now.day ? 0 : nowOn(now.day)).problem
        ) {
          await tx
            .update(order)
            .set({ stage: 'waiting', driverId: null, start: null })
            .where(eq(order.id, id));
          await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: 'waiting' });
        }
      }
      return { id };
    });
  });

  server.post('/api/orders/:id/stage', async (req) => {
    const me = await insider(req);
    const id = idOf(req);
    const { from, to, driverId, note } = NewStage.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if (was.stage !== from) throw new Refused(409, 'changed');
      if (!nextStages(me.role, from).includes(to)) throw new Refused(403, 'forbidden');
      let start = to === 'moving' || to === 'delivered' ? was.start : null;
      let said = note;
      if (to === 'assigned' && driverId) {
        const name = await check(tx, driverId, 'driver');
        const orders = await ordersOn(tx, was.day);
        const driver = (await driversFor(tx, orders)).find((d) => d.id === driverId);
        start = driver ? firstFree(orders, id, driver, nowOn(was.day)) : null;
        if (start === null) throw new Refused(409, 'no_time');
        said = `${name}, ${clock(start)}`;
      }
      await tx
        .update(order)
        .set({
          stage: to,
          start,
          hold: to === 'held' ? note : null,
          driverId: to === 'assigned' ? driverId : to === 'waiting' ? null : was.driverId,
        })
        .where(eq(order.id, id));
      await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: to, note: said });
      return { id };
    });
  });

  server.get('/api/team', async (req): Promise<Team> => {
    const me = await insider(req);
    if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
    const { id, name, role } = user;
    const all = await inCompany(me, (tx) =>
      tx
        .select({ id, name, role, open: count(order.id) })
        .from(user)
        .leftJoin(order, and(eq(order.driverId, id), inArray(order.stage, ['assigned', 'moving'])))
        .where(and(eq(user.active, true), inArray(role, ['driver', 'customer'])))
        .groupBy(id)
        .orderBy(name),
    );
    return {
      drivers: all.filter((p) => p.role === 'driver').map(({ role: _, ...p }) => p),
      customers: all.filter((p) => p.role === 'customer').map(({ id, name }) => ({ id, name })),
    };
  });
}
