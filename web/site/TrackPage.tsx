import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { readCode, showCode, type Tracking } from '../../shared/tracking.ts';
import { api, problemOf } from '../api.ts';
import { useText } from '../lang.tsx';
import { Road } from '../scene/Road.tsx';
import { CodeForm } from './CodeForm.tsx';
import { Journey, STEPS, type Step } from './Journey.tsx';
import css from './site.module.css';
import { Top } from './Top.tsx';

// The map is large and only needed while the van is on its way.
const Track = lazy(() => import('../shipments/Track.tsx').then((m) => ({ default: m.Track })));

/** Follow a delivery without an account. Whoever has the code sees where it is, and nothing about whom it is for. */
export function TrackPage() {
  const text = useText();
  const t = text.site;
  const typed: string | undefined = useParams({ strict: false }).code;
  const code = typed && readCode(typed);
  const { data, error } = useQuery({
    queryKey: ['track', code],
    queryFn: () => api<Tracking>(`track/${code}`),
    enabled: !!code,
    refetchInterval: ({ state }) =>
      state.data?.live ? 5000 : state.data?.stage === 'delivered' ? false : 20_000,
  });
  const missing = !!typed && (!code || (error && problemOf(error) === 'not_found'));
  /** An earlier moment, while the reader looks back. */
  const [back, setBack] = useState<Step | null>(null);
  // Another delivery, or news about this one.
  useEffect(() => setBack(null), [code, data?.stage]);

  const at = (step: Step) => data?.events.findLast((e) => e.what === step)?.at;
  const when = new Intl.DateTimeFormat(text.locale, {
    ...{ weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' },
    ...{ hour12: false, timeZone: 'Asia/Dubai' },
  });
  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' },
  });

  let says: string = t.where;
  let more: string = t.whereHelp;
  if (missing) [says, more] = [t.missing, t.badCode];
  else if (error && !data) [says, more] = [text.problem[problemOf(error)], ''];
  else if (code && !data) [says, more] = [t.looking, ''];
  else if (back) {
    const then = at(back);
    says = t.step[back];
    more = then ? when.format(new Date(then)) : t.stepHelp[back];
  } else if (data) {
    says = now(data);
    more = `${text.join(t.from(data.company), text.place(data.town))}. ${text.shipments.window(
      day.format(new Date(data.day)),
      data.from,
      data.to,
    )}`;
  }
  function now({ stage, live, start }: Tracking) {
    if (stage === 'moving') return live ? text.shipments.arrives(live.left) : text.shipments.onRoad;
    if (stage === 'assigned')
      return start === null ? text.shipments.did.assigned : text.shipments.planned(start);
    return stage === 'waiting' ? text.shipments.waiting : text.stage[stage];
  }

  return (
    <div className={css.page}>
      <Top />
      <main className={css.track} data-stage={data?.stage}>
        <div className={css.answer}>
          <h1 aria-live="polite">{says}</h1>
          <p>{more}</p>
        </div>
        <Journey
          // Another delivery starts at the depot again.
          key={data?.code ?? ''}
          stage={data?.stage}
          share={data?.live?.share}
          reached={
            data
              ? Math.max(
                  0,
                  STEPS.findLastIndex((s) => at(s)),
                )
              : STEPS.length - 1
          }
          time={(step) => at(step)}
          back={back}
          onBack={setBack}
        />
        <div className={css.below}>
          <CodeForm code={code ? showCode(code) : ''} />
          {data && (
            <p>
              {text.orders.label(data.order)}
              {data.stage === 'held' && <span>{t.held}</span>}
            </p>
          )}
        </div>
        {data?.live && (
          <Suspense>
            <Track live={data.live} town={data.town} />
          </Suspense>
        )}
      </main>
      <Road slim />
    </div>
  );
}
