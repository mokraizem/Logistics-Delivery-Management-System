// What the browser and the API agree on.
import type { Base } from './places.ts';
import type { Used } from './subscription.ts';

/** The six roles inside a company. The owner decides which roles exist. */
export const COMPANY_ROLES = [
  'company_admin',
  'operations_manager',
  'dispatcher',
  'warehouse_manager',
  'driver',
  'customer',
] as const;
export const ROLES = ['super_admin', ...COMPANY_ROLES] as const;
export type Role = (typeof ROLES)[number];
export type CompanyRole = (typeof COMPANY_ROLES)[number];

export const PLANS = ['trial', 'standard', 'premium'] as const;
export type Plan = (typeof PLANS)[number];

/** The date in Dubai, as 2026-12-31. */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());

export type Company = {
  id: string;
  name: string;
  plan: Plan;
  paidUntil: string;
  active: boolean;
  /** Everyone with an account, customers too. */
  people: number;
  used: Used;
  /** What it filled in when it registered by itself. */
  licence: string | null;
  trn: string | null;
  phone: string | null;
  address: string | null;
  depot: string;
};
/** A company that a new customer can choose. */
export type Deliverer = Pick<Company, 'id' | 'name'>;
export type Person = {
  id: string;
  name: string;
  email: string;
  role: CompanyRole;
  active: boolean;
};
/** What a company decides for itself. `from` and `to` are the hours a new driver starts with. */
export type Settings = Base & { from: number; to: number };
export type Me = {
  id: string;
  name: string;
  role: Role;
  company: string | null;
  settings: Settings | null;
  /** Where a link for a new password goes. Null: this password is fixed. */
  mailbox: string | null;
};

export type Problem =
  | 'signed_out'
  | 'closed'
  | 'forbidden'
  | 'invalid'
  | 'not_found'
  | 'email_taken'
  | 'yourself'
  | 'changed'
  | 'no_time'
  | 'no_proof'
  | 'busy'
  | 'too_heavy'
  | 'outside'
  | 'taken'
  | 'no_driver'
  | 'fixed'
  | 'full'
  | 'slow'
  | 'unconfirmed'
  | 'failed';
