// The first account on a real server, once: node api/first-admin.ts "Full name" name@company.com
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { addUser } from './auth.ts';
import { closeDb, platform } from './db.ts';
import { user } from './schema.ts';

const [name, email] = z
  .tuple([z.string().trim().min(1), z.email().toLowerCase()])
  .parse(process.argv.slice(2));
if (await platform.$count(user, eq(user.role, 'super_admin')))
  throw new Error('There is a Super Admin already.');
const password = randomBytes(12).toString('base64url');
await platform.transaction((tx) =>
  addUser(tx, { name, email, role: 'super_admin', companyId: null }, password),
);
console.log(
  `Sign in with ${email} and this password, then ask for a new one by email in Settings: ${password}`,
);
await closeDb();
