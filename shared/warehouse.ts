import type { Problem, Role } from './api.ts';
import type { SavedOrder, Stage } from './orders.ts';

/** Where a package is on its way through a warehouse. */
export const STEPS = ['coming', 'arrived', 'shelf', 'ready', 'sent'] as const;
export type Step = (typeof STEPS)[number];
export const INSIDE: Step[] = ['arrived', 'shelf', 'ready'];

export type Warehouse = { id: string; name: string; town: string; racks: number };
export type Spot = { warehouse: string; step: Step; shelf: string | null };
/** Goods that stay together: a pallet, a crate, a bundle. */
export type Parcel = Spot & {
  id: number;
  name: string;
  count: number;
  /** Null for stock that nobody has ordered yet. */
  order: number | null;
  /** The warehouse that sent it here. */
  origin: string | null;
  /** When it is expected. */
  day: string;
  at: number;
};
export type Shipment = Pick<
  SavedOrder,
  'id' | 'customer' | 'town' | 'goods' | 'day' | 'start' | 'stage' | 'driver'
>;
export type Stock = {
  now: number;
  warehouses: Warehouse[];
  /** Everything that is coming or inside, and what left today. */
  parcels: Parcel[];
  /** The orders of these packages, and every order that leaves today. */
  orders: Shipment[];
};

export const PARCEL_EVENTS = [
  ...STEPS,
  'added',
  'edited',
  'counted',
  'picked',
  'moved_on',
  'called_back',
] as const;
export type ParcelEvent = {
  at: string;
  who: string;
  what: (typeof PARCEL_EVENTS)[number];
  note: string | null;
};

/** Who works in the warehouse, and who may build one. */
export const canStore = (role: Role) =>
  role === 'warehouse_manager' || role === 'company_admin' || role === 'operations_manager';
export const canBuild = (role: Role) => role === 'company_admin' || role === 'operations_manager';

export const MAX_RACKS = 6;
export const BAYS = 4;
export const LEVELS = 3;
/** A1 to A4 stand on the floor of rack A, A5 to A8 above them, A9 to A12 on top. */
export const shelvesOf = (racks: number) =>
  Array.from({ length: racks }, (_, r) =>
    Array.from({ length: BAYS * LEVELS }, (_, i) => `${'ABCDEF'[r]}${i + 1}`),
  ).flat();

const goes = (stage?: Stage) => stage === 'assigned' || stage === 'moving';

/** What stands against moving a package, or null. `stage` is that of its order. */
export function against(
  parcel: Pick<Parcel, 'warehouse' | 'step' | 'origin'>,
  to: Spot,
  stage?: Stage,
): Problem | null {
  const inside = INSIDE.includes(parcel.step);
  if (to.warehouse !== parcel.warehouse) {
    const back = parcel.step === 'coming' && parcel.origin === to.warehouse;
    return (inside && to.step === 'coming') || (back && INSIDE.includes(to.step))
      ? null
      : 'forbidden';
  }
  if (to.step === 'sent') {
    if (parcel.step !== 'ready') return 'forbidden';
    return goes(stage) ? null : 'no_driver';
  }
  // From the road it comes back into the building, not into the future.
  if (to.step === 'coming') return inside ? null : 'forbidden';
  return null;
}

/** Where people look for it. What left on a trip that failed is on its way back. */
export type Place = 'coming' | 'back' | 'arrived' | 'shelf' | 'ready' | 'loaded' | 'gone';
export function placeOf(parcel: Pick<Parcel, 'step' | 'count'>, stage?: Stage): Place {
  if (parcel.step !== 'sent') return parcel.step;
  if (!parcel.count || !stage || stage === 'moving' || stage === 'delivered') return 'gone';
  return stage === 'assigned' ? 'loaded' : 'back';
}

/** The usual next place, or null when someone has to decide. */
export function nextSpot(parcel: Parcel, all: Parcel[], racks: number, stage?: Stage): Spot | null {
  const to = (step: Step, shelf: string | null = null) => ({
    ...{ warehouse: parcel.warehouse, step, shelf },
  });
  const place = placeOf(parcel, stage);
  if (place === 'coming' || place === 'back') return to('arrived');
  if (place === 'arrived') {
    // What leaves today does not have to climb onto a shelf first.
    if (goes(stage)) return to('ready');
    const used = new Set(all.flatMap((p) => (p.warehouse === parcel.warehouse && p.shelf) || []));
    const free = shelvesOf(racks).find((s) => !used.has(s));
    return free ? to('shelf', free) : null;
  }
  if (place === 'shelf' && goes(stage)) return to('ready');
  if (place === 'ready' && goes(stage)) return to('sent');
  return null;
}

export const isOutgoing = (o: Shipment, day: string) =>
  o.day === day && o.start !== null && goes(o.stage);
