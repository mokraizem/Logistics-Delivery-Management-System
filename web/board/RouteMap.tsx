import { animate, stagger, svg } from 'animejs';
import * as m from 'motion/react-m';
import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { BASE, PLACES } from '../../shared/places.ts';
import { useDepot } from '../api.ts';
import { useText } from '../lang.tsx';
import type { Text } from '../text.ts';
import css from './board.module.css';
import { type Driver, legs, type Order, type Whereabouts, whereAt } from './plan.ts';

type Point = { x: number; y: number };

const SCALE = 8; // pixels per km
const NORTH = 25.325;
const WEST = 54.965;
const WIDTH = 470;
const HEIGHT = 322;

const point = ([lat, lon]: [number, number]): Point => ({
  x: (lon - WEST) * 100.6 * SCALE,
  y: (NORTH - lat) * 111.2 * SCALE,
});
const spot = (town: string) => point((PLACES[town] as { at: [number, number] }).at);

/** The coast from Jebel Ali to the Sharjah border, roughly. */
const COAST = (
  [
    [24.96, 54.99],
    [25.03, 55.05],
    [25.085, 55.125],
    [25.145, 55.185],
    [25.21, 55.235],
    [25.24, 55.262],
    [25.285, 55.29],
    [25.315, 55.335],
    [25.34, 55.36],
  ] as [number, number][]
)
  .map(point)
  .map(({ x, y }) => `${x} ${y}`)
  .join('L');

/** A gentle bend, so the way there and the way back stay apart. */
function bend(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2 - (b.y - a.y) * 0.14, y: (a.y + b.y) / 2 + (b.x - a.x) * 0.14 };
}

function line(from: string, to: string) {
  const [a, b] = [spot(from), spot(to)];
  const c = bend(a, b);
  return `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`;
}

function vanAt(w: Whereabouts): Point {
  if (w.kind === 'here') return spot(w.place);
  const [a, b, t] = [spot(w.from), spot(w.to), w.share];
  const c = bend(a, b);
  const mix = (p: number, q: number, r: number) =>
    (1 - t) ** 2 * p + 2 * (1 - t) * t * q + t ** 2 * r;
  return { x: mix(a.x, c.x, b.x), y: mix(a.y, c.y, b.y) };
}

export function doing(t: Text['map'], w: Whereabouts, driver: Driver, time: number): string {
  if (time < driver.from) return t.starts(driver.from);
  if (w.kind === 'driving') return t.driving(w.to, w.until);
  if (w.order) return t.unloading(w.place, w.until ?? 0);
  if (w.until === null) return t.done(w.place);
  return w.place === (driver.depot ?? BASE.depot) ? t.depot(w.until) : t.idle(w.place, w.until);
}

const LABEL_LEFT = [
  'Al Barsha',
  'Bur Dubai',
  'Business Bay',
  'Deira',
  'Discovery Gardens',
  'Dubai Marina',
  'Al Mamzar',
  'Jebel Ali',
  'Jumeirah',
];

type Props = {
  time: number;
  orders: Order[];
  drivers: Driver[];
  /** The driver whose route is drawn. */
  shown: string | null;
  lit?: number;
  target: { driver: string; refused: boolean } | null;
  marker: (o: Order) => ComponentProps<typeof m.g>;
  onPick: (driver: string) => void;
  onLook: (driver: string | null) => void;
};

export function RouteMap({
  time,
  orders,
  drivers: all,
  shown,
  lit,
  target,
  marker,
  onPick,
  onLook,
}: Props) {
  const text = useText();
  const t = text.map;
  const depot = useDepot();
  const route = useRef<SVGGElement>(null);
  const drivers = all.filter((d) => d.vehicle);
  const driver = drivers.find((d) => d.id === shown);

  // Draws the route stop by stop, in the order it is driven.
  useLayoutEffect(() => {
    const paths = route.current?.querySelectorAll('path');
    if (!paths?.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const drawing = animate(svg.createDrawable(paths), {
      draw: ['0 0', '0 1'],
      duration: 220,
      delay: stagger(110),
      ease: 'inOut(2)',
    });
    return () => {
      drawing.revert();
    };
  }, [shown]);

  const van = (id: string) => ({
    'data-van': id,
    'data-shown': shown === id || undefined,
    'data-target': target?.driver === id ? (target.refused ? 'refused' : 'ready') : undefined,
    onClick: () => onPick(id),
    onMouseEnter: () => onLook(id),
    onMouseLeave: () => onLook(null),
  });

  const seen = new Map<string, number>();
  return (
    <>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className={css.chart}
        role="img"
        aria-label={t.vehicles(time)}
      >
        <path className={css.sea} d={`M${COAST}L-20 -20L-20 ${HEIGHT}Z`} />
        {drivers.map((d) =>
          legs(orders, d).map((l) => (
            <path key={l.order.id} className={css.track} d={line(l.from, l.order.town)} />
          )),
        )}
        {driver && (
          <g ref={route} key={driver.id}>
            {legs(orders, driver).map((l) => (
              <path key={l.order.id} className={css.route} d={line(l.from, l.order.town)} />
            ))}
          </g>
        )}
        {Object.keys(PLACES).map((town) => {
          const { x, y } = spot(town);
          const before = LABEL_LEFT.includes(town);
          const below = town === 'Ras Al Khor'; // no room beside it
          return (
            <g key={town} className={css.town} data-depot={town === depot || undefined}>
              {town === depot ? (
                <rect x={x - 5} y={y - 5} width="10" height="10" rx="2" />
              ) : (
                <circle cx={x} cy={y} r="2.5" />
              )}
              <text
                x={before ? x - 9 : below ? x + 12 : x + 9}
                y={below ? y + 31 : y + 5}
                textAnchor={before || below ? 'end' : 'start'}
              >
                {text.place(town)}
              </text>
            </g>
          );
        })}
        {orders.map((o) => {
          const n = seen.get(o.town) ?? 0;
          seen.set(o.town, n + 1);
          const { x, y } = spot(o.town);
          return (
            <m.g
              key={o.id}
              {...marker(o)}
              className={css.marker}
              data-stage={o.stage}
              data-lit={lit === o.id || undefined}
            >
              <rect x={x - 5 + n * 12} y={y + 7} width="10" height="10" rx="2.5" />
            </m.g>
          );
        })}
        {drivers.map((d) => {
          const { x, y } = vanAt(whereAt(orders, d, time));
          return (
            <g
              key={d.id}
              className={css.van}
              transform={`translate(${x} ${y - 11})`}
              {...van(d.id)}
            >
              <rect x="-13" y="-8" width="26" height="16" rx="4" />
              <path d="M-3.5 7.500h7l-3.5 4z" />
              <text y="4" textAnchor="middle">
                {d.vehicle.replace(/\D/g, '')}
              </text>
            </g>
          );
        })}
      </svg>
      <div className={css.whereabouts}>
        {drivers.map((d) => (
          <button key={d.id} type="button" aria-pressed={shown === d.id} {...van(d.id)}>
            <b>{d.vehicle}</b>
            <span>{d.name}</span>
            <span>{doing(t, whereAt(orders, d, time), d, time)}</span>
          </button>
        ))}
      </div>
    </>
  );
}
