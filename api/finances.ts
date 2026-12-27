import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Finances, Prices } from '../shared/finances.ts';
import { feeOf } from '../shared/finances.ts';
import { canCreate } from '../shared/orders.ts';
import { insider, Refused } from './auth.ts';
import { inCompany, platform, type Tx } from './db.ts';
import { NewCost, NewFee, NewPrices, Paid } from './forms.ts';
import { lastInvoices, sellerOf } from './invoices.ts';
import { company, cost, invoice, order } from './schema.ts';

const Id = z.object({ id: z.coerce.number().int().positive() });
const MONTHS = 6;
const PAID = 60; // enough to find a payment that was marked by mistake

async function boss(req: FastifyRequest) {
  const me = await insider(req);
  if (me.role !== 'company_admin') throw new Refused(403, 'forbidden');
  return me;
}

async function pricesOf(tx: Tx): Promise<Prices> {
  const { feeStart: start, feeKg: kg, feeMore: more, feeExample: example } = company;
  const [prices] = await tx.select({ start, kg, more, example }).from(company);
  if (!prices) throw new Refused(404, 'not_found');
  return prices;
}
export const feeFor = async (tx: Tx, kg: number) => feeOf(await pricesOf(tx), kg);

export function financeRoutes(server: FastifyInstance) {
  /** Whoever makes an order sees what it will cost. */
  server.get('/api/prices', async (req) => {
    const me = await insider(req);
    if (!canCreate(me.role)) throw new Refused(403, 'forbidden');
    return inCompany(me, pricesOf);
  });

  server.put('/api/prices', async (req) => {
    const me = await boss(req);
    const { start, kg, more } = NewPrices.parse(req.body);
    await platform
      .update(company)
      .set({ feeStart: start, feeKg: kg, feeMore: more, feeExample: false })
      .where(eq(company.id, me.companyId));
    return { ok: true };
  });

  server.get('/api/finances', async (req): Promise<Finances> => {
    const me = await boss(req);
    return inCompany(me, async (tx) => {
      const from = sql`date_trunc('month', current_date)::date - make_interval(months => ${MONTHS - 1})`;
      const { rows: months } = await tx.execute<Finances['months'][number]>(sql`
        select to_char(m, 'YYYY-MM') as month,
          (select coalesce(sum(o.fee), 0)::int from "order" o
            where o.stage = 'delivered' and o.day >= m and o.day < m + interval '1 month') as income,
          (select coalesce(sum(c.amount), 0)::int from cost c
            where c.day >= m and c.day < m + interval '1 month') as costs
        from generate_series(${from}, current_date, interval '1 month') m order by m`);
      const { id, day, kind, amount, note } = cost;
      const bill = {
        ...{ id: order.id, customer: order.customer, day: order.day },
        ...{ town: order.town, fee: order.fee },
        invoice: { id: invoice.id, number: invoice.number },
      };
      const delivered = eq(order.stage, 'delivered');
      return {
        months,
        costs: await tx
          .select({ id, day, kind, amount, note })
          .from(cost)
          .where(gte(day, sql`${from}`))
          .orderBy(desc(day), desc(id)),
        owed: await tx
          .select(bill)
          .from(order)
          .leftJoin(invoice, eq(invoice.id, order.invoiceId))
          .where(and(delivered, isNull(order.paidAt)))
          .orderBy(asc(order.day), asc(order.id)),
        paid: await tx
          .select(bill)
          .from(order)
          .leftJoin(invoice, eq(invoice.id, order.invoiceId))
          .where(isNotNull(order.paidAt))
          .orderBy(desc(order.paidAt), desc(order.id))
          .limit(PAID),
        seller: await sellerOf(tx),
        invoices: await lastInvoices(tx),
      };
    });
  });

  server.post('/api/finances/paid', async (req) => {
    const me = await boss(req);
    const { orders, paid } = Paid.parse(req.body);
    await inCompany(me, async (tx) => {
      const done = await tx
        .update(order)
        .set({ paidAt: paid ? new Date() : null })
        .where(
          and(
            inArray(order.id, orders),
            eq(order.stage, 'delivered'),
            isNotNull(order.fee),
            paid ? isNull(order.paidAt) : isNotNull(order.paidAt),
          ),
        )
        .returning({ id: order.id });
      // All of them or none: somebody else may have marked one already.
      if (done.length !== orders.length) throw new Refused(409, 'changed');
    });
    return { orders };
  });

  /** One order at a price of its own, until it is paid or stands on an invoice. */
  server.put('/api/finances/fee/:id', async (req) => {
    const me = await boss(req);
    const { id } = Id.parse(req.params);
    const { fee } = NewFee.parse(req.body);
    const done = await inCompany(me, (tx) =>
      tx
        .update(order)
        .set({ fee })
        .where(and(eq(order.id, id), isNull(order.paidAt), isNull(order.invoiceId)))
        .returning({ id: order.id }),
    );
    if (!done.length) throw new Refused(409, 'changed');
    return { id };
  });

  server.post('/api/finances/costs', async (req, reply) => {
    const me = await boss(req);
    const values = { ...NewCost.parse(req.body), companyId: me.companyId };
    const [made] = await inCompany(me, (tx) =>
      tx.insert(cost).values(values).returning({ id: cost.id }),
    );
    return reply.code(201).send(made);
  });

  server.delete('/api/finances/costs/:id', async (req) => {
    const me = await boss(req);
    const { id } = Id.parse(req.params);
    const done = await inCompany(me, (tx) =>
      tx.delete(cost).where(eq(cost.id, id)).returning({ id: cost.id }),
    );
    if (!done.length) throw new Refused(404, 'not_found');
    return { id };
  });
}
