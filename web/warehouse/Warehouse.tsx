import { useMutation, useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { today } from '../../shared/api.ts';
import type { Team } from '../../shared/orders.ts';
import { PLACES } from '../../shared/places.ts';
import {
  against,
  type Warehouse as Building,
  canBuild,
  isOutgoing,
  MAX_RACKS,
  nextSpot,
  type Parcel,
  type Place,
  placeOf,
  type Shipment,
  type Spot,
  type Stock,
  shelvesOf,
} from '../../shared/warehouse.ts';
import { api, problemOf, queries, useMe } from '../api.ts';
import { night } from '../appearance.ts';
import { useText } from '../lang.tsx';
import { type Note, Panel } from '../lists/Lists.tsx';
import { minutesOf } from '../orders/minutes.ts';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import { Skyline, Sun } from '../scene/Scene.tsx';
import type { Aim, Hall, Shown } from './hall.ts';
import { ParcelPanel } from './ParcelPanel.tsx';
import css from './warehouse.module.css';

const KEY = ['orders', 'stock'];
const spotOf = ({ warehouse, step, shelf }: Spot): Spot => ({ warehouse, step, shelf });

type Open =
  | { is: 'parcel' | 'order'; id: number }
  | { is: 'expect'; order: number | null }
  | { is: 'building'; id: string | null }
  | null;
type Act = { path: string; method?: string; body: object };

export function Warehouse() {
  const text = useText();
  const t = text.warehouse;
  const { role } = useMe();
  const [chosen, setChosen] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [row, setRow] = useState<number | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [find, setFind] = useState('');
  const { data, error } = useQuery({
    queryKey: KEY,
    queryFn: () => api<Stock>('stock'),
    refetchInterval: 30_000,
  });
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
    enabled: role !== 'warehouse_manager',
  }).data;

  const here = data?.warehouses.find((w) => w.id === chosen) ?? data?.warehouses[0];
  const orders = useMemo(() => new Map(data?.orders.map((o) => [o.id, o])), [data]);
  const stageOf = (p: Parcel) => orders.get(p.order ?? 0)?.stage;
  const parcels = useMemo(
    () =>
      (data?.parcels ?? [])
        .filter((p) => p.warehouse === here?.id)
        .map((parcel) => ({
          parcel,
          place: placeOf(parcel, orders.get(parcel.order ?? 0)?.stage),
        })),
    [data, here?.id, orders],
  );
  const nameOf = (id: string | null) => data?.warehouses.find((w) => w.id === id)?.name ?? '';
  const say = ({ warehouse, step, shelf }: Spot) =>
    warehouse !== here?.id
      ? nameOf(warehouse)
      : shelf
        ? t.shelf(shelf)
        : t.place[step === 'sent' ? 'loaded' : step];

  const act = useMutation({
    mutationFn: ({ path, method = 'POST', body }: Act) => api(path, method, body),
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders'] }),
  });
  const refused = (e: unknown) => setNote({ text: text.problem[problemOf(e)], problem: true });

  async function go(parcel: Parcel, to: Spot) {
    // Shown at once; the list from the server follows.
    await queries.cancelQueries({ queryKey: KEY });
    queries.setQueryData<Stock>(
      KEY,
      (all) =>
        all && {
          ...all,
          parcels: all.parcels.map((p) => (p.id === parcel.id ? { ...p, ...to } : p)),
        },
    );
    await act.mutateAsync({
      path: `parcels/${parcel.id}/move`,
      body: { from: spotOf(parcel), to },
    });
  }
  async function move(id: number, to: Spot) {
    const parcel = data?.parcels.find((p) => p.id === id);
    if (!parcel || (['warehouse', 'step', 'shelf'] as const).every((k) => parcel[k] === to[k]))
      return;
    const problem = against(parcel, to, stageOf(parcel));
    if (problem) return setNote({ text: text.problem[problem], problem: true });
    const from = spotOf(parcel);
    const undo = async () => {
      try {
        await go({ ...parcel, ...to }, from);
        setNote({ text: text.board.undone });
      } catch (e) {
        refused(e);
      }
    };
    try {
      await go(parcel, to);
      // What came back from the road cannot be sent there again by a click.
      const back = from.step !== 'sent' || against({ ...parcel, ...to }, from) === null;
      setNote({ text: t.moved(parcel.name, say(to)), ...(back && { undo }) });
    } catch (e) {
      refused(e);
    }
  }
  function drop(id: number, to: Aim) {
    setHovered(null); // so that the result can be read
    if (!here) return;
    if (!('warehouse' in to)) move(id, { warehouse: here.id, ...to });
    else if (to.warehouse !== here.id)
      move(id, { warehouse: to.warehouse, step: 'coming', shelf: null });
  }
  const next = (parcel: Parcel) =>
    here ? nextSpot(parcel, data?.parcels ?? [], here.racks, stageOf(parcel)) : null;

  const lit = row ?? (open?.is === 'parcel' ? open.id : null);
  const over = parcels.find((p) => p.parcel.id === hovered)?.parcel;
  const inPanel = open?.is === 'parcel' && data?.parcels.find((p) => p.id === open.id);
  const rowOf = (p: Parcel) => ({
    lit: hovered === p.id || lit === p.id,
    onLight: (on: boolean) => setRow(on ? p.id : null),
    onOpen: () => setOpen({ is: 'parcel', id: p.id }),
    next: next(p),
    onNext: (to: Spot) => move(p.id, to),
  });

  const dayOf = (day: string) =>
    new Intl.DateTimeFormat(text.locale, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(day));
  const words = find.trim().toLowerCase();
  const incoming = parcels
    .filter(({ place }) => ['back', 'arrived', 'coming'].includes(place))
    .sort((a, b) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place));
  const stored = parcels
    .filter(
      ({ parcel: p, place }) =>
        place === 'shelf' &&
        `${p.name} ${p.shelf} ${p.order ?? ''} ${orders.get(p.order ?? 0)?.customer ?? ''}`
          .toLowerCase()
          .includes(words),
    )
    .sort((a, b) => sortOf(a.parcel) - sortOf(b.parcel));
  const leaving = (data?.orders ?? [])
    .filter((o) => isOutgoing(o, today()))
    // What still has to be done first.
    .sort((a, b) => Number(a.stage === 'moving') - Number(b.stage === 'moving'));
  // Put aside for an order that does not leave today.
  const waiting = parcels.filter(
    ({ parcel: p, place }) => place === 'ready' && !leaving.some((o) => o.id === p.order),
  );

  return (
    <main className={`${orderCss.page} ${css.page}`}>
      <div className={css.main}>
        <header className={css.top}>
          <Skyline className={css.city} />
          <Sun className={css.sun} />
          <div>
            <h1>{t.title}</h1>
            <p>{t.help}</p>
          </div>
          <nav aria-label={t.warehouses}>
            {data?.warehouses.map((w) => {
              const used = data.parcels.filter((p) => p.warehouse === w.id && p.shelf).length;
              const all = shelvesOf(w.racks).length;
              return (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={w === here}
                  data-warehouse={w.id}
                  data-over={(aim && 'warehouse' in aim && aim.warehouse === w.id) || undefined}
                  onClick={() => {
                    setChosen(w.id);
                    setOpen(null);
                  }}
                  onDoubleClick={() => canBuild(role) && setOpen({ is: 'building', id: w.id })}
                >
                  <Shed racks={w.racks} full={used / all} />
                  <b dir="auto">{w.name}</b>
                  <span>{t.full(used, all)}</span>
                </button>
              );
            })}
          </nav>
          <div className={css.actions}>
            {canBuild(role) && (
              <button type="button" onClick={() => setOpen({ is: 'building', id: null })}>
                {t.add}
              </button>
            )}
            {canBuild(role) && here && (
              <button type="button" onClick={() => setOpen({ is: 'building', id: here.id })}>
                {t.edit}
              </button>
            )}
            {here && (
              <button
                type="button"
                data-main
                onClick={() => setOpen({ is: 'expect', order: null })}
              >
                {t.expect}
              </button>
            )}
          </div>
        </header>
        {here && data ? (
          <>
            <section className={css.hall} aria-label={t.hall}>
              <View
                key={here.id}
                shown={{
                  ...{ racks: here.racks, now: data.now, signs: t.signs, parcels, lit },
                  open: open?.is === 'parcel' ? open.id : null,
                }}
                title={over ? t.number(over.id) : ''}
                onOpen={(id) =>
                  setOpen((was) => (id ? { is: 'parcel', id } : was?.is === 'parcel' ? null : was))
                }
                onHover={setHovered}
                onAim={setAim}
                onMove={drop}
                onNext={(id) => {
                  const it = data.parcels.find((p) => p.id === id);
                  const to = it && next(it);
                  if (to) move(id, to);
                }}
              />
              <div className={css.note}>
                <p role="status" data-problem={(!aim && note?.problem) || undefined}>
                  {aim
                    ? say({ warehouse: here.id, step: 'coming', shelf: null, ...aim })
                    : over
                      ? over.name + t.and + t.pieces(over.count)
                      : note?.text}
                </p>
                {note?.undo && !aim && (
                  <button type="button" onClick={note.undo}>
                    {text.board.undo}
                  </button>
                )}
              </div>
            </section>
            <div className={css.lists}>
              <section>
                <h2>
                  {t.in} <span>{incoming.length}</span>
                </h2>
                <ul>
                  {incoming.map(({ parcel: p, place }) => {
                    const late = p.day < today() || (p.day === today() && p.at < data.now);
                    const when = p.day > today() ? t.and + dayOf(p.day) : '';
                    return (
                      <Row key={p.id} parcel={p} {...rowOf(p)}>
                        {place !== 'coming' ? (
                          t.place[place]
                        ) : late ? (
                          <em>{t.late(p.at)}</em>
                        ) : (
                          t.due(p.at) + when
                        )}
                        {place === 'coming' && p.origin && t.and + t.from(nameOf(p.origin))}
                      </Row>
                    );
                  })}
                </ul>
                {incoming.length === 0 && <p>{t.noIn}</p>}
              </section>
              <section>
                <h2>
                  {t.stock} <span>{stored.length}</span>
                  <input
                    type="search"
                    aria-label={t.find}
                    placeholder={t.find}
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                  />
                </h2>
                <ul>
                  {stored.map(({ parcel: p }) => (
                    <Row key={p.id} parcel={p} {...rowOf(p)}>
                      {p.order && t.order(p.order)}
                    </Row>
                  ))}
                </ul>
                {stored.length === 0 && <p>{t.noStock}</p>}
              </section>
              <section>
                <h2>
                  {t.out} <span>{leaving.length}</span>
                </h2>
                <ul>
                  {leaving.map((o) => (
                    <Leaving
                      key={o.id}
                      order={o}
                      goods={data.parcels.filter((p) => p.order === o.id && p.count > 0)}
                      where={(p) =>
                        p.warehouse === here.id
                          ? p.shelf
                            ? t.shelf(p.shelf)
                            : t.place[placeOf(p, o.stage)]
                          : nameOf(p.warehouse)
                      }
                      rowOf={rowOf}
                      onOpen={() => setOpen({ is: 'order', id: o.id })}
                      onExpect={() => setOpen({ is: 'expect', order: o.id })}
                    />
                  ))}
                  {waiting.map(({ parcel: p }) => (
                    <Row key={p.id} parcel={p} {...rowOf(p)}>
                      {t.place.ready}
                      {p.order && t.and + t.order(p.order)}
                    </Row>
                  ))}
                </ul>
                {leaving.length + waiting.length === 0 && <p>{t.noOut}</p>}
              </section>
            </div>
          </>
        ) : (
          <p className={css.empty} role={error ? 'alert' : undefined}>
            {error ? text.problem[problemOf(error)] : data && t.none}
          </p>
        )}
      </div>
      {inPanel && here && (
        <ParcelPanel
          key={inPanel.id}
          parcel={inPanel}
          order={orders.get(inPanel.order ?? 0)}
          where={say(inPanel)}
          targets={(data?.warehouses ?? []).filter(
            (w) =>
              w.id !== inPanel.warehouse &&
              against(inPanel, { warehouse: w.id, step: 'coming', shelf: null }) === null,
          )}
          shelves={shelvesOf(here.racks).filter(
            (s) => !parcels.some(({ parcel: p }) => p.shelf === s),
          )}
          onMove={(to) => move(inPanel.id, to)}
          onOrder={(id) => setOpen({ is: 'order', id })}
          onNote={setNote}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.is === 'order' && (
        <OrderPage key={open.id} id={String(open.id)} team={team} onOpen={() => setOpen(null)} />
      )}
      {open?.is === 'expect' && here && (
        <Expect
          key={open.order}
          order={orders.get(open.order ?? 0)}
          onClose={() => setOpen(null)}
          onSave={async (body) => {
            await act.mutateAsync({ path: 'parcels', body: { ...body, warehouse: here.id } });
            setNote({ text: t.saved(body.name) });
          }}
        />
      )}
      {open?.is === 'building' && (
        <Build
          key={open.id}
          building={data?.warehouses.find((w) => w.id === open.id)}
          onClose={() => setOpen(null)}
          onSave={async (body) => {
            await act.mutateAsync(
              open.id
                ? { path: `warehouses/${open.id}`, method: 'PATCH', body }
                : { path: 'warehouses', body },
            );
            setNote({ text: t.saved(body.name) });
          }}
        />
      )}
    </main>
  );
}

