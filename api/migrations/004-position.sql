-- Where each vehicle was, and when. Kept for two hours: enough for the live map to look back one.
create table position (
  id bigint primary key generated always as identity,
  company_id uuid not null references company (id),
  driver_id text not null references "user" (id),
  at timestamptz not null default now(),
  lon double precision not null,
  lat double precision not null,
  kmh integer not null
);
create index on position (company_id, at);

-- Only those who plan may follow drivers.
alter table position enable row level security;
create policy own_positions on position for select to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) in ('company_admin', 'operations_manager', 'dispatcher')
);
grant select on position to app;
