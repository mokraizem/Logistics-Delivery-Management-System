-- People who made their own account confirm their email first, once the server can send any.
-- Whoever registered before this had no way to do so.
alter table "user" add unconfirmed boolean not null default false;