const ORDER: Place[] = ['arrived', 'back', 'coming'];
/** B10 after B9. */
const sortOf = ({ shelf }: Parcel) =>
  (shelf?.charCodeAt(0) ?? 0) * 100 + Number(shelf?.slice(1) ?? 0);

type RowProps = {
  lit: boolean;
  onLight: (on: boolean) => void;
  onOpen: () => void;
  next: Spot | null;
  onNext: (to: Spot) => void;
};

function Row({
  parcel: p,
  lit,
  onLight,
  onOpen,
  next,
  onNext,
  children,
}: RowProps & { parcel: Parcel; children: React.ReactNode }) {
  const t = useText().warehouse;
  return (
    <li
      data-lit={lit || undefined}
      onMouseEnter={() => onLight(true)}
      onMouseLeave={() => onLight(false)}
    >
      {p.shelf && <i>{p.shelf}</i>}
      <button type="button" onClick={onOpen}>
        <bdi>{p.name}</bdi>
      </button>
      <span>
        {t.pieces(p.count)}
        {children && t.and}
        {children}
      </span>
      {next && next.step !== 'coming' && (
        <button type="button" data-next onClick={() => onNext(next)}>
          {t.next[next.step]}
        </button>
      )}
    </li>
  );
}

/** An order of today: when it leaves, with whom, and where its goods are. */
function Leaving({
  order: o,
  goods,
  where,
  rowOf,
  onOpen,
  onExpect,
}: {
  order: Shipment;
  goods: Parcel[];
  where: (p: Parcel) => string;
  rowOf: (p: Parcel) => RowProps;
  onOpen: () => void;
  onExpect: () => void;
}) {
  const text = useText();
  const t = text.warehouse;
  return (
    <li className={css.leaving} data-stage={o.stage}>
      <button type="button" onClick={onOpen}>
        <bdi>{o.customer}</bdi>
      </button>
      <span>{t.leaves(o.start ?? 0, o.driver ?? '')}</span>
      {goods.length === 0 && o.stage === 'assigned' && (
        <div>
          <em>{t.missing}</em>
          <button type="button" data-next onClick={onExpect}>
            {t.expect}
          </button>
        </div>
      )}
      {goods.length > 0 && (
        <ul>
          {goods.map((p) => (
            <Row key={p.id} parcel={{ ...p, shelf: null }} {...rowOf(p)}>
              {where(p)}
            </Row>
          ))}
        </ul>
      )}
    </li>
  );
}

