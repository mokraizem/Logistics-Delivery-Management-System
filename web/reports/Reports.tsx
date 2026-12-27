import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type CSSProperties, useRef, useState } from 'react';
import { REASONS } from '../../shared/orders.ts';
import {
  type Counts,
  ENDS,
  type End,
  type Finished,
  groups,
  RANGES,
  type Report,
  total,
} from '../../shared/reports.ts';
import { api, problemOf, useMe } from '../api.ts';
import { useText } from '../lang.tsx';
import { Sun } from '../scene/Scene.tsx';
import css from './reports.module.css';
import { type Span, Towers } from './Towers.tsx';

const LISTED = 50;
const OPEN = 'open';
/** What is said about it, without the remark of the driver. */
const reasonOf = (o: Finished) =>
  o.end === 'missed' ? (REASONS.find((r) => o.hold?.startsWith(r)) ?? o.hold ?? OPEN) : null;

type Filter = {
  end: End | null;
  span: Span | null;
  by: string | null;
  town: string | null;
  reason: string | null;
};
const ALL: Filter = { end: null, span: null, by: null, town: null, reason: null };

export function Reports() {
  const text = useText();
  const [days, setDays] = useState<number>(30);
  const { data, error } = useQuery({
    queryKey: ['reports', days],
    queryFn: () => api<Report>(`reports?days=${days}`),
    placeholderData: keepPreviousData,
  });
  if (data) return <City key={data.from} report={data} days={days} onDays={setDays} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

/** Every mark is also a filter: what is chosen in one place counts in all the others. */
function City({
  report,
  days,
  onDays,
}: {
  report: Report;
  days: number;
  onDays: (days: number) => void;
}) {
  const text = useText();
  const t = text.reports;
  const overall = useMe().role === 'super_admin';
  const [filter, setFilter] = useState(ALL);
  const list = useRef<HTMLElement>(null);
  const set = (part: Partial<Filter>) => setFilter((f) => ({ ...f, ...part }));

  const dates: string[] = [];
  for (let at = Date.parse(report.from); at <= Date.parse(report.to); at += 86_400_000)
    dates.push(new Date(at).toISOString().slice(0, 10));

  /** Orders that fit every choice, except the one of the part that asks. */
  const fitting = (but?: keyof Filter) => {
    const f = { ...filter, ...(but && { [but]: null }) };
    const [from, to] = f.span ? [dates[f.span[0]] ?? '', dates[f.span[1]] ?? ''] : ['', '9'];
    return report.orders.filter(
      (o) =>
        (!f.end || o.end === f.end) &&
        (!f.by || o.by === f.by) &&
        (!f.town || o.town === f.town) &&
        (!f.reason || reasonOf(o) === f.reason) &&
        o.day >= from &&
        o.day <= to,
    );
  };
  const none: Counts = { on_time: 0, late: 0, missed: 0 };
  const byDay = new Map(groups(fitting('span'), (o) => o.day));
  const perDay = dates.map((day) => ({ day, counts: byDay.get(day) ?? none }));
  const ends = groups(fitting('end'), () => '')[0]?.[1] ?? none;
  const chosen = fitting();
  const worst = [...chosen].sort(
    (a, b) =>
      ENDS.indexOf(b.end) - ENDS.indexOf(a.end) || b.late - a.late || b.day.localeCompare(a.day),
  );
  const toList = () => list.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ day: 'numeric', month: 'short', timeZone: 'UTC' },
  });
  const show = (i: number) => day.format(new Date(dates[i] ?? report.from));
  const [from, to] = filter.span ?? [0, dates.length - 1];
  const about = [
    from === to ? show(from) : t.period(show(from), show(to)),
    filter.by,
    filter.town && text.place(filter.town),
    filter.reason && (filter.reason === OPEN ? t.open : text.hold(filter.reason)),
  ].filter((s): s is string => Boolean(s));

  return (
    <main className={css.page}>
      <header>
        <Sun className={css.sun} />
        <div>
          <h1>{total(ends) ? t.sentence(ends.on_time, total(ends)) : t.nothing}</h1>
          <p>
            {about.reduce((a, b) => text.join(a, b))}
            {Object.values(filter).some(Boolean) && (
              <button type="button" onClick={() => setFilter(ALL)}>
                {t.clear}
              </button>
            )}
          </p>
        </div>
        <fieldset className={css.ranges} aria-label={t.range}>
          {RANGES.map((n) => (
            <button key={n} type="button" aria-pressed={n === days} onClick={() => onDays(n)}>
              {t.last(n)}
            </button>
          ))}
        </fieldset>
        <fieldset className={css.legend} aria-label={t.ends}>
          {ENDS.map((end) => (
            <button
              key={end}
              type="button"
              data-end={end}
              aria-pressed={filter.end === end}
              onClick={() => set({ end: filter.end === end ? null : end })}
            >
              <i />
              {t.end[end]} <b>{ends[end]}</b>
            </button>
          ))}
        </fieldset>
      </header>
      <Towers days={perDay} span={filter.span} onSpan={(span) => set({ span })} onList={toList} />

      <div className={css.parts}>
        {!overall && (
          <Bars
            title={t.reasons}
            empty={t.noReasons}
            rows={groups(fitting('reason'), reasonOf)}
            name={(key) => (key === OPEN ? t.open : text.hold(key))}
            value={filter.reason}
            onValue={(reason) => set({ reason })}
            onList={toList}
          />
        )}
        <Bars
          title={overall ? text.nav.companies : t.drivers}
          empty={t.nothing}
          rows={groups(fitting('by'), (o) => o.by)}
          name={(key) => key}
          value={filter.by}
          onValue={(by) => set({ by })}
          onList={toList}
          share
        />
        <Bars
          title={t.areas}
          empty={t.nothing}
          rows={groups(fitting('town'), (o) => o.town)}
          name={text.place}
          value={filter.town}
          onValue={(town) => set({ town })}
          onList={toList}
          share
        />
      </div>

      {!overall && (
        <section ref={list} className={css.list} aria-label={t.list}>
          <h2>{t.list}</h2>
          <p>{chosen.length > LISTED ? t.worst(LISTED, chosen.length) : t.all(chosen.length)}</p>
          <ul>
            {worst.slice(0, LISTED).map((o) => (
              <li key={o.id}>
                <Link to="/orders/$id" params={{ id: String(o.id) }} data-end={o.end}>
                  <i />
                  <b>{o.id}</b>
                  <span>{day.format(new Date(o.day))}</span>
                  <span>{text.place(o.town)}</span>
                  <span>{o.by}</span>
                  <span>
                    {o.end === 'on_time'
                      ? t.end.on_time
                      : o.end === 'late'
                        ? text.drive.late(o.late)
                        : o.hold
                          ? text.hold(o.hold)
                          : t.open}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className={css.table}>
        <summary>{t.table}</summary>
        <table>
          <thead>
            <tr>
              <th>{t.date}</th>
              {ENDS.map((end) => (
                <th key={end}>{t.end[end]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {perDay.map((d) => (
              <tr key={d.day}>
                <th>{day.format(new Date(d.day))}</th>
                {ENDS.map((end) => (
                  <td key={end}>{d.counts[end]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </main>
  );
}

function Bars({
  title,
  empty,
  rows,
  name,
  value,
  onValue,
  onList,
  share,
}: {
  title: string;
  empty: string;
  rows: [string, Counts][];
  name: (key: string) => string;
  value: string | null;
  onValue: (value: string | null) => void;
  onList: () => void;
  /** Say how much of it was on time, besides how many there were. */
  share?: boolean;
}) {
  const t = useText().reports;
  const most = Math.max(1, ...rows.map(([, c]) => total(c)));
  return (
    <section>
      <h2>{title}</h2>
      {rows.length === 0 && <p>{empty}</p>}
      <ul>
        {rows.map(([key, counts]) => (
          <li key={key}>
            <button
              type="button"
              aria-pressed={value === key}
              data-out={(value !== null && value !== key) || undefined}
              aria-label={t.day(name(key), counts)}
              title={ENDS.map((end) => `${t.end[end]} ${counts[end]}`).join('\n')}
              onClick={() => onValue(value === key ? null : key)}
              onDoubleClick={() => {
                onValue(key);
                onList();
              }}
            >
              <span>{name(key)}</span>
              <b>{total(counts)}</b>
              {share && (
                <small>{t.share(Math.round((counts.on_time / total(counts)) * 100))}</small>
              )}
              <span className={css.bar} style={{ '--part': total(counts) / most } as CSSProperties}>
                {ENDS.map(
                  (end) =>
                    counts[end] > 0 && (
                      <i key={end} data-end={end} style={{ flexGrow: counts[end] }} />
                    ),
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
