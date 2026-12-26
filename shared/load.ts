import type { Role } from './api.ts';
import { isTruck } from './fleet.ts';
import { PLANNERS, type SavedOrder } from './orders.ts';

/** The room in a vehicle, in cm: from the cab to the door, from side to side, floor to roof. */
export type Hold = { length: number; width: number; height: number };
/** Pieces of the same kind, in cm. */
export type Size = Hold & { pieces: number };
export const MAX_PIECES = 60;

/** One piece of an order in a vehicle: how far from the cab, above the floor, and from the left. */
export type Spot = { order: number; n: number; x: number; y: number; z: number; turned: boolean };

export type Load = {
  driver: string;
  name: string;
  vehicle: string;
  capacity: number;
  hold: Hold | null;
  /** Still to deliver, in the order of the trip. */
  stops: Pick<
    SavedOrder,
    'id' | 'customer' | 'town' | 'goods' | 'kg' | 'size' | 'start' | 'stage'
  >[];
  /** Null as long as nobody has moved a piece. */
  spots: Spot[] | null;
};

export const canLoad = (role: Role) => PLANNERS.includes(role) || role === 'warehouse_manager';

/** A usual van or truck, for a vehicle that nobody measured. */
export const holdOf = (v: { hold: Hold | null; capacity: number }): Hold =>
  v.hold ??
  (isTruck(v.capacity)
    ? { length: 620, width: 240, height: 240 }
    : { length: 330, width: 178, height: 190 });

/** The size of the goods or, when nobody measured them, a guess from what is written about them. */
export function sizeOf(o: { size: Size | null; goods: string; kg: number }): Size {
  if (o.size) return o.size;
  const pallets = /pallet/i.test(o.goods) || o.kg > 500;
  const said = Number(/^\d+/.exec(o.goods)?.[0]);
  const pieces = Math.min(MAX_PIECES, said || Math.ceil(o.kg / (pallets ? 500 : 25)));
  return pallets
    ? { pieces, length: 120, width: 80, height: 110 }
    : { pieces, length: 60, width: 40, height: 40 };
}
