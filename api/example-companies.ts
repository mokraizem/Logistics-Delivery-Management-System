// Five more companies, so the Super Admin has a platform to look after. All of it is made up: the names,
// the people and the numbers. Nobody can sign in as these people, because they have no password.
import { eq, sql } from 'drizzle-orm';
import type { Plan, Role } from '../shared/api.ts';
import { platform } from './db.ts';
import { company, payment, plan, user, vehicle } from './schema.ts';
import { addHistory } from './seed.ts';

type Example = {
  name: string;
  /** After the @. Addresses that end in .example belong to nobody. */
  mail: string;
  plan: Plan;
  depot: string;
  /** Months paid so far; none is still trying it. */
  months: number;
  /** Orders on a quiet day. */
  least: number;
  office: string[];
  drivers: string[];
  /** Kilograms that one vehicle carries. */
  carries: number;
  customers: [name: string, town: string][];
  goods: [what: string, kg: number][];
};
const EXAMPLES: Example[] = [
  {
    ...{ name: 'Lantern Gull Couriers', mail: 'lanterngull', plan: 'premium', depot: 'Deira' },
    ...{ months: 12, least: 7, carries: 800 },
    office: ['Dalia Mourad', 'Neil Pereira', 'Hessa Rahimi'],
    drivers: ['Joel Mensah', 'Farid Anwar', 'Suresh Pillai', 'Marlon Reyes', 'Idris Bello'],
    customers: [
      ['Minaret Mobile Shop', 'Bur Dubai'],
      ['Thread & Tide Clothing', 'Dubai Marina'],
      ['Little Oryx Toys', 'Mirdif'],
    ],
    goods: [
      ['3 parcels, phones', 6],
      ['1 carton shoes', 12],
      ['5 parcels, clothes', 18],
      ['2 cartons toys', 15],
    ],
  },
  {
    ...{ name: 'Frostdhow Chilled Delivery', mail: 'frostdhow', plan: 'standard' },
    ...{ depot: 'Ras Al Khor', months: 6, least: 5, carries: 1500 },
    office: ['Omar Shaheen', 'Lucia Romano'],
    drivers: ['Wassim Tahan', 'Prakash Nair', 'Emeka Obi', 'Zahid Mirza'],
    customers: [
      ['Pearl Diver Fish Grill', 'Jumeirah'],
      ['Seven Dates Hotel', 'Business Bay'],
      ['Morning Souk Grocery', 'Al Warqa'],
    ],
    goods: [
      ['6 boxes fish on ice', 90],
      ['10 crates yoghurt', 140],
      ['8 cartons frozen berries', 80],
      ['12 crates vegetables', 180],
    ],
  },
  {
    ...{ name: 'Sandgrouse Home Movers', mail: 'sandgrouse', plan: 'standard' },
    ...{ depot: 'Al Quoz', months: 3, least: 3, carries: 3500 },
    office: ['Tamara Issa', 'Colin Hughes'],
    drivers: ['Bashir Kamal', 'Ramon Cruz', 'Anwar Siddiqui'],
    customers: [
      ['Date Palm Interiors', 'Motor City'],
      ['Sleepwell Beds Example', 'Al Barsha'],
      ['Family Darwish', 'Discovery Gardens'],
    ],
    goods: [
      ['1 sofa, 2 armchairs', 160],
      ['1 wardrobe in parts', 120],
      ['2 beds with mattresses', 190],
      ['24 moving boxes', 420],
    ],
  },
  {
    ...{ name: 'Quillvial Medical Couriers', mail: 'quillvial', plan: 'premium' },
    ...{ depot: 'Al Qusais', months: 12, least: 6, carries: 600 },
    office: ['Dr. Reem Saab', 'Patrick Owusu', 'Mina Farah'],
    drivers: ['Kareem Zidan', 'Thomas Varghese', 'Yusuf Demir', 'Allan Santos'],
    customers: [
      ['Creekside Dialysis Centre', 'Deira'],
      ['Oasis Lane Pharmacy', 'Silicon Oasis'],
      ['Bright Reef Laboratory', 'Al Mamzar'],
    ],
    goods: [
      ['2 cool boxes, vaccines', 14],
      ['4 cartons saline', 48],
      ['1 box of blood samples', 5],
      ['6 cartons gloves', 30],
    ],
  },
  {
    ...{ name: 'Ironghaf Haulage', mail: 'ironghaf', plan: 'trial', depot: 'Jebel Ali' },
    ...{ months: 0, least: 3, carries: 9000 },
    office: ['Nabil Haddadin', 'Sana Qasim'],
    drivers: ['Viktor Lazar', 'Ghulam Abbas', 'Peter Kimani'],
    customers: [
      ['Quarry Road Builders', 'Investment Park'],
      ['Tall Dune Contracting', 'International City'],
      ['Blue Gate Tiles', 'Al Quoz'],
    ],
    goods: [
      ['40 bags cement', 2000],
      ['6 pallets floor tiles', 5400],
      ['80 steel bars', 3100],
      ['3 pallets bricks', 4200],
    ],
  },
];

