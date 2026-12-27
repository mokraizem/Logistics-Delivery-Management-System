import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { type Role, today } from '../shared/api.ts';
import { clock } from '../shared/clock.ts';
import {
  canCreate,
  canEdit,
  isPlanner,
  type MyDay,
  nextStages,
  type OneOrder,
  type OrderDetails,
  type OrderList,
  PLANNERS,
  type SavedOrder,
  type Team,
} from '../shared/orders.ts';
import { PLACES } from '../shared/places.ts';
import { firstFree, judge } from '../web/board/plan.ts';
import { insider, Refused } from './auth.ts';
import { driversFor, ordersOn, planning } from './board.ts';
import { nowOn } from './clock.ts';
import { inCompany, type Tx } from './db.ts';
import { feeFor } from './finances.ts';
import { NewHandler, NewOrder, NewStage, OrderSearch, PHOTO_LIMIT } from './forms.ts';
import { room } from './plans.ts';
import { invoice, order, orderEvent, user, vehicle } from './schema.ts';
import { leave } from './warehouse.ts';

const Id = z.object({ id: z.coerce.number().int().min(1).max(2_147_483_647) });
const Photo = Id.extend({ event: z.coerce.number().int().min(1) });
const idOf = (req: FastifyRequest) => Id.parse(req.params).id;

// Money is only for some: a driver or the warehouse does not read what a delivery costs.
const {
  companyId: _c,
  createdAt: _d,
  handlerId: _h,
  fee: _f,
  paidAt: _p,
  invoiceId: _i,
  ...columns
} = getTableColumns(order);
export const selectOrders = (tx: Tx) =>
  tx
    .select({ ...columns, driver: user.name })
    .from(order)
    .leftJoin(user, eq(user.id, order.driverId));

/** Reads an order and holds it, so two people cannot change it at the same moment. */
async function take(tx: Tx, id: number): Promise<SavedOrder> {
  await tx.select({ id: order.id }).from(order).where(eq(order.id, id)).for('update');
  const [found] = await selectOrders(tx).where(eq(order.id, id));
  if (!found) throw new Refused(404, 'not_found');
  return found;
}

