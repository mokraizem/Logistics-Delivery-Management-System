import { and, asc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { today } from '../shared/api.ts';
import { clock } from '../shared/clock.ts';
import { type BoardDay, isPlanner, PLANNERS } from '../shared/orders.ts';
import { canMove, type Driver, judge, type Order } from '../web/board/plan.ts';
import { insider, Refused } from './auth.ts';
import { nowOn } from './clock.ts';
import { inCompany, type Tx } from './db.ts';
import { PlanChanges } from './forms.ts';
import { company, dayOff, order, orderEvent, user, vehicle } from './schema.ts';

/** One person plans at a time in a company, so two plans cannot both take the same hour. */
export const planning = (tx: Tx, companyId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${companyId}))`);

export const orderColumns = {
  id: order.id,
  customer: order.customer,
  town: order.town,
  goods: order.goods,
  kg: order.kg,
  minutes: order.minutes,
  from: order.from,
  to: order.to,
  stage: order.stage,
  driver: order.driverId,
  start: order.start,
  hold: order.hold,
  handler: order.handlerId,
};

export async function ordersOn(tx: Tx, day: string): Promise<Order[]> {
  return tx
    .select(orderColumns)
    .from(order)
    .where(and(eq(order.day, day), ne(order.stage, 'cancelled')))
    .orderBy(order.id);
}

/** Drivers who can work, and any who still have orders on these days. */
export async function driversFor(tx: Tx, orders: Order[], day: string): Promise<Driver[]> {
  const busy = [...new Set(orders.flatMap((o) => o.driver ?? []))];
  const { id, name, shiftFrom, shiftTo } = user;
  return tx
    .select({
      ...{ id, name, from: shiftFrom, to: shiftTo },
      vehicle: sql<string>`coalesce(${vehicle.name}, '')`,
      capacity: sql<number>`coalesce(${vehicle.capacity}, 0)`,
      off: sql<boolean>`${dayOff.day} is not null`,
      ...{ depot: company.depot, traffic: company.traffic },
    })
    .from(user)
    .innerJoin(company, eq(company.id, user.companyId))
    .leftJoin(vehicle, eq(vehicle.driverId, id))
    .leftJoin(dayOff, and(eq(dayOff.driverId, id), eq(dayOff.day, day)))
    .where(or(and(eq(user.role, 'driver'), eq(user.active, true)), inArray(id, busy)))
    .orderBy(name);
}

export function boardRoutes(server: FastifyInstance) {
  server.get('/api/board', async (req): Promise<BoardDay> => {
    const me = await insider(req);
    if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
    const { day } = z.object({ day: z.iso.date().default(today) }).parse(req.query);
    return inCompany(me, async (tx) => {
      const orders = await ordersOn(tx, day);
      const overdue =
        day === today()
          ? await tx
              .select({ ...orderColumns, day: order.day })
              .from(order)
              .where(
                and(
                  lt(order.day, day),
                  inArray(order.stage, ['waiting', 'assigned', 'moving', 'held']),
                ),
              )
              .orderBy(asc(order.day), order.id)
              .limit(50)
          : [];
      const demo = Boolean(process.env.DEMO_PASSWORD && process.env.DEMO_TIME);
      return {
        day,
        now: nowOn(day),
        demo: demo && day === today(),
        drivers: await driversFor(tx, orders, day),
        planners: await tx
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(and(inArray(user.role, PLANNERS), eq(user.active, true)))
          .orderBy(user.name),
        orders,
        overdue,
      };
    });
  });

  server.post('/api/board/plan', async (req) => {
    const me = await insider(req);
    if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
    const { day, changes } = PlanChanges.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const ids = changes.map((c) => c.id);
      await tx.select({ id: order.id }).from(order).where(inArray(order.id, ids)).for('update');
      const before = new Map((await ordersOn(tx, day)).map((o) => [o.id, o]));
      const after = new Map(before);
      for (const { id, was, to } of changes) {
        const o = before.get(id);
        const same =
          o?.stage === was.stage &&
          o.driver === was.driver &&
          o.start === was.start &&
          o.minutes === was.minutes;
        if (!o || !same) throw new Refused(409, 'changed');
        if (!canMove(o) && o.stage !== 'held') throw new Refused(409, 'changed');
        const stage = to.hold ? 'held' : to.start === null ? 'waiting' : 'assigned';
        after.set(id, { ...o, ...to, stage });
      }

      const orders = [...after.values()];
      const drivers = await driversFor(tx, orders, day);
      const now = nowOn(day);
      for (const driver of new Set(changes.flatMap((c) => c.to.driver ?? []))) {
        const slots = changes
          .map((c) => ({ id: c.id, driver: c.to.driver, start: c.to.start }))
          .filter(
            (s): s is typeof s & { start: number } => s.driver === driver && s.start !== null,
          );
        const who = drivers.find((d) => d.id === driver);
        if (!who) throw new Refused(400, 'invalid');
        if (slots.length && judge(orders, slots, who, now).problem)
          throw new Refused(409, 'no_time');
      }

      for (const { id, was } of changes) {
        const o = after.get(id) as Order;
        await tx
          .update(order)
          .set({
            stage: o.stage,
            driverId: o.driver,
            start: o.start,
            minutes: o.minutes,
            hold: o.hold,
          })
          .where(eq(order.id, id));
        const name = drivers.find((d) => d.id === o.driver)?.name;
        const time = o.start === null ? null : clock(o.start);
        const event =
          o.stage !== was.stage || o.driver !== was.driver
            ? { what: o.stage, note: o.stage === 'assigned' ? `${name}, ${time}` : o.hold }
            : { what: time ? ('planned' as const) : ('edited' as const), note: time };
        await tx.insert(orderEvent).values({ orderId: id, who: me.name, ...event });
      }
      return { ids };
    });
  });
}
