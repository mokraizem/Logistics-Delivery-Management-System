import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { env, ownerPool } from './db.ts';

const folder = new URL('./migrations/', import.meta.url);

/** Runs each new file in `migrations/` once, in order of name, all or nothing. */
export async function migrate() {
  const db = await ownerPool.connect();
  try {
    await db.query('begin');
    await db.query('select pg_advisory_xact_lock(1)');
    await db.query('create table if not exists migration (name text primary key)');
    const { rowCount } = await db.query("select 1 from pg_roles where rolname = 'app'");
    const password = pg.escapeLiteral(env('APP_DB_PASSWORD'));
    await db.query(`${rowCount ? 'alter' : 'create'} role app login password ${password}`);
    const { rows } = await db.query<{ name: string }>('select name from migration');
    const done = new Set(rows.map((r) => r.name));
    for (const name of (await readdir(folder)).sort()) {
      if (done.has(name)) continue;
      await db.query(await readFile(new URL(name, folder), 'utf8'));
      await db.query('insert into migration values ($1)', [name]);
      console.log(`Database updated: ${name}`);
    }
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    db.release();
  }
}
