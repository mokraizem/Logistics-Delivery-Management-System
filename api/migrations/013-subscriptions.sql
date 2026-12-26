-- What each plan costs and allows. A Super Admin changes these; no number means no limit.
-- The first prices and limits are examples until somebody sets real ones.
create table plan (
  id text primary key check (id in ('trial', 'standard', 'premium')),
  price integer not null check (price >= 0), -- AED a month
  people integer check (people > 0),
  vehicles integer check (vehicles > 0),
  orders integer check (orders > 0), -- a month
  example boolean not null default true
);
insert into plan (id, price, people, vehicles, orders) values
  ('trial', 0, 15, 5, 300),
  ('standard', 900, 50, 20, 3000),
  ('premium', 2400, null, null, null);
alter table company add foreign key (plan) references plan (id);

-- Money a company paid for its subscription, written down by a Super Admin.
create table payment (
  id bigint primary key generated always as identity,
  company_id uuid not null references company (id),
  at timestamptz not null default now(),
  months integer not null check (months > 0),
  amount integer not null check (amount >= 0),
  paid_from date not null, -- the end date before this payment, to take it back
  paid_until date not null
);
create index on payment (company_id);
-- The login "app" gets neither table: the API reads them for the right people.
alter table plan enable row level security;
alter table payment enable row level security;
