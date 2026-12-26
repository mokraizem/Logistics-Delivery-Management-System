import {
  animate,
  type MotionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import * as m from 'motion/react-m';
import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { meQuery, queries } from './api.ts';
import { isDark, setDark } from './appearance.ts';
import type { City } from './city.ts';
import { LanguageButton, useText } from './lang.tsx';
import { useWheels, Van } from './scene/Scene.tsx';
import css from './sign-in.module.css';

export function SignIn({ closed }: { closed: boolean }) {
  const text = useText();
  const t = text.signIn;
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The hour: 0 is day, 1 is night. The van sets it, the sky and the city follow. */
  const time = useMotionValue(isDark() ? 1 : 0);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setProblem(null);
    const answer = await fetch('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).catch(() => null);
    setBusy(false);
    if (answer?.ok) return queries.resetQueries({ queryKey: meQuery.queryKey });
    if (answer?.status === 429) setProblem(t.slow);
    else if (answer && answer.status < 500) setProblem(t.wrong);
    else setProblem(text.problem.failed);
  }

  return (
    <main className={css.page}>
      <Sky time={time} />
      <Sentence time={time} />
      <CityView time={time} />
      <div className={css.language}>
        <LanguageButton />
      </div>
      <form className={css.sign} onSubmit={onSubmit} data-problem={!!problem || undefined}>
        <h1>{t.title}</h1>
        <label>
          {t.email}
          <input name="email" type="email" dir="ltr" autoComplete="username" required />
        </label>
        <label>
          {t.password}
          <span className={css.password}>
            <input
              name="password"
              type={shown ? 'text' : 'password'}
              dir="ltr"
              autoComplete="current-password"
              required
            />
            <button type="button" onClick={() => setShown(!shown)}>
              {shown ? t.hide : t.show}
            </button>
          </span>
        </label>
        <button type="submit" disabled={busy}>
          {t.submit}
        </button>
        <p role="alert">{problem ?? (closed ? text.problem.closed : null)}</p>
      </form>
      <Road time={time} />
    </main>
  );
}

/** The sun sets behind the city as the van drives into the night, and the moon comes up. */
function Sky({ time }: { time: MotionValue<number> }) {
  const dusk = useTransform(time, [0.1, 0.45], [0, 1]);
  const night = useTransform(time, [0.45, 0.85], [0, 1]);
  const sunY = useTransform(time, [0, 0.5], ['0vh', '37vh']);
  const sunX = useTransform(time, [0, 0.5], ['0vw', '-5vw']);
  const sunLight = useTransform(time, [0.48, 0.58], [1, 0]);
  const moonLight = useTransform(time, [0.46, 0.56], [0, 1]);
  const moonY = useTransform(time, [0.5, 1], ['37vh', '0vh']);
  const moonX = useTransform(time, [0.5, 1], ['-8vw', '0vw']);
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

/** Stands in the sky behind the towers. The night goes through it as the van drives below. */
function Sentence({ time }: { time: MotionValue<number> }) {
  const lines = useText().signIn.sentence;
  // Arabic letters hold on to each other, so there the night comes word by word.
  const parts = lines.map((line) => line.split(/ /).map((w) => (/[a-z]/i.test(w) ? [...w] : [w])));
  const longest = Math.max(...parts.map((words) => words.flat().length));
  return (
    <p className={css.sentence}>
      <span>{lines.join(' ')}</span>
      {parts.map((words, i) => {
        let at = 0;
        return (
          <b key={lines[i]} dir="auto" aria-hidden="true">
            {words.map((word) => (
              <i key={word.join('')}>
                {word.map((letter) => (
                  <Letter
                    key={at}
                    time={time}
                    when={0.15 + (at++ / longest) * 0.7}
                    colors={i ? ['#1c4fa8', '#ffdc97'] : ['#123a7a', '#eef3fd']}
                  >
                    {letter}
                  </Letter>
                ))}
              </i>
            ))}
          </b>
        );
      })}
    </p>
  );
}

function Letter({
  time,
  when,
  colors,
  children,
}: {
  time: MotionValue<number>;
  /** The hour at which the night reaches it. */
  when: number;
  colors: [day: string, night: string];
  children: string;
}) {
  const around = [when - 0.13, when, when + 0.13];
  const color = useTransform(time, [when - 0.05, when + 0.05], colors);
  const y = useTransform(time, around, ['0em', '-0.16em', '0em']);
  return <m.span style={{ color, y }}>{children}</m.span>;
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

/** Decoration with a purpose: the same colors and steps as a real order. Without WebGL only the sky stays. */
function CityView({ time }: { time: MotionValue<number> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion() ?? false;
  useEffect(() => {
    let city: City | undefined;
    let gone = false;
    import('./city.ts')
      .then(({ startCity }) => {
        if (!gone && canvas.current) city = startCity(canvas.current, still, time.get());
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
  }, [still, time]);
  return <canvas ref={canvas} className={css.city} />;
}

const VAN = 116;
const DRIVE = 6; // seconds from one end of the road to the other

/** A road that runs from day into night. Where the van stops decides light or dark. */
function Road({ time }: { time: MotionValue<number> }) {
  const t = useText().signIn;
  const [night, setNight] = useState(isDark);
  const still = useReducedMotion();
  const road = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);
  const end = () => (road.current?.clientWidth ?? VAN) - VAN;

  function drive(to: boolean) {
    setNight(to);
    const far = Math.abs((to ? 1 : 0) - time.get());
    animate(x, to ? end() : 0, { duration: still ? 0 : DRIVE * far, ease: 'easeInOut' });
  }

  useLayoutEffect(() => {
    const park = () => {
      x.stop();
      x.set(isDark() ? end() : 0);
    };
    park();
    addEventListener('resize', park);
    // The screen turns dark while the sun is down and the moon is not up yet.
    const stop = x.on('change', (at) => {
      time.set(at / end());
      const dark = time.get() > 0.5;
      if (dark !== isDark()) setDark(dark);
    });
    return () => {
      removeEventListener('resize', park);
      stop();
    };
  }, [time, x]);

  return (
    <div className={css.road}>
      <span>{t.day}</span>
      <div className={css.lane} ref={road}>
        <m.button
          type="button"
          role="switch"
          aria-checked={night}
          aria-label={t.road}
          title={t.roadHelp}
          className={css.van}
          style={{ x, width: VAN }}
          drag="x"
          dragConstraints={road}
          dragElastic={0}
          dragMomentum={false}
          onPointerDown={() => {
            moved.current = false;
          }}
          onDragStart={() => {
            moved.current = true;
          }}
          onDragEnd={() => drive(time.get() > 0.5)}
          onClick={() => !moved.current && drive(!night)}
        >
          <Van turn={wheels} width={VAN} />
        </m.button>
      </div>
      <span>{t.night}</span>
    </div>
  );
}
