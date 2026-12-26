-- The places a customer gets deliveries at.
create table address (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company (id),
  user_id text not null references "user" (id),
  name text not null,
  phone text not null,
  town text not null,
  address text not null
);
create index on address (user_id);

alter table address enable row level security;
create policy own_addresses on address to app using (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and user_id = current_setting('app.user', true)
);
grant select, insert, update, delete on address to app;

-- The last event of their orders that a customer has read about.
alter table "user" add column news_seen bigint not null default 0;
grant update (news_seen) on "user" to app;
