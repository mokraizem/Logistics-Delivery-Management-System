// Demo companies and one account for each role. Runs only when DEMO_PASSWORD is set.
import { and, eq, isNull, like, lt, sql } from 'drizzle-orm';
import { COMPANY_ROLES, today } from '../shared/api.ts';
import { EXAMPLE } from '../shared/invoice.ts';
import { orders as board, drivers } from '../web/board/demo.ts';
import { addUser } from './auth.ts';
import { platform } from './db.ts';
import {
  address,
  company,
  cost,
  order,
  orderEvent,
  parcel,
  parcelEvent,
  user,
  vehicle,
  warehouse,
} from './schema.ts';

const NAMES = {
  company_admin: 'Maryam Haddad',
  operations_manager: 'Omar Farouk',
  dispatcher: 'Priya Nair',
  warehouse_manager: 'Stefan Kowal',
  driver: 'Nasreen Qureshi',
  customer: 'Mamzar Clinic',
};

export async function seed(password: string) {
  if (await platform.$count(user)) return;
  await platform.transaction(async (tx) => {
    const add = (
      name: string,
      email: string,
      role: keyof typeof NAMES | 'super_admin',
      companyId: string | null,
    ) => addUser(tx, { name, email, role, companyId }, password);
    const day = (n: number) => sql`current_date + ${n}::int`;
    const made = await tx
      .insert(company)
      .values([
        { name: 'Al Quoz Haulage', plan: 'standard', paidUntil: day(210), ...EXAMPLE },
        { name: 'Creek Couriers', plan: 'premium', paidUntil: day(96) },
        { name: 'Jebel Ali Pallets', plan: 'trial', paidUntil: day(12) },
        { name: 'Al Mina Freight', plan: 'standard', paidUntil: day(-9) },
      ])
      .returning();
    const [quoz, creek, jebelAli, mina] = made.map((c) => c.id) as [string, string, string, string];
    await add('Samir Aziz', 'super@demo.test', 'super_admin', null);
    for (const role of COMPANY_ROLES)
      await add(NAMES[role], `${role.split('_')[0]}@quoz.test`, role, quoz);
    await add('Lina Khoury', 'company@creek.test', 'company_admin', creek);
    await add('Tariq Saleh', 'driver@creek.test', 'driver', creek);
    await add('Ruth Mensah', 'company@jebelali.test', 'company_admin', jebelAli);
    await add('Faisal Karim', 'company@mina.test', 'company_admin', mina);
  });
  console.log('Demo companies and accounts added');
}

/** The orders of the demo board, saved for the demo company. Separate, so older demo databases get them too. */
export async function seedOrders(password: string) {
  const [admin] = await platform.select().from(user).where(eq(user.email, 'company@quoz.test'));
  const companyId = admin?.companyId;
  if (!companyId || (await platform.$count(order))) return;
  await platform.transaction(async (tx) => {
    const ids = new Map<string, string>();
    for (const { id, name } of drivers) {
      const [known] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.companyId, companyId), eq(user.name, name)));
      const email = `${name.split(' ')[0]?.toLowerCase()}@quoz.test`;
      ids.set(
        id,
        known?.id ?? (await addUser(tx, { name, email, role: 'driver', companyId }, password)),
      );
    }
    const [clinic] = await tx.select().from(user).where(eq(user.email, 'customer@quoz.test'));
    const names = new Map(drivers.map((d) => [d.id, d.name]));
    for (const o of [...board].sort((a, b) => a.id - b.id)) {
      const [made] = await tx
        .insert(order)
        .values({
          companyId,
          customer: o.customer,
          customerId: o.customer === clinic?.name ? clinic.id : null,
          // Too short to be anyone's number.
          phone: `+9714000${String(o.id).slice(-3)}00`,
          town: o.town,
          address: `Unit ${o.id % 90}, Street ${(o.id * 7) % 40}`,
          goods: o.goods,
          kg: o.kg,
          minutes: o.minutes,
          day: today(),
          from: o.from,
          to: o.to,
          stage: o.stage,
          driverId: o.driver && ids.get(o.driver),
          hold: o.hold,
        })
        .returning();
      const steps = {
        waiting: [],
        cancelled: [],
        held: ['held'],
        assigned: ['assigned'],
        moving: ['assigned', 'moving'],
        delivered: ['assigned', 'moving', 'delivered'],
      } as const;
      const driver = names.get(o.driver ?? '');
      await tx.insert(orderEvent).values(
        (['created', ...steps[o.stage]] as const).map((what) => ({
          orderId: (made as { id: number }).id,
          who: what === 'moving' || what === 'delivered' ? (driver ?? '') : 'Priya Nair',
          what,
          note: what === 'assigned' ? driver : what === 'held' ? o.hold : undefined,
        })),
      );
    }
  });
  console.log('Demo orders added');
}

