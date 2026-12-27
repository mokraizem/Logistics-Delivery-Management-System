// Runs against Postgres in a database of its own, and against a small mail server that keeps what it gets.
import assert from 'node:assert/strict';
import { type AddressInfo, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import pg from 'pg';

const letters: { to: string; text: string }[] = [];
const box = createServer((line) => {
  let to = '';
  let text: string | null = null;
  line.write('220 hello\r\n');
  line.on('data', (data) => {
    if (text !== null) {
      text += data;
      if (!text.endsWith('\r\n.\r\n')) return;
      // Undo the line breaks that mail puts into long lines.
      letters.push({ to, text: text.replaceAll('=\r\n', '').replaceAll('=3D', '=') });
      text = null;
      return line.write('250 kept\r\n');
    }
    const said = String(data);
    to = /RCPT TO:<(.*?)>/i.exec(said)?.[1] ?? to;
    if (/^EHLO/i.test(said)) line.write('250-hello\r\n250 AUTH PLAIN\r\n');
    else if (/^AUTH/i.test(said)) line.write('235 yes\r\n');
    else if (/^DATA/i.test(said)) {
      text = '';
      line.write('354 go on\r\n');
    } else if (/^QUIT/i.test(said)) line.end('221 bye\r\n');
    else line.write('250 yes\r\n');
  });
});
await new Promise<void>((ready) => box.listen(0, '127.0.0.1', ready));

process.env.DB_NAME = 'test_mail';
process.env.NODE_ENV = 'test';
process.env.MAIL_SERVER = `smtp://127.0.0.1:${(box.address() as AddressInfo).port}`;
process.env.MAIL_USER = 'dawnhaul@example.com';
process.env.MAIL_PASSWORD = 'not-a-real-one';
const { ownerPool, closeDb, env, platform } = await import('./db.ts');
const { addUser } = await import('./auth.ts');
const { migrate } = await import('./migrate.ts');
const { server } = await import('./server.ts');
const { company } = await import('./schema.ts');

before(async () => {
  const root = new pg.Client({
    host: env('DB_HOST'),
    user: 'owner',
    password: env('DB_PASSWORD'),
    database: 'postgres',
  });
  await root.connect();
  await root.query('drop database if exists test_mail with (force)');
  await root.query('create database test_mail');
  await root.end();
  await migrate();
});
after(async () => {
  await server.close();
  await closeDb();
  box.close();
});

const post = async (path: string, payload: object, cookie = '') => {
  const headers = { origin: env('APP_URL'), cookie };
  const r = await server.inject({ method: 'POST', url: `/api/${path}`, headers, payload });
  const cookies = [r.headers['set-cookie'] ?? []].flat().map((c) => c.split(';')[0]);
  return { status: r.statusCode, cookie: cookies.join('; ') };
};
const signIn = (email: string, password: string) => post('auth/sign-in/email', { email, password });
const me = async (cookie: string) => {
  const r = await server.inject({ url: '/api/me', headers: { cookie } });
  return r.json().problem ?? r.json().role;
};
const linkIn = (text = '') => /https?:\/\/\S+/.exec(text)?.[0] ?? '';

test('someone who registers confirms the address, and can choose a new password by email', async () => {
  const [made] = await platform
    .insert(company)
    .values({ name: 'Quoz', paidUntil: '2999-01-01' })
    .returning();
  const lina = { name: 'Lina', email: 'lina@home.test', password: 'the-first-password' };
  assert.equal((await post('register/customer', { ...lina, company: made?.id })).status, 201);
  assert.equal(letters.length, 1);
  assert.equal(letters[0]?.to, lina.email);

  const { cookie } = await signIn(lina.email, lina.password);
  assert.equal(await me(cookie), 'unconfirmed');
  assert.equal((await post('register/again', {}, cookie)).status, 200);
  assert.equal(letters.length, 2);
  const url = new URL(linkIn(letters[1]?.text));
  await server.inject({ url: url.pathname + url.search });
  assert.equal(await me(cookie), 'customer');

  assert.equal((await post('auth/request-password-reset', { email: lina.email })).status, 200);
  const reset = new URL(linkIn(letters[2]?.text));
  assert.equal(reset.pathname, '/reset');
  const token = reset.searchParams.get('token');
  const next = { token, newPassword: 'the-second-password' };
  assert.equal((await post('auth/reset-password', next)).status, 200);
  assert.equal((await post('auth/reset-password', next)).status, 400);
  assert.equal(await me(cookie), 'signed_out');
  assert.equal((await signIn(lina.email, lina.password)).status, 401);
  assert.equal((await signIn(lina.email, next.newPassword)).status, 200);
});

test('nobody gets a link for an address that was never confirmed', async () => {
  const { rows } = await ownerPool.query('select id from company');
  const person = { name: 'Omar', email: 'omar@company.com', role: 'driver' as const };
  await platform.transaction((tx) =>
    addUser(tx, { ...person, companyId: rows[0].id }, 'typed-by-an-admin'),
  );
  const before = letters.length;
  assert.equal((await post('auth/request-password-reset', { email: person.email })).status, 200);
  assert.equal((await post('auth/request-password-reset', { email: 'no@one.test' })).status, 200);
  assert.equal(letters.length, before);
  // Nor do they have to confirm anything themselves.
  assert.equal(await me((await signIn(person.email, 'typed-by-an-admin')).cookie), 'driver');
});
