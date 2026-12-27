import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useReducedMotion, useSpring } from 'motion/react';
import * as m from 'motion/react-m';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LIMITS, type Subscription } from '../../shared/subscription.ts';
import { api, problemOf } from '../api.ts';
import { useText } from '../lang.tsx';
import { PaymentList } from '../lists/PaymentList.tsx';
import { Skyline, useWheels, Van } from '../scene/Scene.tsx';
import scene from '../scene/scene.module.css';
import { Palm } from '../site/Buildings.tsx';
import css from './roadside.module.css';

const PAGE = { people: '/people', vehicles: '/fleet', orders: '/orders' } as const;
const VAN = 76;

/** One street for the account: the plan is a fuel station, and the password is kept in the gatehouse. */
export function Roadside({ plan, onDone }: { plan: boolean; onDone: () => void }) {
  const { data } = useQuery({
    queryKey: ['subscription'],
    queryFn: () => api<Subscription>('subscription'),
    enabled: plan,
  });
  const text = useText();
  const street = useRef<HTMLDivElement>(null);
  const still = useReducedMotion() ?? false;
  const [through, setThrough] = useState(false);
  const x = useSpring(0, { stiffness: 34, damping: 15 });
  const wheels = useWheels(x, VAN);

  /** Stops the van in front of something on the street. By itself it waits at the barrier. */
  const drive = useCallback(
    (to?: Element) => {
      const road = street.current?.getBoundingClientRect();
      const barrier = street.current?.querySelector('[data-barrier]')?.getBoundingClientRect();
      if (!road || !barrier) return;
      const at = to?.getBoundingClientRect();
      const goal = at ? at.left + at.width / 2 - VAN / 2 : barrier.left - VAN - 6;
      const next = Math.max(0, goal - road.left);
      if (still) x.jump(next);
      else x.set(next);
    },
    [still, x],
  );
  useEffect(() => {
    drive();
    const watch = new ResizeObserver(() => drive());
    if (street.current) watch.observe(street.current);
    return () => watch.disconnect();
  }, [drive, data]);

  useEffect(() => {
    if (!through) return;
    if (!still) x.set((street.current?.clientWidth ?? 0) + VAN);
    const back = setTimeout(() => {
      setThrough(false);
      // It comes round the block and waits at the barrier again.
      x.jump(-VAN);
      drive();
    }, 3200);
    return () => clearTimeout(back);
  }, [through, still, x, drive]);

  if (plan && !data) return null;
  return (
    <>
      <div ref={street} className={css.street} data-alone={!plan || undefined}>
        <Skyline className={css.city} />
        <i className={css.sun} aria-hidden="true" />
        <div className={css.plots}>
          {data && <Station data={data} onLook={drive} />}
          {!plan && <Garden />}
          <Gatehouse
            open={through}
            onDone={() => {
              setThrough(true);
              onDone();
            }}
          />
          {!plan && <Garden />}
        </div>
        <div className={css.road} aria-hidden="true">
          <m.div style={{ x }}>
            <Van width={VAN} turn={wheels} />
          </m.div>
        </div>
      </div>
      {data && data.payments.length > 0 && (
        <section className={css.payments}>
          <h2>{text.companies.payments}</h2>
          <PaymentList payments={data.payments} />
        </section>
      )}
    </>
  );
}

/** What the company pays for: a pump for everything the plan limits. */
function Station({ data, onLook }: { data: Subscription; onLook: (at?: Element) => void }) {
  const text = useText();
  const t = text.settings;
  const { plan, used } = data;
  const end = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return (
    <section className={css.station}>
      <header>
        <h2>{t.subscription(text.plan[plan.id])}</h2>
        <p>
          {text.companies.price(plan.price)}.{' '}
          {text.companies.until(end.format(new Date(data.paidUntil)))}
        </p>
      </header>
      <ul onMouseLeave={() => onLook()}>
        {LIMITS.map((what) => {
          const most = plan[what];
          const share = most === null ? 0 : Math.min(1, used[what] / most);
          return (
            <li key={what} data-full={share >= 0.9 || undefined}>
              <Link
                to={PAGE[what]}
                onMouseEnter={(e) => onLook(e.currentTarget)}
                onFocus={(e) => onLook(e.currentTarget)}
              >
                <svg viewBox="0 0 120 70" width="120" height="70" aria-hidden="true">
                  <path d="M12 60a48 48 0 0 1 96 0" pathLength="100" />
                  {most !== null && (
                    <>
                      <path
                        d="M12 60a48 48 0 0 1 96 0"
                        pathLength="100"
                        data-used
                        style={{ strokeDasharray: `${share * 100} 100` }}
                      />
                      <path
                        d="M60 60V24"
                        data-needle
                        style={{ rotate: `${share * 180 - 90}deg` }}
                      />
                    </>
                  )}
                  <circle cx="60" cy="60" r="6" />
                </svg>
                <b>{t.of(used[what], most)}</b>
                <span>{t.use[what]}</span>
                <svg
                  className={css.hose}
                  viewBox="0 0 26 92"
                  width="26"
                  height="92"
                  aria-hidden="true"
                >
                  <path d="M2 8h8q12 0 12 14v44q0 16-10 16-8 0-8-12V52" />
                  <path data-nozzle d="M-2 38h11v16h-5v8h-6z" />
                </svg>
              </Link>
            </li>
          );
        })}
      </ul>
      <p>{t.noSale}</p>
    </section>
  );
}

/** Palms, a bench and a street lamp beside the gatehouse. */
const Garden = () => (
  <svg
    className={`${scene.parts} ${css.garden}`}
    viewBox="0 120 300 210"
    width="300"
    height="210"
    aria-hidden="true"
  >
    <Palm x={52} high={170} />
    <Palm x={128} high={118} />
    <Palm x={256} high={148} />
    <path data-part="dark" d="M224 200h4v130h-4zM204 196h44v5h-44z" />
    <path data-part="lamp" d="M205 201h14v5h-14zM233 201h14v5h-14z" />
    <path data-part="roof" d="M150 300h64v5h-64zM150 288h64v5h-64z" />
    <path data-part="dark" d="M156 305h4v25h-4zM204 305h4v25h-4z" />
    <path
      data-part="green"
      d="M10 330q-2-18 12-18 8-10 18 0 14 0 12 18zM222 330q0-14 12-14 8-8 16 0 12 0 12 14z"
    />
  </svg>
);

/** Whoever knows the current password sets a new one, and the barrier opens. */
function Gatehouse({ open, onDone }: { open: boolean; onDone: () => void }) {
  const text = useText();
  const t = text.settings;
  const change = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api('auth/change-password', 'POST', { ...body, revokeOtherSessions: true }),
  });
  return (
    <section className={css.house}>
      <h2>
        <svg viewBox="0 0 20 22" width="20" height="22" aria-hidden="true">
          <path d="M5 10V7a5 5 0 0 1 10 0v3" />
          <path data-body d="M2 10h16v11H2z" />
        </svg>
        {t.password}
      </h2>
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
      <svg
        className={css.barrier}
        data-barrier
        data-open={open || undefined}
        viewBox="0 0 120 70"
        width="120"
        height="70"
        aria-hidden="true"
      >
        <path data-post d="M100 26h14v44h-14z" />
        <g>
          <path data-arm d="M2 32h110v8H2z" />
          <path data-red d="M2 32h14v8H2zM30 32h14v8H30zM58 32h14v8H58zM86 32h14v8H86z" />
        </g>
        <circle cx="107" cy="22" r="5" />
      </svg>
    </section>
  );
}
