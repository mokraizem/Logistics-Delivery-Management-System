import { animate, stagger } from 'animejs';
import { useReducedMotion, useSpring } from 'motion/react';
import * as m from 'motion/react-m';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { type Counts, ENDS, total } from '../../shared/reports.ts';
import { useText } from '../lang.tsx';
import { useWheels, Van } from '../scene/Scene.tsx';
import css from './reports.module.css';

export type Day = { day: string; counts: Counts };
/** First and last chosen day, as places in the row. */
export type Span = [number, number];

const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
const VAN = 52;

/** One tower for each day, one floor for each delivery. Click a day, or drag along the street for more. */
export function Towers({
  days,
  span,
  onSpan,
  onList,
}: {
  days: Day[];
  span: Span | null;
  onSpan: (span: Span | null) => void;
  /** A double click asks for the orders behind it. */
  onList: () => void;
}) {
  const text = useText();
  const t = text.reports;
  const [at, setAt] = useState<number | null>(null);
  const [stop, setStop] = useState(days.length - 1);
  const anchor = useRef<{ from: number; same: boolean } | null>(null);
  const street = useRef<HTMLFieldSetElement>(null);
  const still = useReducedMotion();
  const x = useSpring(0, { stiffness: 40, damping: 16 });
  const turn = useWheels(x, VAN);

  useEffect(() => {
    if (still || !street.current) return;
    const rising = animate(street.current.querySelectorAll('[data-tower]'), {
      scaleY: [0, 1],
      duration: 620,
      delay: stagger(420 / days.length),
      ease: 'outCubic',
    });
    return () => {
      rising.revert();
    };
  }, [days.length, still]);

  /** The van waits in front of the day that is looked at. */
  const parked = at ?? span?.[1] ?? days.length - 1;
  useEffect(() => {
    const drive = () => {
      const width = street.current?.clientWidth ?? 0;
      const goal = Math.min(
        Math.max(0, ((parked + 0.5) / days.length) * width - VAN / 2),
        width - VAN,
      );
      if (still) x.jump(goal);
      else x.set(goal);
    };
    drive();
    const watch = new ResizeObserver(drive);
    if (street.current) watch.observe(street.current);
    return () => watch.disconnect();
  }, [parked, days.length, still, x]);

  const most = Math.max(1, ...days.map((d) => total(d.counts)));
  const step = NICE.find((n) => most / n <= 4) ?? 10_000;
  const top = Math.ceil(most / step) * step;
  const every = days.length > 60 ? 10 : days.length > 7 ? 5 : 1;
  const short = new Intl.DateTimeFormat(text.locale, {
    ...(every === 1 ? { weekday: 'short' } : { month: 'short' }),
    day: 'numeric',
    timeZone: 'UTC',
  });
  const long = new Intl.DateTimeFormat(text.locale, {
    ...{ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' },
  });

  const order = (a: number, b: number): Span => (a < b ? [a, b] : [b, a]);
  const under = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * days.length);
    return Math.min(days.length - 1, Math.max(0, i));
  };
  function onKeyDown(e: KeyboardEvent) {
    const next = { ArrowLeft: stop - 1, ArrowRight: stop + 1, Home: 0, End: days.length - 1 }[
      e.key
    ];
    if (e.key === 'Escape') return onSpan(null);
    if (next === undefined || !days[next]) return;
    e.preventDefault();
    if (e.shiftKey) {
      const far = span ? (span[0] === stop ? span[1] : span[0]) : stop;
      onSpan(order(far, next));
    }
    setStop(next);
    street.current?.querySelectorAll('button')[next]?.focus();
  }

  const shown = at === null ? undefined : days[at];
  return (
    <div className={css.chart}>
      <div className={css.wide} style={{ '--days': days.length } as CSSProperties}>
        <ol className={css.lines} aria-hidden="true">
          {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => (
            <li key={i * step} style={{ bottom: `${((i * step) / top) * 100}%` }}>
              {i * step}
            </li>
          ))}
        </ol>
        <fieldset
          ref={street}
          className={css.towers}
          aria-label={t.days}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            if (e.button) return;
            const i = under(e);
            anchor.current = { from: i, same: span?.[0] === i && span[1] === i };
            onSpan([i, i]);
            setStop(i);
          }}
          onPointerMove={(e) => {
            const i = under(e);
            if (i !== at) setAt(i);
            const from = anchor.current?.from;
            if (from === undefined || !(e.buttons & 1)) return;
            const next = order(from, i);
            if (next[0] !== span?.[0] || next[1] !== span?.[1]) onSpan(next);
          }}
          onPointerUp={(e) => {
            // Once more on the only chosen day lets go of it.
            if (anchor.current?.same && under(e) === anchor.current.from && e.detail < 2)
              onSpan(null);
            anchor.current = null;
          }}
          onPointerCancel={() => {
            anchor.current = null;
          }}
          onPointerLeave={() => setAt(null)}
          onDoubleClick={(e) => {
            const i = under(e as unknown as PointerEvent);
            onSpan([i, i]);
            onList();
          }}
        >
          {days.map(({ day, counts }, i) => (
            <button
              key={day}
              type="button"
              tabIndex={i === stop ? 0 : -1}
              aria-pressed={span !== null && i >= span[0] && i <= span[1]}
              aria-label={t.day(long.format(new Date(day)), counts)}
              data-out={(span && (i < span[0] || i > span[1])) || undefined}
              data-at={i === at || undefined}
              // A click of the mouse is already answered above.
              onClick={(e) => {
                if (e.detail) return;
                onSpan(span?.[0] === i && span[1] === i ? null : [i, i]);
              }}
              onFocus={(e) => {
                setStop(i);
                if (e.currentTarget.matches(':focus-visible')) setAt(i);
              }}
              onBlur={() => setAt(null)}
            >
              <span data-tower>
                {ENDS.map(
                  (end) =>
                    counts[end] > 0 && (
                      <i
                        key={end}
                        data-end={end}
                        style={
                          {
                            height: `${(counts[end] / top) * 100}%`,
                            '--floors': counts[end],
                          } as CSSProperties
                        }
                      />
                    ),
                )}
              </span>
            </button>
          ))}
        </fieldset>
        {shown && at !== null && (
          <p
            className={css.tip}
            aria-hidden="true"
            style={{ '--at': (at + 0.5) / days.length } as CSSProperties}
          >
            <b>{long.format(new Date(shown.day))}</b>
            {total(shown.counts) === 0
              ? t.quiet
              : ENDS.map((end) => (
                  <span key={end} data-end={end}>
                    <i />
                    {t.end[end]} <b>{shown.counts[end]}</b>
                  </span>
                ))}
          </p>
        )}
        <div className={css.road} aria-hidden="true">
          <m.div style={{ x }}>
            <Van width={VAN} turn={turn} />
          </m.div>
        </div>
        <ol className={css.dates} aria-hidden="true">
          {days.map(
            ({ day }, i) =>
              (days.length - 1 - i) % every === 0 && (
                <li key={day} style={{ left: `${((i + 0.5) / days.length) * 100}%` }}>
                  {short.format(new Date(day))}
                </li>
              ),
          )}
        </ol>
      </div>
    </div>
  );
}
