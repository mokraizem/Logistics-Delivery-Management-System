// Demo data for the accounts in accounts.txt. That file stays on the PC and out of the repository.
import { and, eq, like, lt, sql } from 'drizzle-orm';
import { type Role, today } from '../shared/api.ts';
import { EXAMPLE } from '../shared/invoice.ts';
import type { Stage } from '../shared/orders.ts';
import { type Driver, firstFree, type Order } from '../web/board/plan.ts';
import { addUser } from './auth.ts';
import { platform } from './db.ts';
import { address, company, order, orderEvent, parcel, user, vehicle } from './schema.ts';
import { addHistory, seedWarehouses } from './seed.ts';

const HEADINGS: Record<string, Role> = {
  'super admin': 'super_admin',
  'company admin': 'company_admin',
  'operations manager': 'operations_manager',
  dispatcher: 'dispatcher',
  'warehouse manager': 'warehouse_manager',
  driver: 'driver',
  customer: 'customer',
};
type Account = { role: Role; email: string; password: string };

/** A role on its own line, and under it lines such as `name@place.com - password`. */
export function readAccounts(file: string): Account[] {
  let role: Role | undefined;
  return file.split(/\r?\n/).flatMap((line) => {
    role = HEADINGS[line.trim().toLowerCase()] ?? role;
    const [, email, password] = /^\s*(\S+@\S+)\s+-\s+(\S+)\s*$/.exec(line) ?? [];
    return role && email && password ? [{ role, email, password }] : [];
  });
}

const COMPANY = 'Marsa Road Delivery';
const NAMES: Record<Role, string[]> = {
  super_admin: ['Yousef Karam'],
  company_admin: ['Hala Mansour', 'Rami Aoun', 'Grace Okafor', 'Sultan Bakri', 'Elena Petrova'],
  operations_manager: ['Nadia Rahal', 'Vikram Shah', 'Laila Darwish', 'Tomas Vega', 'Huda Saif'],
  dispatcher: ['Anita Joseph', 'Karim Zaki', 'Maya Fernandes', 'Bilal Hassan', 'Rosa Lim'],
  warehouse_manager: ['Jonas Weber', 'Amal Idris', 'Peter Mwangi', 'Salma Noor', 'Dev Malhotra'],
  driver: ['Imran Qadir', 'Samuel Tetteh', 'Rashid Umar', 'Ana Santos', 'Ravi Kumar'],
  customer: [
    'Olive Branch Bakery',
    'Blue Dune Dental',
    'Corniche Book House',
    'Palm Court Hotel',
    'Saffron Kitchen Supply',
  ],
};
/** Where each customer has things delivered. */
const PLACES = [
  [
    ['Bakery', 'Jumeirah'],
    ['Oven hall', 'Al Quoz'],
    ['Marina kiosk', 'Dubai Marina'],
  ],
  [
    ['Clinic', 'Deira'],
    ['Second clinic', 'Mirdif'],
    ['Laboratory', 'Silicon Oasis'],
  ],
  [
    ['Bookshop', 'Bur Dubai'],
    ['Storage', 'Al Qusais'],
    ['School shop', 'Al Barsha'],
  ],
  [
    ['Reception', 'Business Bay'],
    ['Laundry', 'Ras Al Khor'],
    ['Beach club', 'Al Mamzar'],
  ],
  [
    ['Showroom', 'Motor City'],
    ['Kitchen', 'International City'],
    ['Depot', 'Investment Park'],
  ],
] as const;
const GOODS = [
  ['24 sacks flour', 'cake boxes, 6 cartons', '3 trays of pastry'],
  ['4 cartons gloves', '1 dental lamp', '6 boxes of masks'],
  ['12 cartons books', '2 book shelves', '5 boxes of paper'],
  ['18 bales towels', '10 folding chairs', '8 cartons soap'],
  ['9 crates pans', '1 steel table', '14 sacks rice'],
];
const VEHICLES: [name: string, capacity: number, from: number, to: number][] = [
  ['Van 11', 1200, 420, 960],
  ['Van 12', 1200, 420, 960],
  ['Truck 2', 5500, 390, 930],
  ['Van 14', 1200, 480, 1020],
  ['Van 15', 1200, 600, 1140],
];
const REASONS = ['nobody_home', 'wrong_address', 'refused', 'damaged', 'no_access'];
/** The minute at which the demo day stands still. */
const NOW = 640;
/** Marks the orders of the demo day, and with one more digit still looks like a number to call. */
const DAY_PHONE = '+9714111000';

const between = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T>(from: readonly T[]) => from[between(0, from.length - 1)] as T;

