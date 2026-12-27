// New accounts that people make themselves: a customer of one of the companies, or a new company.
import { and, eq, gte, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type Deliverer, today } from '../shared/api.ts';
import { addUser, auth, Refused } from './auth.ts';
import { platform } from './db.ts';
import { NewCustomer, RegisterCompany } from './forms.ts';
import { canMail } from './mail.ts';
import { company } from './schema.ts';

const MOST = 20;
const HOUR = 3_600_000;
// shortcut: counted in this process only, move it to the database when several servers share the work.
const tries = new Map<string, number>();
let since = Date.now();

/** Each try costs a slow password hash and a letter, so one address gets only so many an hour. */
export function count(req: FastifyRequest) {
  if (Date.now() - since > HOUR) {
    tries.clear();
    since = Date.now();
  }
  const from = String(req.headers['x-forwarded-for'] ?? req.ip);
  const n = (tries.get(from) ?? 0) + 1;
  tries.set(from, n);
  if (n > MOST) throw new Refused(429, 'slow');
}

const askToConfirm = (email: string) =>
  auth.api.sendVerificationEmail({ body: { email, callbackURL: '/' } });
/** The account exists already. When the mail does not go out, the next page can send it again. */
export async function welcome(req: FastifyRequest, email: string) {
  if (canMail) await askToConfirm(email).catch((e) => req.log.error(e));
}

const open = () => and(eq(company.active, true), gte(company.paidUntil, today()));

export function registerRoutes(server: FastifyInstance) {
  /** The companies a new customer can choose from. */
  server.get('/api/register/companies', async (): Promise<Deliverer[]> => {
    const { id, name } = company;
    return platform.select({ id, name }).from(company).where(open()).orderBy(name);
  });

  server.post('/api/register/customer', async (req, reply) => {
    count(req);
    const { password, company: companyId, ...person } = NewCustomer.parse(req.body);
    const id = await platform.transaction(async (tx) => {
      const [found] = await tx
        .select({ id: company.id })
        .from(company)
        .where(and(eq(company.id, companyId), open()));
      if (!found) throw new Refused(404, 'not_found');
      return addUser(tx, { ...person, role: 'customer', companyId, unconfirmed: true }, password);
    });
    await welcome(req, person.email);
    return reply.code(201).send({ id });
  });

  server.post('/api/register/company', async (req, reply) => {
    count(req);
    const { adminName, email, password, hours, ...details } = RegisterCompany.parse(req.body);
    const shift = { shiftFrom: hours.from, shiftTo: hours.to };
    const id = await platform.transaction(async (tx) => {
      // The same 30-day trial as a company that a Super Admin adds.
      const [made] = await tx
        .insert(company)
        .values({ ...details, ...shift, paidUntil: sql`current_date + 30` })
        .returning({ id: company.id });
      const { id: companyId } = made as { id: string };
      const admin = { name: adminName, email, role: 'company_admin' as const, companyId };
      await addUser(tx, { ...admin, unconfirmed: true }, password);
      return companyId;
    });
    await welcome(req, email);
    return reply.code(201).send({ id });
  });

  /** Once more to the same address, for whoever just signed in with it. */
  server.post('/api/register/again', async (req) => {
    count(req);
    const headers = new Headers({ cookie: req.headers.cookie ?? '' });
    const found = await auth.api.getSession({ headers });
    if (!found || !canMail) throw new Refused(401, 'signed_out');
    await askToConfirm(found.user.email);
    return { ok: true };
  });
}
