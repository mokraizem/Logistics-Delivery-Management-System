import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { today } from '../shared/api.ts';
import { canLoad, type Load } from '../shared/load.ts';
import { insider, Refused } from './auth.ts';
import { inCompany } from './db.ts';
import { NewLoad } from './forms.ts';
import { load, order, user, vehicle } from './schema.ts';

async function loader(req: FastifyRequest) {
  const me = await insider(req);
  if (!canLoad(me.role)) throw new Refused(403, 'forbidden');
  return me;
}

export function loadRoutes(server: FastifyInstance) {
  server.get('/api/loads', async (req): Promise<Load[]> => {
    const me = await loader(req);
    const { day } = z.object({ day: z.iso.date().default(today) }).parse(req.query);
    return inCompany(me, async (tx) => {
      const vehicles = await tx
        .select({
          driver: user.id,
          name: user.name,
          vehicle: vehicle.name,
          capacity: vehicle.capacity,
          hold: vehicle.hold,
          spots: load.boxes,
        })
        .from(vehicle)
        .innerJoin(user, eq(user.id, vehicle.driverId))
        .leftJoin(load, and(eq(load.driverId, user.id), eq(load.day, day)))
        .orderBy(asc(vehicle.name));
      const { id, customer, town, goods, kg, size, start, stage, driverId } = order;
      const orders = await tx
        .select({ id, customer, town, goods, kg, size, start, stage, driverId })
        .from(order)
        .where(
          and(eq(order.day, day), inArray(stage, ['assigned', 'moving']), isNotNull(order.start)),
        )
        .orderBy(asc(start), asc(id));
      return vehicles.map((v) => ({
        ...v,
        stops: orders.flatMap(({ driverId, ...o }) => (driverId === v.driver ? [o] : [])),
      }));
    });
  });

  // shortcut: whoever saves last counts; compare versions once two people load one vehicle.
  server.put('/api/loads/:driver', async (req) => {
    const me = await loader(req);
    const { driver } = z.object({ driver: z.string().max(64) }).parse(req.params);
    const { day, spots } = NewLoad.parse(req.body);
    return inCompany(me, async (tx) => {
      const [found] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.id, driver), eq(user.role, 'driver')));
      if (!found) throw new Refused(404, 'not_found');
      const it = { driverId: driver, day };
      if (spots)
        await tx
          .insert(load)
          .values({ ...it, companyId: me.companyId, boxes: spots })
          .onConflictDoUpdate({ target: [load.driverId, load.day], set: { boxes: spots } });
      else await tx.delete(load).where(and(eq(load.driverId, driver), eq(load.day, day)));
      return it;
    });
  });
}
