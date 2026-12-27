import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { type Problem, type Role, type Settings, today } from '../shared/api.ts';
import { env, platform, type Tx } from './db.ts';
import { canMail, MAIL_USER, mail } from './mail.ts';
import * as schema from './schema.ts';

type Reader = { role: string; email: string; emailVerified: boolean; unconfirmed: boolean };
/**
 * Where the link for a new password goes, the only way to change one. Null: that password is fixed.
 * Demo accounts never had to confirm an address, and theirs may belong to strangers. A Super Admin
 * belongs to whoever runs this site, so that link goes to the mailbox the site sends from.
 */
export const mailboxOf = (who: Reader) => {
  if (!canMail) return null;
  if (who.role === 'super_admin') return MAIL_USER;
  return who.unconfirmed && who.emailVerified ? who.email : null;
};

const PAUSE = 5 * 60_000;
/** Anyone can ask for a link again and again, and a day has only so many letters. */
// shortcut: remembered in this process only, move it to the database when several servers share the work.
const sent = new Map<string, number>();

export const auth = betterAuth({
  baseURL: env('APP_URL'),
  secret: env('AUTH_SECRET'),
  database: drizzleAdapter(platform, { provider: 'pg', schema }),
  // Accounts are made by an admin or in register.ts, which also decides the role and the company.
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    revokeSessionsOnPasswordReset: true,
    ...(canMail && {
      sendResetPassword: async ({ user, token }) => {
        const to = mailboxOf(user as typeof user & Reader);
        if (!to || Date.now() - (sent.get(user.id) ?? 0) < PAUSE) return;
        await mail(to, 'reset', `${env('APP_URL')}/reset?token=${token}`);
        sent.set(user.id, Date.now());
      },
    }),
  },
  emailVerification: {
    autoSignInAfterVerification: true,
    ...(canMail && {
      // The link signs in, so it never goes to an address that nobody asked to confirm.
      sendVerificationEmail: async ({ user, url }) => {
        if ((user as typeof user & Reader).unconfirmed) await mail(user.email, 'confirm', url);
      },
    }),
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: true, input: false },
      unconfirmed: { type: 'boolean', required: false, input: false, returned: false },
    },
  },
  // Names, roles and companies change through our own routes only, and a password through a letter.
  disabledPaths: ['/change-password', '/update-user', '/change-email', '/delete-user'],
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

  if (canMail && user.unconfirmed && !user.emailVerified) throw new Refused(403, 'unconfirmed');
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
  /** Has to open a link in an email first. Everyone but the demo accounts. */
  unconfirmed?: boolean;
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
