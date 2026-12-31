import { DrizzleQueryError, eq, sql } from 'drizzle-orm';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Company, CompanyRole, Me, Person } from '../shared/api.ts';
import { addUser, auth, insider, mailboxOf, need, Refused, whoIs } from './auth.ts';
import { backupRoutes } from './backup.ts';
import { boardRoutes } from './board.ts';
import { env, inCompany, platform } from './db.ts';
import { financeRoutes } from './finances.ts';
import { fleetRoutes } from './fleet.ts';
import { CompanyChange, CompanySettings, NewCompany, NewPerson, PersonChange } from './forms.ts';
import { invoiceRoutes } from './invoices.ts';
import { addressOf, takeBack, tooMany } from './limit.ts';
import { loadRoutes } from './load.ts';
import { canMail } from './mail.ts';
import { mapRoutes } from './map.ts';
import { orderRoutes } from './orders.ts';
import { planRoutes, room, usage } from './plans.ts';
import { count, registerRoutes, welcome } from './register.ts';
import { reportRoutes } from './reports.ts';
import { company, user, vehicle } from './schema.ts';
import { shipmentRoutes } from './shipments.ts';
import { trackingRoutes } from './tracking.ts';
import { warehouseRoutes } from './warehouse.ts';

export const server = Fastify({
  logger: process.env.NODE_ENV !== 'test',
  // An address that cannot be read never reaches the routes below.
  frameworkErrors: (_error, _req, reply: FastifyReply) => {
    reply.code(400).send({ problem: 'invalid' });
  },
});

const Id = z.object({ id: z.uuid() });
const code = (e: unknown) =>
  e instanceof DrizzleQueryError ? (e.cause as { code?: string } | undefined)?.code : undefined;

server.setErrorHandler((error, req, reply) => {
  if (error instanceof Refused) return reply.code(error.status).send({ problem: error.problem });
  if (error instanceof z.ZodError) return reply.code(400).send({ problem: 'invalid' });
  if (code(error) === '23505') return reply.code(409).send({ problem: 'email_taken' });
  // Something the database cannot store, such as the year 0 or a character that is not one.
  if (/^2[23]/.test(code(error) ?? '')) return reply.code(400).send({ problem: 'invalid' });
  const status = (error as { statusCode?: number }).statusCode ?? 500;
  if (status < 500) return reply.code(status).send({ problem: 'invalid' });
  req.log.error(error);
  return reply.code(500).send({ problem: 'failed' });
});

server.setNotFoundHandler((_req, reply) => reply.code(404).send({ problem: 'not_found' }));
// What one person may read must not stay behind in a cache for the next.
server.addHook('onRequest', async (_req, reply) => {
  reply.header('cache-control', 'no-store');
});

server.get('/api/health', async () => {
  await platform.execute(sql`select 1`);
  return { ok: true };
});

/** All that the pages use of Better Auth. Everything else it can do stays shut. */
const DOORS = [
  'sign-in/email',
  'sign-out',
  'request-password-reset',
  'reset-password',
  'verify-email',
];
/** Wrong passwords in a quarter of an hour: for one account from one place, for one account, from one place. */
const guesses = (from: string, email: string): [key: string, most: number][] => [
  [`sign-in ${from} ${email}`, 8],
  [`sign-in ${email}`, 40],
  [`sign-in ${from}`, 40],
];

server.all('/api/auth/*', async (req, reply) => {
  const door = (req.params as { '*': string })['*'];
  if (!DOORS.includes(door)) throw new Refused(404, 'not_found');
  const { email } = (req.body ?? {}) as { email?: unknown };
  const tries =
    door === 'sign-in/email'
      ? guesses(addressOf(req), String(email).toLowerCase().slice(0, 200))
      : [];
  // Counted before the password is looked at, so many tries at the same moment do not slip through.
  const full = await Promise.all(tries.map(([key, most]) => tooMany(key, most, 15)));
  if (full.includes(true)) throw new Refused(429, 'slow');
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    if (value) headers.set(name, String(value));
  const answer = await auth.handler(
    new Request(new URL(req.url, env('APP_URL')), {
      method: req.method,
      headers,
      body: req.body ? JSON.stringify(req.body) : undefined,
    }),
  );
  if (answer.ok && tries.length) await takeBack(tries.map(([key]) => key));
  reply.code(answer.status).headers(Object.fromEntries(answer.headers));
  const cookies = answer.headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
  return reply.send(await answer.text());
});

server.get('/api/me', async (req): Promise<Me> => {
  const me = await whoIs(req);
  const { id, name, role, company, settings } = me;
  return { id, name, role, company, settings, mailbox: mailboxOf(me) };
});

/** A link for a new password, to the mailbox of whoever is signed in. Knowing the old one is not enough. */
server.post('/api/password', async (req) => {
  const me = await whoIs(req);
  if (!mailboxOf(me)) throw new Refused(409, 'fixed');
  await auth.api.requestPasswordReset({ body: { email: me.email } });
  return { ok: true };
});

