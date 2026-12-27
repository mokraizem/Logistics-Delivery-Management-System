import type { Driver, Order } from '../web/board/plan.ts';
import type { Role } from './api.ts';
import type { Size } from './load.ts';

export const STAGES = ['waiting', 'assigned', 'moving', 'delivered', 'held', 'cancelled'] as const;
export type Stage = (typeof STAGES)[number];

export const EVENTS = [
  'created',
  'edited',
  'assigned',
  'planned',
  'waiting',
  'moving',
  'delivered',
  'held',
  'cancelled',
  'handed',
] as const;
export type OrderEvent = {
  at: string;
  who: string;
  what: (typeof EVENTS)[number];
  note: string | null;
  /** The strokes of a signature, on a sheet as large as SHEET. */
  signature: string | null;
  /** Where to load the photo that was taken at the door. */
  photo: string | null;
};
export const SHEET = { width: 320, height: 120 };

/** What usually goes wrong at the door. Saved as these words, shown in the reader's language. */
export const REASONS = ['nobody_home', 'wrong_address', 'refused', 'damaged', 'no_access'] as const;
export type Reason = (typeof REASONS)[number];

export type OrderDetails = {
  customer: string;
  customerId: string | null;
  phone: string;
  town: string;
  address: string;
  goods: string;
  kg: number;
  /** Null while nobody measured it. */
  size: Size | null;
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
  /** Planned arrival, in minutes after midnight. */
  start: number | null;
  hold: string | null;
  /** For the page where anyone with it can follow the delivery. */
  code: string;
};
export type OneOrder = SavedOrder & {
  events: OrderEvent[];
  /** What it costs, for those who order or plan. Older orders have no price. */
  bill: {
    fee: number | null;
    paid: boolean;
    /** Only for those who may read it. */
    invoice: { id: number; number: number } | null;
  } | null;
};
/** Everything the board and Today show about one day. */
export type BoardDay = {
  day: string;
  /** The minute it is now: 0 on a day to come, 1440 on a day gone by. */
  now: number;
  demo: boolean;
  drivers: Driver[];
  /** Everyone who can take care of a problem. */
  planners: Member[];
  orders: Order[];
  /** Orders of earlier days that nobody finished. Only for today. */
  overdue: (Order & { day: string })[];
};
/** The orders a driver carries today, in the order they are planned. */
export type MyDay = {
  now: number;
  vehicle: string;
  stops: SavedOrder[];
};
/** Where vehicles were, oldest first. Times in milliseconds, by the server's clock. */
export type Position = { driver: string; at: number; lon: number; lat: number; kmh: number };
export type Positions = { now: number; simulated: boolean; points: Position[] };
type Member = { id: string; name: string };
/** `counts` holds how many orders match in every stage, also the ones the filter hides. */
export type OrderList = {
  orders: SavedOrder[];
  more: boolean;
  counts: Partial<Record<Stage, number>>;
};

/** `open` counts the orders a driver still has to deliver. */
export type Team = { drivers: (Member & { open: number })[]; customers: Member[] };

export const PLANNERS: Role[] = ['company_admin', 'operations_manager', 'dispatcher'];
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
