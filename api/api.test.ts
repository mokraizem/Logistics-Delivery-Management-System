// Runs against Postgres, in a database of its own that it creates anew.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import type { BoardDay } from '../shared/orders.ts';

process.env.DB_NAME = 'test';
process.env.NODE_ENV = 'test';
process.env.DEMO_TIME = '10:40';
process.env.DEMO_PASSWORD = 'on';
const { ownerPool, closeDb, env, inCompany, platform } = await import('./db.ts');
const { migrate } = await import('./migrate.ts');
const { refreshDemo, seed, seedOrders } = await import('./seed.ts');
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
  await seedOrders(PASSWORD);
  await refreshDemo();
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
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) => {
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
  assert.ok(ours.length === 12 && ours.every((p) => p.email.endsWith('@quoz.test')));
  const change = await quoz.call('PATCH', `/api/people/${theirs[0]?.id}`, { active: false });
  assert.deepEqual([change.status, change.body.problem], [404, 'not_found']);
});

test('the database itself keeps companies apart', async () => {
  const [a, b] = await platform.select().from(company);
  assert.ok(a && b);
  const as = (companyId: string) => ({ id: 'nobody', role: 'dispatcher', companyId });
  const seen = await inCompany(as(a.id), (tx) => tx.select().from(user));
  assert.ok(seen.length > 0 && seen.every((u) => u.companyId === a.id));
  const intruder = { name: 'X', email: 'x@x.test', role: 'driver' as const, companyId: b.id };
  await assert.rejects(inCompany(as(a.id), (tx) => tx.insert(user).values(intruder)));
  await assert.rejects(inCompany(as(a.id), (tx) => tx.select().from(company)));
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

const fresh = {
  customer: 'Test Customer',
  customerId: null,
  phone: '+971 4 000 0000',
  town: 'Deira',
  address: '1 Test Street',
  goods: '2 boxes',
  kg: 30,
  minutes: 30,
  day: '2030-01-15',
  from: 540,
  to: 720,
};
type Listed = { id: number; stage: string; customer: string; driver: string | null };
const list = async (who: Awaited<ReturnType<typeof signIn>>, query = '') =>
  (await who.call('GET', `/api/orders${query}`)).body.orders as Listed[];

test('drivers and customers see their own orders, staff see all, other companies none', async () => {
  const all = await list(await signIn('warehouse@quoz.test'));
  assert.equal(all.length, 26);
  const carried = await list(await signIn('driver@quoz.test'));
  assert.ok(carried.length === 4 && carried.every((o) => o.driver === 'Nasreen Qureshi'));
  const followed = await list(await signIn('customer@quoz.test'));
  assert.deepEqual(
    followed.map((o) => o.customer),
    ['Mamzar Clinic'],
  );
  const other = await signIn('company@jebelali.test');
  assert.equal((await list(other)).length, 0);
  assert.equal((await other.call('GET', `/api/orders/${all[0]?.id}`)).status, 404);
  const driver = await signIn('driver@quoz.test');
  assert.equal((await driver.call('GET', `/api/orders/${followed[0]?.id}`)).status, 404);
  assert.equal((await driver.call('GET', '/api/team')).status, 403);
});

test('finds orders by number, name or Arabic place, and sorts them', async () => {
  const staff = await signIn('dispatcher@quoz.test');
  assert.deepEqual(
    (await list(staff, '?find=48221')).map((o) => o.customer),
    ['Mamzar Clinic'],
  );
  assert.ok((await list(staff, `?find=${encodeURIComponent('ديرة')}`)).length === 2);
  assert.equal((await list(staff, '?find=%25')).length, 0);
  assert.ok((await list(staff, '?stage=held')).every((o) => o.stage === 'held'));
  const names = (await list(staff, '?sort=customer&down=true')).map((o) => o.customer);
  assert.deepEqual(names, [...names].sort().reverse());
});

test('an order goes from request to delivery, each step by the right person', async () => {
  const customer = await signIn('customer@quoz.test');
  const staff = await signIn('dispatcher@quoz.test');
  const driver = await signIn('driver@quoz.test');
  const warehouse = await signIn('warehouse@quoz.test');
  // A customer cannot order in someone else's name.
  const made = await customer.call('POST', '/api/orders', fresh);
  assert.equal(made.status, 201);
  const url = `/api/orders/${made.body.id}`;
  assert.equal((await staff.call('GET', url)).body.customer, 'Mamzar Clinic');
  assert.equal((await staff.call('GET', url)).body.phone, '+97140000000');
  assert.equal((await warehouse.call('POST', '/api/orders', fresh)).status, 403);

  const go = async (who: typeof staff, from: string, to: string, more = {}) => {
    const r = await who.call('POST', `${url}/stage`, { from, to, ...more });
    return r.body.problem ?? r.status;
  };
  const { drivers, customers } = (await staff.call('GET', '/api/team')).body;
  const { id: nasreen, open } = drivers.find((d: { name: string }) => d.name === 'Nasreen Qureshi');
  assert.equal(await go(driver, 'waiting', 'moving'), 'not_found');
  assert.equal(await go(customer, 'waiting', 'assigned', { driverId: nasreen }), 'forbidden');
  assert.equal(await go(staff, 'waiting', 'assigned', { driverId: customers[0].id }), 'invalid');
  assert.equal(await go(staff, 'waiting', 'assigned', { driverId: nasreen }), 200);
  const team = (await staff.call('GET', '/api/team')).body;
  assert.equal(team.drivers.find((d: { id: string }) => d.id === nasreen).open, open + 1);
  assert.equal(await go(staff, 'waiting', 'cancelled'), 'changed');
  assert.equal((await customer.call('PUT', url, fresh)).status, 403);
  assert.equal(await go(driver, 'assigned', 'delivered'), 'forbidden');
  assert.equal(await go(driver, 'assigned', 'moving'), 200);
  assert.equal((await staff.call('PUT', url, fresh)).status, 403);
  assert.equal(await go(driver, 'moving', 'held'), 'invalid');
  assert.equal(await go(driver, 'moving', 'delivered'), 200);

  const { events } = (await customer.call('GET', url)).body;
  assert.deepEqual(
    events.map((e: { what: string }) => e.what),
    ['created', 'assigned', 'moving', 'delivered'],
  );
});

test('refuses orders that make no sense', async () => {
  const staff = await signIn('dispatcher@quoz.test');
  const wrong = [
    { phone: '0501234567' },
    { town: 'toString' },
    { kg: 0 },
    { from: 720, to: 540 },
    { day: 'tomorrow' },
    { customerId: 'nobody' },
  ];
  for (const part of wrong) {
    const { status } = await staff.call('POST', '/api/orders', { ...fresh, ...part });
    assert.equal(status, 400, JSON.stringify(part));
  }
});

test('the plan is judged and saved as one, by planners only', async () => {
  const staff = await signIn('dispatcher@quoz.test');
  const other = await signIn('company@jebelali.test');
  const board = async (who = staff) => (await who.call('GET', '/api/board')).body as BoardDay;
  assert.equal((await (await signIn('driver@quoz.test')).call('GET', '/api/board')).status, 403);
  assert.equal((await board(other)).orders.length, 0);

  const { day, now, drivers, orders } = await board();
  assert.deepEqual([now, drivers.length, orders.length], [640, 7, 26]);
  const ines = drivers.find((d) => d.name === 'Ines Duarte')?.id ?? '';
  const change = (id: number, to: object) => {
    const o = orders.find((x) => x.id === id);
    assert.ok(o);
    const was = { stage: o.stage, driver: o.driver, start: o.start, minutes: o.minutes };
    const { stage: _, ...same } = was;
    return { id, was, to: { ...same, hold: null, ...to } };
  };
  const plan = async (changes: object[], who = staff) => {
    const r = await who.call('POST', '/api/board/plan', { day, changes });
    return r.body.problem ?? r.status;
  };
  const good = change(48221, { driver: ines, start: 14 * 60 });
  // 48224 is too heavy for her van, so neither is saved.
  assert.equal(await plan([good, change(48224, { driver: ines, start: 960 })]), 'no_time');
  assert.equal(await plan([good], other), 'changed');
  assert.equal(await plan([change(48203, { start: 900 })]), 'changed'); // on the road
  assert.equal(await plan([change(48221, { driver: ines })]), 'invalid');
  assert.equal(await plan([good]), 200);
  assert.equal(await plan([good]), 'changed');
  const { body } = await staff.call('GET', '/api/orders/48221');
  assert.deepEqual([body.stage, body.driver, body.start], ['assigned', 'Ines Duarte', 840]);
  assert.equal(body.events.at(-1).note, 'Ines Duarte, 14:00');

  // Someone makes the order far heavier: it no longer fits the van, so it waits again.
  const { events: _e, id: _i, stage: _s, driver: _d, ...details } = body;
  await staff.call('PUT', '/api/orders/48221', { ...details, kg: 5000 });
  const after = (await staff.call('GET', '/api/orders/48221')).body;
  assert.deepEqual([after.stage, after.driver, after.start], ['waiting', null, null]);
});

test('a driver needs a vehicle before they get orders', async () => {
  const boss = await signIn('company@quoz.test');
  const person = {
    name: 'Musa Bello',
    email: 'musa@quoz.test',
    role: 'driver',
    password: PASSWORD,
  };
  const { id } = (await boss.call('POST', '/api/people', person)).body;
  const order = (await boss.call('POST', '/api/orders', fresh)).body.id;
  const give = async () =>
    (
      await boss.call('POST', `/api/orders/${order}/stage`, {
        from: 'waiting',
        to: 'assigned',
        driverId: id,
      })
    ).status;
  assert.equal(await give(), 409);
  const work = { vehicle: 'Van 21', capacity: 1200, shiftFrom: 480, shiftTo: 1020 };
  const url = `/api/people/${id}`;
  assert.equal((await boss.call('PATCH', url, { ...work, shiftTo: 60 })).status, 400);
  assert.equal((await boss.call('PATCH', url, work)).status, 200);
  assert.equal(await give(), 200);
  assert.equal((await boss.call('GET', `/api/orders/${order}`)).body.start, 540);
});