function Expect({
  order,
  onSave,
  onClose,
}: {
  order?: Shipment;
  onSave: (body: Pick<Parcel, 'name' | 'count' | 'order' | 'day' | 'at'>) => Promise<void>;
  onClose: () => void;
}) {
  const text = useText();
  const t = text.warehouse;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Panel
      title={t.expect}
      problem={problem}
      busy={busy}
      onClose={onClose}
      onSave={async (form) => {
        setBusy(true);
        try {
          await onSave({
            name: String(form.get('name')),
            count: Number(form.get('count')),
            order: Number(form.get('order')) || null,
            day: String(form.get('day')),
            at: minutesOf(form.get('at')),
          });
          onClose();
        } catch (e) {
          setProblem(text.problem[problemOf(e)]);
          setBusy(false);
        }
      }}
    >
      <label>
        {t.what}
        <input name="name" required minLength={2} maxLength={200} defaultValue={order?.goods} />
      </label>
      <label>
        {t.count}
        <input name="count" type="number" required min={1} max={99_999} defaultValue={1} />
      </label>
      <label>
        {t.forOrder}
        <input name="order" type="number" min={1} defaultValue={order?.id} />
      </label>
      <label>
        {t.day}
        <input name="day" type="date" required defaultValue={today()} />
      </label>
      <label>
        {t.at}
        <input name="at" type="time" required defaultValue="12:00" />
      </label>
    </Panel>
  );
}