/** Gives the demo company its vehicles and times, also in older databases, and brings its day up to today. */
export async function refreshDemo() {
  const [admin] = await platform.select().from(user).where(eq(user.email, 'company@quoz.test'));
  if (!admin?.companyId) return;
  const ours = eq(order.companyId, admin.companyId);
  const companyId = admin.companyId;
  const fleet = await platform.select().from(vehicle).where(eq(vehicle.companyId, companyId));
  // Service days exist since the fleet page does, so without any this database has not seen it yet.
  const first = fleet.every((v) => v.service === null);
  const inDays = (n: number) => sql<string>`current_date + ${n}::int`;
  for (const [i, { name, vehicle: plate, capacity, from, to }] of drivers.entries()) {
    const [known] = await platform
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.companyId, companyId), eq(user.name, name)));
    if (!first || !known) continue;
    const service = inDays(4 + ((i * 37) % 90));
    if (fleet.some((v) => v.driverId === known.id))
      await platform.update(vehicle).set({ service }).where(eq(vehicle.driverId, known.id));
    else {
      await platform
        .insert(vehicle)
        .values({ companyId, name: plate, capacity, driverId: known.id, service });
      await platform
        .update(user)
        .set({ shiftFrom: from, shiftTo: to })
        .where(eq(user.id, known.id));
    }
    for (const o of board)
      if (o.driver === drivers.find((d) => d.name === name)?.id)
        await platform
          .update(order)
          .set({ start: o.start })
          .where(and(ours, eq(order.id, o.id), eq(order.driverId, known.id), isNull(order.start)));
  }
  if (first)
    await platform.insert(vehicle).values([
      { companyId, name: 'Van 21', capacity: 1200, service: inDays(61) },
      { companyId, name: 'Truck 5', capacity: 5500, workshop: true, service: inDays(0) },
    ]);
  for (const o of board)
    await platform
      .update(order)
      .set({ day: today() })
      .where(and(ours, eq(order.id, o.id), eq(order.customer, o.customer), lt(order.day, today())));
  await platform
    .update(parcel)
    .set({ day: today() })
    .where(
      and(eq(parcel.companyId, companyId), eq(parcel.step, 'coming'), lt(parcel.day, today())),
    );
  await seedWarehouses(companyId);
  await seedClinic(companyId);
}

const STOCK: [name: string, count: number, shelf: string][] = [
  ['Stretch film, rolls', 144, 'A1'],
  ['Floor tile, grey 60x60', 86, 'A2'],
  ['Bottled water, cases', 60, 'A3'],
  ['Office paper, boxes', 48, 'A5'],
  ['Plastic crates', 120, 'A6'],
  ['Cable drums', 6, 'B1'],
  ['Date syrup, cartons', 72, 'B2'],
  ['Paint, 20 l buckets', 32, 'B4'],
  ['LED panels', 54, 'B7'],
  ['Hotel towels, bales', 18, 'B10'],
  ['Coffee beans, sacks', 24, 'C1'],
  ['Copier toner', 90, 'C6'],
  ['Air filters', 40, 'C7'],
  ['Prayer mats, bundles', 28, 'C11'],
  ['Safety shoes, pairs', 66, 'D2'],
  ['Garden hoses', 35, 'D5'],
];

