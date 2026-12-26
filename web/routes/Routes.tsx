import { useQuery } from '@tanstack/react-query';
import { animate } from 'animejs';
import { type Map as MapLibre, MercatorCoordinate } from 'maplibre-gl';
import { animate as slide, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  DropIndicator,
  type DropOperation,
  type DroppableCollectionInsertDropEvent,
  GridList,
  GridListItem,
  useDragAndDrop,
} from 'react-aria-components';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import type { BoardDay, Team } from '../../shared/orders.ts';
import { BASE } from '../../shared/places.ts';
import { road } from '../../shared/roads.ts';
import { api, problemOf } from '../api.ts';
import { type Driver, driveMinutes, judge, type Order, place } from '../board/plan.ts';
import { Mark } from '../board/Slip.tsx';
import { boardQuery, usePlan } from '../board/use-plan.ts';
import { useText } from '../lang.tsx';
import { draw, type LonLat, spot } from '../map/chart.ts';
import mapCss from '../map/map.module.css';
import { Pin, useChart } from '../map/use-chart.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import { Skyline, useWheels, Van } from '../scene/Scene.tsx';
import {
  bestOrder,
  detour,
  driving,
  type Route,
  routeOf,
  score,
  timesFor,
  withStop,
} from './route.ts';
import css from './routes.module.css';

const NONE = new Set<number>();
const VAN = 72;

