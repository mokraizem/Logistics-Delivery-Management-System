import { queryOptions, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { animate } from 'animejs';
import type { Marker } from 'maplibre-gl';
import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  DropZone,
  GridList,
  GridListItem,
  type Selection,
  useDragAndDrop,
} from 'react-aria-components';
import { today } from '../../shared/api.ts';
import type { BoardDay, Position, Positions, Team } from '../../shared/orders.ts';
import { PLACES } from '../../shared/places.ts';
import { road, secondsLeft } from '../../shared/roads.ts';
import { api, problemOf, queries, useDepot } from '../api.ts';
import { type Driver, trip } from '../board/plan.ts';
import { Mark } from '../board/Slip.tsx';
import { boardQuery, usePlan } from '../board/use-plan.ts';
import { useText } from '../lang.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import todayCss from '../today/today.module.css';
import { CITY, draw, EDGE, type LonLat, spot } from './chart.ts';
import css from './map.module.css';
import { type Fix, fixAt, trailUntil } from './track.ts';
import { Pin, useChart } from './use-chart.tsx';

const HOUR = 3600;
/** Reports come every few seconds. Showing them this much later keeps every move smooth. */
const BEHIND = 9000;

/** The last hour of positions. Each request brings only what is new. */
const positions = queryOptions({
  queryKey: ['positions'],
  queryFn: async (): Promise<Positions & { ahead: number }> => {
    const old = queries.getQueryData<Positions>(['positions'])?.points ?? [];
    const fresh = await api<Positions>(`positions?since=${old.at(-1)?.at ?? 0}`);
    const known = old.filter((p) => p.at > fresh.now - HOUR * 1000);
    return {
      ...fresh,
      points: [...known, ...fresh.points],
      ahead: fresh.now - Date.now(), // the clock of this computer may be wrong
    };
  },
  refetchInterval: 5000,
  structuralSharing: false,
});

