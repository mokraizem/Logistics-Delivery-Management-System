import { Link, useLocation } from '@tanstack/react-router';
import { useReducedMotion, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { type FormEvent, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Problem } from '../shared/api.ts';
import { signIn } from './api.ts';
import { night as time } from './appearance.ts';
import { Credit } from './Credit.tsx';
import type { City } from './city.ts';
import { LanguageButton, useText } from './lang.tsx';
import { Password } from './Password.tsx';
import { Mark } from './scene/Mark.tsx';
import { Road } from './scene/Road.tsx';
import css from './sign-in.module.css';

const forgot = () => import('./register/Forgot.tsx');
const Forgot = lazy(() => forgot().then((m) => ({ default: m.Forgot })));
const Reset = lazy(() => forgot().then((m) => ({ default: m.Reset })));
const Confirm = lazy(() => forgot().then((m) => ({ default: m.Confirm })));
const Register = lazy(() =>
  import('./register/Register.tsx').then((m) => ({ default: m.Register })),
);

const NOTHING: string[] = [];

/** The way in, with the city behind it. Registering is another sign in front of the same city. */
export function SignIn({ problem }: { problem: Problem }) {
  const text = useText();
  const t = text.signIn;
  const [, first, who] = useLocation().pathname.split('/');
  const unconfirmed = problem === 'unconfirmed';
  const registering = first === 'register' && !unconfirmed;
  return (
    <main className={css.page}>
      <Sky />
      {/* The big sentence makes room for the taller signs of registering. */}
      <CityView lines={registering ? NOTHING : t.sentence} />
      {!registering && <p className={css.sentence}>{t.sentence.join(' ')}</p>}
      <p className={css.brand}>
        <Mark />
        <b>{text.site.name}</b>
      </p>
      <div className={css.language}>
        <Link to="/track">{text.site.track}</Link>
        <Link to="/tour">{text.site.tour}</Link>
        <LanguageButton />
      </div>
      <Suspense fallback={<div />}>
        {unconfirmed ? (
          <Confirm />
        ) : registering ? (
          <Register who={who} />
        ) : first === 'forgot' ? (
          <Forgot />
        ) : first === 'reset' ? (
          <Reset />
        ) : (
          <SignInForm closed={problem === 'closed'} />
        )}
      </Suspense>
      {!registering && <Credit />}
      <Road />
    </main>
  );
}

function SignInForm({ closed }: { closed: boolean }) {
  const text = useText();
  const t = text.signIn;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    const status = await signIn(String(form.get('email')), String(form.get('password')));
    setBusy(false);
    if (status === 429) setProblem(t.slow);
    else if (status >= 500) setProblem(text.problem.failed);
    else if (status !== 200) setProblem(t.wrong);
  }

  return (
    <form className={css.sign} onSubmit={onSubmit} data-problem={!!problem || undefined}>
      <h1>{t.title}</h1>
      <label>
        {t.email}
        <input name="email" type="email" dir="ltr" autoComplete="username" required />
      </label>
      <Password />
      <button type="submit" disabled={busy}>
        {t.submit}
      </button>
      <Link to="/register">{text.register.open}</Link>
      <Link to="/forgot" data-small>
        {text.forgot.open}
      </Link>
      <p role="alert">{problem ?? (closed ? text.problem.closed : null)}</p>
    </form>
  );
}

const behind = (from: string, share: number) => `calc(min(28vh + ${from}, 12vw) * ${share})`;

