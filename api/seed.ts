// Demo companies and one account for each role. Runs only when DEMO_PASSWORD is set.
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { COMPANY_ROLES, today } from '../shared/api.ts';
import { orders as board, drivers } from '../web/board/demo.ts';
import { addUser } from './auth.ts';
import { platform } from './db.ts';
import { company, order, orderEvent, user, vehicle } from './schema.ts';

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
        { name: 'Al Quoz Haulage', plan: 'standard', paidUntil: day(210) },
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
}
