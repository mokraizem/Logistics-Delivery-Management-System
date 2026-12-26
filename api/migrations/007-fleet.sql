-- Vehicles used to be two fields of their driver. Now they are the company's, and change hands.
create table vehicle (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company (id),
  name text not null,
  capacity integer not null check (capacity > 0),
  driver_id text unique references "user" (id),
  workshop boolean not null default false,
  -- When it has to be serviced next.
  service date,
  check (not workshop or driver_id is null)
);
create index on vehicle (company_id);
insert into vehicle (company_id, name, capacity, driver_id)
  select company_id, vehicle, greatest(capacity, 1), id from "user"
  where vehicle <> '' and role = 'driver' and company_id is not null;
alter table "user" drop column vehicle, drop column capacity;

create table day_off (
  driver_id text not null references "user" (id),
  day date not null,
  company_id uuid not null references company (id),
  primary key (driver_id, day)
);

-- Those who plan change the fleet; a driver sees the vehicle they drive.
alter table vehicle enable row level security;
create policy planners_vehicles on vehicle to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in ('company_admin', 'operations_manager', 'dispatcher')
);
create policy own_vehicle on vehicle for select to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and driver_id = current_setting('app.user', true)
);
alter table day_off enable row level security;
create policy planners_days_off on day_off to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in ('company_admin', 'operations_manager', 'dispatcher')
);
grant select, insert, update on vehicle to app;
grant select, insert, delete on day_off to app;
