-- How often somebody tried something, such as signing in with a wrong password.
create table attempt (
  key text primary key,
  n integer not null,
  until timestamptz not null
);

-- These belong to the server alone. Without a policy no other login reads a row, whatever it is granted later.
alter table session enable row level security;
alter table account enable row level security;
alter table verification enable row level security;
alter table migration enable row level security;
alter table attempt enable row level security;
-- The one thing the login "app" does here: the password of a new person of its own company.
-- The inner query obeys the policy of "user".
create policy new_accounts on account for insert to app
  with check (exists (select from "user" u where u.id = user_id));

revoke all on schema public from public;
grant usage on schema public to app;
-- Neon can open a database to the web through these two logins. This app does not use that.
do $$
declare r text;
begin
  for r in select rolname from pg_roles where rolname in ('anonymous', 'authenticated') loop
    execute format('revoke all on all tables in schema public from %I', r);
    execute format('revoke all on schema public from %I', r);
  end loop;
end $$;
