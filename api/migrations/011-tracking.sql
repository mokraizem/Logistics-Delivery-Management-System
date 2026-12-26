-- What someone without an account opens to follow a delivery: 48 random bits, so nobody can guess one.
alter table "order" add column code text not null unique
  default upper(left(replace(gen_random_uuid()::text, '-', ''), 12));
