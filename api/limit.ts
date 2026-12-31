// How often somebody may try something. Kept in the database, so neither a restart nor a second server forgets it.
import { inArray, lt, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { platform } from './db.ts';
import { attempt } from './schema.ts';

/** Vercel and Caddy write this header themselves, so a visitor cannot make one up. */
export const addressOf = (req: FastifyRequest) =>
  String(req.headers['x-forwarded-for'] ?? req.ip).slice(0, 100);

/** Counts one more try, and says whether that is more than allowed in this many minutes. */
export async function tooMany(key: string, most: number, minutes: number) {
  const until = sql`now() + make_interval(mins => ${minutes})`;
  const over = sql`${attempt.until} < now()`;
  const [row] = await platform
    .insert(attempt)
    .values({ key, n: 1, until })
    .onConflictDoUpdate({
      target: attempt.key,
      set: {
        n: sql`case when ${over} then 1 else ${attempt.n} + 1 end`,
        until: sql`case when ${over} then ${until} else ${attempt.until} end`,
      },
    })
    .returning({ n: attempt.n });
  return !row || row.n > most;
}

/** It went well, so it does not count. */
export const takeBack = (keys: string[]) =>
  platform
    .update(attempt)
    .set({ n: sql`${attempt.n} - 1` })
    .where(inArray(attempt.key, keys));

export const forgetAttempts = () => platform.delete(attempt).where(lt(attempt.until, sql`now()`));
