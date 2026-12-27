-- What a delivery costs a customer: `fee_start` up to `fee_kg` kilograms, and `fee_more` for each
-- further 10 kg. In AED. The first prices are examples until a Company Admin sets their own.
alter table company
  add column fee_start integer not null default 25 check (fee_start >= 0),
  add column fee_kg integer not null default 50 check (fee_kg >= 0),
  add column fee_more integer not null default 2 check (fee_more >= 0),
  add column fee_example boolean not null default true;
grant select (fee_start, fee_kg, fee_more, fee_example) on company to app;

-- The price an order was made with, so new prices do not change old orders. Orders from before have none.
alter table "order"
  add column fee integer check (fee >= 0),
  add column paid_at timestamptz,
  add check (paid_at is null or (stage = 'delivered' and fee is not null));
create index on "order" (company_id, day) where stage = 'delivered';

-- What a company spends, written down by its Company Admin.
create table cost (
  id bigint primary key generated always as identity,
  company_id uuid not null references company (id),
  day date not null,
  kind text not null check (kind in ('salaries', 'fuel', 'repairs', 'rent', 'tolls', 'other')),
  amount integer not null check (amount > 0), -- AED
  note text
);
create index on cost (company_id, day);
alter table cost enable row level security;
create policy own_costs on cost to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) = 'company_admin'
);
grant select, insert, delete on cost to app;