export function Routes() {
  const text = useText();
  const [day, setDay] = useState(today);
  const { data, error } = useQuery(boardQuery(day));
  if (data) return <Plan key={day} data={data} onDay={setDay} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

function Plan({ data, onDay }: { data: BoardDay; onDay: (day: string) => void }) {
  const text = useText();
  const t = text.routes;
  const { orders, drivers: all, now, past, note, commit, undo, refuse } = usePlan(data);
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
  }).data;
  /** Stops that keep their time. Only here, while someone plans; not saved. */
  const [locked, setLocked] = useState(NONE);
  const [picked, setPicked] = useState<string | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  /** The stop that the map looks at. */
  const [near, setNear] = useState<{ town: string } | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const drivers = all.filter((d) => d.vehicle && !d.off);
  const routes = useMemo(
    () =>
      new Map(
        all.map((d) => {
          const route = routeOf(orders, d, now);
          const best = bestOrder(route, locked);
          return [d.id, { route, best, ...gain(route, best, locked) }];
        }),
      ),
    [all, orders, now, locked],
  );
  // Whoever can save most comes first, until someone else is chosen.
  const byGain = [...drivers].sort(
    (a, b) =>
      (routes.get(b.id)?.minutes ?? 0) - (routes.get(a.id)?.minutes ?? 0) ||
      (routes.get(b.id)?.route.open.length ?? 0) - (routes.get(a.id)?.route.open.length ?? 0),
  );
  const first = useRef(byGain[0]?.id);
  const driver = drivers.find((d) => d.id === (picked ?? first.current)) ?? byGain[0];
  const shown = driver && routes.get(driver.id);
  const waiting = orders.filter((o) => o.stage === 'waiting').sort((a, b) => a.to - b.to);

  /** Gives a driver these stops in this order, or says why it cannot be. */
  function follow(d: Driver, stops: Route['open'], keep = locked) {
    const route = routes.get(d.id)?.route;
    if (!route) return;
    const slots = timesFor(route, stops, keep);
    const { problem } = judge(orders, slots, d, now);
    if (problem) return refuse(problem);
    // Only what changes is sent.
    const moved = slots.filter((s) =>
      orders.some((o) => o.id === s.id && (o.driver !== d.id || o.start !== s.start)),
    );
    if (moved.length)
      commit(place(orders, moved, d.id), t.changed(d.name, slots.at(-1)?.start ?? now));
  }
  function add(id: number, d: Driver) {
    const o = orders.find((x) => x.id === id);
    const route = routes.get(d.id)?.route;
    if (o && route && o.driver !== d.id) follow(d, withStop(route, o, locked));
  }
  function release(id: number) {
    if (!orders.some((o) => o.id === id && o.stage === 'assigned')) return;
    commit(
      orders.map((o) => (o.id === id ? { ...o, stage: 'waiting', driver: null, start: null } : o)),
      text.board.toWaiting([id]),
    );
  }
  function lock(id: number) {
    const next = new Set(locked);
    if (!next.delete(id)) next.add(id);
    setLocked(next);
  }

  const { dragAndDropHooks: toDriver } = useDragAndDrop({
    acceptedDragTypes: ['order'],
    getDropOperation: (target): DropOperation => (target.type === 'item' ? 'move' : 'cancel'),
    async onItemDrop(e) {
      const d = drivers.find((d) => d.id === e.target.key);
      for (const item of e.items)
        if (d && item.kind === 'text') add(Number(await item.getText('order')), d);
    },
  });
  const { dragAndDropHooks: toWaiting } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ order: String(id) })),
    acceptedDragTypes: ['order'],
    getDropOperation: () => 'move',
    async onRootDrop(e) {
      for (const item of e.items)
        if (item.kind === 'text') release(Number(await item.getText('order')));
    },
  });

  return (
    <main className={`${orderCss.page} ${css.page}`}>
      <div className={css.main}>
        <header className={css.top}>
          <div>
            <h1>{t.title}</h1>
            <input
              type="date"
              aria-label={text.board.day}
              value={data.day}
              onChange={(e) => e.target.value && onDay(e.target.value)}
            />
          </div>
          <p>{t.help}</p>
          <p role="status" data-problem={note?.problem || undefined}>
            {note?.text}
          </p>
          <button type="button" onClick={undo} disabled={past.length === 0}>
            {text.board.undo}
          </button>
        </header>
        <GridList
          aria-label={t.drivers}
          className={css.drivers ?? ''}
          orientation="horizontal"
          items={drivers}
          dependencies={[text, routes, driver]}
          dragAndDropHooks={toDriver}
          onAction={(id) => {
            setPicked(String(id));
            setNear(null);
          }}
        >
          {(d) => {
            const r = routes.get(d.id);
            return (
              <GridListItem
                textValue={d.name}
                className={css.driver ?? ''}
                data-open={d.id === driver?.id || undefined}
              >
                <b dir="auto">{d.name}</b>
                <span>{t.open(r?.route.open.length ?? 0)}</span>
                {r && r.minutes > 0 && <em>{t.saves(r.minutes)}</em>}
                {r && r.minutes <= 0 && r.better && <em>{t.onTime}</em>}
              </GridListItem>
            );
          }}
        </GridList>
        {driver && shown && (
          <Motorway
            key={driver.id}
            route={shown.route}
            locked={locked}
            lit={lit}
            onLight={setLit}
            onNear={(town) => setNear({ town })}
            onLock={lock}
            onOpen={setOpen}
            onOrder={(stops, moved) => {
              const keep = new Set([...locked].filter((id) => id !== moved));
              setLocked(keep);
              follow(driver, stops, keep);
            }}
            orders={orders}
          />
        )}
        {driver && shown && shown.route.open.length > 0 && (
          <div className={css.sum}>
            <p>
              {t.total(
                driving(shown.route, shown.route.open).minutes,
                driving(shown.route, shown.route.open).meters,
              )}
            </p>
            {shown.better ? (
              <>
                <p>{shown.minutes > 0 ? t.bestSaves(shown.minutes, shown.meters) : t.bestOnTime}</p>
                <button type="button" data-main onClick={() => follow(driver, shown.best)}>
                  {t.best}
                </button>
              </>
            ) : (
              <p>{t.isBest}</p>
            )}
          </div>
        )}
        <div className={css.under}>
          {shown && (
            <Chart route={shown.route} near={near} lit={lit} onLight={setLit} onOpen={setOpen} />
          )}
          <section className={css.waiting}>
            <h2>
              {t.waiting} <span>{waiting.length}</span>
            </h2>
            <GridList
              aria-label={t.waiting}
              items={waiting}
              dependencies={[text, routes, driver, lit]}
              dragAndDropHooks={toWaiting}
              onAction={(id) => setOpen(Number(id))}
              renderEmptyState={() => <p>{t.noneWaiting}</p>}
            >
              {(o) => (
                <GridListItem
                  textValue={`${o.id}, ${o.town}`}
                  className={css.slip ?? ''}
                  data-stage={o.stage}
                >
                  <Button slot="drag" aria-label={text.orders.drag(o.id)}>
                    <Mark stage={o.stage} />
                  </Button>
                  <div>
                    <b>{text.place(o.town)}</b>
                    <bdi>
                      {text.board.by(o.to)}, {o.customer}
                    </bdi>
                  </div>
                  {driver && shown && (
                    <Button onPress={() => add(o.id, driver)}>
                      {t.add(more(shown.route, o, locked))}
                    </Button>
                  )}
                </GridListItem>
              )}
            </GridList>
          </section>
        </div>
      </div>
      {open !== null && (
        <OrderPage key={open} id={String(open)} team={team} onOpen={() => setOpen(null)} />
      )}
    </main>
  );
}

/** What the best order saves against the one of now. */
function gain(route: Route, best: Route['open'], locked: Set<number>) {
  const was = driving(route, route.open);
  const is = driving(route, best);
  return {
    minutes: was.minutes - is.minutes,
    meters: was.meters - is.meters,
    better: best !== route.open && score(route, best, locked) < score(route, route.open, locked),
  };
}
const more = (route: Route, o: Order, locked: Set<number>) =>
  driving(route, withStop(route, o, locked)).minutes - driving(route, route.open).minutes;