/** The sun sets behind the city as the van drives into the night, and the moon comes up. */
function Sky() {
  const dusk = useTransform(time, [0.1, 0.45], [0, 1]);
  const night = useTransform(time, [0.45, 0.85], [0, 1]);
  // Both go down behind the towers of Downtown, which stand at 66vw + 28vh on every screen.
  const sunY = useTransform(time, [0, 0.5], ['0vh', '46vh']);
  const sunX = useTransform(time, (t) => behind('46px - 10vw', Math.min(1, t * 2)));
  const sunLight = useTransform(time, [0.47, 0.5], [1, 0]);
  const moonLight = useTransform(time, [0.5, 0.53], [0, 1]);
  const moonY = useTransform(time, [0.5, 1], ['46vh', '0vh']);
  const moonX = useTransform(time, (t) => behind('38px - 13vw', Math.min(1, 2 - t * 2)));
  const clouds = useTransform(time, [0, 0.4, 0.8], ['#ffffff', '#ffd9c2', '#3b4c70']);
  return (
    <div className={css.sky} aria-hidden="true">
      <m.div className={css.dusk} style={{ opacity: dusk }} />
      <m.div className={css.night} style={{ opacity: night }}>
        <svg width="100%" height="38%" aria-hidden="true">
          {STARS.map(([x, y, r]) => (
            <circle key={x} cx={`${x}%`} cy={`${y}%`} r={r} />
          ))}
        </svg>
      </m.div>
      <m.div className={css.sun} style={{ x: sunX, y: sunY, opacity: sunLight }}>
        <m.div style={{ opacity: dusk }} />
      </m.div>
      <m.svg className={css.clouds} width="100%" height="40%" style={{ color: clouds }}>
        {CLOUDS.map(([y, seconds, at, size]) => (
          <g
            key={y}
            style={{ animationDuration: `${seconds}s`, animationDelay: `${-seconds * at}s` }}
          >
            <path
              transform={`translate(0 ${y}) scale(${size})`}
              d="M12 40h150M44 24h96M66 8h38"
              strokeWidth="17"
            />
          </g>
        ))}
      </m.svg>
      <m.svg
        className={css.moon}
        viewBox="0 0 100 100"
        style={{ x: moonX, y: moonY, opacity: moonLight }}
      >
        <circle cx="50" cy="50" r="50" />
        <path d="M30 22a13 11 0 1 0 .1 0M62 36a8 7 0 1 0 .1 0M44 60a16 12 0 1 0 .1 0M76 60a6 6 0 1 0 .1 0" />
      </m.svg>
    </div>
  );
}

/** Height, seconds to cross the sky, where on the way it starts, size. */
const CLOUDS: [number, number, number, number][] = [
  [26, 260, 0.2, 0.9],
  [92, 190, 0.66, 1.25],
  [150, 330, 0.45, 0.75],
  [58, 230, 0.92, 0.7],
];

const STARS = Array.from({ length: 90 }, (_, i) => [
  Math.round(((i * 61.803) % 100) * 100) / 100,
  (i * i * 7.13) % 100,
  i % 9 ? 0.8 : 1.5,
]);

/** Decoration with a purpose: the same colors and steps as a real order. Without WebGL the sky and the sentence stay. */
function CityView({ lines }: { lines: readonly string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion() ?? false;
  const [city, setCity] = useState<City | null>(null);
  useEffect(() => {
    let city: City | undefined;
    let gone = false;
    import('./city.ts')
      .then(({ startCity }) => {
        if (!gone && canvas.current) {
          city = startCity(canvas.current, still, time.get());
          setCity(city);
        }
      })
      .catch(() => {
        if (canvas.current) canvas.current.hidden = true;
      });
    const stop = time.on('change', (t) => city?.setTime(t));
    return () => {
      gone = true;
      stop();
      city?.stop();
    };
  }, [still]);
  useEffect(() => {
    if (!city) return;
    let gone = false;
    const text = lines.join(' ');
    const rtl = !/[a-z]/i.test(text);
    // It is painted once, so its letters have to be there.
    document.fonts
      .load(`800 200px "${rtl ? 'Readex Pro' : 'Overpass'} Variable"`, text)
      .finally(() => gone || city.write(lines, rtl));
    return () => {
      gone = true;
    };
  }, [city, lines]);
  return <canvas ref={canvas} className={css.city} />;
}
