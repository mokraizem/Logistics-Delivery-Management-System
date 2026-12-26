import type { Plan } from './api.ts';

export const LIMITS = ['people', 'vehicles', 'orders'] as const;
export type Limit = (typeof LIMITS)[number];

/** `price` is in AED a month, `orders` counts a calendar month. Null: no limit. */
export type PlanTerms = { id: Plan; price: number; example: boolean } & Record<
  Limit,
  number | null
>;
export type Used = Record<Limit, number>;
export type Payment = {
  id: number;
  at: string;
  months: number;
  amount: number;
  paidUntil: string;
};
export type Subscription = {
  plan: PlanTerms;
  paidUntil: string;
  used: Used;
  payments: Payment[];
};

/** What a company has more of than its plan allows. */
export const over = (used: Used, plan: PlanTerms) =>
  LIMITS.filter((what) => used[what] > (plan[what] ?? Number.POSITIVE_INFINITY));