/** The rest of the day as a motorway: every stop is a sign over it, in the order of the trip. */
function Motorway({
  route: r,
  orders,
  locked,
  lit,
  onLight,
  onNear,
  onLock,
  onOpen,
  onOrder,
}: {
  route: Route;
  orders: Order[];
  locked: Set<number>;
  lit: number | null;
  onLight: (id: number | null) => void;
  onNear: (town: string) => void;
  onLock: (id: number) => void;
  onOpen: (id: number) => void;
  onOrder: (stops: Route['open'], moved: number) => void;
}) {
  const text = useText();
  const t = text.routes;
  const strip = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);

  function put(id: number, near: number, side: 'before' | 'after') {
    const known = orders.find((o) => o.id === id);
    if (!known || id === near) return;
    const rest = r.open.filter((o) => o.id !== id);
    const at = rest.findIndex((o) => o.id === near) + (side === 'after' ? 1 : 0);
    onOrder([...rest.slice(0, at), { ...known, start: known.start ?? 0 }, ...rest.slice(at)], id);
  }
  const insert = async (e: DroppableCollectionInsertDropEvent) => {
    for (const item of e.items)
      if (item.kind === 'text' && e.target.dropPosition !== 'on')
        put(Number(await item.getText('order')), Number(e.target.key), e.target.dropPosition);
  };
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ order: String(id) })),
    acceptedDragTypes: ['order'],
    onReorder(e) {
      const [id] = e.keys;
      if (e.target.dropPosition !== 'on')
        put(Number(id), Number(e.target.key), e.target.dropPosition);
    },
    onInsert: insert,
    async onRootDrop(e) {
      for (const item of e.items)
        if (item.kind === 'text') {
          const id = Number(await item.getText('order'));
          const o = orders.find((x) => x.id === id);
          if (o) onOrder([...r.open.filter((x) => x.id !== o.id), { ...o, start: 0 }], o.id);
        }
    },
    renderDropIndicator: (target) => <DropIndicator target={target} className={css.gap ?? ''} />,
  });
  const places = [r.from, ...r.open.map((o) => o.town), r.depot];
  return (
    <div className={css.motorway}>
      <Skyline className={css.city} />
      <i className={css.sun} aria-hidden="true" />
      <div className={css.strip} ref={strip}>
        <div className={css.start} title={text.place(r.from)}>
          <b>{text.place(r.from)}</b>
          <span>{clock(Math.min(r.free, 1439))}</span>
          <div>
            {r.done.map((o) => (
              <button
                key={o.id}
                type="button"
                data-stage={o.stage}
                aria-label={text.board.order(
                  o.id,
                  o.customer,
                  o.town,
                  text.stage[o.stage],
                  o.start,
                )}
                title={`${o.id}, ${text.place(o.town)}`}
                onClick={() => onOpen(o.id)}
              >
                <Mark stage={o.stage} />
              </button>
            ))}
          </div>
        </div>
        <GridList
          aria-label={t.stops}
          orientation="horizontal"
          items={r.open}
          dependencies={[text, locked, lit, orders]}
          dragAndDropHooks={dragAndDropHooks}
          onAction={(id) => onNear(r.open.find((o) => o.id === id)?.town ?? r.depot)}
          renderEmptyState={() => <p>{t.none}</p>}
        >
          {(o) => {
            const i = r.open.indexOf(o);
            const [before, after] = [places[i] ?? r.depot, places[i + 2] ?? r.depot];
            const isLocked = locked.has(o.id);
            const late = o.start > o.to;
            return (
              <GridListItem
                textValue={`${text.place(o.town)}, ${clock(o.start)}`}
                className={css.stop ?? ''}
                data-lit={lit === o.id || undefined}
                data-locked={isLocked || undefined}
                onHoverStart={() => onLight(o.id)}
                onHoverEnd={() => onLight(null)}
              >
                <small className={css.leg}>{t.leg(driveMinutes(before, o.town, r.traffic))}</small>
                {/* The same is on the button with the lock. */}
                {/* biome-ignore lint/a11y/noStaticElementInteractions: a shortcut for the mouse */}
                <div className={css.sign} onDoubleClick={() => onLock(o.id)}>
                  <Button slot="drag" aria-label={text.orders.drag(o.id)} />
                  <b>{text.place(o.town)}</b>
                  <time data-late={late || undefined}>{clock(o.start)}</time>
                  <bdi>{o.customer}</bdi>
                  <span>{late ? t.late(o.to) : t.by(o.to)}</span>
                  <em>{t.detour(detour(before, o.town, after))}</em>
                  <div>
                    <Button aria-label={t.openOrder(o.id)} onPress={() => onOpen(o.id)}>
                      {o.id}
                    </Button>
                    <Button aria-label={isLocked ? t.unlock : t.lock} onPress={() => onLock(o.id)}>
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path d={isLocked ? 'M5 7V5a3 3 0 0 1 6 0v2' : 'M5 7V4a3 3 0 0 1 6-1'} />
                        <path d="M3 7h10v7H3z" />
                      </svg>
                    </Button>
                  </div>
                </div>
              </GridListItem>
            );
          }}
        </GridList>
        <div className={css.start} data-end>
          <small className={css.leg}>
            {t.leg(driveMinutes(places.at(-2) ?? r.depot, r.depot, r.traffic))}
          </small>
          <b>{t.depot}</b>
        </div>
        <m.button
          type="button"
          className={css.van}
          style={{ x }}
          aria-label={t.van}
          title={t.van}
          onClick={() => {
            const end = (strip.current?.scrollWidth ?? 0) - VAN - 60;
            slide(x, [0, end, end, 0], {
              duration: 3 + r.open.length,
              times: [0, 0.94, 1, 1],
              ease: 'easeInOut',
            });
          }}
        >
          <Van turn={wheels} width={VAN} />
        </m.button>
      </div>
    </div>
  );
}