/** An account named in a form must belong to this company, be open, and have the right role. */
async function check(tx: Tx, id: string, ...roles: Role[]) {
  const [found] = await tx
    .select({ name: user.name })
    .from(user)
    .where(and(eq(user.id, id), inArray(user.role, roles), eq(user.active, true)));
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
  server.get('/api/orders', async (req): Promise<OrderList> => {
    const me = await insider(req);
    const { find, stage, sort, down } = OrderSearch.parse(req.query);
    const by = sort === 'driver' ? user.name : sort === 'stage' ? order.stage : order[sort];
    const way = down ? desc : asc;
    const like = `%${find.replace(/[\\%_]/g, '\\$&')}%`;
    // Someone reading Arabic searches for the Arabic name of a place.
    const towns = Object.keys(PLACES).filter((t) => find && PLACES[t]?.ar.includes(find));
    return inCompany(me, async (tx) => {
      const LIMIT = 100; // shortcut: no pages yet, add them when a company searches past this
      const found = find
        ? or(
            sql`${order.id}::text like ${like}`,
            ilike(order.customer, like),
            ilike(order.town, like),
            ilike(order.address, like),
            ilike(order.goods, like),
            ilike(user.name, like),
            inArray(order.town, towns),
          )
        : undefined;
      const orders = await selectOrders(tx)
        .where(and(stage && eq(order.stage, stage), found))
        // By day, what is over comes after everything that still has to happen.
        .orderBy(
          ...(sort === 'day' && !down
            ? [sql`${order.day} < ${today()} and ${order.stage} in ('delivered', 'cancelled')`]
            : []),
          way(by),
          asc(order.day),
          asc(order.from),
          asc(order.id),
        )
        .limit(LIMIT + 1);
      const stages = await tx
        .select({ stage: order.stage, orders: count() })
        .from(order)
        .leftJoin(user, eq(user.id, order.driverId))
        .where(found)
        .groupBy(order.stage);
      return {
        orders: orders.slice(0, LIMIT),
        more: orders.length > LIMIT,
        counts: Object.fromEntries(stages.map((s) => [s.stage, s.orders])),
      };
    });
  });

  server.get('/api/orders/:id', async (req): Promise<OneOrder> => {
    const me = await insider(req);
    const id = idOf(req);
    return inCompany(me, async (tx) => {
      const [found] = await selectOrders(tx).where(eq(order.id, id));
      if (!found) throw new Refused(404, 'not_found');
      const { id: event, at, who, what, note, signature } = orderEvent;
      const photo = sql<boolean>`${orderEvent.photo} is not null`;
      const events = await tx
        .select({ event, at, who, what, note, signature, photo })
        .from(orderEvent)
        .where(
          // Who works on a problem is between colleagues.
          and(eq(orderEvent.orderId, id), isPlanner(me.role) ? undefined : ne(what, 'handed')),
        )
        .orderBy(orderEvent.id);
      const { fee, paidAt } = order;
      const [bill] = canCreate(me.role)
        ? await tx
            .select({ fee, paidAt, invoice: { id: invoice.id, number: invoice.number } })
            .from(order)
            .leftJoin(invoice, eq(invoice.id, order.invoiceId))
            .where(eq(order.id, id))
        : [];
      return {
        ...found,
        bill: bill ? { fee: bill.fee, paid: bill.paidAt !== null, invoice: bill.invoice } : null,
        events: events.map(({ event, ...e }) => ({
          ...e,
          at: e.at.toISOString(),
          photo: e.photo ? `/api/orders/${id}/photo/${event}` : null,
        })),
      };
    });
  });

  server.get('/api/orders/:id/photo/:event', async (req, reply) => {
    const me = await insider(req);
    const { id, event } = Photo.parse(req.params);
    const [found] = await inCompany(me, (tx) =>
      tx
        .select({ photo: orderEvent.photo })
        .from(orderEvent)
        .where(and(eq(orderEvent.id, event), eq(orderEvent.orderId, id))),
    );
    if (!found?.photo) throw new Refused(404, 'not_found');
    return reply
      .type('image/jpeg')
      .header('cache-control', 'private, max-age=86400')
      .header('x-content-type-options', 'nosniff')
      .send(found.photo);
  });

  server.get('/api/my-day', async (req): Promise<MyDay> => {
    const me = await insider(req);
    if (me.role !== 'driver') throw new Refused(403, 'forbidden');
    const [drives] = await inCompany(me, (tx) =>
      tx.select({ name: vehicle.name }).from(vehicle).where(eq(vehicle.driverId, me.id)),
    );
    const stops = await inCompany(me, (tx) =>
      selectOrders(tx)
        .where(
          and(
            eq(order.driverId, me.id),
            or(
              and(eq(order.day, today()), ne(order.stage, 'cancelled')),
              // Still in the van from an earlier day.
              and(lt(order.day, today()), eq(order.stage, 'moving')),
            ),
          ),
        )
        .orderBy(asc(order.day), sql`${order.start} nulls last`, asc(order.id)),
    );
    return { now: nowOn(today()), vehicle: drives?.name ?? '', stops };
  });

  server.post('/api/orders', async (req, reply) => {
    const me = await insider(req);
    if (!canCreate(me.role)) throw new Refused(403, 'forbidden');
    const id = await inCompany(me, async (tx) => {
      const sent = await details(tx, me, req.body);
      const values = { ...sent, companyId: me.companyId, fee: await feeFor(tx, sent.kg) };
      await room(tx, me.companyId, 'orders');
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
      // Another weight has another price. A price somebody set by hand stays otherwise.
      const fee = was.kg === now.kg ? {} : { fee: await feeFor(tx, now.kg) };
      await tx
        .update(order)
        .set({ ...now, ...fee })
        .where(eq(order.id, id));
      await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: 'edited' });
      // A heavier order, a longer stop or another day may no longer fit where it was planned.
      if (was.stage === 'assigned' && was.start !== null) {
        const orders = await ordersOn(tx, now.day);
        const driver = (await driversFor(tx, orders, now.day)).find((d) => d.id === was.driverId);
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

  server.post('/api/orders/:id/stage', { bodyLimit: PHOTO_LIMIT + 100_000 }, async (req) => {
    const me = await insider(req);
    const id = idOf(req);
    const { from, to, driverId, note, signature, photo } = NewStage.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if (was.stage !== from) throw new Refused(409, 'changed');
      if (!nextStages(me.role, from).includes(to)) throw new Refused(403, 'forbidden');
      // A signature needs a name to it; a photo speaks for itself.
      if (me.role === 'driver' && to === 'delivered' && !photo && !(signature && note))
        throw new Refused(400, 'no_proof');
      let start = to === 'moving' || to === 'delivered' ? was.start : null;
      let said = note;
      if (to === 'assigned' && driverId) {
        const name = await check(tx, driverId, 'driver');
        const orders = await ordersOn(tx, was.day);
        const driver = (await driversFor(tx, orders, was.day)).find((d) => d.id === driverId);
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
      if (to === 'moving') await leave(tx, id, me.name);
      await tx.insert(orderEvent).values({
        orderId: id,
        who: me.name,
        what: to,
        note: said,
        ...(to === 'delivered' || to === 'held' ? { signature, photo } : {}),
      });
      return { id };
    });
  });

  server.post('/api/orders/:id/handler', async (req) => {
    const me = await insider(req);
    if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
    const id = idOf(req);
    const { from, to } = NewHandler.parse(req.body);
    return inCompany(me, async (tx) => {
      const [was] = await tx
        .select({ handler: order.handlerId })
        .from(order)
        .where(eq(order.id, id))
        .for('update');
      if (!was) throw new Refused(404, 'not_found');
      if (was.handler !== from) throw new Refused(409, 'changed');
      const note = to && (await check(tx, to, ...PLANNERS));
      await tx.update(order).set({ handlerId: to }).where(eq(order.id, id));
      await tx.insert(orderEvent).values({ orderId: id, who: me.name, what: 'handed', note });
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
