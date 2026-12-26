import type { Stage } from './orders.ts';
import type { Live, NEWS } from './shipments.ts';

/** What anyone with the code may know: no name, phone, street or goods. */
export type Tracking = {
  code: string;
  order: number;
  company: string;
  town: string;
  stage: Stage;
  /** As 2026-12-31. */
  day: string;
  from: number;
  to: number;
  /** Planned arrival, in minutes after midnight, once there is a driver. */
  start: number | null;
  events: { what: 'created' | (typeof NEWS)[number]; at: string }[];
  live: Live | null;
};

/** A code as it is saved, however someone typed it. Nothing when it cannot be one. */
export function readCode(typed: string) {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return /^[0-9A-F]{12}$/.test(code) ? code : null;
}
/** In groups of four, as people read it out. */
export const showCode = (code: string) => code.replace(/(.{4})(?=.)/g, '$1-');
