import { migrate } from './migrate.ts';
import { refreshDemo, seed, seedOrders } from './seed.ts';
import { server } from './server.ts';

await migrate();
const { DEMO_PASSWORD } = process.env;
if (DEMO_PASSWORD) {
  await seed(DEMO_PASSWORD);
  await seedOrders(DEMO_PASSWORD);
  await refreshDemo();
}
await server.listen({ host: '0.0.0.0', port: 3000 });

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => server.close().then(() => process.exit(0)));
