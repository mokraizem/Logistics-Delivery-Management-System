import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { PLANS, ROLES } from '../shared/api.ts';
import { COSTS } from '../shared/finances.ts';
import type { InvoiceLine, Seller } from '../shared/invoice.ts';
import type { Hold, Size, Spot } from '../shared/load.ts';
import { EVENTS, STAGES } from '../shared/orders.ts';
import { PARCEL_EVENTS, STEPS } from '../shared/warehouse.ts';

const at = (name: string) => timestamp(name, { withTimezone: true });
const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const made = {
  createdAt: at('created_at').notNull().defaultNow(),
  updatedAt: at('updated_at').notNull().defaultNow(),
};

export const company = pgTable('company', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  plan: text({ enum: PLANS }).notNull().default('trial'),
  paidUntil: date('paid_until').notNull(),
  active: boolean().notNull().default(true),
  createdAt: at('created_at').notNull().defaultNow(),
  depot: text().notNull().default('Al Quoz'),
  traffic: integer().notNull().default(140),
  shiftFrom: integer('shift_from').notNull().default(480),
  shiftTo: integer('shift_to').notNull().default(1020),
  feeStart: integer('fee_start').notNull().default(25),
  feeKg: integer('fee_kg').notNull().default(50),
  feeMore: integer('fee_more').notNull().default(2),
  feeExample: boolean('fee_example').notNull().default(true),
  licence: text(),
  trn: text(),
  phone: text(),
  address: text(),
});

export const plan = pgTable('plan', {
  id: text({ enum: PLANS }).primaryKey(),
  price: integer().notNull(),
  people: integer(),
  vehicles: integer(),
  orders: integer(),
  example: boolean().notNull().default(true),
});

export const payment = pgTable('payment', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  at: at('at').notNull().defaultNow(),
  months: integer().notNull(),
  amount: integer().notNull(),
  paidFrom: date('paid_from').notNull(),
  paidUntil: date('paid_until').notNull(),
});

export const user = pgTable('user', {
  id: id(),
  name: text().notNull(),
  email: text().notNull(),
  emailVerified: boolean('email_verified').notNull().default(false),
  unconfirmed: boolean().notNull().default(false),
  image: text(),
  companyId: uuid('company_id'),
  role: text({ enum: ROLES }).notNull(),
  active: boolean().notNull().default(true),
  shiftFrom: integer('shift_from').notNull().default(480),
  shiftTo: integer('shift_to').notNull().default(1020),
  newsSeen: bigint('news_seen', { mode: 'number' }).notNull().default(0),
  ...made,
});

export const session = pgTable('session', {
  id: id(),
  token: text().notNull(),
  userId: text('user_id').notNull(),
  expiresAt: at('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  ...made,
});

export const account = pgTable('account', {
  id: id(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: at('access_token_expires_at'),
  refreshTokenExpiresAt: at('refresh_token_expires_at'),
  scope: text(),
  password: text(),
  ...made,
});

export const verification = pgTable('verification', {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: at('expires_at').notNull(),
  ...made,
});

export const attempt = pgTable('attempt', {
  key: text().primaryKey(),
  n: integer().notNull(),
  until: at('until').notNull(),
});

export const order = pgTable('order', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  customerId: text('customer_id'),
  customer: text().notNull(),
  phone: text().notNull(),
  town: text().notNull(),
  address: text().notNull(),
  goods: text().notNull(),
  kg: integer().notNull(),
  size: jsonb().$type<Size>(),
  minutes: integer().notNull(),
  day: date().notNull(),
  from: integer().notNull(),
  to: integer().notNull(),
  stage: text({ enum: STAGES }).notNull().default('waiting'),
  driverId: text('driver_id'),
  start: integer(),
  hold: text(),
  handlerId: text('handler_id'),
  code: text().notNull().default(sql`upper(left(replace(gen_random_uuid()::text, '-', ''), 12))`),
  createdAt: at('created_at').notNull().defaultNow(),
  fee: integer(),
  paidAt: at('paid_at'),
  invoiceId: bigint('invoice_id', { mode: 'number' }),
});

export const orderEvent = pgTable('order_event', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: integer('order_id').notNull(),
  at: at('at').notNull().defaultNow(),
  who: text().notNull(),
  what: text({ enum: EVENTS }).notNull(),
  note: text(),
  photo: bytes(),
  signature: text(),
});

export const address = pgTable('address', {
  id: uuid().primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull(),
  userId: text('user_id').notNull(),
  name: text().notNull(),
  phone: text().notNull(),
  town: text().notNull(),
  address: text().notNull(),
});

export const vehicle = pgTable('vehicle', {
  id: uuid().primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull(),
  name: text().notNull(),
  capacity: integer().notNull(),
  driverId: text('driver_id'),
  workshop: boolean().notNull().default(false),
  service: date(),
  hold: jsonb().$type<Hold>(),
});

export const load = pgTable(
  'load',
  {
    driverId: text('driver_id').notNull(),
    day: date().notNull(),
    companyId: uuid('company_id').notNull(),
    boxes: jsonb().$type<Spot[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.driverId, t.day] })],
);

export const warehouse = pgTable('warehouse', {
  id: uuid().primaryKey().defaultRandom(),
  companyId: uuid('company_id').notNull(),
  name: text().notNull(),
  town: text().notNull(),
  racks: integer().notNull(),
});

export const parcel = pgTable('parcel', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  warehouse: uuid('warehouse_id').notNull(),
  origin: uuid('origin_id'),
  order: integer('order_id'),
  name: text().notNull(),
  count: integer().notNull(),
  step: text({ enum: STEPS }).notNull().default('coming'),
  shelf: text(),
  day: date().notNull(),
  at: integer().notNull(),
  movedAt: at('moved_at').notNull().defaultNow(),
});

export const parcelEvent = pgTable('parcel_event', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  parcelId: integer('parcel_id').notNull(),
  at: at('at').notNull().defaultNow(),
  who: text().notNull(),
  what: text({ enum: PARCEL_EVENTS }).notNull(),
  note: text(),
});

export const cost = pgTable('cost', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  day: date().notNull(),
  kind: text({ enum: COSTS }).notNull(),
  amount: integer().notNull(),
  note: text(),
});

export const dayOff = pgTable('day_off', {
  driverId: text('driver_id').notNull(),
  day: date().notNull(),
  companyId: uuid('company_id').notNull(),
});

export const position = pgTable('position', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  driverId: text('driver_id').notNull(),
  at: at('at').notNull().defaultNow(),
  lon: doublePrecision().notNull(),
  lat: doublePrecision().notNull(),
  kmh: integer().notNull(),
  phone: boolean().notNull().default(false),
});

export const invoice = pgTable('invoice', {
  id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  companyId: uuid('company_id').notNull(),
  number: integer().notNull(),
  day: date().notNull().default(sql`current_date`),
  customerId: text('customer_id'),
  customer: text().notNull(),
  customerAddress: text('customer_address'),
  customerTrn: text('customer_trn'),
  seller: jsonb().$type<Seller>().notNull(),
  lines: jsonb().$type<InvoiceLine[]>().notNull(),
  rate: integer().notNull(),
});
