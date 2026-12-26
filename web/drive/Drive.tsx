import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import * as m from 'motion/react-m';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { clock } from '../../shared/clock.ts';
import type { MyDay, SavedOrder, Stage } from '../../shared/orders.ts';
import { api, problemOf, queries } from '../api.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import { Van } from '../scene/Scene.tsx';
import css from './drive.module.css';
import { Report, type Told } from './Report.tsx';
import { useShare } from './share.ts';
import { Windscreen } from './Windscreen.tsx';

type Step = { o: SavedOrder; to: 'moving' | 'delivered' | 'held' } & Partial<Omit<Told, 'to'>>;

const directions = (o: SavedOrder) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1',
    travelmode: 'driving',
    destination: `${o.address}, ${o.town}, Dubai`,
  })}`;

export function Drive() {
  const text = useText();
  const t = text.drive;
  const navigate = useNavigate();
  const { id } = useParams({ strict: false });
  const [said, setSaid] = useState('');
  const [asking, setAsking] = useState<{ id: number; to: Told['to'] } | null>(null);
  const { wanted, state, kmh, share } = useShare();
  const card = useRef<HTMLElement>(null);

  const { data, error } = useQuery({
    queryKey: ['orders', 'my-day'],
    queryFn: () => api<MyDay>('my-day'),
    refetchInterval: 15_000,
  });
  const stops = data?.stops ?? [];
  const now = data?.now ?? 0;
  const next = stops.find((o) => o.stage === 'moving') ?? stops.find((o) => o.stage === 'assigned');
  const shown = stops.find((o) => String(o.id) === id) ?? next;

  const go = useMutation({
    mutationFn: ({ o, ...body }: Step) =>
      api(`orders/${o.id}/stage`, 'POST', { ...body, from: o.stage }),
    onSuccess: (_, { o, to }) => {
      setSaid(t.said[to](o.id));
      setAsking(null);
      if (to !== 'moving') navigate({ to: '/drive' });
    },
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders'] }),
  });

  // On a phone the list is below the card, so choosing a stop brings the card back into view.
  useEffect(() => {
    if (id) card.current?.scrollIntoView({ block: 'nearest' });
  }, [id]);

  function due(o: SavedOrder) {
    if (o.start === null) return t.noTime;
    if (now < o.start) return t.inTime(o.start - now);
    return now <= o.to ? t.before(o.to) : t.late(now - o.to);
  }
  const ask = asking?.id === shown?.id ? asking : null;

  return (
    <main className={css.page}>
      <h1>{t.title}</h1>
      <Windscreen
        stop={next}
        due={next && due(next)}
        done={stops.filter((o) => o.stage === 'delivered').length}
        all={stops.length}
        kmh={kmh}
        onSign={() => navigate({ to: '/drive' })}
      />
      <div className={css.under}>
        <div className={css.main}>
          <p role="status">{said}</p>
          {error && <p role="alert">{text.problem[problemOf(error)]}</p>}
          {data && !shown && <p className={css.calm}>{stops.length ? t.finished : t.none}</p>}
          {shown && (
            <m.article
              key={shown.id}
              ref={card}
              className={css.stop}
              data-stage={shown.stage}
              aria-label={text.orders.label(shown.id)}
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              <header>
                <span>
                  <Mark stage={shown.stage} />
                  {text.stage[shown.stage]}
                </span>
                <span>{text.orders.label(shown.id)}</span>
                <h2 dir="auto">{shown.customer}</h2>
                <p>
                  <b>{text.place(shown.town)}</b>
                  <br />
                  <bdi>{shown.address}</bdi>
                </p>
              </header>
              <dl>
                <div>
                  <dt>{text.panel.arrives}</dt>
                  <dd>
                    <b>{shown.start === null ? t.noTime : clock(shown.start)}</b>
                  </dd>
                </div>
                <div>
                  <dt>{text.panel.expects}</dt>
                  <dd>{text.panel.span(shown.from, shown.to)}</dd>
                </div>
                <div>
                  <dt>{text.panel.goods}</dt>
                  <dd>{text.board.kg(shown.goods, shown.kg)}</dd>
                </div>
              </dl>
              {shown.hold && <p className={css.hold}>{text.hold(shown.hold)}</p>}
              {ask ? (
                <Report
                  key={ask.to}
                  to={ask.to}
                  busy={go.isPending}
                  onSend={(told) => go.mutate({ o: shown, ...told })}
                  onCancel={() => {
                    go.reset();
                    setAsking(null);
                  }}
                >
                  {go.error && <p role="alert">{text.problem[problemOf(go.error)]}</p>}
                </Report>
              ) : (
                <Steps
                  o={shown}
                  busy={go.isPending}
                  onGo={(to) => {
                    setSaid('');
                    if (to === 'moving') go.mutate({ o: shown, to });
                    else {
                      go.reset();
                      setAsking({ id: shown.id, to });
                    }
                  }}
                >
                  {go.error && <p role="alert">{text.problem[problemOf(go.error)]}</p>}
                </Steps>
              )}
            </m.article>
          )}
        </div>
        <aside>
          <label className={css.share} data-state={state}>
            <input
              type="checkbox"
              role="switch"
              aria-checked={wanted}
              checked={wanted}
              onChange={(e) => share(e.currentTarget.checked)}
            />
            <span>
              <b>{t.share}</b>
              <small role="status">{t.sharing[state]}</small>
            </span>
          </label>
          {stops.length > 0 && (
            <section className={css.stops}>
              <h2>{t.stops}</h2>
              <ol>
                {stops.map((o) => (
                  <li key={o.id} data-stage={o.stage}>
                    <button
                      type="button"
                      aria-current={o.id === shown?.id || undefined}
                      title={`${o.goods}, ${text.stage[o.stage]}`}
                      onClick={() => navigate({ to: '/drive/$id', params: { id: String(o.id) } })}
                      onDoubleClick={() => window.open(directions(o), '_blank', 'noreferrer')}
                    >
                      <i>
                        <Mark stage={o.stage} />
                      </i>
                      <time>{o.start === null ? '' : clock(o.start)}</time>
                      <span>
                        <b>{text.place(o.town)}</b>
                        <bdi>{o.customer}</bdi>
                      </span>
                      {o.id === next?.id && (
                        <m.em layoutId="van" transition={{ type: 'spring', duration: 0.7 }}>
                          <Van width={44} />
                        </m.em>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

/** What can be done with a stop now, the likely one first and largest. */
function Steps({
  o,
  busy,
  onGo,
  children,
}: {
  o: SavedOrder;
  busy: boolean;
  onGo: (to: Step['to']) => void;
  children: ReactNode;
}) {
  const text = useText();
  const t = text.drive;
  const main: Partial<Record<Stage, Step['to']>> = { assigned: 'moving', moving: 'delivered' };
  const to = main[o.stage];
  return (
    <div className={css.steps}>
      {children}
      {to && (
        <button type="button" data-main disabled={busy} onClick={() => onGo(to)}>
          {to === 'moving' ? text.orders.next.moving : t.deliver}
        </button>
      )}
      <a href={directions(o)} target="_blank" rel="noreferrer">
        {t.directions}
      </a>
      <a href={`tel:${o.phone}`}>{t.call}</a>
      {to && (
        <button type="button" disabled={busy} onClick={() => onGo('held')}>
          {t.trouble}
        </button>
      )}
    </div>
  );
}
