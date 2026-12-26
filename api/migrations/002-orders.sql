create table "order" (
  id integer primary key generated always as identity (start with 48201),
  company_id uuid not null references company (id),
  -- The account that may follow this order, if the customer has one.
  customer_id text references "user" (id),
  customer text not null,
  phone text not null,
  town text not null,
  address text not null,
  goods text not null,
  kg integer not null check (kg > 0),
  minutes integer not null check (minutes > 0),
  day date not null,
  "from" integer not null,
  "to" integer not null,
  stage text not null default 'waiting'
    check (stage in ('waiting', 'assigned', 'moving', 'delivered', 'held', 'cancelled')),
  driver_id text references "user" (id),
  hold text,
  created_at timestamptz not null default now(),
  check (0 <= "from" and "from" < "to" and "to" <= 1440),
  check (stage not in ('assigned', 'moving', 'delivered') or driver_id is not null),
  check (stage <> 'waiting' or driver_id is null)
);
create index on "order" (company_id, day);
create index on "order" (driver_id);
create index on "order" (customer_id);

create table order_event (
  id bigint primary key generated always as identity,
  order_id integer not null references "order" (id),
  at timestamptz not null default now(),
  who text not null,
  what text not null,
  note text
);
create index on order_event (order_id);

-- Drivers see the orders they carry, customers the orders they follow, everyone else the company's.
alter table "order" enable row level security;
create policy own_orders on "order" to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and case current_setting('app.role', true)
    when 'driver' then driver_id = current_setting('app.user', true)
    when 'customer' then customer_id = current_setting('app.user', true)
    else current_setting('app.role', true) in
      ('company_admin', 'operations_manager', 'dispatcher', 'warehouse_manager')
  end
);

-- The inner query obeys the policy above, so an event is visible when its order is.
alter table order_event enable row level security;
create policy own_events on order_event to app
  using (exists (select from "order" o where o.id = order_id));

grant select, insert, update on "order" to app;
grant select, insert on order_event to app;
