import { and, eq, gt, inArray, notExists, sql } from 'drizzle-orm';
import { today } from '../shared/api.ts';
import { BASE } from '../shared/places.ts';
import { along, road } from '../shared/roads.ts';
import { dayOf, type Order, trip } from '../web/board/plan.ts';
import { orderColumns } from './board.ts';
import { platform } from './db.ts';
import { company, order, orderEvent, position, user, vehicle } from './schema.ts';

const TICK = 3000;
/** Seconds a simulated driver stays at the door before the same trip starts again. */
const DOOR = 180;

/** Where a driver would be, by road, so many seconds after setting off with an order. */
export function simulate(orders: Order[], driver: string, setOff: number, depot = BASE.depot) {
  const now = trip(orders, driver, depot);
  if (now) {
    const line = road(now.from, now.order.town);
    const drive = line.at(-1)?.s ?? 0;
    return along(line, setOff % (drive + DOOR));
  }
  const last = dayOf(orders, driver).findLast((o) => o.stage === 'delivered')?.town ?? depot;
  return last === depot
    ? along(road(depot, depot === 'Deira' ? 'Al Quoz' : 'Deira').slice(0, 1), 0)
    : along(road(depot, last), Number.POSITIVE_INFINITY);
}

/** Drives the demo: every vehicle with an order on the road follows real roads to it. */
export async function drive() {
  const drivers = await platform
    .select({ id: user.id, companyId: user.companyId, depot: company.depot })
    .from(user)
    .innerJoin(company, eq(company.id, user.companyId))
    .innerJoin(vehicle, eq(vehicle.driverId, user.id))
    .where(
      and(
        eq(user.role, 'driver'),
        eq(user.active, true),
        // Whoever shares a real position is not simulated as well.
        notExists(
          platform
            .select({ id: position.id })
            .from(position)
            .where(
              and(
                eq(position.driverId, user.id),
                eq(position.phone, true),
                gt(position.at, sql`now() - interval '1 minute'`),
              ),
            ),
        ),
      ),
    );
  const ids = drivers.map((d) => d.id);
  if (!ids.length) return;
  const orders = await platform
    .select({
      ...orderColumns,
      setOff: sql<number>`(select extract(epoch from now() - max(e.at))::float8 from ${orderEvent} e
        where e.order_id = "order".id and e.what = 'moving')`,
    })
    .from(order)
    .where(and(eq(order.day, today()), inArray(order.driverId, ids)));
  const now = new Date(); // whole milliseconds, so the page can ask for what came after
  const points = drivers.flatMap(({ id, companyId, depot }) => {
    const carried = orders.find((o) => o.id === trip(orders, id, depot)?.order.id);
    const at = simulate(orders, id, carried?.setOff ?? 0, depot);
    return at && companyId ? [{ ...at, at: now, driverId: id, companyId }] : [];
  });
  if (points.length) await platform.insert(position).values(points);
}

export async function keepDriving() {
  await drive().catch((e) => console.error('The simulated vehicles stopped for a moment:', e));
  setTimeout(keepDriving, TICK).unref();
}
