-- When a driver is planned to arrive, in minutes after midnight in Dubai.
alter table "order" add column start integer check (start between 0 and 1439);
alter table "order" add check (start is null or driver_id is not null);

-- What each driver drives, and when they work.
alter table "user"
  add column vehicle text not null default '',
  add column capacity integer not null default 0 check (capacity >= 0),
  add column shift_from integer not null default 480,
  add column shift_to integer not null default 1020,
  add check (0 <= shift_from and shift_from < shift_to and shift_to <= 1440);
grant update (vehicle, capacity, shift_from, shift_to) on "user" to app;
