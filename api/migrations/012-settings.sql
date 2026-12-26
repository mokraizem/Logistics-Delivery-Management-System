-- What a company decides for itself: where its vehicles start, how full it expects the roads to be
-- (140 = 40% longer than on empty roads), and the usual hours of a new driver.
alter table company
  add column depot text not null default 'Al Quoz',
  add column traffic integer not null default 140 check (traffic between 100 and 250),
  add column shift_from integer not null default 480,
  add column shift_to integer not null default 1020,
  add check (shift_from >= 0 and shift_to <= 1440 and shift_to - shift_from >= 60);

-- Planning needs the first two, and everyone may see those of their own company only.
alter table company enable row level security;
create policy own_company on company for select to app
  using (id = nullif(current_setting('app.company', true), '')::uuid);
grant select (id, depot, traffic) on company to app;
