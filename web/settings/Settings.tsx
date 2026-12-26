import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Children, type CSSProperties, useEffect, useRef, useState } from 'react';
import { type Settings as Choices, today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import { TRAFFIC } from '../../shared/places.ts';
import { LIMITS, type Subscription } from '../../shared/subscription.ts';
import { api, problemOf, queries, useMe } from '../api.ts';
import { driveMinutes, needs } from '../board/plan.ts';
import { boardQuery } from '../board/use-plan.ts';
import { Shift } from '../fleet/Shift.tsx';
import { useText } from '../lang.tsx';
import type { Note } from '../lists/Lists.tsx';
import lists from '../lists/lists.module.css';
import { PaymentList } from '../lists/PaymentList.tsx';
import { CITY, spot } from '../map/chart.ts';
import { DragPin, TOWNS } from '../map/DragPin.tsx';
import mapCss from '../map/map.module.css';
import { Pin, useChart } from '../map/use-chart.tsx';
import { minutesOf } from '../orders/minutes.ts';
import { Skyline } from '../scene/Scene.tsx';
import css from './settings.module.css';

type Change = Partial<Pick<Choices, 'depot' | 'traffic'>> & {
  name?: string;
  hours?: { from: number; to: number };
};

export function Settings() {
  const text = useText();
  const t = text.settings;
  const me = useMe();
  const [note, setNote] = useState<Note>(null);
  const boss = me.role === 'company_admin' && me.settings;

  const save = useMutation({
    mutationFn: (change: Change) => api('settings', 'PATCH', change),
    onSuccess: () => queries.invalidateQueries(),
    onError: (e) => setNote({ text: text.problem[problemOf(e)], problem: true }),
  });
  /** `back` is what it was, for Undo. */
  const change = (to: Change, back?: Change) =>
    save.mutate(to, {
      onSuccess: () => setNote({ text: t.saved, ...(back && { undo: () => change(back) }) }),
    });

  return (
    <main className={`${lists.page} ${css.page}`}>
      <header>
        <Skyline className={css.city} />
        <div>
          <h1>{t.title}</h1>
          <p>{boss ? t.company : t.own}</p>
        </div>
      </header>
      {boss && (
        <Company
          name={me.company ?? ''}
          // What was just chosen shows at once.
          now={{ ...boss, ...(save.isPending && plain(save.variables)) }}
          busy={save.isPending}
          onChange={change}
        />
      )}
      {boss && <Plan />}
      <Password onDone={() => setNote({ text: t.changed })} />
      <div className={css.note} data-shown={note !== null || undefined}>
        <p role="status" data-problem={note?.problem || undefined}>
          {note?.text}
        </p>
        {note?.undo && (
          <button type="button" onClick={note.undo} disabled={save.isPending}>
            {text.lists.undo}
          </button>
        )}
      </div>
    </main>
  );
}
const plain = ({ name: _, hours, ...rest }: Change) => ({ ...rest, ...hours });

function Company({
  name,
  now,
  busy,
  onChange,
}: {
  name: string;
  now: Choices;
  busy: boolean;
  onChange: (to: Change, back?: Change) => void;
}) {
  const text = useText();
  const t = text.settings;
  const [pulled, setPulled] = useState<number | null>(null);
  const traffic = pulled ?? now.traffic;
  const { depot, from, to } = now;

  const move = (to: string) => to !== depot && onChange({ depot: to }, { depot });
  function drive() {
    if (pulled !== null && pulled !== now.traffic)
      onChange({ traffic: pulled }, { traffic: now.traffic });
    setPulled(null);
  }
  const work = (hours: { from: number; to: number }) =>
    (hours.from !== from || hours.to !== to) && onChange({ hours }, { hours: { from, to } });

  // The plan of today with these settings, also while the slider is still in the hand.
  const day = useQuery(boardQuery(today())).data;
  const tight =
    day &&
    needs(
      day.orders,
      [],
      day.drivers.map((d) => ({ ...d, depot, traffic })),
      day.now,
    ).filter((n) => n.why === 'tight').length;

  return (
    <div className={css.company}>
      <section className={css.where}>
        <h2>
          {Children.toArray(
            t.starts(
              <select
                key="depot"
                aria-label={t.depot}
                value={depot}
                onChange={(e) => move(e.target.value)}
              >
                {TOWNS.map((town) => (
                  <option key={town} value={town}>
                    {text.place(town)}
                  </option>
                ))}
              </select>,
            ),
          )}
        </h2>
        <p>{t.move}</p>
        <Reach depot={depot} traffic={traffic} onMove={move} />
      </section>

      <div className={css.rest}>
        <section>
          <h2>{t.traffic}</h2>
          <p>{t.slower(traffic - 100)}</p>
          <div className={css.road}>
            {CARS.map((color, i) => (
              <svg
                key={`${color}${i * 1}`}
                viewBox="0 0 34 16"
                width="34"
                height="16"
                aria-hidden="true"
                data-away={i > cars(traffic) || undefined}
                style={{ '--at': i / cars(traffic), color } as CSSProperties}
              >
                <path d="M1 12V8l5-1 4-5h11l5 5 7 1v4z" />
                <circle cx="8" cy="12.500" r="3" />
                <circle cx="26" cy="12.500" r="3" />
              </svg>
            ))}
          </div>
          <input
            type="range"
            aria-label={t.traffic}
            aria-valuetext={t.slower(traffic - 100)}
            min={TRAFFIC.from}
            max={TRAFFIC.to}
            step={TRAFFIC.step}
            value={traffic}
            onChange={(e) => setPulled(Number(e.target.value))}
            onPointerUp={drive}
            onKeyUp={drive}
            onBlur={drive}
          />
          {tight !== undefined && (
            <p>{tight ? <Link to="/problems">{t.tight(tight)}</Link> : t.fits}</p>
          )}
        </section>

        <section>
          <h2>{t.hours}</h2>
          <p>{t.hoursHelp}</p>
          <Shift
            driver={{ orders: [] }}
            hours={{ from, to }}
            title={`${t.hours}, ${clock(from)}, ${clock(to % 1440)}`}
            onChange={work}
            onOpen={() => document.getElementById('from')?.focus()}
          />
          <form
            key={`${from} ${to}`}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              work({ from: minutesOf(form.get('from')), to: minutesOf(form.get('to')) || 1440 });
            }}
          >
            <label>
              {t.from}
              <input
                id="from"
                name="from"
                type="time"
                step={900}
                defaultValue={clock(from)}
                required
              />
            </label>
            <label>
              {t.to}
              <input name="to" type="time" step={900} defaultValue={clock(to % 1440)} required />
            </label>
            <button type="submit" disabled={busy}>
              {t.save}
            </button>
          </form>
        </section>

        <section>
          <h2>{t.name}</h2>
          <form
            key={name}
            onSubmit={(e) => {
              e.preventDefault();
              const next = String(new FormData(e.currentTarget).get('name')).trim();
              if (next !== name) onChange({ name: next }, { name });
            }}
          >
            <input
              name="name"
              aria-label={t.name}
              dir="auto"
              defaultValue={name}
              minLength={2}
              maxLength={80}
              required
            />
            <button type="submit" disabled={busy}>
              {t.save}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

const PAINT = ['#f3f5f7', '#c0463c', '#5b8fc4', '#e6bd3f', '#7d868f', '#4d9a78'];
const CARS = Array.from({ length: 18 }, (_, i) => PAINT[(i * 5) % PAINT.length] as string);
/** Three cars on an empty road, and one more for each step. */
const cars = (traffic: number) => 2 + (traffic - TRAFFIC.from) / TRAFFIC.step;

/** Areas with their name on the left, where there is room for it. */
const LEFT = new Set([
  ...['Bur Dubai', 'Business Bay', 'Deira', 'Jumeirah', 'Al Barsha'],
  ...['Discovery Gardens', 'Dubai Marina', 'Jebel Ali', 'Al Mamzar'],
]);
/** Room for the signs of the outermost areas. */
const ROOM = { top: 64, right: 56, bottom: 48, left: 56 };

/** How far the depot is from everywhere, in minutes. */
function Reach({
  depot,
  traffic,
  onMove,
}: {
  depot: string;
  traffic: number;
  onMove: (town: string) => void;
}) {
  const text = useText();
  const box = useRef<HTMLDivElement>(null);
  const map = useChart(box);
  const [over, setOver] = useState<string | null>(null);
  const minutes = (town: string) => driveMinutes(over ?? depot, town, traffic);
  useEffect(() => {
    if (!map) return;
    // The page scrolls here; a double click comes closer.
    map.scrollZoom.disable();
    if (matchMedia('(pointer: coarse)').matches) map.dragPan.disable();
    map.fitBounds(CITY, { padding: ROOM, duration: 0 });
  }, [map]);
  return (
    <div className={`${mapCss.map} ${css.map}`}>
      <div ref={box} />
      {map && (
        <>
          {TOWNS.map((town) => (
            <Pin key={town} map={map} at={spot(town)}>
              <button
                type="button"
                className={css.area}
                data-over={over === town || undefined}
                data-here={town === depot || undefined}
                data-below={town === 'Ras Al Khor' || undefined} // no room beside it
                data-left={LEFT.has(town) || undefined}
                onClick={() => onMove(town)}
              >
                <span>{text.place(town)}</span>
                {town !== depot && (
                  <small title={text.settings.minutes(minutes(town))}>{minutes(town)}</small>
                )}
              </button>
            </Pin>
          ))}
          <DragPin map={map} town={depot} onOver={setOver} onDrop={onMove} className={css.depot}>
            <svg width="44" height="25" viewBox="0 0 64 36" aria-hidden="true">
              <path d="M1 8h62v27H1z" />
              <path d="M0 3h64v7H0z" />
              <path d="M7 17h13v18H7zM25.500 17h13v18h-13zM44 17h13v18H44z" />
            </svg>
          </DragPin>
        </>
      )}
    </div>
  );
}

const PAGE = { people: '/people', vehicles: '/fleet', orders: '/orders' } as const;

/** What the company pays for, and how full each tank is. */
function Plan() {
  const text = useText();
  const t = text.settings;
  const { data } = useQuery({
    queryKey: ['subscription'],
    queryFn: () => api<Subscription>('subscription'),
  });
  if (!data) return null;
  const { plan, used } = data;
  const end = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return (
    <section className={css.plan}>
      <h2>{t.subscription(text.plan[plan.id])}</h2>
      <p>
        {text.companies.price(plan.price)}.{' '}
        {text.companies.until(end.format(new Date(data.paidUntil)))}. {t.noSale}
      </p>
      <ul className={css.gauges}>
        {LIMITS.map((what) => {
          const most = plan[what];
          const share = most === null ? 0 : Math.min(1, used[what] / most);
          return (
            <li key={what} data-full={share >= 0.9 || undefined}>
              <Link to={PAGE[what]}>
                <svg viewBox="0 0 120 68" width="120" height="68" aria-hidden="true">
                  <path d="M12 60a48 48 0 0 1 96 0" pathLength="100" />
                  {most !== null && (
                    <path
                      d="M12 60a48 48 0 0 1 96 0"
                      pathLength="100"
                      data-used
                      style={{ strokeDasharray: `${share * 100} 100` }}
                    />
                  )}
                  {most !== null && (
                    <path d="M60 60V22" data-needle style={{ rotate: `${share * 180 - 90}deg` }} />
                  )}
                  <circle cx="60" cy="60" r="6" />
                </svg>
                <span>{t.use[what]}</span>
                <b>{t.of(used[what], most)}</b>
              </Link>
            </li>
          );
        })}
      </ul>
      {data.payments.length > 0 && <PaymentList payments={data.payments} />}
    </section>
  );
}

function Password({ onDone }: { onDone: () => void }) {
  const text = useText();
  const t = text.settings;
  const change = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api('auth/change-password', 'POST', { ...body, revokeOtherSessions: true }),
  });
  return (
    <section className={css.password}>
      <h2>{t.password}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const say = (name: string) => String(new FormData(form).get(name));
          change.mutate(
            { currentPassword: say('current'), newPassword: say('next') },
            {
              onSuccess: () => {
                form.reset();
                onDone();
              },
            },
          );
        }}
      >
        <label>
          {t.current}
          <input
            name="current"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
          />
        </label>
        <label>
          {t.next}
          <input
            name="next"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
        <button type="submit" data-main disabled={change.isPending}>
          {t.change}
        </button>
        {change.error && <p role="alert">{text.problem[problemOf(change.error)]}</p>}
      </form>
    </section>
  );
}
