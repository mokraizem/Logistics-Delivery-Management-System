-- An invoice is written once and never changed, so it keeps a copy of everything that stands on it.
create table invoice (
  id bigint primary key generated always as identity,
  company_id uuid not null references company (id),
  number integer not null check (number > 0), -- counts on without a gap in each company
  day date not null default current_date,
  customer_id text references "user" (id),
  customer text not null,
  customer_address text,
  customer_trn text,
  seller jsonb not null,
  lines jsonb not null,
  rate integer not null check (rate in (0, 5)), -- percent VAT; 0 without a tax number
  unique (company_id, number)
);
create index on invoice (customer_id);
alter table invoice enable row level security;
create policy own_invoices on invoice for select to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and case current_setting('app.role', true)
    when 'company_admin' then true
    when 'customer' then customer_id = current_setting('app.user', true)
    else false
  end
);
create policy new_invoices on invoice for insert to app with check (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) = 'company_admin'
);
grant select, insert on invoice to app;

alter table "order"
  add column invoice_id bigint references invoice (id),
  add check (invoice_id is null or (stage = 'delivered' and fee is not null));
create index on "order" (invoice_id);

grant select (name, address, phone, trn) on company to app;

-- The companies of the demo are made up, and so is what stands on their invoices.
update company set address = 'Example Building, Street 1', phone = '+97140000000', trn = '100000000000000'
  where name in ('Marsa Road Delivery', 'Al Quoz Haulage') and trn is null and address is null;