/** Fills an empty database: one company, the accounts of the file, and a day of orders in every stage. */
export async function seedAccounts(accounts: Account[]) {
  if (await platform.$count(user)) return refresh();
  const people: { id: string; name: string; role: Role }[] = [];
  const companyId = await platform.transaction(async (tx) => {
    const [made] = await tx
      .insert(company)
      .values({ name: COMPANY, plan: 'standard', paidUntil: sql`current_date + 365`, ...EXAMPLE })
      .returning();
    const companyId = (made as { id: string }).id;
    for (const { role, email, password } of accounts) {
      const n = people.filter((p) => p.role === role).length;
      const name = NAMES[role][n] ?? `${NAMES[role][n % NAMES[role].length]} ${n + 1}`;
      const person = { name, email, role, companyId: role === 'super_admin' ? null : companyId };
      people.push({ id: await addUser(tx, person, password), name, role });
    }
    return companyId;
  });
  const all = (role: Role) => people.filter((p) => p.role === role);
  const office = all('dispatcher')[0]?.name ?? COMPANY;

  // Vehicles and shifts. Two more vehicles stand in the yard and in the workshop.
  const inDays = (n: number) => sql<string>`current_date + ${n}::int`;
  const drivers: Driver[] = [];
  for (const [i, { id, name }] of all('driver').entries()) {
    const [plate, capacity, from, to] = VEHICLES[i % VEHICLES.length] as (typeof VEHICLES)[number];
    drivers.push({ id, name, vehicle: plate, capacity, from, to });
    await platform.update(user).set({ shiftFrom: from, shiftTo: to }).where(eq(user.id, id));
    await platform
      .insert(vehicle)
      .values({ companyId, name: plate, capacity, driverId: id, service: inDays(between(5, 90)) });
  }
  await platform.insert(vehicle).values([
    { companyId, name: 'Van 16', capacity: 1200, service: inDays(44) },
    { companyId, name: 'Truck 4', capacity: 5500, workshop: true, service: inDays(0) },
  ]);

  const doors = all('customer').flatMap((c, i) =>
    (PLACES[i % PLACES.length] ?? []).map(([name, town]) => ({
      ...{ name, town, customer: c.name, customerId: c.id, goods: GOODS[i % GOODS.length] ?? [] },
      phone: `+9714000000${i}`,
      address: `Unit ${between(1, 90)}, Street ${between(1, 40)}`,
    })),
  );
  if (!doors.length) return;
  await platform.insert(address).values(
    doors.map(({ customer: _, customerId, goods: _g, ...a }) => ({
      ...a,
      companyId,
      userId: customerId,
    })),
  );

  const receivers = doors.flatMap((d) => d.goods.map((goods) => ({ ...d, goods })));
  await addHistory(companyId, office, 7, receivers);
  // Nobody has to read the news of three months first.
  await platform
    .update(user)
    .set({ newsSeen: sql`(select coalesce(max(e.id), 0) from order_event e)` })
    .where(eq(user.role, 'customer'));

  // Today, planned with the rules of the dispatch board.
  const day: (Order & { door: (typeof doors)[number] })[] = [];
  const add = (stage: Stage, from: number) => {
    const door = pick(doors);
    const { town, customer } = door;
    day.push({
      ...{ id: day.length, door, town, customer, stage, goods: pick(door.goods) },
      ...{ kg: between(4, 46) * 5, minutes: pick([15, 20, 30, 45]) },
      ...{ from, to: from + 180, driver: null, start: null },
    } as (typeof day)[number]);
    return day.length - 1;
  };
  for (const driver of drivers) {
    for (let n = between(4, 7); n > 0; n--) {
      const i = add('waiting', 0);
      const o = day[i] as (typeof day)[number];
      o.to = 1440;
      const start = firstFree(day, i, driver, 0);
      if (start === null) {
        day.pop();
        break;
      }
      const from = Math.floor((start - 45) / 60) * 60;
      Object.assign(o, { driver: driver.id, start, stage: 'assigned', from, to: from + 180 });
    }
    // What the morning has done to the plan. Some drivers have a break just now.
    const mine = day.filter((o) => o.driver === driver.id);
    const over = mine.filter((o) => (o.start ?? 0) + o.minutes <= NOW);
    for (const o of over) o.stage = 'delivered';
    const next = mine[over.length];
    if (next && (next.start ?? 0) < NOW + 60 && Math.random() < 0.85) next.stage = 'moving';
  }
  for (let n = between(5, 12); n > 0; n--) add('waiting', between(11, 16) * 60);
  for (let n = between(2, 5); n > 0; n--) add('held', between(8, 14) * 60);
  for (let n = between(2, 6); n > 0; n--) add('cancelled', between(8, 14) * 60);

  await platform.transaction(async (tx) => {
    for (const o of day) {
      const { customer, customerId, town, address } = o.door;
      const phone = DAY_PHONE + between(0, 9);
      const hold = o.stage === 'held' ? pick(REASONS) : null;
      const [made] = await tx
        .insert(order)
        .values({
          ...{ companyId, customer, customerId, town, address, phone, hold, day: today() },
          ...{ goods: o.goods, kg: o.kg, minutes: o.minutes, from: o.from, to: o.to },
          ...{ stage: o.stage, driverId: o.driver, start: o.start },
        })
        .returning();
      const orderId = (made as { id: number }).id;
      const driver = drivers.find((d) => d.id === o.driver)?.name ?? office;
      const steps = {
        ...{ waiting: [], held: ['held'], cancelled: ['cancelled'], assigned: ['assigned'] },
        ...{ moving: ['assigned', 'moving'], delivered: ['assigned', 'moving', 'delivered'] },
      }[o.stage] as ('assigned' | 'moving' | 'delivered' | 'held' | 'cancelled')[];
      await tx.insert(orderEvent).values([
        { orderId, who: customer, what: 'created' },
        ...steps.map((what) => ({
          ...{ orderId, what, who: what === 'moving' || what === 'delivered' ? driver : office },
          note: what === 'assigned' ? driver : hold,
        })),
      ]);
    }
  });
  await seedWarehouses(companyId, all('warehouse_manager')[0]?.name);
  console.log(`Added ${people.length} accounts and ${day.length} orders for today`);
}

/** Brings the demo day up to today, so there is always work to look at. */
export async function refresh() {
  await platform
    .update(order)
    .set({ day: today() })
    .where(and(like(order.phone, `${DAY_PHONE}_`), lt(order.day, today())));
  await platform
    .update(parcel)
    .set({ day: today() })
    .where(and(eq(parcel.step, 'coming'), lt(parcel.day, today())));
}
