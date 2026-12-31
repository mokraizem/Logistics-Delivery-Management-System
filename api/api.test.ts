// Runs against Postgres, in a database of its own that it creates anew.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { type Company, type Me, today } from '../shared/api.ts';
import type { Finances } from '../shared/finances.ts';
import type { Fleet, Vehicle } from '../shared/fleet.ts';
import { EXAMPLE, type Invoice } from '../shared/invoice.ts';
import type { Load } from '../shared/load.ts';
import type { BoardDay, MyDay, OrderList, Positions } from '../shared/orders.ts';
import type { Report } from '../shared/reports.ts';
import { road } from '../shared/roads.ts';
import type { Shipments } from '../shared/shipments.ts';
import type { PlanTerms, Subscription } from '../shared/subscription.ts';
import type { Tracking } from '../shared/tracking.ts';
import type { ParcelEvent, Spot, Stock } from '../shared/warehouse.ts';
import { orders } from '../web/board/demo.ts';
import { trip } from '../web/board/plan.ts';

process.env.DB_NAME = 'test';
process.env.NODE_ENV = 'test';
process.env.DEMO_TIME = '10:40';
process.env.DEMO_PASSWORD = 'on';
const { ownerPool, closeDb, env, inCompany, platform } = await import('./db.ts');
const { migrate } = await import('./migrate.ts');
const { refreshDemo, seed, seedHistory, seedOrders } = await import('./seed.ts');
const { server } = await import('./server.ts');
const { drive, simulate } = await import('./sim.ts');
const { company, invoice, user } = await import('./schema.ts');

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
  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) => {
    const headers = { cookie, origin: env('APP_URL') };
    const r = await server.inject({ method, url, headers, payload });
    return { status: r.statusCode, body: r.json() };
  };
  return { status: answer.statusCode, call, cookie };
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
  assert.equal(signUp.statusCode, 404);
});

test('a stranger gets nothing from any address of the API but the public ones', async () => {
  const PUBLIC = [
    ...['GET /api/health', 'GET /api/register/companies', 'GET /api/track/:code'],
    ...['POST /api/register/customer', 'POST /api/register/company'],
  ];
  const { readdir, readFile } = await import('node:fs/promises');
  const folder = new URL('./', import.meta.url);
  const files = (await readdir(folder)).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
  const code = await Promise.all(files.map((f) => readFile(new URL(f, folder), 'utf8')));
  const routes = [
    ...code.join('\n').matchAll(/server\.(get|post|put|patch|delete)\(\s*'(\/api[^']*)'/g),
  ].map(([, method = '', url = '']) => [method.toUpperCase(), url] as const);
  assert.ok(routes.length > 50, `found ${routes.length}`);
  for (const [method, url] of routes) {
    if (PUBLIC.includes(`${method} ${url}`)) continue;
    const answer = await server.inject({ method: method as 'GET', url: url.replace(/:\w+/g, '1') });
    const closed = url === '/api/backup' ? 404 : 401;
    assert.equal(answer.statusCode, closed, `${method} ${url}`);
  }
});

test('wrong passwords are slowed down for the account and the place they come from', async () => {
  const email = 'operations@quoz.test';
  const tryIt = async (password: string, from: string) => {
    const answer = await server.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: env('APP_URL'), 'x-forwarded-for': from },
      payload: { email, password },
    });
    return answer.statusCode;
  };
  // All at the same moment, and in between a right one, which does not count.
  assert.equal(await tryIt(PASSWORD, '203.0.113.1'), 200);
  const all = await Promise.all(Array.from({ length: 12 }, () => tryIt('wrong', '203.0.113.1')));
  assert.equal(all.filter((s) => s === 401).length, 8);
  assert.equal(all.filter((s) => s === 429).length, 4);
  assert.equal(await tryIt(PASSWORD, '203.0.113.1'), 429);
  assert.equal(await tryIt(PASSWORD, '203.0.113.2'), 200);
  await ownerPool.query("update attempt set until = now() - interval '1 second'");
  assert.equal(await tryIt(PASSWORD, '203.0.113.1'), 200);
});

test('bad input is refused, and no answer tells how the server works', async () => {
  const { call, cookie } = await signIn('company@quoz.test');
  const person = {
    name: 'Nul \0 Byte',
    email: 'nul@quoz.test',
    role: 'driver',
    password: PASSWORD,
  };
  const cost = { day: '0000-01-01', kind: 'fuel', amount: 5, note: null };
  const bad = [
    await call('POST', '/api/people', person),
    await call('POST', '/api/finances/costs', cost),
    await call('GET', '/api/positions?since=1e300'),
    await call('GET', '/api/board?day=yesterday'),
    await call('GET', "/api/orders/1'%20or%201=1"),
    await call('GET', '/api/orders/%zz'),
  ];
  for (const [i, answer] of bad.entries())
    assert.deepEqual([answer.status, answer.body], [400, { problem: 'invalid' }], String(i));
  const broken = await server.inject({
    method: 'POST',
    url: '/api/people',
    headers: { cookie, 'content-type': 'application/json' },
    payload: '{"name":',
  });
  assert.deepEqual([broken.statusCode, broken.json()], [400, { problem: 'invalid' }]);
  assert.deepEqual((await call('GET', '/api/nothing')).body, { problem: 'not_found' });
  const search = await call('GET', `/api/orders?find=${encodeURIComponent("' or 1=1 --")}`);
  assert.deepEqual([search.status, search.body.orders], [200, []]);
  const me = await server.inject({ url: '/api/me', headers: { cookie } });
  assert.equal(me.headers['cache-control'], 'no-store');
});

