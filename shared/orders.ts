import type { Role } from './api.ts';

export const STAGES = ['waiting', 'assigned', 'moving', 'delivered', 'held', 'cancelled'] as const;
export type Stage = (typeof STAGES)[number];

export const EVENTS = [
  'created',
  'edited',
  'assigned',
  'waiting',
  'moving',
  'delivered',
  'held',
  'cancelled',
] as const;
export type OrderEvent = {
  at: string;
  who: string;
  what: (typeof EVENTS)[number];
  note: string | null;
};

export type OrderDetails = {
  customer: string;
  customerId: string | null;
  phone: string;
  town: string;
  address: string;
  goods: string;
  kg: number;
  minutes: number;
  /** As 2026-12-31. */
  day: string;
  /** Delivery window, in minutes after midnight in Dubai. */
  from: number;
  to: number;
};
export type SavedOrder = OrderDetails & {
  id: number;
  stage: Stage;
  driverId: string | null;
  driver: string | null;
  hold: string | null;
};
type Member = { id: string; name: string };
/** `open` counts the orders a driver still has to deliver. */
export type Team = { drivers: (Member & { open: number })[]; customers: Member[] };

const PLANNERS: Role[] = ['company_admin', 'operations_manager', 'dispatcher'];
export const isPlanner = (role: Role) => PLANNERS.includes(role);
export const canCreate = (role: Role) => isPlanner(role) || role === 'customer';
/** Once goods are on the road, the paper that travels with them no longer changes. */
export const canEdit = (role: Role, stage: Stage) =>
  isPlanner(role)
    ? stage === 'waiting' || stage === 'assigned' || stage === 'held'
    : role === 'customer' && stage === 'waiting';

const PLANNER: Record<Stage, Stage[]> = {
  waiting: ['assigned', 'held', 'cancelled'],
  assigned: ['moving', 'assigned', 'waiting', 'held', 'cancelled'],
  moving: ['delivered', 'held'],
  held: ['waiting', 'cancelled'],
  delivered: [],
  cancelled: [],
};
const DRIVER: Partial<Record<Stage, Stage[]>> = {
  assigned: ['moving', 'held'],
  moving: ['delivered', 'held'],
};

/** What someone may do next with an order. The API enforces it, the page shows it as buttons. */
export function nextStages(role: Role, stage: Stage): Stage[] {
  if (isPlanner(role)) return PLANNER[stage];
  if (role === 'driver') return DRIVER[stage] ?? [];
  if (role === 'customer' && stage === 'waiting') return ['cancelled'];
  return [];
}