/** Two warehouses with stock, and the goods of the demo orders on their way through the first. */
export async function seedWarehouses(companyId: string, keeper = 'Stefan Kowal') {
  if (await platform.$count(warehouse, eq(warehouse.companyId, companyId))) return;
  await platform.transaction(async (tx) => {
    const made = await tx
      .insert(warehouse)
      .values([
        { companyId, name: 'Al Quoz depot', town: 'Al Quoz', racks: 4 },
        { companyId, name: 'Jebel Ali store', town: 'Jebel Ali', racks: 2 },
      ])
      .returning({ id: warehouse.id });
    const [quoz, jebelAli] = made.map((w) => w.id) as [string, string];
    const usual = { companyId, warehouse: quoz, day: today(), at: 420 };
    const all: (typeof parcel.$inferInsert)[] = STOCK.map(([name, count, shelf]) => ({
      ...{ ...usual, name, count, shelf },
      step: 'shelf',
    }));
    for (const [i, [name, count]] of STOCK.slice(3, 10).entries())
      all.push({
        ...{ ...usual, name, count, warehouse: jebelAli },
        ...{ step: 'shelf', shelf: `${'AB'[i % 2]}${1 + i * 2 - (i % 2)}` },
      });
    all.push(
      { ...usual, name: 'Bottled water, cases', count: 96, at: 700 },
      { ...usual, name: 'Air filters', count: 60, at: 610 },
      { ...usual, name: 'Solar inverters', count: 12, step: 'arrived', at: 575 },
      {
        ...{ ...usual, name: 'Floor tile, grey 60x60', count: 40, at: 675 },
        origin: jebelAli,
      },
    );
    const orders = await tx
      .select()
      .from(order)
      .where(and(eq(order.companyId, companyId), eq(order.day, today())))
      .orderBy(order.id);
    let assigned = 0;
    let shelf = 0;
    for (const o of orders) {
      if (o.stage === 'cancelled') continue;
      let step: (typeof parcel.$inferInsert)['step'] = 'sent';
      // Of those that still leave today, one has no goods here yet.
      if (o.stage === 'assigned')
        step = (['ready', 'ready', 'shelf', undefined, 'shelf', 'arrived', 'coming'] as const)[
          assigned++ % 7
        ];
      else if (o.stage === 'waiting' || o.stage === 'held') step = 'shelf';
      if (!step) continue;
      const free = ['C3', 'C4', 'D1', 'D3', 'B3', 'A7', 'D7', 'C9', 'B6', 'D10', 'A10', 'B12'];
      const place = step === 'shelf' ? free[shelf++] : null;
      if (step === 'shelf' && !place) continue;
      all.push({
        ...{ ...usual, order: o.id, name: o.goods, step, shelf: place },
        count: Number(/^\d+/.exec(o.goods)?.[0] ?? 1),
        at: step === 'coming' ? 655 : 440,
      });
    }
    const parcels = await tx.insert(parcel).values(all).returning();
    await tx
      .insert(parcelEvent)
      .values(parcels.map((p) => ({ parcelId: p.id, who: keeper, what: 'added' as const })));
  });
}

