import type { Hold } from './load.ts';
import type { Stage } from './orders.ts';

export type Vehicle = {
  id: string;
  name: string;
  capacity: number;
  /** Who drives it. Nobody while it is free or in the workshop. */
  driver: string | null;
  workshop: boolean;
  /** The day of its next service, as 2026-12-31. */
  service: string | null;
  /** The room inside. Null while nobody measured it. */
  hold: Hold | null;
};
export type FleetDriver = {
  id: string;
  name: string;
  from: number;
  to: number;
  /** Days off among the days shown. */
  off: string[];
  /** What they do today. */
  orders: { id: number; start: number; minutes: number; stage: Stage }[];
};
export type Fleet = {
  now: number;
  /** Today and the six days after it. */
  days: string[];
  drivers: FleetDriver[];
  vehicles: Vehicle[];
};
/** Where a vehicle belongs: a driver, the workshop, or neither. */
export type Post = Pick<Vehicle, 'driver' | 'workshop'>;

/** From here on it is drawn as a truck. */
export const isTruck = (capacity: number) => capacity > 3500;
