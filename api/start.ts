import { migrate } from './migrate.ts';
import { seed } from './seed.ts';
import { server } from './server.ts';

await migrate();
if (process.env.DEMO_PASSWORD) await seed(process.env.DEMO_PASSWORD);
await server.listen({ host: '0.0.0.0', port: 3000 });

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => server.close().then(() => process.exit(0)));
