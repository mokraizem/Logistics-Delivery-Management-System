-- Who takes care of an order that has a problem. It stays after the problem is solved, as the answer to "who did it".
alter table "order" add column handler_id text references "user" (id);