// ---- Super Admin: companies ----------------------------------------------

server.get('/api/companies', async (req): Promise<Company[]> => {
  await need(req, 'super_admin');
  const { id, name, plan, paidUntil, active, licence, trn, phone, address, depot } = company;
  const rows = await platform
    .select({
      ...{ id, name, plan, paidUntil, active, licence, trn, phone, address, depot },
      all: platform.$count(user, eq(user.companyId, id)),
      ...usage(id),
    })
    .from(company)
    .orderBy(name);
  return rows.map(({ all, people, vehicles, orders, ...c }) => ({
    ...{ ...c, people: all },
    used: { people, vehicles, orders },
  }));
});

server.post('/api/companies', async (req, reply) => {
  await need(req, 'super_admin');
  if (canMail) await count(req);
  const { name, adminName, adminEmail, password } = NewCompany.parse(req.body);
  const id = await platform.transaction(async (tx) => {
    // A new company starts on a 30-day trial.
    const [made] = await tx
      .insert(company)
      .values({ name, paidUntil: sql`current_date + 30` })
      .returning();
    const companyId = (made as { id: string }).id;
    await addUser(
      tx,
      { name: adminName, email: adminEmail, role: 'company_admin', companyId, unconfirmed: true },
      password,
    );
    return companyId;
  });
  await welcome(req, adminEmail);
  return reply.code(201).send({ id });
});

server.patch('/api/companies/:id', async (req) => {
  await need(req, 'super_admin');
  const { id } = Id.parse(req.params);
  const change = CompanyChange.parse(req.body);
  const done = await platform.update(company).set(change).where(eq(company.id, id)).returning();
  if (!done.length) throw new Refused(404, 'not_found');
  return { id };
});

// ---- Company Admin: people -------------------------------------------------

async function companyAdmin(req: FastifyRequest) {
  const me = await insider(req);
  if (me.role !== 'company_admin') throw new Refused(403, 'forbidden');
  return me;
}

server.get('/api/people', async (req): Promise<Person[]> => {
  const me = await companyAdmin(req);
  return inCompany(me, async (tx) => {
    const { id, name, email, role, active } = user;
    const people = await tx.select({ id, name, email, role, active }).from(user).orderBy(name);
    return people.map((p) => ({ ...p, role: p.role as CompanyRole }));
  });
});

server.post('/api/people', async (req, reply) => {
  const me = await companyAdmin(req);
  if (canMail) await count(req);
  const { password, ...person } = NewPerson.parse(req.body);
  const id = await inCompany(me, async (tx) => {
    if (person.role !== 'customer') await room(tx, me.companyId, 'people');
    return addUser(
      tx,
      {
        ...{ ...person, companyId: me.companyId, unconfirmed: true },
        ...{ shiftFrom: me.settings?.from, shiftTo: me.settings?.to },
      },
      password,
    );
  });
  await welcome(req, person.email);
  return reply.code(201).send({ id });
});

/** Takes up a place of the plan. */
const counts = (p: { role: string; active: boolean }) => p.active && p.role !== 'customer';

server.patch('/api/people/:id', async (req) => {
  const me = await companyAdmin(req);
  const { id } = Id.parse(req.params);
  const change = PersonChange.parse(req.body);
  // Otherwise a company could end up with nobody who can manage it.
  if (id === me.id && (change.role || change.active === false)) throw new Refused(409, 'yourself');
  const done = await inCompany(me, async (tx) => {
    const [was] = await tx.select().from(user).where(eq(user.id, id));
    if (was && !counts(was) && counts({ ...was, ...change }))
      await room(tx, me.companyId, 'people');
    // Whoever no longer drives leaves the vehicle behind for someone else.
    if ((change.role && change.role !== 'driver') || change.active === false)
      await tx.update(vehicle).set({ driverId: null }).where(eq(vehicle.driverId, id));
    return tx
      .update(user)
      .set({ ...change, updatedAt: new Date() })
      .where(eq(user.id, id))
      .returning({ id: user.id });
  });
  if (!done.length) throw new Refused(404, 'not_found');
  return { id };
});

server.patch('/api/settings', async (req) => {
  const me = await companyAdmin(req);
  const { hours, ...change } = CompanySettings.parse(req.body);
  const shift = hours && { shiftFrom: hours.from, shiftTo: hours.to };
  const all = { ...change, ...shift };
  if (Object.keys(all).length)
    await platform.update(company).set(all).where(eq(company.id, me.companyId));
  return { ok: true };
});

orderRoutes(server);
boardRoutes(server);
mapRoutes(server);
fleetRoutes(server);
loadRoutes(server);
shipmentRoutes(server);
trackingRoutes(server);
planRoutes(server);
financeRoutes(server);
invoiceRoutes(server);
reportRoutes(server);
registerRoutes(server);
warehouseRoutes(server);
backupRoutes(server);
