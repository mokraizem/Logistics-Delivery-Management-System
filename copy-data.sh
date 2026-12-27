#!/bin/bash
# Copies everything saved in the app on this PC to the online database, and replaces what is there.
# That includes passwords: the online ones go back to those of this PC, the Super Admin's too.
# docker compose cp copy-data.sh db:/tmp/copy-data.sh
# docker compose exec db bash /tmp/copy-data.sh
set -euo pipefail
echo 'This replaces everything online: orders, registered people, and every password, also the Super Admin'"'"'s.'
echo 'Press Ctrl+C to stop.'
read -rsp 'Paste the value of DATABASE_URL_UNPOOLED and press Enter: ' online
echo
[[ $online == postgres* ]] || { echo 'That is not a database address. Nothing was changed.'; exit 1; }

# All or nothing: when a line fails, the online database stays as it was.
{
  cat <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app') then
    execute format('create role app login password %L', gen_random_uuid()::text || gen_random_uuid());
  end if;
end $$;
set client_min_messages = warning;
drop schema public cascade;
SQL
  # Who is signed in and where vehicles were a minute ago stay on the PC.
  pg_dump -U owner -d logistics -n public --no-owner \
    --exclude-table=spatial_ref_sys --exclude-table-data=session --exclude-table-data=position
  echo 'grant usage on schema public to app;'
} | psql "$online" --quiet --single-transaction -v ON_ERROR_STOP=1 >/dev/null

# Dumps empty the search path, so count in a new connection.
psql "$online" -Atc "select 'Copied: ' || (select count(*) from \"user\") || ' accounts, ' || (select count(*) from \"order\") || ' orders'"
