-- How big the goods are, and how much room a vehicle has. Empty means: nobody measured it yet.
alter table "order" add column size jsonb;
alter table vehicle add column hold jsonb;

-- Where each piece stands in a vehicle, once someone has moved one by hand.
create table load (
  driver_id text not null references "user" (id),
  day date not null,
  company_id uuid not null references company (id),
  boxes jsonb not null,
  primary key (driver_id, day)
);

-- The warehouse loads what the office plans, so both see vehicles and change loads.
create policy warehouse_vehicles on vehicle for select to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) = 'warehouse_manager'
);
alter table load enable row level security;
create policy loaders on load to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in
    ('company_admin', 'operations_manager', 'dispatcher', 'warehouse_manager')
);
grant select, insert, update, delete on load to app;