/** The demo customer: two addresses, a delivery that is coming, and two of earlier weeks. */
async function seedClinic(companyId: string) {
  const [clinic] = await platform.select().from(user).where(eq(user.email, 'customer@quoz.test'));
  if (!clinic || (await platform.$count(address, eq(address.userId, clinic.id)))) return;
  await platform.transaction(async (tx) => {
    const usual = { companyId, phone: '+97140000000' };
    const main = { town: 'Al Mamzar', address: 'Unit 71, Street 7' };
    const branch = { town: 'Investment Park', address: 'Unit 38, Street 16' };
    await tx.insert(address).values([
      { ...usual, ...main, userId: clinic.id, name: 'Clinic' },
      { ...usual, ...branch, userId: clinic.id, name: 'Branch' },
    ]);
    // Older demo databases have this delivery under another name.
    await tx
      .update(order)
      .set({ customer: clinic.name, customerId: clinic.id })
      .where(and(eq(order.companyId, companyId), eq(order.customer, 'Park Audio')));
    // The demo deliveries go to the addresses of the address book.
    for (const to of [main, branch])
      await tx
        .update(order)
        .set({ address: to.address })
        .where(
          and(
            ...[eq(order.customerId, clinic.id), eq(order.town, to.town)],
            like(order.address, 'Unit %'),
          ),
        );
    const [driver] = await tx.select().from(user).where(eq(user.email, 'driver@quoz.test'));
    for (const [days, to, goods, kg] of [
      [19, branch, '3 cartons masks', 41],
      [6, main, '2 crates saline', 46],
    ] as const) {
      const day = sql<string>`current_date - ${days}::int`;
      const [made] = await tx
        .insert(order)
        .values({
          ...{ ...usual, ...to, goods, kg, day, customer: clinic.name, customerId: clinic.id },
          ...{ minutes: 30, from: 540, to: 780, start: 600, stage: 'delivered' },
          driverId: driver?.id,
        })
        .returning({ id: order.id });
      const { id } = made as { id: number };
      const at = (minute: number) =>
        sql<Date>`current_date - ${days}::int + make_interval(mins => ${minute})`;
      await tx.insert(orderEvent).values([
        { orderId: id, who: clinic.name, what: 'created', at: at(-900) },
        { orderId: id, who: 'Priya Nair', what: 'assigned', at: at(-420), note: driver?.name },
        { orderId: id, who: driver?.name ?? '', what: 'moving', at: at(570) },
        { orderId: id, who: driver?.name ?? '', what: 'delivered', at: at(604), note: 'Huda' },
      ]);
    }
  });
}

const REFUSALS = ['nobody_home', 'nobody_home', 'wrong_address', 'no_access', 'refused', 'damaged'];

/** Three months of finished deliveries for two demo companies, so the reports have something to say. */
export async function seedHistory() {
  for (const [email, least] of [
    ['company@quoz.test', 9],
    ['company@creek.test', 3],
  ] as const) {
    const [admin] = await platform.select().from(user).where(eq(user.email, email));
    if (admin?.companyId) await addHistory(admin.companyId, admin.name, least);
  }
}

/**
 * What the demo deliveries cost, which of them are paid, and what the companies spent. Only orders
 * without a price get one, and it follows from the order itself, so every copy of the demo is alike.
 */
export async function seedMoney() {
  await platform.transaction(async (tx) => {
    // Two servers can start at the same moment.
    await tx.execute(sql`select pg_advisory_xact_lock(4822)`);
    const { rowCount } = await tx.execute(sql`
      update "order" o set
        fee = c.fee_start + greatest(0, ceil((o.kg - c.fee_kg) / 10.0))::int * c.fee_more,
        paid_at = case when o.stage = 'delivered' and
          (o.day < current_date - 28 and o.id % 41 > 0 or o.day < current_date - 6 and o.id % 5 > 1)
          then o.day + interval '6 days 10 hours' end
      from company c where c.id = o.company_id and o.fee is null`);
    if (!rowCount || (await tx.$count(cost))) return;
    // A share of what a month brought in, on the day it is usually paid.
    await tx.execute(sql`
      insert into cost (company_id, day, kind, amount, note)
      select o.company_id, date_trunc('month', o.day)::date + k.day, k.kind,
        greatest(20, round(sum(o.fee) * k.part / 10)::int * 10), k.note
      from "order" o, (values
        ('salaries', 0.46, 26, null), ('fuel', 0.05, 7, null), ('fuel', 0.06, 20, null),
        ('rent', 0.13, 0, 'Depot'), ('tolls', 0.02, 24, 'Salik'), ('repairs', 0.04, 12, 'Tyres and brakes')
      ) as k (kind, part, day, note)
      where o.stage = 'delivered' and date_trunc('month', o.day)::date + k.day <= current_date
      group by o.company_id, date_trunc('month', o.day), k.kind, k.part, k.day, k.note`);
  });
}

