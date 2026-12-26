// Runs against Postgres, in a database of its own that it creates anew.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

process.env.DB_NAME = 'test';
process.env.NODE_ENV = 'test';
const { ownerPool, closeDb, env, inCompany, platform } = await import('./db.ts');
const { migrate } = await import('./migrate.ts');
const { seed } = await import('./seed.ts');
const { server } = await import('./server.ts');
const { company, user } = await import('./schema.ts');

const PASSWORD = 'only-for-this-test';

before(async () => {
  const root = new pg.Client({
    host: env('DB_HOST'),
    user: 'owner',
    password: env('DB_PASSWORD'),
    database: 'postgres',
  });
  await root.connect();
  await root.query('drop database if exists test with (force)');
  await root.query('create database test');
  await root.end();
  await migrate();
  await seed(PASSWORD);
});
after(async () => {
  await server.close();
  await closeDb();
});

async function signIn(email: string, password = PASSWORD) {
  const answer = await server.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: { origin: env('APP_URL') },
    payload: { email, password },
  });
  const cookie = answer.cookies.map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ');
  const call = async (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => {
    const r = await server.inject({ method, url, headers: { cookie }, payload });
    return { status: r.statusCode, body: r.json() };
  };
  return { status: answer.statusCode, call };
}

test('each role signs in and reaches only its own lists', async () => {
  const may = {
    'super@demo.test': [200, 403],
    'company@quoz.test': [403, 200],
    'operations@quoz.test': [403, 403],
    'dispatcher@quoz.test': [403, 403],
    'warehouse@quoz.test': [403, 403],
    'driver@quoz.test': [403, 403],
    'customer@quoz.test': [403, 403],
  };
  for (const [email, [companies, people]] of Object.entries(may)) {
    const { call } = await signIn(email);
    assert.equal((await call('GET', '/api/me')).status, 200, email);
    assert.equal((await call('GET', '/api/companies')).status, companies, email);
    assert.equal((await call('GET', '/api/people')).status, people, email);
  }
});

test('nobody gets in without a valid account', async () => {
  assert.equal((await server.inject('/api/companies')).statusCode, 401);
  assert.equal((await server.inject('/api/people')).statusCode, 401);
  assert.equal((await signIn('super@demo.test', 'wrong-password')).status, 401);
  const signUp = await server.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    headers: { origin: env('APP_URL') },
    payload: { name: 'Stranger', email: 'stranger@demo.test', password: PASSWORD },
  });
  assert.equal(signUp.statusCode, 400);
});

test('one company cannot see or change the people of another', async () => {
  const quoz = await signIn('company@quoz.test');
  const creek = await signIn('company@creek.test');
  const theirs = (await creek.call('GET', '/api/people')).body as { id: string; email: string }[];
  const ours = (await quoz.call('GET', '/api/people')).body as { email: string }[];
  assert.equal(theirs.length, 2);
  assert.ok(ours.length === 6 && ours.every((p) => p.email.endsWith('@quoz.test')));
  const change = await quoz.call('PATCH', `/api/people/${theirs[0]?.id}`, { active: false });
  assert.deepEqual([change.status, change.body.problem], [404, 'not_found']);
});

test('the database itself keeps companies apart', async () => {
  const [a, b] = await platform.select().from(company);
  assert.ok(a && b);
  const seen = await inCompany(a.id, (tx) => tx.select().from(user));
  assert.ok(seen.length > 0 && seen.every((u) => u.companyId === a.id));
  const intruder = { name: 'X', email: 'x@x.test', role: 'driver' as const, companyId: b.id };
  await assert.rejects(inCompany(a.id, (tx) => tx.insert(user).values(intruder)));
  await assert.rejects(inCompany(a.id, (tx) => tx.select().from(company)));
});

test('a Company Admin adds a person, who can then sign in', async () => {
  const { call } = await signIn('company@quoz.test');
  const person = {
    name: 'Hana Odeh',
    email: 'Hana@quoz.test',
    role: 'dispatcher',
    password: PASSWORD,
  };
  const added = await call('POST', '/api/people', person);
  assert.equal(added.status, 201);
  assert.equal((await call('POST', '/api/people', person)).body.problem, 'email_taken');
  assert.equal((await call('POST', '/api/people', { ...person, role: 'super_admin' })).status, 400);

  const hana = await signIn('hana@quoz.test');
  assert.equal((await hana.call('GET', '/api/me')).body.role, 'dispatcher');
  await call('PATCH', `/api/people/${added.body.id}`, { active: false });
  assert.equal((await hana.call('GET', '/api/me')).body.problem, 'closed');
});

test('a Company Admin cannot lock themselves out', async () => {
  const { call } = await signIn('company@quoz.test');
  const me = (await call('GET', '/api/me')).body.id;
  assert.equal((await call('PATCH', `/api/people/${me}`, { active: false })).status, 409);
  assert.equal((await call('PATCH', `/api/people/${me}`, { role: 'driver' })).status, 409);
});

test('a company that is closed or no longer paid cannot work', async () => {
  const late = await signIn('company@mina.test');
  assert.equal((await late.call('GET', '/api/people')).body.problem, 'closed');

  const boss = await signIn('super@demo.test');
  const creek = await signIn('company@creek.test');
  const list = (await boss.call('GET', '/api/companies')).body as { id: string; name: string }[];
  const id = list.find((c) => c.name === 'Creek Couriers')?.id;
  assert.equal((await boss.call('PATCH', `/api/companies/${id}`, { active: false })).status, 200);
  assert.equal((await creek.call('GET', '/api/people')).status, 403);
});

test('a Super Admin adds a company with its first admin, or nothing at all', async () => {
  const boss = await signIn('super@demo.test');
  const fresh = {
    name: 'Olive Road Transport',
    adminName: 'Dina Nasser',
    adminEmail: 'dina@olive.test',
    password: PASSWORD,
  };
  assert.equal((await boss.call('POST', '/api/companies', fresh)).status, 201);
  assert.equal((await (await signIn('dina@olive.test')).call('GET', '/api/people')).status, 200);
  const again = await boss.call('POST', '/api/companies', { ...fresh, name: 'Copy' });
  assert.equal(again.status, 409);
  const { rows } = await ownerPool.query("select 1 from company where name = 'Copy'");
  assert.equal(rows.length, 0);
});
