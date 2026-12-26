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

const at = { host: env('DB_HOST'), database: env('DB_NAME') };
export const ownerPool = new pg.Pool({ ...at, user: 'owner', password: env('DB_PASSWORD') });
const appPool = new pg.Pool({ ...at, user: 'app', password: env('APP_DB_PASSWORD') });

/** Sees every company. For sign-in, Super Admin and start-up only. */
export const platform = drizzle(ownerPool, { schema });

const app = drizzle(appPool, { schema });
export type Tx = Parameters<Parameters<typeof app.transaction>[0]>[0];

/** Runs queries that can only see and change the rows of one company. */
export const inCompany = <T>(company: string, run: (tx: Tx) => Promise<T>) =>
  app.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.company', ${company}, true)`);
    return run(tx);
  });

export const closeDb = () => Promise.all([ownerPool.end(), appPool.end()]);
