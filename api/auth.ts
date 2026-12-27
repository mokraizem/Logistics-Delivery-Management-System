import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { type Problem, type Role, type Settings, today } from '../shared/api.ts';
import { env, platform, type Tx } from './db.ts';
import * as schema from './schema.ts';

export const auth = betterAuth({
  baseURL: env('APP_URL'),
  secret: env('AUTH_SECRET'),
  database: drizzleAdapter(platform, { provider: 'pg', schema }),
  // Accounts are made by an admin or in register.ts, which also decides the role and the company.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
  user: { additionalFields: { role: { type: 'string', required: true, input: false } } },
  // Names, roles and companies change through our own routes only.
  disabledPaths: ['/update-user', '/change-email', '/delete-user'],
  telemetry: { enabled: false },
});

export class Refused extends Error {
  status: number;
  problem: Problem;
  constructor(status: number, problem: Problem) {
    super(problem);
    this.status = status;
    this.problem = problem;
  }
}

/** Who is asking. Read from the database each time, so closing an account works at once. */
export async function whoIs(req: FastifyRequest) {
  const headers = new Headers({ cookie: req.headers.cookie ?? '' });
  const found = await auth.api.getSession({ headers });
  if (!found) throw new Refused(401, 'signed_out');
  const [row] = await platform
    .select()
    .from(schema.user)
    .leftJoin(schema.company, eq(schema.company.id, schema.user.companyId))
    .where(eq(schema.user.id, found.user.id));
  if (!row) throw new Refused(401, 'signed_out');
  const { user, company } = row;

  if (!user.active || (company && (!company.active || company.paidUntil < today())))
    throw new Refused(403, 'closed');
  const { depot, traffic, shiftFrom: from, shiftTo: to } = company ?? {};
  const settings = company && ({ depot, traffic, from, to } as Settings);
  return { ...user, company: company?.name ?? null, settings };
}

export async function need(req: FastifyRequest, role: Role) {
  const me = await whoIs(req);
  if (me.role !== role) throw new Refused(403, 'forbidden');
  return me;
}

/** Anyone who works in a company or orders from it. */
export async function insider(req: FastifyRequest) {
  const me = await whoIs(req);
  if (!me.companyId) throw new Refused(403, 'forbidden');
  return { ...me, companyId: me.companyId };
}

type NewUser = {
  name: string;
  email: string;
  role: Role;
  companyId: string | null;
  shiftFrom?: number;
  shiftTo?: number;
};

export async function addUser(tx: Tx, person: NewUser, password: string) {
  const id = crypto.randomUUID();
  await tx.insert(schema.user).values({ id, ...person });
  await tx.insert(schema.account).values({
    accountId: id,
    userId: id,
    providerId: 'credential',
    password: await hashPassword(password),
  });
  return id;
}
