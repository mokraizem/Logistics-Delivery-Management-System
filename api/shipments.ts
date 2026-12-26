import { and, asc, desc, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { today } from '../shared/api.ts';
import type { SavedOrder } from '../shared/orders.ts';
import { road, secondsLeft } from '../shared/roads.ts';
import { type Live, NEWS, type News, type Shipments } from '../shared/shipments.ts';
import { trip } from '../web/board/plan.ts';
import { insider, Refused } from './auth.ts';
import { orderColumns } from './board.ts';
import { nowOn } from './clock.ts';
import { inCompany, platform, type Tx } from './db.ts';
import { NewAddress, NewsSeen } from './forms.ts';
import { selectOrders } from './orders.ts';
import { address, company, order, orderEvent, position, user } from './schema.ts';

const AddressId = z.object({ id: z.uuid() });
const PAST = 10;
const HEARD = 20;

async function customer(req: FastifyRequest) {
  const me = await insider(req);
  if (me.role !== 'customer') throw new Refused(403, 'forbidden');
  return me;
}

async function news(tx: Tx, me: { id: string; name: string }): Promise<News[]> {
  const [seen] = await tx.select({ id: user.newsSeen }).from(user).where(eq(user.id, me.id));
  const { id, orderId, at, what, note } = orderEvent;
  const all = await tx
    .select({ id, order: orderId, town: order.town, at, what, note })
    .from(orderEvent)
    .innerJoin(order, eq(order.id, orderId))
    .where(
      and(
        inArray(what, [...NEWS]),
        ne(orderEvent.who, me.name),
        gt(at, sql`now() - interval '14 days'`),
      ),
    )
    .orderBy(desc(id))
    .limit(HEARD);
  return all
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((n) => ({
      ...n,
      what: n.what as News['what'],
      at: n.at.toISOString(),
      fresh: n.id > (seen?.id ?? 0),
    }));
}

/**
 * Where the vehicles are that drive to these orders right now. Customers cannot read positions or the
 * orders of others, so this looks for them, and tells only about the trip to these doors.
 */
export async function liveFor(
  mine: Pick<SavedOrder, 'id' | 'stage' | 'day' | 'driverId'>[],
): Promise<Live[]> {
  const coming = mine.filter((o) => o.stage === 'moving' && o.day === today());
  const drivers = [...new Set(coming.flatMap((o) => o.driverId ?? []))];
  if (!drivers.length) return [];
  const orders = await platform
    .select(orderColumns)
    .from(order)
    .where(and(eq(order.day, today()), inArray(order.driverId, drivers)));
  const { driverId, at, lon, lat } = position;
  const points = await platform
    .selectDistinctOn([driverId], { driver: driverId, lon, lat, depot: company.depot })
    .from(position)
    .innerJoin(company, eq(company.id, position.companyId))
    .where(and(inArray(driverId, drivers), gt(at, sql`now() - interval '2 minutes'`)))
    .orderBy(driverId, desc(at));
  return points.flatMap(({ driver, lon, lat, depot }) => {
    const on = trip(orders, driver, depot);
    if (!on || !coming.some((o) => o.id === on.order.id)) return [];
    const line = road(on.from, on.order.town);
    const all = line.at(-1)?.s ?? 0;
    const left = secondsLeft(line, { lon, lat });
    return {
      ...{ order: on.order.id, lon, lat, left: Math.ceil(left / 60) },
      share: all ? 1 - left / all : 1,
      ahead: line.filter((p) => p.s > all - left).map((p): [number, number] => [p.lon, p.lat]),
    };
  });
}

export function shipmentRoutes(server: FastifyInstance) {
  server.get('/api/shipments', async (req): Promise<Shipments> => {
    const me = await customer(req);
    const found = await inCompany(me, async (tx) => {
      const { id, name, phone, town, address: street } = address;
      return {
        open: await selectOrders(tx)
          .where(inArray(order.stage, ['waiting', 'assigned', 'moving', 'held']))
          .orderBy(asc(order.day), sql`coalesce(${order.start}, ${order.from})`, asc(order.id)),
        past: await selectOrders(tx)
          .where(inArray(order.stage, ['delivered', 'cancelled']))
          .orderBy(desc(order.day), desc(order.id))
          .limit(PAST),
        addresses: await tx
          .select({ id, name, phone, town, address: street })
          .from(address)
          .orderBy(asc(name), asc(id)),
        news: await news(tx, me),
      };
    });
    return { now: nowOn(today()), ...found, live: await liveFor(found.open) };
  });

  server.post('/api/shipments/seen', async (req) => {
    const me = await customer(req);
    const { upTo } = NewsSeen.parse(req.body);
    await inCompany(me, (tx) =>
      tx
        .update(user)
        .set({ newsSeen: sql`greatest(${user.newsSeen}, ${upTo})` })
        .where(eq(user.id, me.id)),
    );
    return { upTo };
  });

  server.post('/api/addresses', async (req, reply) => {
    const me = await customer(req);
    const values = { ...NewAddress.parse(req.body), companyId: me.companyId, userId: me.id };
    const [made] = await inCompany(me, (tx) =>
      tx.insert(address).values(values).returning({ id: address.id }),
    );
    return reply.code(201).send(made);
  });

  server.put('/api/addresses/:id', async (req) => {
    const me = await customer(req);
    const { id } = AddressId.parse(req.params);
    const values = NewAddress.parse(req.body);
    const done = await inCompany(me, (tx) =>
      tx.update(address).set(values).where(eq(address.id, id)).returning({ id: address.id }),
    );
    if (!done.length) throw new Refused(404, 'not_found');
    return { id };
  });

  /** Orders keep the address they were made with. */
  server.delete('/api/addresses/:id', async (req) => {
    const me = await customer(req);
    const { id } = AddressId.parse(req.params);
    const done = await inCompany(me, (tx) =>
      tx.delete(address).where(eq(address.id, id)).returning({ id: address.id }),
    );
    if (!done.length) throw new Refused(404, 'not_found');
    return { id };
  });
}