/** Shows a whole line, with the coast along the top: that way Dubai fits a wide, low map. */
function fit(map: MapLibre, line: LonLat[]) {
  const turn = (-45 * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const points = (line.length ? line : [spot(BASE.depot)]).map((p) => {
    const { x, y } = MercatorCoordinate.fromLngLat(p);
    return [x * cos + y * sin, y * cos - x * sin] as const;
  });
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const { clientWidth, clientHeight } = map.getContainer();
  const scale = Math.min(
    (clientWidth - 120) / (right - left),
    (clientHeight - 120) / (bottom - top),
  );
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  map.easeTo({
    center: new MercatorCoordinate(x * cos - y * sin, x * sin + y * cos).toLngLat(),
    // The whole world is 512 pixels wide at zoom 0.
    zoom: Math.min(12.5, Math.log2(scale / 512)),
    bearing: -45,
  });
}

/** The same route on the streets of Dubai. */
function Chart({
  route: r,
  near,
  lit,
  onLight,
  onOpen,
}: {
  route: Route;
  near: { town: string } | null;
  lit: number | null;
  onLight: (id: number | null) => void;
  onOpen: (id: number) => void;
}) {
  const text = useText();
  const box = useRef<HTMLDivElement>(null);
  const map = useChart(box);
  const towns = [r.from, ...r.open.map((o) => o.town), r.depot].join('>');
  const line = useMemo(() => {
    const places = towns.split('>');
    return new Set(places).size > 1
      ? places.flatMap((to, i) => road(places[i - 1] ?? to, to).map((p): LonLat => [p.lon, p.lat]))
      : [];
  }, [towns]);

  useLayoutEffect(() => {
    if (!map) return;
    fit(map, line);
    if (line.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(map, 'route', [line]);
      return;
    }
    const pen = { at: 2 };
    const drawing = animate(pen, {
      at: line.length,
      duration: 900,
      ease: 'inOut(2)',
      onUpdate: () => draw(map, 'route', [line.slice(0, Math.ceil(pen.at))]),
    });
    return () => {
      drawing.pause();
    };
  }, [map, line]);
  useEffect(() => {
    if (near) map?.flyTo({ center: spot(near.town), zoom: 12.5 });
  }, [map, near]);

  return (
    <section className={mapCss.map} aria-label={text.map.title}>
      <div ref={box} />
      {map && (
        <>
          <Pin map={map} at={spot(r.depot)}>
            <div className={mapCss.town} data-depot>
              <span>{text.place(r.depot)}</span>
            </div>
          </Pin>
          {r.open.map((o, i) => (
            <Pin key={o.id} map={map} at={spot(o.town)}>
              <div
                className={css.pin}
                data-lit={lit === o.id || undefined}
                // Stops in the same place stand beside each other.
                style={{ left: r.open.slice(0, i).filter((x) => x.town === o.town).length * 28 }}
              >
                <button
                  type="button"
                  aria-label={`${i + 1}, ${text.place(o.town)}, ${o.customer}`}
                  onMouseEnter={() => onLight(o.id)}
                  onMouseLeave={() => onLight(null)}
                  onClick={() => onOpen(o.id)}
                >
                  {i + 1}
                </button>
                <span>{text.place(o.town)}</span>
              </div>
            </Pin>
          ))}
          <fieldset className={mapCss.zoom} aria-label={text.live.zoom}>
            <button type="button" aria-label={text.live.closer} onClick={() => map.zoomIn()}>
              +
            </button>
            <button type="button" aria-label={text.live.further} onClick={() => map.zoomOut()}>
              −
            </button>
            <button type="button" onClick={() => fit(map, line)}>
              {text.routes.whole}
            </button>
          </fieldset>
        </>
      )}
    </section>
  );
}
