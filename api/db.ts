import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env and try again.`);
  return value;
}

pg.types.setTypeParser(pg.types.builtins.DATE, (day) => day);

// The database on Vercel brings its own names for its address and login.
const online = Boolean(process.env.PGHOST_UNPOOLED);
// "Today" in the database is the day in Dubai, also on a hosted database that runs on UTC.
const at = {
  host: env(online ? 'PGHOST_UNPOOLED' : 'DB_HOST'),
  // Over the internet only encrypted, and only to a server that proves who it is.
  ssl: online,
  database: env(online ? 'PGDATABASE' : 'DB_NAME'),
  onConnect: async (db: pg.ClientBase) => {
    await db.query("set timezone to 'Asia/Dubai'");
  },
};
export const ownerPool = new pg.Pool({
  ...at,
  user: online ? env('PGUSER') : 'owner',
  password: env(online ? 'PGPASSWORD' : 'DB_PASSWORD'),
});
const appPool = new pg.Pool({
  ...at,
  user: 'app',
  password: env('APP_DB_PASSWORD'),
  // One slow question must not keep the others waiting.
  statement_timeout: 15_000,
});

/** Sees every company. For sign-in, Super Admin and start-up only. */
export const platform = drizzle(ownerPool, { schema });

const app = drizzle(appPool, { schema });
export type Tx = Parameters<Parameters<typeof app.transaction>[0]>[0];

export type Who = { id: string; role: string; companyId: string };

/** Runs queries that see and change only what this person may: see the policies in `migrations/`. */
export const inCompany = <T>(who: Who, run: (tx: Tx) => Promise<T>) =>
  app.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.company', ${who.companyId}, true),
        set_config('app.role', ${who.role}, true), set_config('app.user', ${who.id}, true)`,
    );
    return run(tx);
  });

export const closeDb = () => Promise.all([ownerPool.end(), appPool.end()]);