export function LiveMap() {
  const text = useText();
  const { data, error } = useQuery(boardQuery(today()));
  if (data) return <Live data={data} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

function Live({ data }: { data: BoardDay }) {
  const text = useText();
  const t = text.live;
  const depot = useDepot();
  const navigate = useNavigate();
  const { orders, drivers: everyone, past, note, undo, refuse, fit, move } = usePlan(data);
  const { data: reports } = useQuery(positions);
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
  }).data;
  const drivers = everyone.filter((d) => d.vehicle);

  const box = useRef<HTMLDivElement>(null);
  const pins = useRef(new Map<string, Marker>());
  const [followed, setFollowed] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<Selection>(new Set());
  /** Seconds before now that the map shows. */
  const [ago, setAgo] = useState(0);
  const [, setSecond] = useState(0);

  const tracks = useMemo(() => {
    const all = new Map<string, Position[]>();
    for (const p of reports?.points ?? []) {
      const track = all.get(p.driver);
      if (track) track.push(p);
      else all.set(p.driver, [p]);
    }
    return all;
  }, [reports]);
  const shownTime = () => Date.now() + (reports?.ahead ?? 0) - BEHIND - ago * 1000;
  const fix = (driver: string) => fixAt(tracks.get(driver) ?? [], shownTime());

  const waiting = orders
    .filter((o) => o.stage === 'waiting')
    .sort((a, b) => a.to - b.to || a.id - b.id);

  // ---- The map ---------------------------------------------------------------

  const map = useChart(box, (inside) =>
    setSelected(new Set(waiting.filter((o) => inside(spot(o.town))).map((o) => o.id))),
  );
  useEffect(() => {
    map?.on('dragstart', () => setFollowed(null));
  }, [map]);

  // Words change once a second; the vehicles move with every frame.
  useEffect(() => {
    const timer = setInterval(() => setSecond((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const latest = useRef({ fix, followed });
  latest.current = { fix, followed };
  useEffect(() => {
    if (!map) return;
    let frame = requestAnimationFrame(function next() {
      const { fix, followed } = latest.current;
      for (const [id, pin] of pins.current) {
        const at = fix(id);
        pin.getElement().hidden = !at;
        if (!at) continue;
        pin.setLngLat([at.lon, at.lat]);
        if (id !== followed || map.isMoving()) continue;
        // From close by the road ahead points up, as in a navigation screen.
        const turn =
          map.getPitch() > 20 && at.heading !== null
            ? ((at.heading - map.getBearing() + 540) % 360) - 180
            : 0;
        map.jumpTo({ center: [at.lon, at.lat], bearing: map.getBearing() + turn * 0.04 });
      }
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [map]);

  function follow(id: string, close = false) {
    const at = fix(id);
    setFollowed(id);
    if (!map || !at) return;
    const center: LonLat = [at.lon, at.lat];
    if (close) map.flyTo({ center, zoom: 15.2, pitch: 70, bearing: at.heading ?? 0, speed: 1.6 });
    else map.easeTo({ center, duration: 500 });
  }
  function wholeCity() {
    setFollowed(null);
    map?.fitBounds(CITY, { padding: EDGE, pitch: 0, bearing: 0 });
  }

  // ---- The road ahead of one vehicle, and the way it came ----------------------

  const looked = hovered ?? followed;
  const way = looked ? trip(orders, looked, depot) : null;
  const [from, to] = [way?.from, way?.order.town];
  useLayoutEffect(() => {
    if (!map) return;
    const line = from && to ? road(from, to).map((p): LonLat => [p.lon, p.lat]) : [];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || line.length < 2) {
      draw(map, 'route', [line]);
      return;
    }
    const pen = { at: 2 };
    const drawing = animate(pen, {
      at: line.length,
      duration: 450,
      ease: 'inOut(2)',
      onUpdate: () => draw(map, 'route', [line.slice(0, Math.ceil(pen.at))]),
    });
    return () => {
      drawing.pause();
    };
  }, [map, from, to]);
  useEffect(() => {
    if (map) draw(map, 'trail', looked ? trailUntil(tracks.get(looked) ?? [], shownTime()) : []);
  });

  // ---- Giving orders to vehicles -----------------------------------------------

  function give(ids: number[], driver: Driver) {
    const slots = fit(ids, driver);
    if (!Array.isArray(slots)) return refuse(slots);
    move(slots, driver);
    setSelected(new Set());
  }
  const { dragAndDropHooks: dragging } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ order: String(id) })),
    renderDragPreview: (items) => (
      <div className={orderCss.held} data-stage="waiting">
        {items.length === 1 ? items[0]?.order : t.selected(items.length)}
      </div>
    ),
  });
  type Dropped = { kind: string; getText?: (type: string) => Promise<string> };
  async function dropped(items: Dropped[], driver: Driver | undefined) {
    const ids = await Promise.all(items.map((i) => i.getText?.('order')));
    if (driver) give(ids.map(Number), driver);
  }
  const { dragAndDropHooks: dropping } = useDragAndDrop({
    acceptedDragTypes: ['order'],
    getDropOperation: (target) => (target.type === 'item' ? 'move' : 'cancel'),
    onItemDrop: (e) =>
      dropped(
        e.items,
        drivers.find((d) => d.id === e.target.key),
      ),
  });

  // ---- Drawing -------------------------------------------------------------------

  function doing(d: Driver, at: Fix | null): string {
    if (!at) return t.silent;
    const on = trip(orders, d.id, depot);
    if (!on) return t.free;
    if (ago) return t.heading(on.order.town);
    const left = secondsLeft(road(on.from, on.order.town), at);
    return left < 20 ? t.door(on.order.town) : t.arrives(on.order.town, Math.ceil(left / 60));
  }
  const hover = (id: string) => ({
    onMouseEnter: () => setHovered(id),
    onMouseLeave: () => setHovered(null),
  });
  const number = (d: Driver) => d.vehicle.replace(/\D/g, '') || d.vehicle.slice(0, 2);
  // Vehicles that stand in the same place line up beside each other.
  const parked = new Map<string, number>();
  const moving = drivers.filter((d) => trip(orders, d.id, depot)).length;

  return (
    <main className={`${orderCss.page} ${css.page}`} data-open={open !== null || undefined}>
      <section className={css.side}>
        <h1>{t.moving(moving)}</h1>
        <GridList
          aria-label={t.vehicles}
          className={css.vehicles ?? ''}
          items={drivers}
          dependencies={[text, orders, reports, looked, Math.floor(Date.now() / 1000)]}
          dragAndDropHooks={dropping}
          onAction={(id) => follow(String(id))}
        >
          {(d) => {
            const at = fix(d.id);
            return (
              <GridListItem
                id={d.id}
                textValue={`${d.vehicle}, ${d.name}`}
                className={css.vehicle ?? ''}
                data-lit={looked === d.id || undefined}
                onHoverStart={() => setHovered(d.id)}
                onHoverEnd={() => setHovered(null)}
              >
                <i className={css.plate}>{number(d)}</i>
                {/* The list has keys for following; a double click is the mouse's shortcut. */}
                {/* biome-ignore lint/a11y/noStaticElementInteractions: see above */}
                <div onDoubleClick={() => follow(d.id, true)}>
                  <b>{d.name}</b>
                  <span>{doing(d, at)}</span>
                </div>
                <small>{at?.kmh ? t.speed(at.kmh) : ''}</small>
              </GridListItem>
            );
          }}
        </GridList>
        <h2>{t.waiting(waiting.length)}</h2>
        <p>{waiting.length ? t.help : t.calm}</p>
        <GridList
          aria-label={t.waitingList}
          className={css.waiting ?? ''}
          items={waiting}
          dependencies={[text, open]}
          selectionMode="multiple"
          selectionBehavior="replace"
          selectedKeys={selected}
          onSelectionChange={setSelected}
          dragAndDropHooks={dragging}
          onAction={(id) => startTransition(() => setOpen(Number(id)))}
        >
          {(o) => (
            <GridListItem
              id={o.id}
              textValue={`${o.id}, ${o.customer}`}
              className={todayCss.need ?? ''}
              data-stage={o.stage}
            >
              <Button slot="drag" aria-label={text.orders.drag(o.id)}>
                <Mark stage={o.stage} />
              </Button>
              <div>
                <b>{text.place(o.town)}</b>
                <bdi>
                  {o.customer}, {text.board.by(o.to)}
                </bdi>
              </div>
            </GridListItem>
          )}
        </GridList>
      </section>

      <section className={css.map} aria-label={t.title}>
        <div ref={box} />
        {map &&
          Object.keys(PLACES).map((town) => (
            <Pin key={town} map={map} at={spot(town)}>
              <div className={css.town} data-depot={town === depot || undefined}>
                <span>{text.place(town)}</span>
                <div>
                  {orders
                    .filter((o) => o.town === town)
                    .map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        data-stage={o.stage}
                        data-lit={(selected !== 'all' && selected.has(o.id)) || undefined}
                        aria-label={text.board.order(
                          o.id,
                          o.customer,
                          o.town,
                          text.stage[o.stage],
                          o.start,
                        )}
                        title={`${o.id}, ${o.customer}`}
                        onClick={() => setOpen(o.id)}
                        onDoubleClick={() =>
                          navigate({
                            to: '/orders/$id',
                            params: { id: String(o.id) },
                            viewTransition: true,
                          })
                        }
                      />
                    ))}
                </div>
              </div>
            </Pin>
          ))}
        {map &&
          drivers.map((d) => {
            const at = fix(d.id);
            const place = at?.kmh ? d.id : `${at?.lon} ${at?.lat}`;
            const beside = parked.get(place) ?? 0;
            parked.set(place, beside + 1);
            return (
              <Pin
                key={d.id}
                map={map}
                at={[at?.lon ?? 0, at?.lat ?? 0]}
                front
                keep={(pin) => {
                  if (pin) pins.current.set(d.id, pin);
                  else pins.current.delete(d.id);
                }}
              >
                <DropZone
                  className={css.drop ?? ''}
                  style={{ left: beside * 40 }}
                  aria-label={d.vehicle}
                  getDropOperation={(types) => (types.has('order') ? 'move' : 'cancel')}
                  onDrop={(e) => dropped(e.items, d)}
                >
                  <button
                    type="button"
                    className={css.plate}
                    aria-label={`${d.vehicle}, ${d.name}`}
                    aria-pressed={followed === d.id}
                    data-moving={Boolean(at?.kmh) || undefined}
                    onClick={() => follow(d.id)}
                    onDoubleClick={() => follow(d.id, true)}
                    {...hover(d.id)}
                  >
                    {number(d)}
                  </button>
                  {looked === d.id && (
                    <div role="tooltip" className={css.card}>
                      <b>{d.name}</b>
                      <span>{doing(d, at)}</span>
                      <span>{at?.kmh ? t.speed(at.kmh) : t.still}</span>
                    </div>
                  )}
                </DropZone>
              </Pin>
            );
          })}

        <header className={css.note}>
          <p role="status" data-problem={note?.problem || undefined}>
            {note?.text}
          </p>
          {past.length > 0 && (
            <button type="button" onClick={undo}>
              {text.board.undo}
            </button>
          )}
        </header>
        <fieldset className={css.zoom} aria-label={t.zoom}>
          <button type="button" aria-label={t.closer} onClick={() => map?.zoomIn()}>
            +
          </button>
          <button type="button" aria-label={t.further} onClick={() => map?.zoomOut()}>
            −
          </button>
          <button type="button" onClick={wholeCity}>
            {t.city}
          </button>
        </fieldset>
        <footer className={css.time}>
          <b data-live={ago === 0 || undefined}>{ago ? t.ago(Math.ceil(ago / 60)) : t.live}</b>
          <input
            type="range"
            min={-HOUR}
            max={0}
            step={10}
            value={-ago}
            aria-label={t.time}
            aria-valuetext={ago ? t.ago(Math.ceil(ago / 60)) : t.live}
            title={t.timeHelp}
            onChange={(e) => setAgo(-Number(e.target.value))}
            onDoubleClick={() => setAgo(0)}
          />
          {ago > 0 ? (
            <button type="button" onClick={() => setAgo(0)}>
              {text.map.now}
            </button>
          ) : (
            reports?.simulated && <span>{t.simulated}</span>
          )}
        </footer>
      </section>
      {open !== null && (
        <OrderPage key={open} id={String(open)} team={team} onOpen={() => setOpen(null)} />
      )}
    </main>
  );
}
