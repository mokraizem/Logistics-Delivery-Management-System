import type { InvoiceRow, Seller } from './invoice.ts';

export const COSTS = ['salaries', 'fuel', 'repairs', 'rent', 'tolls', 'other'] as const;
export type CostKind = (typeof COSTS)[number];

/** What a delivery costs, in whole AED: `start` up to `kg`, and `more` for each further 10 kg. */
export type Prices = { start: number; kg: number; more: number; example: boolean };
export const feeOf = (p: Omit<Prices, 'example'>, kg: number) =>
  p.start + Math.max(0, Math.ceil((kg - p.kg) / 10)) * p.more;

export type Cost = {
  id: number;
  /** As 2026-12-31. */
  day: string;
  kind: CostKind;
  amount: number;
  note: string | null;
};
/** A delivery somebody pays for. Without a fee, nobody has set its price yet. */
export type Bill = {
  id: number;
  customer: string;
  day: string;
  town: string;
  fee: number | null;
  /** Once it stands on an invoice, its price stays. */
  invoice: { id: number; number: number } | null;
};
export type Month = {
  /** As 2026-12. */
  month: string;
  /** What the deliveries of the month are worth, paid or not. */
  income: number;
  costs: number;
};
export type Finances = {
  /** The last six, the oldest first. */
  months: Month[];
  /** Everything spent in those months, the latest first. */
  costs: Cost[];
  /** Delivered, not paid. The oldest first. */
  owed: Bill[];
  /** The last ones that were paid. */
  paid: Bill[];
  /** What stands on every invoice about this company. */
  seller: Omit<Seller, 'address'> & { address: string | null };
  /** The last ones, the latest first. */
  invoices: InvoiceRow[];
};
export const sum = <T>(all: T[], of: (one: T) => number | null) =>
  all.reduce((n, one) => n + (of(one) ?? 0), 0);
