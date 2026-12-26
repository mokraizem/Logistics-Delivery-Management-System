create table warehouse (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company (id),
  name text not null,
  town text not null,
  racks integer not null check (racks between 1 and 6)
);
create index on warehouse (company_id);

-- Goods that stay together on their way through a warehouse.
create table parcel (
  id integer primary key generated always as identity (start with 7001),
  company_id uuid not null references company (id),
  warehouse_id uuid not null references warehouse (id),
  -- The warehouse that sent it here.
  origin_id uuid references warehouse (id),
  order_id integer references "order" (id),
  name text not null,
  count integer not null check (count >= 0),
  step text not null default 'coming' check (step in ('coming', 'arrived', 'shelf', 'ready', 'sent')),
  shelf text,
  day date not null,
  at integer not null check (at between 0 and 1439),
  moved_at timestamptz not null default now(),
  check ((step = 'shelf') = (shelf is not null))
);
create index on parcel (company_id, step);
create index on parcel (order_id);
create unique index on parcel (warehouse_id, shelf) where shelf is not null;

create table parcel_event (
  id bigint primary key generated always as identity,
  parcel_id integer not null references parcel (id),
  at timestamptz not null default now(),
  who text not null,
  what text not null,
  note text
);
create index on parcel_event (parcel_id);

alter table warehouse enable row level security;
create policy staff_warehouses on warehouse to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in
    ('company_admin', 'operations_manager', 'dispatcher', 'warehouse_manager')
);
alter table parcel enable row level security;
create policy staff_parcels on parcel to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in
    ('company_admin', 'operations_manager', 'dispatcher', 'warehouse_manager')
);
-- A driver who sets off takes the goods of that order along. The inner query shows only their orders.
create policy own_parcels on parcel to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) = 'driver'
  and order_id in (select o.id from "order" o)
);
alter table parcel_event enable row level security;
create policy own_parcel_events on parcel_event to app
  using (exists (select from parcel p where p.id = parcel_id));

grant select, insert, update on warehouse, parcel to app;
grant select, insert on parcel_event to app;
