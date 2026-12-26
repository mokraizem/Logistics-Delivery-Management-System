-- What the driver brings back from the door: a signature, a photo, or both.
alter table order_event
  add column photo bytea,
  -- The strokes of the signature, as an SVG path on a sheet of 320 by 120.
  add column signature text;

-- Positions from a driver's phone. The simulator leaves these drivers alone.
alter table position add column phone boolean not null default false;
create policy own_phone on position for insert to app with check (
  company_id = nullif(current_setting('app.company', true), '')::uuid
  and current_setting('app.role', true) = 'driver'
  and driver_id = current_setting('app.user', true)
);
grant insert (company_id, driver_id, at, lon, lat, kmh, phone) on position to app;
