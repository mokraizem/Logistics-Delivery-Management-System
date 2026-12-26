import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Limit, Payment, PlanTerms, Subscription } from '../shared/subscription.ts';
import { insider, need, Refused } from './auth.ts';
import { planning } from './board.ts';
import { platform, type Tx } from './db.ts';
import { NewPayment, PlanChange } from './forms.ts';
import { company, order, payment, plan, user, vehicle } from './schema.ts';

/** How much a company uses of what its plan limits. Customers do not count as people. */
export const usage = (id: SQL | typeof company.id) => ({
  people: platform.$count(
    user,
    and(eq(user.companyId, id), eq(user.active, true), sql`${user.role} <> 'customer'`),
  ),
  vehicles: platform.$count(vehicle, eq(vehicle.companyId, id)),
  orders: platform.$count(
    order,
    and(eq(order.companyId, id), sql`${order.createdAt} >= date_trunc('month', now())`),
  ),
});

/** Refuses one more person, vehicle or order when the plan is full. What is there already stays. */
export async function room(tx: Tx, companyId: string, what: Limit) {
  // One at a time, or two people could both take the last place.
  await planning(tx, companyId);
  const [row] = await platform
    .select({ most: plan[what], used: usage(company.id)[what] })
    .from(company)
    .innerJoin(plan, eq(plan.id, company.plan))
    .where(eq(company.id, companyId));
  if (row && row.most !== null && row.used >= row.most) throw new Refused(409, 'full');
}

const paymentsOf = async (companyId: string): Promise<Payment[]> => {
  const { id, at, months, amount, paidUntil } = payment;
  const rows = await platform
    .select({ id, at, months, amount, paidUntil })
    .from(payment)
    .where(eq(payment.companyId, companyId))
    .orderBy(desc(id));
  return rows.map((p) => ({ ...p, at: p.at.toISOString() }));
};

const CompanyId = z.object({ id: z.uuid() });
const PaymentId = CompanyId.extend({ payment: z.coerce.number().int().positive() });
const PlanId = z.object({ id: z.enum(plan.id.enumValues) });

export function planRoutes(server: FastifyInstance) {
  server.get('/api/plans', async (req): Promise<PlanTerms[]> => {
    await need(req, 'super_admin');
    return platform.select().from(plan);
  });

  server.patch('/api/plans/:id', async (req) => {
    await need(req, 'super_admin');
    const { id } = PlanId.parse(req.params);
    const change = PlanChange.parse(req.body);
    await platform
      .update(plan)
      .set({ ...change, example: false })
      .where(eq(plan.id, id));
    return { id };
  });

  server.get('/api/companies/:id/payments', async (req) => {
    await need(req, 'super_admin');
    return paymentsOf(CompanyId.parse(req.params).id);
  });

  server.post('/api/companies/:id/payments', async (req, reply) => {
    await need(req, 'super_admin');
    const { id } = CompanyId.parse(req.params);
    const { months, amount } = NewPayment.parse(req.body);
    const made = await platform.transaction(async (tx) => {
      const [was] = await tx
        .select({
          from: company.paidUntil,
          // A subscription that ended starts again today; one that runs is made longer.
          until: sql<string>`(greatest(${company.paidUntil}, current_date) + make_interval(months => ${months}))::date`,
        })
        .from(company)
        .where(eq(company.id, id))
        .for('update');
      if (!was) throw new Refused(404, 'not_found');
      await tx.update(company).set({ paidUntil: was.until }).where(eq(company.id, id));
      const [row] = await tx
        .insert(payment)
        .values({ companyId: id, months, amount, paidFrom: was.from, paidUntil: was.until })
        .returning({ id: payment.id });
      return row;
    });
    return reply.code(201).send(made);
  });

  /** Only the last one, and only while nobody has changed the end date since. */
  server.delete('/api/companies/:id/payments/:payment', async (req) => {
    await need(req, 'super_admin');
    const { id, payment: number } = PaymentId.parse(req.params);
    await platform.transaction(async (tx) => {
      const [now] = await tx
        .select({ until: company.paidUntil })
        .from(company)
        .where(eq(company.id, id))
        .for('update');
      const [last] = await tx
        .select()
        .from(payment)
        .where(eq(payment.companyId, id))
        .orderBy(desc(payment.id))
        .limit(1);
      if (!now || last?.id !== number || last.paidUntil !== now.until)
        throw new Refused(409, 'changed');
      await tx.delete(payment).where(eq(payment.id, number));
      await tx.update(company).set({ paidUntil: last.paidFrom }).where(eq(company.id, id));
    });
    return { id };
  });

  server.get('/api/subscription', async (req): Promise<Subscription> => {
    const me = await insider(req);
    if (me.role !== 'company_admin') throw new Refused(403, 'forbidden');
    const [row] = await platform
      .select({ plan, paidUntil: company.paidUntil, ...usage(company.id) })
      .from(company)
      .innerJoin(plan, eq(plan.id, company.plan))
      .where(eq(company.id, me.companyId));
    if (!row) throw new Refused(404, 'not_found');
    const { plan: terms, paidUntil, ...used } = row;
    return { plan: terms, paidUntil, used, payments: await paymentsOf(me.companyId) };
  });
}
