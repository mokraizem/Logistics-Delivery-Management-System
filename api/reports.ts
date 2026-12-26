import { and, asc, eq, gte, lt, type SQL, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { today } from '../shared/api.ts';
import { ending, RANGES, type Report } from '../shared/reports.ts';
import { insider, Refused, whoIs } from './auth.ts';
import { inCompany, platform, type Tx } from './db.ts';
import { order, user } from './schema.ts';

const Query = z.object({
  days: z.coerce
    .number()
    .refine((n) => (RANGES as readonly number[]).includes(n))
    .default(30),
});
/** A date some days before today, in Dubai. */
const before = (days: number) =>
  new Date(Date.parse(today()) - days * 86_400_000).toISOString().slice(0, 10);

/** Days that are over. Today is still moving, and Today and Problems are about that. */
export function reportRoutes(server: FastifyInstance) {
  server.get('/api/reports', async (req): Promise<Report> => {
    const me = await whoIs(req);
    const { days } = Query.parse(req.query);
    const from = before(days);
    const read = (tx: Pick<Tx, 'select'>, by: SQL<string | null>) => {
      const { id, day, town, stage, to } = order;
      return tx
        .select({
          ...{ id, day, town, stage, to, by },
          done: sql<number | null>`(select extract(epoch from
            (max(e.at) at time zone 'Asia/Dubai') - ${day}::timestamp)::float8 / 60
            from order_event e where e.order_id = ${id} and e.what = 'delivered')`,
          hold: sql<string | null>`(select e.note from order_event e
            where e.order_id = ${id} and e.what = 'held' order by e.id desc limit 1)`,
        })
        .from(order)
        .leftJoin(user, eq(user.id, order.driverId))
        .where(and(gte(day, from), lt(day, today())))
        .orderBy(asc(day), asc(id));
    };
    const overall = me.role === 'super_admin';
    if (!overall && me.role !== 'company_admin' && me.role !== 'operations_manager')
      throw new Refused(403, 'forbidden');
    const rows = overall
      ? await read(platform, sql`(select c.name from company c where c.id = ${order.companyId})`)
      : await inCompany(await insider(req), (tx) => read(tx, sql`${user.name}`));
    return {
      from,
      to: before(1),
      orders: rows.flatMap(({ id, day, town, by, ...o }) => {
        const how = ending(o);
        if (!how) return [];
        const hold = how.end === 'missed' ? o.hold : null;
        // A remark can name people, and the platform does not read those of its companies.
        const seen = overall ? { id: null, hold: null } : { id, hold };
        return [{ ...seen, day, town, by, ...how }];
      }),
    };
  });
}
