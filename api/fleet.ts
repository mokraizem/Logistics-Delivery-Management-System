import { and, asc, between, eq, gte, inArray, isNotNull, ne } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { today } from '../shared/api.ts';
import type { Fleet } from '../shared/fleet.ts';
import { isPlanner } from '../shared/orders.ts';
import { insider, Refused } from './auth.ts';
import { ordersOn, planning } from './board.ts';
import { nowOn } from './clock.ts';
import { inCompany, type Tx } from './db.ts';
import { DayOff, NewVehicle, Shift, VehicleChange, VehicleMove } from './forms.ts';
import { room } from './plans.ts';
import { dayOff, order, user, vehicle } from './schema.ts';

const VehicleId = z.object({ id: z.uuid() });
const DriverId = z.object({ id: z.string().max(64) });

async function planner(req: FastifyRequest) {
  const me = await insider(req);
  if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
  return me;
}

/** The week from today, as 2026-12-31. */
function week() {
  const first = Date.parse(today());
  return Array.from({ length: 7 }, (_, i) =>
    new Date(first + i * 86_400_000).toISOString().slice(0, 10),
  );
}

/** What a driver still has to do, today and later. */
const ahead = (tx: Tx, driver: string) =>
  tx
    .select({ day: order.day, start: order.start, minutes: order.minutes, stage: order.stage })
    .from(order)
    .where(
      and(
        eq(order.driverId, driver),
        gte(order.day, today()),
        inArray(order.stage, ['assigned', 'moving']),
      ),
    );

/** The heaviest day a driver has from today on: everything that day goes into one vehicle. */
async function heaviest(tx: Tx, driver: string) {
  const all = await tx
    .select({ day: order.day, kg: order.kg })
    .from(order)
    .where(
      and(
        eq(order.driverId, driver),
        gte(order.day, today()),
        isNotNull(order.start),
        ne(order.stage, 'cancelled'),
      ),
    );
  const days = new Map<string, number>();
  for (const o of all) days.set(o.day, (days.get(o.day) ?? 0) + o.kg);
  return Math.max(0, ...days.values());
}

async function driverIn(tx: Tx, id: string) {
  const [found] = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, id), eq(user.role, 'driver'), eq(user.active, true)));
  if (!found) throw new Refused(404, 'not_found');
}

export function fleetRoutes(server: FastifyInstance) {
  server.get('/api/fleet', async (req): Promise<Fleet> => {
    const me = await planner(req);
    const days = week();
    return inCompany(me, async (tx) => {
      const { id, name, shiftFrom, shiftTo } = user;
      const drivers = await tx
        .select({ id, name, from: shiftFrom, to: shiftTo })
        .from(user)
        .where(and(eq(user.role, 'driver'), eq(user.active, true)))
        .orderBy(name);
      const off = await tx
        .select({ driver: dayOff.driverId, day: dayOff.day })
        .from(dayOff)
        .where(between(dayOff.day, days[0] as string, days[6] as string));
      const orders = await ordersOn(tx, today());
      const { id: key, name: label, capacity, driverId, workshop, service, hold } = vehicle;
      return {
        now: nowOn(today()),
        days,
        vehicles: await tx
          .select({ id: key, name: label, capacity, driver: driverId, workshop, service, hold })
          .from(vehicle)
          .orderBy(asc(vehicle.name)),
        drivers: drivers.map((d) => ({
          ...d,
          off: off.filter((o) => o.driver === d.id).map((o) => o.day),
          orders: orders.flatMap(({ id, start, minutes, stage, driver }) =>
            driver === d.id && start !== null ? [{ id, start, minutes, stage }] : [],
          ),
        })),
      };
    });
  });

  server.post('/api/vehicles', async (req, reply) => {
    const me = await planner(req);
    const values = { ...NewVehicle.parse(req.body), companyId: me.companyId };
    const [made] = await inCompany(me, async (tx) => {
      await room(tx, me.companyId, 'vehicles');
      return tx.insert(vehicle).values(values).returning({ id: vehicle.id });
    });
    return reply.code(201).send(made);
  });

  server.patch('/api/vehicles/:id', async (req) => {
    const me = await planner(req);
    const { id } = VehicleId.parse(req.params);
    const change = VehicleChange.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const [was] = await tx.select().from(vehicle).where(eq(vehicle.id, id));
      if (!was) throw new Refused(404, 'not_found');
      if (was.driverId && change.capacity && change.capacity < (await heaviest(tx, was.driverId)))
        throw new Refused(409, 'too_heavy');
      await tx.update(vehicle).set(change).where(eq(vehicle.id, id));
      return { id };
    });
  });

  /** To a driver, the workshop or the yard. A driver who already has a vehicle swaps. */
  server.post('/api/vehicles/:id/move', async (req) => {
    const me = await planner(req);
    const { id } = VehicleId.parse(req.params);
    const { from, to } = VehicleMove.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const [it] = await tx.select().from(vehicle).where(eq(vehicle.id, id));
      if (!it) throw new Refused(404, 'not_found');
      if (it.driverId !== from.driver || it.workshop !== from.workshop)
        throw new Refused(409, 'changed');
      if (to.driver) await driverIn(tx, to.driver);
      const [theirs] = to.driver
        ? await tx.select().from(vehicle).where(eq(vehicle.driverId, to.driver))
        : [];
      if (theirs?.id === id) return { id };

      // Their goods must fit what they drive afterwards, and goods on the road stay where they are.
      const drives = [
        { driver: from.driver, kg: from.driver ? (theirs?.capacity ?? 0) : 0 },
        { driver: to.driver, kg: to.driver ? it.capacity : 0 },
      ];
      for (const { driver, kg } of drives) {
        if (!driver) continue;
        const open = await ahead(tx, driver);
        if (open.some((o) => o.stage === 'moving') || (open.length && !kg))
          throw new Refused(409, 'busy');
        if (open.length && (await heaviest(tx, driver)) > kg) throw new Refused(409, 'too_heavy');
      }

      // Both hand over their keys first: nobody drives two vehicles, not even for a moment.
      const both = theirs ? [id, theirs.id] : [id];
      await tx.update(vehicle).set({ driverId: null }).where(inArray(vehicle.id, both));
      await tx
        .update(vehicle)
        .set({ driverId: to.driver, workshop: to.workshop })
        .where(eq(vehicle.id, id));
      if (theirs && from.driver)
        await tx.update(vehicle).set({ driverId: from.driver }).where(eq(vehicle.id, theirs.id));
      return { id };
    });
  });

  server.patch('/api/drivers/:id/shift', async (req) => {
    const me = await planner(req);
    const { id } = DriverId.parse(req.params);
    const { from, to } = Shift.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      await driverIn(tx, id);
      const open = await ahead(tx, id);
      if (open.some((o) => o.start !== null && (o.start < from || o.start + o.minutes > to)))
        throw new Refused(409, 'outside');
      await tx.update(user).set({ shiftFrom: from, shiftTo: to }).where(eq(user.id, id));
      return { id };
    });
  });

  server.post('/api/drivers/:id/off', async (req) => {
    const me = await planner(req);
    const { id } = DriverId.parse(req.params);
    const { day, off } = DayOff.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      await driverIn(tx, id);
      if (off) {
        if ((await ahead(tx, id)).some((o) => o.day === day)) throw new Refused(409, 'busy');
        const values = { driverId: id, day, companyId: me.companyId };
        await tx.insert(dayOff).values(values).onConflictDoNothing();
      } else await tx.delete(dayOff).where(and(eq(dayOff.driverId, id), eq(dayOff.day, day)));
      return { id };
    });
  });
}