type Receiver = {
  customer: string;
  customerId: string;
  town: string;
  address: string;
  goods: string;
  kg?: number;
};

/** Unless the company has old orders already. `least` is how many there are on a quiet day. */
export async function addHistory(
  companyId: string,
  office: string,
  least: number,
  receivers?: Receiver[],
) {
  // The same months in every demo: a small generator with a fixed start.
  let state = 7;
  const random = () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)] as T;
  const old = sql`${order.day} < current_date - 21`;
  if (await platform.$count(order, and(eq(order.companyId, companyId), old))) return;
  const team = await platform
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(and(eq(user.companyId, companyId), eq(user.role, 'driver')))
    .orderBy(user.name);
  const orders: (typeof order.$inferInsert)[] = [];
  const events: ((id: number) => (typeof orderEvent.$inferInsert)[])[] = [];
  for (let ago = 90; ago > 0; ago--) {
    const date = new Date(Date.parse(today()) - ago * 86_400_000);
    if (date.getUTCDay() === 0) continue;
    const day = date.toISOString().slice(0, 10);
    // One day with a sandstorm.
    const storm = ago === 17;
    for (let n = least + Math.floor(random() * least * 0.8); n > 0; n--) {
      const o = pick(board);
      const at = Math.floor(random() * team.length);
      const driver = team[at];
      if (!driver) continue;
      const from = 480 + Math.floor(random() * 8) * 60;
      const to = from + 180;
      const luck = random();
      const missed = luck < (storm ? 0.2 : 0.025);
      const late = !missed && luck < (storm ? 0.7 : 0.05 + at * 0.012);
      const done = late ? to + 4 + Math.floor(random() * 70) : to - 5 - Math.floor(random() * 150);
      orders.push({
        ...{
          companyId,
          day,
          from,
          to,
          start: from + 30,
          minutes: o.minutes,
          driverId: driver.id,
        },
        ...{ town: o.town, goods: o.goods, kg: Math.min(2000, Math.max(45, o.kg)) },
        customer: o.customer === 'Mamzar Clinic' ? 'Deira Steelwork' : o.customer,
        phone: '+97140000000',
        address: `Unit ${1 + Math.floor(random() * 90)}, Street ${1 + Math.floor(random() * 40)}`,
        ...(receivers && pick(receivers)),
        stage: missed ? 'cancelled' : 'delivered',
      });
      const reason = pick(REFUSALS);
      const when = (minute: number) => new Date(date.getTime() + (minute - 240) * 60_000);
      events.push((orderId) => [
        { orderId, who: office, what: 'created', at: when(-600) },
        { orderId, who: office, what: 'assigned', at: when(-300), note: driver.name },
        { orderId, who: driver.name, what: 'moving', at: when(done - 40) },
        ...(missed
          ? ([
              { orderId, who: driver.name, what: 'held', at: when(done), note: reason },
              { orderId, who: office, what: 'cancelled', at: when(done + 60) },
            ] as const)
          : ([{ orderId, who: driver.name, what: 'delivered', at: when(done) }] as const)),
      ]);
    }
  }
  await platform.transaction(async (tx) => {
    const made = await tx.insert(order).values(orders).returning({ id: order.id });
    const all = made.flatMap(({ id }, i) => events[i]?.(id) ?? []);
    for (let i = 0; i < all.length; i += 2000)
      await tx.insert(orderEvent).values(all.slice(i, i + 2000));
  });
}
