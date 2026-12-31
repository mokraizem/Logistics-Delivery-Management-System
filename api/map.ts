import { and, asc, gt, lt, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isPlanner, type Positions } from '../shared/orders.ts';
import { insider, Refused } from './auth.ts';
import { inCompany, platform } from './db.ts';
import { NewPosition } from './forms.ts';
import { position } from './schema.ts';

const HOUR = 3_600_000;

/** Positions tell where people were, so they are not kept longer than the map needs them. */
export const forget = () =>
  platform.delete(position).where(lt(position.at, sql`now() - interval '2 hours'`));

export function mapRoutes(server: FastifyInstance) {
  server.post('/api/positions', async (req) => {
    const me = await insider(req);
    if (me.role !== 'driver') throw new Refused(403, 'forbidden');
    const at = NewPosition.parse(req.body);
    await inCompany(me, (tx) =>
      tx.execute(sql`insert into position (company_id, driver_id, at, lon, lat, kmh, phone)
        values (${me.companyId}, ${me.id}, date_trunc('milliseconds', now()), ${at.lon}, ${at.lat}, ${at.kmh}, true)`),
    );
    return { ok: true };
  });

  /** The last hour, or only what came in after `since`. Older points are thinned out. */
  server.get('/api/positions', async (req): Promise<Positions> => {
    const me = await insider(req);
    if (!isPlanner(me.role)) throw new Refused(403, 'forbidden');
    const now = Date.now();
    const { since } = z
      .object({ since: z.coerce.number().min(0).max(8.64e15).default(0) })
      .parse(req.query);
    const { driverId, at, lon, lat, kmh } = position;
    const points = await inCompany(me, (tx) =>
      tx
        .select({ driver: driverId, at, lon, lat, kmh })
        .from(position)
        .where(
          and(
            gt(at, new Date(Math.max(since, now - HOUR))),
            or(gt(at, new Date(now - 180_000)), sql`extract(epoch from ${at})::bigint % 15 < 3`),
          ),
        )
        .orderBy(asc(at)),
    );
    return {
      now,
      simulated: Boolean(process.env.DEMO_PASSWORD),
      points: points.map((p) => ({ ...p, at: p.at.getTime() })),
    };
  });
}
