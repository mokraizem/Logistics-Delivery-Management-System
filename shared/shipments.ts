import type { SavedOrder } from './orders.ts';

export type Address = { id: string; name: string; phone: string; town: string; address: string };

/** What a customer hears about. Their own steps are no news to them. */
export const NEWS = [
  'assigned',
  'planned',
  'waiting',
  'moving',
  'delivered',
  'held',
  'cancelled',
] as const;
export type News = {
  id: number;
  order: number;
  town: string;
  what: (typeof NEWS)[number];
  note: string | null;
  at: string;
  /** Not read yet. */
  fresh: boolean;
};
/** A vehicle on its way to the reader, and nobody else's stop. */
export type Live = {
  order: number;
  lon: number;
  lat: number;
  /** Minutes still to drive. */
  left: number;
  /** How much of the way is done, from 0 to 1. */
  share: number;
  /** The road still ahead, as longitude and latitude. */
  ahead: [number, number][];
};
export type Shipments = {
  now: number;
  /** Not finished yet, the next one first. */
  open: SavedOrder[];
  /** The latest ones that are over. */
  past: SavedOrder[];
  live: Live[];
  addresses: Address[];
  news: News[];
};
