import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Invoice, type InvoiceRow, type Seller, VAT } from '../shared/invoice.ts';
import { insider, Refused } from './auth.ts';
import { inCompany, type Tx } from './db.ts';
import { NewInvoice } from './forms.ts';
import { company, invoice, order } from './schema.ts';

const Id = z.object({ id: z.coerce.number().int().positive() });
const LAST = 50;

const columns = {
  ...{ id: invoice.id, number: invoice.number, day: invoice.day, customer: invoice.customer },
  ...{ customerAddress: invoice.customerAddress, customerTrn: invoice.customerTrn },
  rate: invoice.rate,
};
// Spelled out: a query of one table writes just "id", and that would be the order's.
const paid = sql<boolean>`not exists (
  select from "order" o where o.invoice_id = invoice.id and o.paid_at is null)`;

export async function sellerOf(
  tx: Tx,
): Promise<Omit<Seller, 'address'> & { address: string | null }> {
  const { name, address, phone, trn } = company;
  const [seller] = await tx.select({ name, address, phone, trn }).from(company);
  if (!seller) throw new Refused(404, 'not_found');
  return seller;
}

export const lastInvoices = (tx: Tx): Promise<InvoiceRow[]> =>
  tx
    .select({
      ...columns,
      paid,
      net: sql<number>`(select sum((l->>'fee')::int)::int from jsonb_array_elements(${invoice.lines}) l)`,
    })
    .from(invoice)
    .orderBy(desc(invoice.number))
    .limit(LAST);

export function invoiceRoutes(server: FastifyInstance) {
  server.post('/api/invoices', async (req, reply) => {
    const me = await insider(req);
    if (me.role !== 'company_admin') throw new Refused(403, 'forbidden');
    const { orders, address, trn } = NewInvoice.parse(req.body);
    const id = await inCompany(me, async (tx) => {
      // One at a time in a company, so the numbers follow each other.
      await tx.execute(sql`select pg_advisory_xact_lock(4823, hashtext(${me.companyId}))`);
      const seller = await sellerOf(tx);
      if (!seller.address) throw new Refused(400, 'invalid');
      const found = await tx
        .select()
        .from(order)
        .where(
          and(
            inArray(order.id, orders),
            eq(order.stage, 'delivered'),
            isNotNull(order.fee),
            isNull(order.invoiceId),
          ),
        )
        .orderBy(order.day, order.id)
        .for('update');
      const customer = found[0]?.customer;
      if (!customer || found.length !== orders.length || found.some((o) => o.customer !== customer))
        throw new Refused(409, 'changed');
      // Two accounts can have the same name. Then neither may read the deliveries of the other.
      const accounts = new Set(found.flatMap((o) => o.customerId ?? []));
      const [last] = await tx
        .select({ n: sql<number>`coalesce(max(${invoice.number}), 0)` })
        .from(invoice);
      const [made] = await tx
        .insert(invoice)
        .values({
          companyId: me.companyId,
          number: (last?.n ?? 0) + 1,
          customerId: accounts.size === 1 ? [...accounts][0] : null,
          customer,
          ...{ customerAddress: address, customerTrn: trn },
          seller: { ...seller, address: seller.address },
          lines: found.map(({ id, day, town, goods, kg, fee }) => ({
            ...{ order: id, day, town, goods, kg, fee: fee as number },
          })),
          rate: seller.trn ? VAT : 0,
        })
        .returning({ id: invoice.id });
      const { id } = made as { id: number };
      await tx.update(order).set({ invoiceId: id }).where(inArray(order.id, orders));
      return id;
    });
    return reply.code(201).send({ id });
  });

  /** For the company that wrote it and the customer who gets it: see the policy in 017-invoices.sql. */
  server.get('/api/invoices/:id', async (req): Promise<Invoice> => {
    const me = await insider(req);
    const { id } = Id.parse(req.params);
    const [found] = await inCompany(me, (tx) =>
      tx
        .select({ ...columns, seller: invoice.seller, lines: invoice.lines, paid })
        .from(invoice)
        .where(eq(invoice.id, id)),
    );
    if (!found) throw new Refused(404, 'not_found');
    return found;
  });
}