/** Adds them once. Someone may rename a company, so its first admin tells whether it is here. */
export async function addExampleCompanies() {
  const made = await platform.transaction(async (tx) => {
    // Two servers can start at the same moment.
    await tx.execute(sql`select pg_advisory_xact_lock(4824)`);
    const prices = new Map((await tx.select().from(plan)).map((p) => [p.id, p.price]));
    const added: { id: string; example: Example; customers: string[] }[] = [];
    for (const example of EXAMPLES) {
      const { name, mail, plan, depot, months, office, drivers, customers } = example;
      if (await tx.$count(user, eq(user.email, `staff1@${mail}.example`))) continue;
      const until = months
        ? sql<string>`(current_date - 20 + make_interval(months => ${months}))::date`
        : sql<string>`current_date + 21`;
      const [row] = await tx
        .insert(company)
        .values({ name, plan, depot, paidUntil: until })
        .returning({ id: company.id });
      const { id } = row as { id: string };
      if (months)
        await tx.insert(payment).values({
          ...{ companyId: id, months, amount: months * (prices.get(plan) ?? 0) },
          ...{ at: sql`now() - interval '20 days'`, paidFrom: sql`current_date - 20` },
          paidUntil: until,
        });
      const people = (names: string[], role: (i: number) => Role, mailbox: string) =>
        tx
          .insert(user)
          .values(
            names.map((name, i) => ({
              ...{ name, role: role(i), companyId: id },
              email: `${mailbox}${i + 1}@${mail}.example`,
            })),
          )
          .returning({ id: user.id });
      await people(office, (i) => (i ? 'dispatcher' : 'company_admin'), 'staff');
      const team = await people(drivers, () => 'driver', 'driver');
      const buyers = await people(
        customers.map(([name]) => name),
        () => 'customer',
        'customer',
      );
      await tx.insert(vehicle).values(
        team.map((d, i) => ({
          ...{ companyId: id, name: `Vehicle ${i + 1}`, capacity: example.carries },
          ...{ driverId: d.id, service: sql`current_date + ${15 + i * 12}::int` },
        })),
      );
      added.push({ id, example, customers: buyers.map((b) => b.id) });
    }
    return added;
  });
  for (const { id, example, customers } of made) {
    const doors = example.customers.flatMap(([customer, town], i) =>
      example.goods.map(([goods, kg]) => ({
        ...{ customer, customerId: customers[i] as string, town, goods, kg },
        address: `Unit ${7 + i * 11}, Street ${3 + i * 8}`,
      })),
    );
    await addHistory(id, example.office[1] as string, example.least, doors);
  }
  if (made.length) console.log(`Added ${made.length} example companies`);
}
