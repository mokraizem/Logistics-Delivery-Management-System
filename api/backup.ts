// One copy of the online database a day. Vercel calls this at night: see "crons" in vercel.json.
// The Docker setup for a real server has a container of its own for that: see compose.production.yaml.
import { execFile } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { put } from '@vercel/blob';
import type { FastifyInstance } from 'fastify';
import { today } from '../shared/api.ts';
import { Refused } from './auth.ts';
import { env } from './db.ts';

const KEEP = 14; // days

/** Everything but who is signed in, open links and counters, in the format that `pg_restore` reads. */
async function dump() {
  const without = ['session', 'verification', 'attempt', 'position'];
  const { stdout } = await promisify(execFile)(
    'pg_dump',
    [
      ...['-Fc', '-n', 'public', '--no-owner', '--exclude-table=spatial_ref_sys'],
      ...without.map((t) => `--exclude-table-data=${t}`),
    ],
    {
      env: { ...process.env, PGHOST: env('PGHOST_UNPOOLED') },
      encoding: 'buffer',
      maxBuffer: 500_000_000,
    },
  );
  return stdout;
}

export function backupRoutes(server: FastifyInstance) {
  server.get('/api/backup', async (req) => {
    const { CRON_SECRET } = process.env;
    const right = Buffer.from(`Bearer ${CRON_SECRET}`);
    const said = Buffer.from(req.headers.authorization ?? '');
    if (!CRON_SECRET || said.length !== right.length || !timingSafeEqual(said, right))
      throw new Refused(404, 'not_found');
    const file = await dump();
    await put(`${today()}.dump`, file, {
      access: 'private',
      // Vercel may call twice on one day. The later copy counts.
      allowOverwrite: true,
      ttlDays: KEEP,
    });
    req.log.info(`Backup saved: ${file.length} bytes`);
    return { ok: true };
  });
}
