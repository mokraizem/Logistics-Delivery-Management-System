create table company (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'trial' check (plan in ('trial', 'standard', 'premium')),
  paid_until date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- "user", session, account and verification have the columns Better Auth expects.
create table "user" (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid references company (id),
  role text not null check (role in (
    'super_admin', 'company_admin', 'operations_manager', 'dispatcher',
    'warehouse_manager', 'driver', 'customer'
  )),
  active boolean not null default true,
  -- Only the platform's own people belong to no company.
  check ((role = 'super_admin') = (company_id is null))
);
create index on "user" (company_id);

create table session (
  id text primary key default gen_random_uuid()::text,
  token text not null unique,
  user_id text not null references "user" (id) on delete cascade,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on session (user_id);

create table account (
  id text primary key default gen_random_uuid()::text,
  account_id text not null,
  provider_id text not null,
  user_id text not null references "user" (id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on account (user_id);

create table verification (
  id text primary key default gen_random_uuid()::text,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on verification (identifier);

-- Everything a company does goes through the login "app". It sees the rows of one company only,
-- even if a query in the API forgets to ask for that.
alter table "user" enable row level security;
create policy own_company on "user" to app
  using (company_id = nullif(current_setting('app.company', true), '')::uuid)
  with check (company_id = nullif(current_setting('app.company', true), '')::uuid);

grant select, insert, update (name, role, active, updated_at) on "user" to app;
grant insert on account to app;