test('passwords are kept as hashes, and the login of the app cannot read them', async () => {
  const { rows } = await ownerPool.query('select password from account');
  // A salt of 16 bytes and a scrypt key of 64.
  assert.ok(rows.length && rows.every((r) => /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(r.password)));
  const [a, b] = await platform.select().from(company);
  assert.ok(a && b);
  const boss = { id: 'nobody', role: 'company_admin', companyId: a.id };
  for (const table of ['session', 'account', 'verification', 'attempt', 'migration', 'plan'])
    await assert.rejects(
      inCompany(boss, (tx) => tx.execute(`select * from ${table}`)),
      table,
    );
  const { rows: theirs } = await ownerPool.query('select id from "user" where company_id = $1', [
    b.id,
  ]);
  await assert.rejects(
    inCompany(boss, (tx) =>
      tx.execute(
        `insert into account (account_id, provider_id, user_id) values ('x', 'x', '${theirs[0].id}')`,
      ),
    ),
  );
  const { rows: open } = await ownerPool.query(`select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
  assert.deepEqual(open, []);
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
type Session = Awaited<ReturnType<typeof signIn>>;
const list = async (who: Session, query = '') =>
  (await who.call('GET', `/api/orders${query}`)).body.orders as Listed[];

test('drivers and customers see their own orders, staff see all, other companies none', async () => {
  const all = await list(await signIn('warehouse@quoz.test'));
  assert.equal(all.length, 28);
  const carried = await list(await signIn('driver@quoz.test'));
  assert.ok(carried.length === 6 && carried.every((o) => o.driver === 'Nasreen Qureshi'));
  const followed = await list(await signIn('customer@quoz.test'));
  assert.ok(followed.length === 4 && followed.every((o) => o.customer === 'Mamzar Clinic'));
  const other = await signIn('company@jebelali.test');
  assert.equal((await list(other)).length, 0);
  assert.equal((await other.call('GET', `/api/orders/${all[0]?.id}`)).status, 404);
  const driver = await signIn('driver@quoz.test');
  assert.equal((await driver.call('GET', '/api/orders/48221')).status, 404);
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
  // The stacks in the port count what matches the search, whatever stage is shown.
  const { body } = await staff.call('GET', '/api/orders?find=48221&stage=delivered');
  assert.deepEqual([body.orders, body.counts], [[], { waiting: 1 }]);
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
  // A driver proves a delivery; a signature without a name proves nothing.
  const signature = 'M10 20L30 40';
  assert.equal(await go(driver, 'moving', 'delivered'), 'no_proof');
  assert.equal(await go(driver, 'moving', 'delivered', { signature }), 'no_proof');
  const wrong = { note: 'Huda', signature: 'M0 0"/><script>' };
  assert.equal(await go(driver, 'moving', 'delivered', wrong), 'invalid');
  const png = { photo: 'data:image/png;base64,iVBORw0KGgo=' };
  assert.equal(await go(driver, 'moving', 'delivered', png), 'invalid');
  const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const proof = { note: 'Huda', signature, photo };
  assert.equal(await go(driver, 'moving', 'delivered', proof), 200);

  const { events } = (await customer.call('GET', url)).body;
  assert.deepEqual(
    events.map((e: { what: string }) => e.what),
    ['created', 'assigned', 'moving', 'delivered'],
  );
  const last = events.at(-1);
  assert.deepEqual([last.note, last.signature], ['Huda', signature]);
  assert.equal(events[0].photo, null);
  const { cookie } = customer;
  const seen = await server.inject({ url: last.photo, headers: { cookie } });
  assert.equal(seen.headers['content-type'], 'image/jpeg');
  assert.equal(`data:image/jpeg;base64,${seen.rawPayload.toString('base64')}`, photo);
  // Nobody outside the company, and not through another order.
  const other = await signIn('company@jebelali.test');
  assert.equal((await other.call('GET', last.photo)).status, 404);
  assert.equal((await staff.call('GET', last.photo.replace(/\d+/, '48201'))).status, 404);
  assert.equal((await server.inject(last.photo)).statusCode, 401);
});

test('a driver sees their own day and sends where they are', async () => {
  const driver = await signIn('driver@quoz.test');
  const staff = await signIn('dispatcher@quoz.test');
  const { stops, vehicle, now } = (await driver.call('GET', '/api/my-day')).body as MyDay;
  assert.deepEqual([vehicle, now], ['Van 12', 640]);
  assert.ok(stops.length >= 4 && stops.every((o) => o.driver === 'Nasreen Qureshi'));
  const starts = stops.map((o) => o.start ?? 1440);
  assert.deepEqual(
    starts,
    [...starts].sort((a, b) => a - b),
  );
  assert.equal((await staff.call('GET', '/api/my-day')).status, 403);

  const at = { lon: 55.2, lat: 25.1, kmh: 62 };
  const send = async (who: Session, body: object) =>
    (await who.call('POST', '/api/positions', body)).status;
  assert.equal(await send(staff, at), 403);
  assert.equal(await send(driver, { ...at, lat: 95 }), 400);
  assert.equal(await send(driver, at), 200);
  await drive(); // the simulator leaves her alone now
  const { points } = (await staff.call('GET', '/api/positions')).body as Positions;
  const hers = points.filter((p) => p.driver === stops[0]?.driverId);
  const { at: _, driver: __, ...place } = hers.at(-1) as Positions['points'][number];
  assert.deepEqual(place, at);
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
  const van = { name: 'Van 30', capacity: 1200, service: null };
  const { id: vanId } = (await boss.call('POST', '/api/vehicles', van)).body;
  const to = { driver: id, workshop: false };
  const move = { from: { driver: null, workshop: false }, to };
  assert.equal((await boss.call('POST', `/api/vehicles/${vanId}/move`, move)).status, 200);
  assert.equal(await give(), 200);
  assert.equal((await boss.call('GET', `/api/orders/${order}`)).body.start, 540);
});

test('planners follow the vehicles of their own company, nobody else does', async () => {
  await drive();
  const staff = await signIn('dispatcher@quoz.test');
  const { points, simulated } = (await staff.call('GET', '/api/positions')).body as Positions;
  assert.equal(simulated, true);
  assert.ok(points.length >= 7);
  assert.ok(points.every((p) => p.lat > 24.9 && p.lat < 25.4 && p.lon > 54.9 && p.lon < 55.6));
  const newest = points.at(-1)?.at;
  const later = await staff.call('GET', `/api/positions?since=${newest}`);
  assert.deepEqual(later.body.points, []);
  assert.equal((await staff.call('GET', '/api/positions?since=x')).status, 400);
  const other = await signIn('company@jebelali.test');
  assert.deepEqual((await other.call('GET', '/api/positions')).body.points, []);
  for (const who of ['driver', 'customer', 'warehouse'])
    assert.equal(
      (await (await signIn(`${who}@quoz.test`)).call('GET', '/api/positions')).status,
      403,
    );
});

test('a simulated driver sets off, arrives and waits at the door', () => {
  const [first] = orders.filter((o) => o.stage === 'moving' && o.driver);
  assert.ok(first?.driver);
  const at = (s: number) => simulate(orders, first.driver as string, s);
  assert.notDeepEqual(at(0), at(60));
  const way = trip(orders, first.driver);
  const line = road(way?.from ?? '', way?.order.town ?? '');
  const end = line.at(-1);
  assert.deepEqual(at((end?.s ?? 0) + 60), { lon: end?.lon, lat: end?.lat, kmh: 0 });
});

test('planners hand problems to each other, and nobody else sees or does it', async () => {
  const [boss, staff, warehouse, customer] = (await Promise.all(
    ['company', 'dispatcher', 'warehouse', 'customer'].map((who) => signIn(`${who}@quoz.test`)),
  )) as [Session, Session, Session, Session];
  const { planners } = (await boss.call('GET', '/api/board')).body;
  assert.deepEqual(
    planners.map((p: { name: string }) => p.name),
    ['Maryam Haddad', 'Omar Farouk', 'Priya Nair'],
  );
  const to = planners[1].id;
  const path = '/api/orders/48221/handler';
  const hand = async (who: Session, body: object) => (await who.call('POST', path, body)).status;
  assert.equal(await hand(warehouse, { from: null, to }), 403);
  assert.equal(await hand(customer, { from: null, to }), 403);
  const { drivers } = (await staff.call('GET', '/api/team')).body;
  assert.equal(await hand(staff, { from: null, to: drivers[0].id }), 400); // not a planner
  assert.equal(await hand(staff, { from: null, to }), 200);
  assert.equal(await hand(boss, { from: null, to: planners[0].id }), 409); // Priya was first
  const board = (await boss.call('GET', '/api/board')).body.orders;
  assert.equal(board.find((o: { id: number }) => o.id === 48221).handler, to);

  const handed = async (who: Session) =>
    (await who.call('GET', '/api/orders/48221')).body.events.filter(
      (e: { what: string }) => e.what === 'handed',
    );
  assert.deepEqual(
    (await handed(boss)).map((e: { note: string }) => e.note),
    ['Omar Farouk'],
  );
  assert.deepEqual(await handed(customer), []);
  assert.equal('handlerId' in (await customer.call('GET', '/api/orders/48221')).body, false);
  assert.equal(await hand(staff, { from: to, to: null }), 200);
});

test('vehicles, hours and days off change only where the orders of a driver allow it', async () => {
  const staff = await signIn('dispatcher@quoz.test');
  const other = await signIn('company@jebelali.test');
  const fleet = async (who = staff) => (await who.call('GET', '/api/fleet')).body as Fleet;
  const { drivers, vehicles, days } = await fleet();
  const driver = (name: string) => drivers.find((d) => d.name === name)?.id as string;
  const van = (name: string) => vehicles.find((v) => v.name === name) as Vehicle;
  const move = async (name: string, to: object, who = staff) => {
    const v = (await fleet()).vehicles.find((v) => v.name === name) as Vehicle;
    const from = { driver: v.driver, workshop: v.workshop };
    const r = await who.call('POST', `/api/vehicles/${v.id}/move`, { from, to });
    return r.body.problem ?? r.status;
  };
  const yard = { driver: null, workshop: false };
  const workshop = { driver: null, workshop: true };
  const whose = async (name: string) =>
    (await fleet()).vehicles.find((v) => v.name === name)?.driver;

  assert.equal((await (await signIn('warehouse@quoz.test')).call('GET', '/api/fleet')).status, 403);
  assert.deepEqual((await fleet(other)).vehicles, []);
  assert.equal(await move('Van 21', workshop, other), 'not_found');
  assert.equal(await move('Van 21', { driver: driver('Ines Duarte'), workshop: true }), 'invalid');

  // Nasreen is on the road, so her van stays.
  assert.equal(await move('Van 12', yard), 'busy');
  // A new driver without orders takes any vehicle, swaps it, and hands it back.
  const musa = driver('Musa Bello');
  assert.equal(await move('Van 30', yard), 'busy'); // the order of the test above
  const boss = await signIn('company@quoz.test');
  const person = { name: 'Aya Rizk', email: 'aya@quoz.test', role: 'driver', password: PASSWORD };
  const aya = (await boss.call('POST', '/api/people', person)).body.id;
  assert.equal(await move('Van 21', { driver: aya, workshop: false }), 200);
  assert.equal(await move('Van 30', { driver: aya, workshop: false }), 200); // they swap
  assert.deepEqual([await whose('Van 30'), await whose('Van 21')], [aya, musa]);
  const stale = { from: yard, to: workshop };
  const again = await staff.call('POST', `/api/vehicles/${van('Van 30').id}/move`, stale);
  assert.equal(again.body.problem, 'changed');
  const small = await staff.call('PATCH', `/api/vehicles/${van('Van 21').id}`, { capacity: 1 });
  assert.equal(small.body.problem, 'too_heavy');
  // Closing an account leaves the vehicle free.
  await boss.call('PATCH', `/api/people/${aya}`, { active: false });
  assert.equal(await whose('Van 30'), null);
  assert.equal(await move('Van 30', workshop), 200);

  const shift = async (id: string, from: number, to: number) => {
    const r = await staff.call('PATCH', `/api/drivers/${id}/shift`, { from, to });
    return r.body.problem ?? r.status;
  };
  assert.equal(await shift(driver('Nasreen Qureshi'), 420, 660), 'outside'); // a stop at 12:00
  assert.equal(await shift(driver('Nasreen Qureshi'), 660, 420), 'invalid');
  assert.equal(await shift(driver('Nasreen Qureshi'), 420, 900), 200);

  const ines = driver('Ines Duarte');
  const off = async (id: string, day: string, off = true) => {
    const r = await staff.call('POST', `/api/drivers/${id}/off`, { day, off });
    return r.body.problem ?? r.status;
  };
  assert.equal(await off(driver('Nasreen Qureshi'), days[0] as string), 'busy');
  const day = days[2] as string;
  assert.equal(await off(ines, day), 200);
  assert.equal(await off(ines, day), 200);
  const made = (await staff.call('POST', '/api/orders', { ...fresh, day })).body.id;
  const give = { from: 'waiting', to: 'assigned', driverId: ines };
  assert.equal((await staff.call('POST', `/api/orders/${made}/stage`, give)).status, 409);
  assert.equal(await off(ines, day, false), 200);
  assert.equal((await staff.call('POST', `/api/orders/${made}/stage`, give)).status, 200);
});

test('planners and the warehouse load the vehicles of their own company, and nobody else does', async () => {
  const [staff, warehouse, driver, other] = await Promise.all(
    [
      'dispatcher@quoz.test',
      'warehouse@quoz.test',
      'driver@quoz.test',
      'company@jebelali.test',
    ].map((email) => signIn(email)),
  );
  assert.ok(staff && warehouse && driver && other);
  const loads = async (who: Session) => (await who.call('GET', '/api/loads')).body as Load[];
  const full = (await loads(warehouse)).find((l) => l.stops.length > 0);
  assert.ok(full);
  assert.equal(full.spots, null);
  const spots = [{ order: full.stops[0]?.id, n: 0, x: 0, y: 0, z: 0, turned: true }];
  const url = `/api/loads/${full.driver}`;
  const day = today();
  assert.equal((await driver.call('GET', '/api/loads')).status, 403);
  assert.equal((await driver.call('PUT', url, { day, spots })).status, 403);
  assert.equal((await other.call('PUT', url, { day, spots })).status, 404);
  assert.ok((await loads(other)).every((l) => l.driver !== full.driver));
  assert.equal((await warehouse.call('PUT', url, { day, spots: [{ order: 1 }] })).status, 400);
  assert.equal((await warehouse.call('PUT', url, { day, spots })).status, 200);
  const seen = async () => (await loads(staff)).find((l) => l.driver === full.driver)?.spots;
  assert.deepEqual(await seen(), spots);
  assert.equal((await staff.call('PUT', url, { day, spots: null })).status, 200);
  assert.equal(await seen(), null);
});

test('a package is received, stored, picked, sent out, and moved between warehouses', async () => {
  const [boss, keeper, dispatcher, driver, other] = await Promise.all(
    [
      'operations@quoz.test',
      'warehouse@quoz.test',
      'dispatcher@quoz.test',
      'driver@quoz.test',
      'company@jebelali.test',
    ].map((email) => signIn(email)),
  );
  assert.ok(boss && keeper && dispatcher && driver && other);
  const stock = async (who = keeper) => (await who.call('GET', '/api/stock')).body as Stock;
  const one = async (id: number) => {
    const found = (await stock()).parcels.find((p) => p.id === id);
    assert.ok(found);
    return found;
  };

  // Only managers build, and only those who work there look inside.
  const plan = { name: 'Test hall', town: 'Deira', racks: 1 };
  assert.equal((await keeper.call('POST', '/api/warehouses', plan)).status, 403);
  const home = (await boss.call('POST', '/api/warehouses', plan)).body.id as string;
  const second = (await boss.call('POST', '/api/warehouses', { ...plan, name: 'Far hall' })).body
    .id;
  for (const who of [driver, dispatcher])
    assert.equal((await who.call('GET', '/api/stock')).status, 403);
  assert.ok((await stock(other)).warehouses.every((w) => w.id !== home));

  const goods = { name: 'Lamps', day: today(), at: 600 };
  const add = (more: object, who = keeper) =>
    who.call('POST', '/api/parcels', {
      ...goods,
      warehouse: home,
      count: 10,
      order: null,
      ...more,
    });
  assert.equal((await add({}, other)).status, 404);
  assert.equal((await add({ order: 1 })).status, 400);
  const lamps = (await add({})).body.id as number;
  const chairs = (await add({ name: 'Chairs' })).body.id as number;

  const spot = (step: Spot['step'], shelf: string | null = null, warehouse = home) => ({
    ...{ warehouse, step, shelf },
  });
  const move = async (id: number, to: object, from?: object, who = keeper) => {
    const { warehouse, step, shelf } = await one(id);
    const body = { from: from ?? { warehouse, step, shelf }, to };
    return (await who.call('POST', `/api/parcels/${id}/move`, body)).body.problem ?? 'done';
  };
  assert.equal(await move(lamps, spot('arrived'), undefined, other), 'not_found');
  assert.equal(await move(lamps, spot('arrived')), 'done');
  assert.equal(await move(lamps, spot('arrived'), spot('coming')), 'changed');
  assert.equal(await move(lamps, spot('shelf', 'B1')), 'invalid'); // there is one rack
  assert.equal(await move(lamps, spot('shelf', 'A12')), 'done');
  assert.equal(await move(chairs, spot('shelf', 'A12')), 'taken');
  assert.equal(await move(lamps, spot('sent')), 'forbidden');

  // Two people pick from the same shelf: the second one is told that there is less.
  const customer = 'Lamp Shop';
  const wanted = {
    ...{ customer, customerId: null, phone: '+971501234567', town: 'Deira', address: 'Shop 4' },
    ...{ goods: 'lamps', kg: 5, minutes: 15, day: today(), from: 700, to: 1200 },
  };
  const shop = (await dispatcher.call('POST', '/api/orders', wanted)).body.id as number;
  const pick = (count: number) =>
    keeper.call('POST', `/api/parcels/${lamps}/pick`, { order: shop, count });
  const picked = (await pick(4)).body.id as number;
  assert.equal((await pick(7)).status, 409);
  assert.equal((await one(lamps)).count, 6);
  assert.deepEqual([(await one(picked)).step, (await one(picked)).count], ['ready', 4]);
  assert.equal(await move(picked, spot('sent')), 'no_driver');

  // The driver sets off, and what was put aside for the order leaves the building.
  const known = await stock();
  const going = known.orders.find((o) => o.driver === 'Nasreen Qureshi' && o.stage === 'assigned');
  assert.ok(going);
  const theirs = (await add({ order: going.id })).body.id as number;
  assert.equal(await move(theirs, spot('ready')), 'done');
  const start = { from: 'assigned', to: 'moving' };
  assert.equal((await driver.call('POST', `/api/orders/${going.id}/stage`, start)).status, 200);
  assert.equal((await one(theirs)).step, 'sent');
  assert.equal(await move(theirs, spot('arrived')), 'done'); // nobody was home

  // To the other warehouse, back, and there again.
  assert.equal(await move(lamps, spot('shelf', 'A1', second)), 'forbidden');
  assert.equal(await move(lamps, spot('coming', null, second)), 'done');
  assert.equal((await one(lamps)).origin, home);
  assert.equal(await move(lamps, spot('shelf', 'A12')), 'done');
  assert.equal(await move(lamps, spot('coming', null, second)), 'done');
  assert.equal(await move(lamps, spot('shelf', 'A1', second)), 'done');

  // Counting to nothing frees the shelf.
  const count = (was: number, count: number) =>
    keeper.call('PATCH', `/api/parcels/${lamps}`, { ...goods, was, count });
  assert.equal((await count(10, 5)).status, 409);
  assert.equal((await count(6, 0)).status, 200);
  assert.equal((await one(lamps)).shelf, null);
  const { body } = await keeper.call('GET', `/api/parcels/${lamps}/events`);
  assert.deepEqual(
    (body as ParcelEvent[]).map((e) => e.what),
    [
      ...['added', 'arrived', 'shelf', 'picked', 'moved_on', 'called_back', 'moved_on', 'shelf'],
      'counted',
    ],
  );
  assert.equal((await other.call('GET', `/api/parcels/${lamps}/events`)).status, 404);

  // A rack goes only when it is empty.
  await boss.call('PATCH', `/api/warehouses/${home}`, { ...plan, racks: 2 });
  assert.equal(await move(chairs, spot('shelf', 'B3')), 'done');
  assert.equal((await boss.call('PATCH', `/api/warehouses/${home}`, plan)).status, 409);
});

test('a customer keeps addresses, hears what happens, and sees only the van that comes to them', async () => {
  const [clinic, staff, other] = await Promise.all(
    ['customer@quoz.test', 'dispatcher@quoz.test', 'company@jebelali.test'].map((email) =>
      signIn(email),
    ),
  );
  assert.ok(clinic && staff && other);
  const mine = async () => (await clinic.call('GET', '/api/shipments')).body as Shipments;
  assert.equal((await staff.call('GET', '/api/shipments')).status, 403);

  await drive();
  const { open, past, live, addresses, news } = await mine();
  const coming = open.find((o) => o.stage === 'moving');
  assert.ok(coming);
  assert.deepEqual(
    live.map((l) => l.order),
    [coming.id],
  );
  assert.ok((live[0]?.share ?? -1) >= 0 && (live[0]?.left ?? 0) > 0);
  assert.ok(past.length >= 2 && past.every((o) => o.customer === 'Mamzar Clinic'));
  assert.deepEqual(
    addresses.map((a) => a.name),
    ['Branch', 'Clinic'],
  );

  // News is read up to where the reader has seen it.
  assert.ok(news[1]?.fresh && news.every((n) => n.what !== 'planned' || n.note !== null));
  assert.equal(
    (await clinic.call('POST', '/api/shipments/seen', { upTo: news[1].id })).status,
    200,
  );
  await clinic.call('POST', '/api/shipments/seen', { upTo: 0 }); // an older page, still open
  const read = (await mine()).news;
  assert.ok(read.every((n) => n.fresh === n.id > (news[1]?.id ?? 0)));

  const store = { name: 'Store', phone: '+971 50 123 4567', town: 'Deira', address: 'Shop 4' };
  assert.equal((await staff.call('POST', '/api/addresses', store)).status, 403);
  assert.equal(
    (await clinic.call('POST', '/api/addresses', { ...store, town: 'Paris' })).status,
    400,
  );
  const { id } = (await clinic.call('POST', '/api/addresses', store)).body;
  // Another customer of the same company cannot touch it.
  const boss = await signIn('company@quoz.test');
  const email = 'shop@quoz.test';
  const shop = { name: 'Corner Shop', email, role: 'customer', password: PASSWORD };
  assert.equal((await boss.call('POST', '/api/people', shop)).status, 201);
  const neighbor = await signIn(email);
  const their = (await neighbor.call('GET', '/api/shipments')).body as Shipments;
  assert.deepEqual([their.open, their.live, their.addresses, their.news], [[], [], [], []]);
  assert.equal((await neighbor.call('PUT', `/api/addresses/${id}`, store)).status, 404);
  assert.equal((await neighbor.call('DELETE', `/api/addresses/${id}`)).status, 404);
  const moved = { ...store, address: 'Shop 5' };
  assert.equal((await clinic.call('PUT', `/api/addresses/${id}`, moved)).status, 200);
  assert.equal((await mine()).addresses.find((a) => a.id === id)?.address, 'Shop 5');
  assert.equal((await clinic.call('DELETE', `/api/addresses/${id}`)).status, 200);
});

test('anyone with the code can follow a delivery, and learns nothing else', async () => {
  const staff = await signIn('dispatcher@quoz.test');
  await drive();
  const { orders } = (await staff.call('GET', '/api/orders?stage=moving')).body as OrderList;
  const codes = orders.map((o) => o.code);
  assert.ok(codes.length > 1 && new Set(codes).size === codes.length);
  const track = async (code: string) => {
    const { statusCode, body } = await server.inject(`/api/track/${code}`);
    return { status: statusCode, body, seen: JSON.parse(body) as Tracking };
  };
  let live = 0;
  for (const o of orders) {
    const { status, body, seen } = await track(o.code.toLowerCase());
    assert.equal(status, 200);
    assert.deepEqual([seen.order, seen.town, seen.stage], [o.id, o.town, 'moving']);
    assert.equal(seen.events[0]?.what, 'created');
    for (const secret of [
      o.customer,
      o.phone,
      o.address,
      o.goods,
      o.driver ?? '',
      o.driverId ?? '',
    ])
      assert.ok(!body.includes(secret), secret);
    if (seen.live) live += Number(seen.live.order === o.id);
  }
  assert.ok(live > 0);
  assert.equal((await track(String(orders[0]?.id))).status, 404);
  assert.equal((await track('000000000000')).status, 404);
});

test('the Company Admin settles the depot, the traffic and the hours of new drivers', async () => {
  const boss = await signIn('company@quoz.test');
  const desk = await signIn('dispatcher@quoz.test');
  const set = (who: typeof boss, body: object) => who.call('PATCH', '/api/settings', body);
  assert.equal((await set(desk, { traffic: 150 })).status, 403);
  for (const wrong of [{ depot: 'Sharjah' }, { traffic: 90 }, { hours: { from: 600, to: 630 } }])
    assert.equal((await set(boss, wrong)).status, 400);

  const was = ((await boss.call('GET', '/api/me')).body as Me).settings;
  assert.ok(was);
  const now = { depot: 'Deira', traffic: 180, hours: { from: 420, to: 900 } };
  assert.equal((await set(boss, now)).status, 200);
  const { drivers } = (await desk.call('GET', '/api/board')).body as BoardDay;
  assert.ok(drivers.length > 1 && drivers.every((d) => d.depot === 'Deira' && d.traffic === 180));

  const email = `settings-${Date.now()}@quoz.test`;
  const password = 'first-password-1';
  const person = { name: 'New Driver', email, role: 'driver', password };
  await boss.call('POST', '/api/people', person);
  const fleet = (await desk.call('GET', '/api/fleet')).body as Fleet;
  const hired = fleet.drivers.find((d) => d.name === person.name);
  assert.deepEqual([hired?.from, hired?.to], [420, 900]);

  // This server sends no letters, and nothing else changes a password.
  const driver = await signIn(email, password);
  assert.equal((await driver.call('POST', '/api/password', {})).status, 409);
  assert.equal((await signIn(email, password)).status, 200);

  const { depot, traffic, ...hours } = was;
  await set(boss, { depot, traffic, hours });
});

test('a delivery has a price, and only the Company Admin handles the money', async () => {
  const boss = await signIn('company@quoz.test');
  const desk = await signIn('dispatcher@quoz.test');
  const driver = await signIn('driver@quoz.test');
  await ownerPool.query('update company set active = true'); // one was closed by a test above
  const other = await signIn('company@creek.test');
  const prices = { start: 30, kg: 20, more: 5 };
  assert.equal((await desk.call('PUT', '/api/prices', prices)).status, 403);
  assert.equal((await driver.call('GET', '/api/prices')).status, 403);
  assert.equal((await boss.call('PUT', '/api/prices', { ...prices, start: -1 })).status, 400);
  assert.equal((await boss.call('PUT', '/api/prices', prices)).status, 200);
  assert.deepEqual((await desk.call('GET', '/api/prices')).body, { ...prices, example: false });
  assert.equal((await other.call('GET', '/api/prices')).body.example, true);

  // The price is kept when prices change, and follows the weight.
  const made = await desk.call('POST', '/api/orders', { ...fresh, kg: 41 });
  const url = `/api/orders/${made.body.id}`;
  const bill = async (who = desk) => (await who.call('GET', url)).body.bill;
  assert.deepEqual(await bill(), { fee: 45, paid: false, invoice: null });
  await boss.call('PUT', '/api/prices', { ...prices, start: 100 });
  await desk.call('PUT', url, { ...fresh, kg: 41, goods: 'other goods' });
  assert.equal((await bill()).fee, 45);
  await desk.call('PUT', url, { ...fresh, kg: 10 });
  assert.equal((await bill()).fee, 100);

  const money = async () => (await boss.call('GET', '/api/finances')).body as Finances;
  const mark = (who: typeof boss, paid: boolean, orders = [made.body.id]) =>
    who.call('POST', '/api/finances/paid', { orders, paid });
  for (const who of [desk, driver])
    assert.equal((await who.call('GET', '/api/finances')).status, 403);
  assert.equal((await mark(boss, true)).status, 409); // not delivered yet
  await ownerPool.query(`update "order" set stage = 'delivered', driver_id = $2 where id = $1`, [
    made.body.id,
    ((await driver.call('GET', '/api/me')).body as Me).id,
  ]);
  assert.equal(await bill(driver), null);
  const fee = `/api/finances/fee/${made.body.id}`;
  assert.equal((await other.call('PUT', fee, { fee: 1 })).status, 409);
  assert.equal((await boss.call('PUT', fee, { fee: 80 })).status, 200);
  const owes = async () => (await money()).owed.find((o) => o.id === made.body.id)?.fee;
  assert.equal(await owes(), 80);
  assert.equal((await mark(desk, true)).status, 403);
  assert.equal((await mark(other, true)).status, 409);
  assert.equal((await mark(boss, true, [made.body.id, 1])).status, 409); // all or none
  assert.equal(await owes(), 80);
  assert.equal((await mark(boss, true)).status, 200);
  assert.equal(await owes(), undefined);
  assert.equal((await boss.call('PUT', fee, { fee: 1 })).status, 409);
  assert.equal((await mark(boss, false)).status, 200);
  assert.equal(await owes(), 80);

  const was = (await money()).months;
  assert.equal(was.length, 6);
  const spent = { day: today(), kind: 'fuel', amount: 350, note: null };
  assert.equal((await desk.call('POST', '/api/finances/costs', spent)).status, 403);
  const cost = await boss.call('POST', '/api/finances/costs', spent);
  assert.equal(cost.status, 201);
  const now = (await money()).months.at(-1);
  assert.deepEqual([now?.month, now?.costs], [today().slice(0, 7), (was.at(-1)?.costs ?? 0) + 350]);
  const gone = `/api/finances/costs/${cost.body.id}`;
  assert.equal((await other.call('DELETE', gone)).status, 404);
  assert.equal((await boss.call('DELETE', gone)).status, 200);
});

test('an invoice is numbered, adds VAT, and stays as it was written', async () => {
  const boss = await signIn('company@quoz.test');
  const desk = await signIn('dispatcher@quoz.test');
  const buyer = await signIn('customer@quoz.test');
  const driver = await signIn('driver@quoz.test');
  const other = await signIn('company@creek.test');
  const mine = ((await buyer.call('GET', '/api/me')).body as Me).id;
  const { rows } = await ownerPool.query(
    `insert into "order" (company_id, driver_id, customer_id, customer, phone, town, address, goods, kg, minutes,
      day, "from", "to", stage, fee)
    select company_id, $2, id, 'Invoice Test', '+97140000000', 'Deira', 'Unit 1', 'boxes', 10, 30,
      current_date, 540, 780, 'delivered', f from "user", unnest(array[27, 33, 50, null]) f where id = $1
    returning id`,
    [mine, ((await driver.call('GET', '/api/me')).body as Me).id],
  );
  const [a, b, c, unpriced] = rows.map((r) => r.id) as [number, number, number, number];
  const write = (who: typeof boss, orders: number[], more = {}) =>
    who.call('POST', '/api/invoices', { orders, address: null, trn: '', ...more });
  for (const who of [desk, buyer]) assert.equal((await write(who, [a])).status, 403);
  assert.equal((await write(other, [a])).status, 400); // no address of its own yet
  await other.call('PATCH', '/api/settings', { address: 'Creek Street 1', phone: null, trn: '' });
  assert.equal((await write(other, [a])).status, 409); // not theirs
  assert.equal((await write(boss, [a, unpriced])).status, 409);
  assert.equal((await write(boss, [a], { trn: '123' })).status, 400);

  // Two at the same moment still get two numbers.
  const [one, two] = await Promise.all([
    write(boss, [a, b], { address: 'Deira, Street 2', trn: '100 0000 0000 0001' }),
    write(boss, [c]),
  ]);
  assert.deepEqual([one.status, two.status], [201, 201]);
  const read = async (who: typeof boss, id: number) =>
    who.call('GET', `/api/invoices/${id}`) as Promise<{ status: number; body: Invoice }>;
  const first = (await read(boss, one.body.id)).body;
  const second = (await read(boss, two.body.id)).body;
  assert.equal(Math.abs(first.number - second.number), 1);
  assert.deepEqual(
    [first.rate, first.seller.trn, first.customerTrn, first.paid, first.lines.map((l) => l.fee)],
    [5, EXAMPLE.trn, '100000000000001', false, [27, 33]],
  );
  assert.equal((await write(boss, [a])).status, 409); // only once
  assert.equal((await boss.call('PUT', `/api/finances/fee/${a}`, { fee: 1 })).status, 409);

  assert.equal((await read(buyer, one.body.id)).body.number, first.number);
  for (const who of [desk, other]) assert.equal((await read(who, one.body.id)).status, 404);
  const bill = async (who: typeof boss) => (await who.call('GET', `/api/orders/${a}`)).body.bill;
  assert.equal((await bill(buyer)).invoice.number, first.number);
  assert.equal((await bill(desk)).invoice, null);

  await boss.call('PATCH', '/api/settings', { address: 'Somewhere else' });
  await boss.call('POST', '/api/finances/paid', { orders: [a, b], paid: true });
  const later = (await read(boss, one.body.id)).body;
  assert.deepEqual([later.seller, later.paid], [first.seller, true]);
  const { rows: ours } = await ownerPool.query('select company_id from "user" where id = $1', [
    mine,
  ]);
  const admin = { id: '', role: 'company_admin', companyId: ours[0].company_id };
  await assert.rejects(inCompany(admin, (tx) => tx.update(invoice).set({ rate: 0 })));
});

// The last one, because it fills the database with months of orders.
test('reports count the days that are over, for those who lead a company or the platform', async () => {
  await seedHistory();
  await seedHistory(); // a second start adds nothing
  const [boss, lead, desk, platform] = await Promise.all(
    ['company@quoz', 'operations@quoz', 'dispatcher@quoz', 'super@demo'].map((who) =>
      signIn(`${who}.test`),
    ),
  );
  assert.ok(boss && lead && desk && platform);
  const report = async (who: typeof boss, days: number) =>
    (await who.call('GET', `/api/reports?days=${days}`)).body as Report;
  assert.equal((await desk.call('GET', '/api/reports')).status, 403);
  assert.equal((await boss.call('GET', '/api/reports?days=4000')).status, 400);

  const month = await report(boss, 30);
  assert.deepEqual(await report(lead, 30), month);
  assert.ok(month.orders.length > 200 && month.orders.length < 500);
  assert.ok(month.orders.every((o) => o.day >= month.from && o.day <= month.to && o.day < today()));
  assert.deepEqual([...new Set(month.orders.map((o) => o.end))].sort(), [
    'late',
    'missed',
    'on_time',
  ]);
  assert.ok(month.orders.every((o) => o.end !== 'late' || (o.late > 0 && o.late < 80)));
  assert.ok(month.orders.every((o) => (o.hold !== null) === (o.end === 'missed')));

  const all = await report(platform, 30);
  const ours = all.orders.filter((o) => o.by === 'Al Quoz Haulage');
  assert.equal(ours.length, month.orders.length);
  assert.deepEqual(
    new Set(all.orders.map((o) => o.by)),
    new Set(['Al Quoz Haulage', 'Creek Couriers']),
  );
  assert.ok(all.orders.every((o) => o.id === null && o.hold === null));

  // The list begins with what still has to happen, not three months ago.
  const { orders } = (await boss.call('GET', '/api/orders')).body as OrderList;
  assert.ok(orders[0] && orders[0].day >= today());
});

test('a plan limits what a company adds, and a payment makes its subscription longer', async () => {
  const owner = await signIn('super@demo.test');
  const boss = await signIn('company@creek.test');
  const list = async () => (await owner.call('GET', '/api/companies')).body as Company[];
  const creek = async () => (await list()).find((c) => c.name === 'Creek Couriers');
  const company = `/api/companies/${(await creek())?.id}`;
  await owner.call('PATCH', company, { active: true }); // closed by a test above
  const plans = (await owner.call('GET', '/api/plans')).body as PlanTerms[];
  assert.ok(plans.length === 3 && plans.every((p) => p.example));
  for (const url of ['/api/plans', '/api/companies'])
    assert.equal((await boss.call('GET', url)).status, 403);
  const mine = async () => (await boss.call('GET', '/api/subscription')).body as Subscription;
  const { used, paidUntil, plan } = await mine();
  assert.deepEqual([plan.id, used.people], ['premium', 2]);

  const terms = { price: 2400, people: 3, vehicles: used.vehicles + 1, orders: used.orders + 1 };
  assert.equal((await boss.call('PATCH', '/api/plans/premium', terms)).status, 403);
  assert.equal((await owner.call('PATCH', '/api/plans/premium', { price: -1 })).status, 400);
  assert.equal((await owner.call('PATCH', '/api/plans/premium', terms)).status, 200);
  const add = (n: number, role: string) =>
    boss.call('POST', '/api/people', {
      ...{ name: `Person ${n}`, email: `limit-${n}@creek.test`, role, password: PASSWORD },
    });
  // Two at once, one place: only one gets it.
  const both = await Promise.all([add(1, 'driver'), add(2, 'driver')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  assert.ok(both.some((r) => r.body.problem === 'full'));
  // Customers take no place, until they become staff.
  const customer = await add(3, 'customer');
  assert.equal(customer.status, 201);
  const hire = { role: 'dispatcher' };
  const hired = await boss.call('PATCH', `/api/people/${customer.body.id}`, hire);
  assert.deepEqual([hired.status, hired.body.problem], [409, 'full']);
  const van = { name: 'Van 90', capacity: 900, service: null };
  assert.equal((await boss.call('POST', '/api/vehicles', van)).status, 201);
  assert.equal((await boss.call('POST', '/api/vehicles', van)).status, 409);
  assert.equal((await boss.call('POST', '/api/orders', fresh)).status, 201);
  assert.equal((await boss.call('POST', '/api/orders', fresh)).status, 409);

  const now = await creek();
  assert.deepEqual([now?.people, now?.used.people], [4, 3]);
  const url = `${company}/payments`;
  assert.equal((await boss.call('POST', url, { months: 1, amount: 0 })).status, 403);
  assert.equal((await owner.call('POST', url, { months: 0, amount: 100 })).status, 400);
  const paid = await owner.call('POST', url, { months: 12, amount: 28_800 });
  assert.equal(paid.status, 201);
  const later = await mine();
  assert.equal(later.payments[0]?.amount, 28_800);
  const days = (Date.parse(later.paidUntil) - Date.parse(paidUntil)) / 86_400_000;
  assert.ok(days === 365 || days === 366);
  assert.equal((await owner.call('DELETE', `${url}/${paid.body.id}`)).status, 200);
  assert.deepEqual([(await mine()).paidUntil, (await mine()).payments.length], [paidUntil, 0]);
  assert.equal((await owner.call('DELETE', `${url}/${paid.body.id}`)).status, 409);
});

test('a customer and a company register by themselves, and get no more than that', async () => {
  const send = async (url: string, payload?: object, from = '203.0.113.7') => {
    const headers = { 'x-forwarded-for': from };
    const method = payload ? 'POST' : 'GET';
    const r = await server.inject({ method, url: `/api/register/${url}`, headers, payload });
    return { status: r.statusCode, body: r.json() };
  };
  const { body: open } = await send('companies');
  const quoz = open.find((c: { name: string }) => c.name === 'Al Quoz Haulage');
  assert.deepEqual(Object.keys(quoz), ['id', 'name']);

  const lina = {
    ...{ name: 'Lina Haddad', email: 'Lina@Home.test', password: PASSWORD, company: quoz.id },
    role: 'company_admin',
  };
  assert.equal((await send('customer', lina)).status, 201);
  const customer = await signIn('lina@home.test');
  const me: Me = (await customer.call('GET', '/api/me')).body;
  assert.deepEqual([me.role, me.company], ['customer', 'Al Quoz Haulage']);
  assert.deepEqual((await customer.call('GET', '/api/orders')).body.orders, []);
  assert.equal((await send('customer', lina)).body.problem, 'email_taken');
  const nowhere = { ...lina, email: 'b@home.test', company: crypto.randomUUID() };
  assert.equal((await send('customer', nowhere)).status, 404);
  assert.equal((await send('customer', { ...lina, password: 'short' })).status, 400);

  const pearl = {
    ...{ name: 'Pearl Couriers', licence: 'DXB-1029384', trn: '100 1234 5678 9003' },
    ...{ phone: '+971 4 111 2233', depot: 'Al Qusais', address: '14 Damascus Street' },
    ...{ hours: { from: 420, to: 960 }, adminName: 'Omar Pearl', email: 'omar@pearl.test' },
    password: PASSWORD,
  };
  for (const wrong of [{ licence: '' }, { trn: '123' }, { phone: '12' }, { depot: 'Paris' }])
    assert.equal((await send('company', { ...pearl, ...wrong })).status, 400);
  assert.equal((await send('company', { ...pearl, email: 'lina@home.test' })).status, 409);
  assert.equal((await send('company', { ...pearl, plan: 'premium' })).status, 201);
  const admin = await signIn('omar@pearl.test');
  const boss: Me = (await admin.call('GET', '/api/me')).body;
  assert.equal(boss.role, 'company_admin');
  assert.equal(boss.settings?.depot, 'Al Qusais');
  assert.equal((await admin.call('GET', '/api/people')).body.length, 1);
  const owner = await signIn('super@demo.test');
  const all: Company[] = (await owner.call('GET', '/api/companies')).body;
  const made = all.filter((c) => c.name === 'Pearl Couriers');
  assert.equal(made.length, 1);
  assert.deepEqual([made[0]?.plan, made[0]?.trn], ['trial', '100123456789003']);

  // Another address still gets through when one has tried too often.
  let last = 0;
  for (let i = 0; i < 20; i++) last = (await send('customer', {})).status;
  assert.equal(last, 429);
  assert.equal((await send('customer', {}, '203.0.113.8')).status, 400);
});

test('the example companies come once, with orders, and nobody can sign in to them', async () => {
  const { addExampleCompanies } = await import('./example-companies.ts');
  await addExampleCompanies();
  await addExampleCompanies();
  const { rows } = await ownerPool.query(`
    select c.name, count(o.id)::int as orders from company c
    join "user" u on u.company_id = c.id and u.email like 'staff1@%.example'
    left join "order" o on o.company_id = c.id group by c.name`);
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r) => r.orders > 100));
  const { rows: doors } = await ownerPool.query(`
    select from account a join "user" u on u.id = a.user_id where u.email like '%.example'`);
  assert.equal(doors.length, 0);
});
