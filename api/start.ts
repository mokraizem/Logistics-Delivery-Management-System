import { readFile } from 'node:fs/promises';
import { today } from '../shared/api.ts';
import { readAccounts, refresh, seedAccounts } from './accounts.ts';
import { addExampleCompanies } from './example-companies.ts';
import { forgetAttempts } from './limit.ts';
import { forget } from './map.ts';
import { migrate } from './migrate.ts';
import { refreshDemo, seed, seedHistory, seedMoney, seedOrders } from './seed.ts';
import { server } from './server.ts';
import { keepDriving } from './sim.ts';

await migrate();
const { DEMO_PASSWORD, DEMO_COPY } = process.env;
let day = today();
let renew = refreshDemo;
if (DEMO_COPY) {
  // The data was copied from the PC with copy-data.sh, so only the example companies are added here.
  renew = refresh;
  await renew();
  await addExampleCompanies();
} else if (DEMO_PASSWORD) {
  const accounts = await readFile('accounts.txt', 'utf8').catch(() => null);
  if (accounts) {
    renew = () => seedAccounts(readAccounts(accounts));
    await renew();
    await addExampleCompanies();
  } else {
    await seed(DEMO_PASSWORD);
    await seedOrders(DEMO_PASSWORD);
    await refreshDemo();
    await seedHistory();
  }
}
if (DEMO_PASSWORD || DEMO_COPY) await seedMoney();
await server.listen({ host: '0.0.0.0', port: 3000 });
if (DEMO_PASSWORD) {
  await keepDriving();
  // At midnight in Dubai the demo orders move to the new day, without a restart.
  setInterval(() => {
    if (day === today()) return;
    day = today();
    renew().catch((e) => console.error('The demo day was not renewed:', e));
  }, 60_000).unref();
}
const tidy = () =>
  Promise.all([forget(), forgetAttempts()]).catch((e) =>
    console.error('Old positions and attempts were not removed:', e),
  );
await tidy();
setInterval(tidy, 600_000).unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => server.close().then(() => process.exit(0)));
