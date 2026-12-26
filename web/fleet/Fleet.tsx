import { useMutation, useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { type CSSProperties, useState } from 'react';
import {
  Button,
  type DropOperation,
  GridList,
  GridListItem,
  useDragAndDrop,
} from 'react-aria-components';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import {
  type FleetDriver,
  type Fleet as FleetState,
  isTruck,
  type Post,
  type Vehicle,
} from '../../shared/fleet.ts';
import { api, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import { type Note, Panel } from '../lists/Lists.tsx';
import panel from '../lists/lists.module.css';
import { Together, together } from '../lists/Together.tsx';
import { minutesOf } from '../orders/minutes.ts';
import { Skyline, Van } from '../scene/Scene.tsx';
import css from './fleet.module.css';
import { Shift } from './Shift.tsx';

const YARD: Post = { driver: null, workshop: false };
const WORKSHOP: Post = { driver: null, workshop: true };
const HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
/** Days before a service when it starts to show. */
const SOON = 7;

const numberOf = (v: Vehicle) => v.name.replace(/\D/g, '') || v.name.slice(0, 2);
const postOf = ({ driver, workshop }: Vehicle): Post => ({ driver, workshop });

export function Fleet() {
  const text = useText();
  const t = text.fleet;
  const [open, setOpen] = useState<string | null>(null); // a vehicle, a driver, or 'new'
  const [note, setNote] = useState<Note>(null);
  const { data, error } = useQuery({
    queryKey: ['fleet'],
    queryFn: () => api<FleetState>('fleet'),
    refetchInterval: 30_000,
  });
  const vehicles = data?.vehicles ?? [];
  const drivers = data?.drivers ?? [];

  const save = useMutation({
    mutationFn: ({
      path,
      method = 'POST',
      body,
    }: {
      path: string;
      method?: string;
      body: object;
    }) => api(path, method, body),
    onSettled: () => {
      queries.invalidateQueries({ queryKey: ['board'] });
      queries.invalidateQueries({ queryKey: ['orders', 'loads'] });
      return queries.invalidateQueries({ queryKey: ['fleet'] });
    },
  });
  const refused = (e: unknown) => setNote({ text: text.problem[problemOf(e)], problem: true });

  async function move(id: string, to: Post) {
    const it = vehicles.find((v) => v.id === id);
    if (!it || (it.driver === to.driver && it.workshop === to.workshop)) return;
    const from = postOf(it);
    const theirs = to.driver ? vehicles.find((v) => v.driver === to.driver) : undefined;
    const go = (vehicle: string, from: Post, to: Post) =>
      save.mutateAsync({ path: `vehicles/${vehicle}/move`, body: { from, to } });
    const undo = async () => {
      try {
        if (theirs && !from.driver) {
          // Their own vehicle comes back, which sends this one to the yard.
          await go(theirs.id, YARD, to);
          if (from.workshop) await go(id, YARD, from);
        } else await go(id, to, from);
        setNote({ text: text.board.undone });
      } catch (e) {
        refused(e);
      }
    };
    try {
      await go(id, from, to);
      const driver = drivers.find((d) => d.id === to.driver);
      setNote({
        text: driver
          ? t.given(it.name, driver.name)
          : to.workshop
            ? t.repaired(it.name)
            : t.parked(it.name),
        undo,
      });
    } catch (e) {
      refused(e);
    }
  }

  function work(d: FleetDriver, from: number, to: number, undo?: () => void) {
    save.mutate(
      { path: `drivers/${d.id}/shift`, method: 'PATCH', body: { from, to } },
      {
        onSuccess: () => {
          setNote({ text: t.works(d.name, from, to), undo });
          setOpen(null);
        },
        onError: (e) => {
          if (open !== d.id) refused(e);
        },
      },
    );
  }
  /** Shown at once while it is being saved. */
  const hoursOf = (d: FleetDriver) => {
    const { path, body } = save.variables ?? {};
    const saving = save.isPending && path === `drivers/${d.id}/shift`;
    return saving ? (body as { from: number; to: number }) : { from: d.from, to: d.to };
  };

  const show = (id: string | null) => {
    save.reset();
    setOpen(id);
  };
  const vehicle = vehicles.find((v) => v.id === open);
  const driver = drivers.find((d) => d.id === open);
  const problem = open && save.error ? text.problem[problemOf(save.error)] : null;
  const week = (d: FleetDriver) => (
    <Week
      driver={d}
      days={data?.days ?? []}
      onToggle={(day, off, name) =>
        save.mutate(
          { path: `drivers/${d.id}/off`, body: { day, off } },
          {
            onSuccess: () => setNote({ text: (off ? t.isOff : t.isIn)(d.name, name) }),
            onError: (e) => open !== d.id && refused(e),
          },
        )
      }
    />
  );

  return (
    <main className={`${panel.page} ${css.page}`}>
      <div className={css.main}>
        <header className={css.scene}>
          <Skyline className={css.city} />
          <i className={css.sun} aria-hidden="true" />
          <div>
            <h1>{t.title}</h1>
            <p>{t.help}</p>
          </div>
          <p role="status" data-problem={error || note?.problem || undefined}>
            {error ? text.problem[problemOf(error)] : note?.text}
          </p>
          {note?.undo && (
            <button type="button" onClick={note.undo} disabled={save.isPending}>
              {text.lists.undo}
            </button>
          )}
          <button type="button" data-main onClick={() => show('new')}>
            {t.add}
          </button>
        </header>
        <div className={css.depot}>
          <Bays
            name={t.yard}
            vehicles={vehicles.filter((v) => !v.workshop)}
            drivers={drivers}
            open={open}
            empty={data ? t.empty : ''}
            onOpen={show}
            onDrop={(id) => move(id, YARD)}
          />
          <Bays
            name={t.workshop}
            vehicles={vehicles.filter((v) => v.workshop)}
            drivers={drivers}
            open={open}
            empty={t.noneInWorkshop}
            lift
            onOpen={show}
            onDrop={(id) => move(id, WORKSHOP)}
          />
        </div>
        <div className={css.plan}>
          <div className={css.head}>
            <h2>
              {t.drivers} <span>{drivers.length}</span>
            </h2>
            <p aria-hidden="true">
              {HOURS.map((h) => (
                <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
                  {h}
                </span>
              ))}
            </p>
            <small>{t.week}</small>
          </div>
          <div className={css.rows} style={{ '--now': (data?.now ?? 0) / 1440 } as CSSProperties}>
            <Drivers
              drivers={drivers}
              vehicles={vehicles}
              now={data?.now ?? 0}
              open={open}
              onOpen={show}
              onDrop={move}
            />
            <div className={css.lanes}>
              {drivers.map((d) => (
                <Shift
                  key={d.id}
                  driver={d}
                  hours={hoursOf(d)}
                  title={t.works(d.name, d.from, d.to)}
                  onOpen={() => show(d.id)}
                  onChange={({ from, to }) => work(d, from, to, () => work(d, d.from, d.to))}
                />
              ))}
              {data && <hr />}
            </div>
            <div className={css.weeks}>
              {drivers.map((d) => (
                <div key={d.id}>{week(d)}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <AnimatePresence>
        {(vehicle || open === 'new') && (
          <Panel
            key={open}
            title={vehicle?.name ?? t.add}
            busy={save.isPending}
            problem={problem}
            onClose={() => show(null)}
            onSave={(form) => {
              const name = String(form.get('name'));
              const body = {
                name,
                capacity: Number(form.get('capacity')),
                service: String(form.get('service')) || null,
                hold: together(form, ['length', 'width', 'height']),
              };
              save.mutate(
                vehicle
                  ? { path: `vehicles/${vehicle.id}`, method: 'PATCH', body }
                  : { path: 'vehicles', body },
                {
                  onSuccess: () => {
                    setNote({ text: (vehicle ? text.lists.saved : text.lists.added)(name) });
                    setOpen(null);
                  },
                },
              );
            }}
          >
            <Van
              width={isTruck(vehicle?.capacity ?? 0) ? 170 : 116}
              big={isTruck(vehicle?.capacity ?? 0)}
            />
            <label>
              {t.name}
              <input
                name="name"
                dir="auto"
                defaultValue={vehicle?.name}
                minLength={2}
                maxLength={40}
                required
              />
            </label>
            <label>
              {t.capacity}
              <input
                name="capacity"
                type="number"
                min={1}
                max={40000}
                defaultValue={vehicle?.capacity ?? 1200}
                required
              />
            </label>
            <label>
              {t.nextService}
              <input name="service" type="date" defaultValue={vehicle?.service ?? ''} />
            </label>
            <Together title={t.inside} fields={t.insides} values={vehicle?.hold} />
          </Panel>
        )}
        {driver && (
          <Panel
            key={open}
            title={driver.name}
            busy={save.isPending}
            problem={problem}
            onClose={() => show(null)}
            onSave={(form) => {
              const { from, to } = driver;
              work(driver, minutesOf(form.get('from')), minutesOf(form.get('to')) || 1440, () =>
                work(driver, from, to),
              );
            }}
          >
            <label>
              {t.from}
              <input name="from" type="time" defaultValue={clock(driver.from)} required />
            </label>
            <label>
              {t.to}
              <input name="to" type="time" defaultValue={clock(driver.to % 1440)} required />
            </label>
            {t.week}
            {week(driver)}
          </Panel>
        )}
      </AnimatePresence>
    </main>
  );
}

const dragged = (vehicle: string) => [{ vehicle }];

/** A row of doors. A door stands open while its vehicle is out with a driver. */
function Bays({
  name,
  vehicles,
  drivers,
  open,
  empty,
  lift,
  onOpen,
  onDrop,
}: {
  name: string;
  vehicles: Vehicle[];
  drivers: FleetDriver[];
  open: string | null;
  empty: string;
  /** The workshop: vehicles stand on a lift. */
  lift?: boolean;
  onOpen: (id: string) => void;
  onDrop: (vehicle: string) => void;
}) {
  const text = useText();
  const t = text.fleet;
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].flatMap((id) => dragged(String(id))),
    acceptedDragTypes: ['vehicle'],
    getDropOperation: () => 'move',
    async onRootDrop(e) {
      for (const item of e.items) if (item.kind === 'text') onDrop(await item.getText('vehicle'));
    },
  });
  const day = new Intl.DateTimeFormat(text.locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const soon = new Date(Date.parse(today()) + SOON * 86_400_000).toISOString().slice(0, 10);
  return (
    <section className={lift ? css.workshop : css.yard}>
      <h2>
        {name} <span>{vehicles.length}</span>
      </h2>
      <GridList
        aria-label={name}
        layout="grid"
        items={vehicles}
        dependencies={[text, drivers, open]}
        dragAndDropHooks={dragAndDropHooks}
        onAction={(id) => onOpen(String(id))}
        renderEmptyState={() => <p>{empty}</p>}
      >
        {(v) => {
          const out = drivers.find((d) => d.id === v.driver);
          const service = v.service && day.format(new Date(v.service));
          return (
            <GridListItem
              textValue={out ? `${v.name}, ${out.name}` : v.name}
              className={css.bay ?? ''}
              data-out={out ? true : undefined}
              data-open={open === v.id || undefined}
            >
              <Button slot="drag" aria-label={t.drag(v.name)} />
              <b dir="auto">{v.name}</b>
              <i>
                {out ? (
                  <bdi>{out.name}</bdi>
                ) : (
                  <Van
                    width={isTruck(v.capacity) ? 96 : 68}
                    big={isTruck(v.capacity)}
                    text={numberOf(v)}
                  />
                )}
              </i>
              <small data-due={(v.service && v.service <= today()) || undefined}>
                {v.service && service && v.service <= soon
                  ? v.service < today()
                    ? t.due(service)
                    : t.service(service)
                  : t.carries(v.capacity)}
              </small>
            </GridListItem>
          );
        }}
      </GridList>
    </section>
  );
}

/** Everyone who drives, with what they drive. Drop a vehicle on them, or drag theirs away. */
function Drivers({
  drivers,
  vehicles,
  now,
  open,
  onOpen,
  onDrop,
}: {
  drivers: FleetDriver[];
  vehicles: Vehicle[];
  now: number;
  open: string | null;
  onOpen: (id: string) => void;
  onDrop: (vehicle: string, to: Post) => void;
}) {
  const text = useText();
  const t = text.fleet;
  const of = (driver: string) => vehicles.find((v) => v.driver === driver);
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].flatMap((id) => dragged(of(String(id))?.id ?? '')),
    acceptedDragTypes: ['vehicle'],
    getDropOperation: (target): DropOperation => (target.type === 'item' ? 'move' : 'cancel'),
    async onItemDrop(e) {
      for (const item of e.items)
        if (item.kind === 'text')
          onDrop(await item.getText('vehicle'), { driver: String(e.target.key), workshop: false });
    },
  });
  return (
    <GridList
      aria-label={t.drivers}
      className={css.drivers ?? ''}
      items={drivers}
      dependencies={[text, vehicles, open, now]}
      dragAndDropHooks={dragAndDropHooks}
      onAction={(id) => onOpen(String(id))}
      renderEmptyState={() => <p>{t.noDrivers}</p>}
    >
      {(d) => {
        const v = of(d.id);
        const off = d.off.includes(today());
        const left = d.to - Math.max(now, d.from);
        return (
          <GridListItem
            textValue={d.name}
            className={css.driver ?? ''}
            data-open={open === d.id || undefined}
            data-off={off || undefined}
          >
            <Button slot="drag" aria-label={t.drag(v?.name ?? t.noVehicle)} isDisabled={!v}>
              {v && <Van width={58} big={isTruck(v.capacity)} text={numberOf(v)} />}
            </Button>
            <b dir="auto">{d.name}</b>
            <span>{off ? text.board.off : left > 0 ? t.left(left) : t.over}</span>
            <span dir="auto">{v?.name ?? t.noVehicle}</span>
          </GridListItem>
        );
      }}
    </GridList>
  );
}

/** Seven days from today. A click gives the day off, or takes it back. */
function Week({
  driver: d,
  days,
  onToggle,
}: {
  driver: FleetDriver;
  days: string[];
  onToggle: (day: string, off: boolean, name: string) => void;
}) {
  const text = useText();
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(text.locale, { ...options, timeZone: 'UTC' });
  const short = format({ weekday: 'narrow' });
  const full = format({ weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className={css.week}>
      {days.map((day) => {
        const off = d.off.includes(day);
        const date = new Date(day);
        const name = full.format(date);
        const says = (off ? text.fleet.isOff : text.fleet.isIn)(d.name, name);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={off}
            aria-label={says}
            title={says}
            onClick={() => onToggle(day, !off, name)}
          >
            <small>{short.format(date)}</small>
            {date.getUTCDate()}
          </button>
        );
      })}
    </div>
  );
}
