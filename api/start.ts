import { forget } from './map.ts';
import { migrate } from './migrate.ts';
import { refreshDemo, seed, seedOrders } from './seed.ts';
import { server } from './server.ts';
import { keepDriving } from './sim.ts';

await migrate();
const { DEMO_PASSWORD } = process.env;
if (DEMO_PASSWORD) {
  await seed(DEMO_PASSWORD);
  await seedOrders(DEMO_PASSWORD);
  await refreshDemo();
}
await server.listen({ host: '0.0.0.0', port: 3000 });
if (DEMO_PASSWORD) await keepDriving();
const tidy = () => forget().catch((e) => console.error('Old positions were not removed:', e));
await tidy();
setInterval(tidy, 600_000).unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => server.close().then(() => process.exit(0)));
