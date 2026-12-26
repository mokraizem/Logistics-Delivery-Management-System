// Demo companies and one account for each role. Runs only when DEMO_PASSWORD is set.
import { sql } from 'drizzle-orm';
import { COMPANY_ROLES } from '../shared/api.ts';
import { addUser } from './auth.ts';
import { platform } from './db.ts';
import { company, user } from './schema.ts';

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
