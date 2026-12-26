import { animate, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';
import { meQuery, queries } from './api.ts';
import { isDark, setDark } from './appearance.ts';
import { LanguageButton, useRtl, useText } from './lang.tsx';
import css from './sign-in.module.css';

export function SignIn({ closed }: { closed: boolean }) {
  const text = useText();
  const t = text.signIn;
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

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
      <div className={css.language}>
        <LanguageButton />
      </div>
      <form className={css.sign} onSubmit={onSubmit}>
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
      <Road />
    </main>
  );
}

const VAN = 116;

/** A road that runs from day into night. Where the van stops decides light or dark. */
function Road() {
  const t = useText().signIn;
  const ahead = useRtl() ? -1 : 1;
  const [dark, setDarkState] = useState(isDark);
  const road = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const x = useMotionValue(0);
  const end = () => ((road.current?.clientWidth ?? VAN) - VAN) * ahead;

  function choose(night: boolean) {
    setDark(night);
    setDarkState(night);
    animate(x, night ? end() : 0, { duration: 0.32, ease: 'easeOut' });
  }

  useLayoutEffect(() => {
    const park = () => x.set(isDark() ? end() : 0);
    park();
    addEventListener('resize', park);
    return () => removeEventListener('resize', park);
  }, [ahead]);

  return (
    <div className={css.road}>
      <span>{t.day}</span>
      <div className={css.lane} ref={road}>
        <m.button
          type="button"
          role="switch"
          aria-checked={dark}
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
          onDrag={() => {
            const night = x.get() * ahead > (end() * ahead) / 2;
            if (night !== dark) {
              setDark(night);
              setDarkState(night);
            }
          }}
          onDragEnd={() => choose(x.get() * ahead > (end() * ahead) / 2)}
          onClick={() => !moved.current && choose(!dark)}
        >
          <svg viewBox="0 0 116 56" width={VAN} height="56" aria-hidden="true" data-lights={dark}>
            <path className={css.beam} d="M104 36l30-7v18z" />
            <path className={css.body} d="M4 6h66v38H4z" />
            <path className={css.cab} d="M72 12h17l15 18v14H72z" />
            <path className={css.glass} d="M77 17h10l10 13H77z" />
            <circle className={css.wheel} cx="22" cy="46" r="8" />
            <circle className={css.wheel} cx="86" cy="46" r="8" />
          </svg>
        </m.button>
      </div>
      <span>{t.night}</span>
    </div>
  );
}
