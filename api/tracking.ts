import { and, asc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { NEWS } from '../shared/shipments.ts';
import { readCode, type Tracking } from '../shared/tracking.ts';
import { Refused } from './auth.ts';
import { platform } from './db.ts';
import { addressOf, tooMany } from './limit.ts';
import { company, order, orderEvent } from './schema.ts';
import { liveFor } from './shipments.ts';

/** The only data anyone gets without signing in. Every field is chosen here, one by one. */
export function trackingRoutes(server: FastifyInstance) {
  server.get('/api/track/:code', async (req): Promise<Tracking> => {
    const code = readCode(z.object({ code: z.string().max(40) }).parse(req.params).code);
    if (!code) throw new Refused(404, 'not_found');
    const { id, town, stage, day, from, to, start, driverId } = order;
    const [found] = await platform
      .select({ id, town, stage, day, from, to, start, driverId, company: company.name })
      .from(order)
      .innerJoin(company, eq(company.id, order.companyId))
      .where(eq(order.code, code));
    if (!found) {
      // Nobody can guess a code, and nobody gets to keep trying.
      if (await tooMany(`track ${addressOf(req)}`, 30, 15)) throw new Refused(429, 'slow');
      throw new Refused(404, 'not_found');
    }
    const events = await platform
      .select({ what: orderEvent.what, at: orderEvent.at })
      .from(orderEvent)
      .where(and(eq(orderEvent.orderId, found.id), inArray(orderEvent.what, ['created', ...NEWS])))
      .orderBy(asc(orderEvent.id));
    const { id: number, driverId: _, ...seen } = found;
    return {
      ...{ ...seen, code, order: number },
      events: events.map((e) => ({
        what: e.what as Tracking['events'][number]['what'],
        at: e.at.toISOString(),
      })),
      live: (await liveFor([found]))[0] ?? null,
    };
  });
}