function Build({
  building,
  onSave,
  onClose,
}: {
  building?: Building;
  onSave: (body: Omit<Building, 'id'>) => Promise<void>;
  onClose: () => void;
}) {
  const text = useText();
  const t = text.warehouse;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Panel
      title={building ? t.edit : t.add}
      problem={problem}
      busy={busy}
      onClose={onClose}
      onSave={async (form) => {
        setBusy(true);
        try {
          await onSave({
            name: String(form.get('name')),
            town: String(form.get('town')),
            racks: Number(form.get('racks')),
          });
          onClose();
        } catch (e) {
          setProblem(text.problem[problemOf(e)]);
          setBusy(false);
        }
      }}
    >
      <label>
        {t.name}
        <input name="name" required minLength={2} maxLength={80} defaultValue={building?.name} />
      </label>
      <label>
        {text.orders.columns.town}
        <select name="town" defaultValue={building?.town}>
          {Object.keys(PLACES).map((town) => (
            <option key={town} value={town}>
              {text.place(town)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.racks}
        <input
          name="racks"
          type="number"
          required
          min={1}
          max={MAX_RACKS}
          defaultValue={building?.racks ?? 2}
        />
      </label>
    </Panel>
  );
}

/** A warehouse on the street: a gate for each rack, filled as high as its shelves are. */
function Shed({ racks, full }: { racks: number; full: number }) {
  const wide = racks * 17 + 9;
  return (
    <svg width={wide} height="42" viewBox={`0 0 ${wide} 42`} aria-hidden="true">
      <path data-part="wall" d={`M0 42V12L${wide / 2} 2l${wide / 2} 10v30z`} />
      <path data-part="band" d={`M0 13h${wide}v4H0z`} />
      {Array.from({ length: racks }, (_, i) => i * 17 + 6).map((x) => (
        <g key={x}>
          <path data-part="gate" d={`M${x} 22h14v20H${x}z`} />
          <path data-part="goods" d={`M${x} ${42 - full * 20}h14V42H${x}z`} />
          <path data-part="line" d={`M${x} 27h14M${x} 32h14M${x} 37h14`} />
        </g>
      ))}
    </svg>
  );
}

type Hands = Parameters<typeof import('./hall.ts').startHall>[3];

/** Three.js arrives with this page only. Without WebGL the lists and their buttons still do everything. */
function View({ shown, title, ...hands }: { shown: Shown; title: string } & Hands) {
  const t = useText().warehouse;
  const canvas = useRef<HTMLCanvasElement>(null);
  const hall = useRef<Hall>(null);
  const still = useReducedMotion() ?? false;
  const latest = useRef({ shown, hands });
  latest.current = { shown, hands };

  useEffect(() => {
    let gone = false;
    import('./hall.ts')
      .then(async ({ startHall }) => {
        // Order numbers are painted once, so their font has to be there.
        await document.fonts.load('700 88px "Overpass Variable"');
        if (gone || !canvas.current) return;
        hall.current = startHall(canvas.current, still, night.get(), {
          onOpen: (id) => latest.current.hands.onOpen(id),
          onHover: (id) => latest.current.hands.onHover(id),
          onAim: (aim) => latest.current.hands.onAim(aim),
          onMove: (id, to) => latest.current.hands.onMove(id, to),
          onNext: (id) => latest.current.hands.onNext(id),
        });
        hall.current.show(latest.current.shown);
      })
      .catch(() => {
        if (canvas.current) canvas.current.hidden = true;
      });
    const stop = night.on('change', (t) => hall.current?.setTime(t));
    return () => {
      gone = true;
      stop();
      hall.current?.stop();
      hall.current = null;
    };
  }, [still]);
  const { racks, now, signs, parcels, open, lit } = shown;
  useEffect(() => {
    hall.current?.show({ racks, now, signs, parcels, open, lit });
  }, [racks, now, signs, parcels, open, lit]);

  return (
    <>
      <canvas ref={canvas} title={title} />
      <button type="button" className={css.reset} onClick={() => hall.current?.reset()}>
        {t.reset}
      </button>
    </>
  );
}
