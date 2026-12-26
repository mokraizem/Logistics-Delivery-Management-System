import { and, asc, eq, getTableColumns, gte, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { type Role, today } from '../shared/api.ts';
import {
  against,
  canBuild,
  canStore,
  INSIDE,
  type Parcel,
  type ParcelEvent,
  type Spot,
  type Stock,
  shelvesOf,
} from '../shared/warehouse.ts';
import { driveMinutes } from '../web/board/plan.ts';
import { insider, Refused } from './auth.ts';
import { planning } from './board.ts';
import { nowOn } from './clock.ts';
import { inCompany, type Tx } from './db.ts';
import { NewParcel, NewWarehouse, ParcelChange, ParcelMove, Pick } from './forms.ts';
import { order, parcel, parcelEvent, user, warehouse } from './schema.ts';

const WarehouseId = z.object({ id: z.uuid() });
const ParcelId = z.object({ id: z.coerce.number().int().min(1).max(2_147_483_647) });

async function allowed(req: FastifyRequest, may: (role: Role) => boolean) {
  const me = await insider(req);
  if (!may(me.role)) throw new Refused(403, 'forbidden');
  return me;
}
const log = (tx: Tx, parcelId: number, who: string, what: ParcelEvent['what'], note?: string) =>
  tx.insert(parcelEvent).values({ parcelId, who, what, note });

async function take(tx: Tx, id: number): Promise<Parcel> {
  const [found] = await tx.select().from(parcel).where(eq(parcel.id, id));
  if (!found) throw new Refused(404, 'not_found');
  return found;
}
async function warehouseIn(tx: Tx, id: string) {
  const [found] = await tx.select().from(warehouse).where(eq(warehouse.id, id));
  if (!found) throw new Refused(404, 'not_found');
  return found;
}
/** The stage of an order that goods can still be put aside for. */
async function openOrder(tx: Tx, id: number) {
  const [found] = await tx
    .select({ stage: order.stage })
    .from(order)
    .where(and(eq(order.id, id), inArray(order.stage, ['waiting', 'assigned', 'held'])));
  if (!found) throw new Refused(400, 'invalid');
}

/** An order goes on the road, so its goods are no longer in the building. */
export async function leave(tx: Tx, orderId: number, who: string) {
  const gone = await tx
    .update(parcel)
    .set({ step: 'sent', shelf: null, movedAt: new Date() })
    .where(and(eq(parcel.order, orderId), inArray(parcel.step, INSIDE)))
    .returning({ id: parcel.id });
  for (const { id } of gone) await log(tx, id, who, 'sent');
}

export function warehouseRoutes(server: FastifyInstance) {
  server.get('/api/stock', async (req): Promise<Stock> => {
    const me = await allowed(req, canStore);
    return inCompany(me, async (tx) => {
      const { id, customer, town, goods, day, start, stage } = order;
      const leaving = and(
        eq(day, today()),
        isNotNull(start),
        inArray(stage, ['assigned', 'moving']),
      );
      const going = tx
        .select({ id })
        .from(order)
        // What came back from the road has to be received again.
        .where(or(leaving, inArray(stage, ['waiting', 'held', 'cancelled'])));
      const { companyId: _c, movedAt, ...columns } = getTableColumns(parcel);
      // shortcut: every package at once; fetch one warehouse at a time once a company has thousands.
      const parcels = await tx
        .select(columns)
        .from(parcel)
        .where(
          or(
            ne(parcel.step, 'sent'),
            gte(movedAt, sql`current_date`),
            inArray(parcel.order, going),
          ),
        )
        .orderBy(asc(parcel.day), asc(parcel.at), asc(parcel.id));
      const known = [...new Set(parcels.flatMap((p) => p.order ?? []))];
      const { companyId: _w, ...building } = getTableColumns(warehouse);
      return {
        now: nowOn(today()),
        warehouses: await tx.select(building).from(warehouse).orderBy(asc(warehouse.name)),
        parcels,
        orders: await tx
          .select({ id, customer, town, goods, day, start, stage, driver: user.name })
          .from(order)
          .leftJoin(user, eq(user.id, order.driverId))
          .where(or(leaving, inArray(id, known)))
          .orderBy(asc(start), asc(id)),
      };
    });
  });

  server.post('/api/warehouses', async (req, reply) => {
    const me = await allowed(req, canBuild);
    const values = { ...NewWarehouse.parse(req.body), companyId: me.companyId };
    const [made] = await inCompany(me, (tx) =>
      tx.insert(warehouse).values(values).returning({ id: warehouse.id }),
    );
    return reply.code(201).send(made);
  });

  server.patch('/api/warehouses/:id', async (req) => {
    const me = await allowed(req, canBuild);
    const { id } = WarehouseId.parse(req.params);
    const change = NewWarehouse.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      await warehouseIn(tx, id);
      const used = await tx
        .select({ shelf: parcel.shelf })
        .from(parcel)
        .where(and(eq(parcel.warehouse, id), isNotNull(parcel.shelf)));
      const shelves = shelvesOf(change.racks);
      if (used.some((p) => !shelves.includes(p.shelf ?? ''))) throw new Refused(409, 'taken');
      await tx.update(warehouse).set(change).where(eq(warehouse.id, id));
      return { id };
    });
  });

  server.post('/api/parcels', async (req, reply) => {
    const me = await allowed(req, canStore);
    const values = { ...NewParcel.parse(req.body), companyId: me.companyId };
    const id = await inCompany(me, async (tx) => {
      await warehouseIn(tx, values.warehouse);
      if (values.order) await openOrder(tx, values.order);
      const [made] = await tx.insert(parcel).values(values).returning({ id: parcel.id });
      const { id } = made as { id: number };
      await log(tx, id, me.name, 'added');
      return id;
    });
    return reply.code(201).send({ id });
  });

  server.patch('/api/parcels/:id', async (req) => {
    const me = await allowed(req, canStore);
    const { id } = ParcelId.parse(req.params);
    const { was: seen, ...change } = ParcelChange.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if (was.count !== seen) throw new Refused(409, 'changed');
      const empty = change.count === 0 && was.step !== 'sent';
      await tx
        .update(parcel)
        .set({ ...change, ...(empty && { step: 'sent', shelf: null, movedAt: new Date() }) })
        .where(eq(parcel.id, id));
      if (was.count === change.count) await log(tx, id, me.name, 'edited');
      else await log(tx, id, me.name, 'counted', `${was.count}:${change.count}`);
      return { id };
    });
  });

  /** Some of the stock, or all of it, goes to the outgoing dock for an order. */
  server.post('/api/parcels/:id/pick', async (req, reply) => {
    const me = await allowed(req, canStore);
    const { id } = ParcelId.parse(req.params);
    const { order: orderId, count } = Pick.parse(req.body);
    const made = await inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if (was.order || !INSIDE.includes(was.step)) throw new Refused(403, 'forbidden');
      if (count > was.count) throw new Refused(409, 'changed');
      await openOrder(tx, orderId);
      const left = was.count - count;
      await tx
        .update(parcel)
        .set({ count: left, ...(!left && { step: 'sent', shelf: null, movedAt: new Date() }) })
        .where(eq(parcel.id, id));
      await log(tx, id, me.name, 'picked', `${count}:${orderId}`);
      const { warehouse, name, day, at } = was;
      const [picked] = await tx
        .insert(parcel)
        .values({
          ...{ warehouse, name, day, at, count, order: orderId, step: 'ready' },
          companyId: me.companyId,
        })
        .returning({ id: parcel.id });
      const { id: next } = picked as { id: number };
      await log(tx, next, me.name, 'ready', was.shelf ?? undefined);
      return next;
    });
    return reply.code(201).send({ id: made });
  });

  /** To the dock, a shelf, a vehicle, or on the way to another warehouse. */
  server.post('/api/parcels/:id/move', async (req) => {
    const me = await allowed(req, canStore);
    const { id } = ParcelId.parse(req.params);
    const { from, to } = ParcelMove.parse(req.body);
    return inCompany(me, async (tx) => {
      await planning(tx, me.companyId);
      const was = await take(tx, id);
      if ((['warehouse', 'step', 'shelf'] as const).some((k) => was[k] !== from[k]))
        throw new Refused(409, 'changed');
      const target = await warehouseIn(tx, to.warehouse);
      const [its] = was.order
        ? await tx.select({ stage: order.stage }).from(order).where(eq(order.id, was.order))
        : [];
      const problem = against(was, to, its?.stage);
      if (problem) throw new Refused(problem === 'forbidden' ? 403 : 409, problem);
      await free(tx, id, to, target.racks);
      const away = to.warehouse !== was.warehouse;
      const next: Partial<Parcel> = { ...to };
      if (away) {
        const home = await warehouseIn(tx, was.warehouse);
        next.origin = to.step === 'coming' ? home.id : null;
        if (to.step === 'coming') {
          next.day = today();
          next.at = Math.min(
            1439,
            nowOn(today()) + driveMinutes(home.town, target.town, me.settings?.traffic),
          );
        }
      }
      await tx
        .update(parcel)
        .set({ ...next, movedAt: new Date() })
        .where(eq(parcel.id, id));
      if (away)
        await log(
          ...([tx, id, me.name] as const),
          to.step === 'coming' ? 'moved_on' : 'called_back',
          target.name,
        );
      else await log(tx, id, me.name, to.step, to.shelf ?? undefined);
      return { id };
    });
  });

  server.get('/api/parcels/:id/events', async (req): Promise<ParcelEvent[]> => {
    const me = await allowed(req, canStore);
    const { id } = ParcelId.parse(req.params);
    return inCompany(me, async (tx) => {
      await take(tx, id);
      const { at, who, what, note } = parcelEvent;
      const events = await tx
        .select({ at, who, what, note })
        .from(parcelEvent)
        .where(eq(parcelEvent.parcelId, id))
        .orderBy(parcelEvent.id);
      return events.map((e) => ({ ...e, at: e.at.toISOString() }));
    });
  });
}

/** One package on each shelf, and only on shelves that are there. */
async function free(tx: Tx, id: number, { warehouse, shelf }: Spot, racks: number) {
  if (shelf === null) return;
  if (!shelvesOf(racks).includes(shelf)) throw new Refused(400, 'invalid');
  const [there] = await tx
    .select({ id: parcel.id })
    .from(parcel)
    .where(and(eq(parcel.warehouse, warehouse), eq(parcel.shelf, shelf), ne(parcel.id, id)));
  if (there) throw new Refused(409, 'taken');
}
