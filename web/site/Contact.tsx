import * as m from 'motion/react-m';
import { useEffect, useState } from 'react';
import { clock } from '../../shared/clock.ts';
import { useText } from '../lang.tsx';
import { Road } from '../scene/Road.tsx';
import { Skyline, Sun, Van } from '../scene/Scene.tsx';
import { Depot } from './Buildings.tsx';
import css from './site.module.css';
import { Top } from './Top.tsx';

// Made up, and written so that nobody can take them for real ones: this is a project for a portfolio.
const PHONE = '+971 4 000 0000';
const EMAIL = 'hello@dawnhaul.example';
const [OPENS, CLOSES] = [8 * 60, 18 * 60];

function minuteInDubai() {
  const [h = 0, m = 0] = new Date()
    .toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' })
    .split(':')
    .map(Number);
  return h * 60 + m;
}

/** The depot opens its gate at the hours when someone answers. Drag the clock to see when. */
export function Contact() {
  const text = useText();
  const t = text.site;
  const [at, setAt] = useState(minuteInDubai);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(setCopied, 2500, null);
    return () => clearTimeout(timer);
  }, [copied]);
  const open = at >= OPENS && at < CLOSES;
  const ways = { phone: PHONE, email: EMAIL, address: t.exampleAddress };
  const move = { type: 'spring', duration: 0.9, bounce: 0 } as const;

  return (
    <div className={css.page}>
      <Top />
      <main className={css.track}>
        <div className={css.answer}>
          <h1>{t.talk}</h1>
          <p role="status">{open ? t.openUntil(clock(CLOSES)) : t.closedUntil(clock(OPENS))}</p>
        </div>
        <div className={css.journey}>
          <Sun className={`${css.disc} ${css.noon}`} />
          <Skyline className={css.far} />
          <div className={css.front}>
            <Depot />
            <m.i initial={false} animate={{ scaleY: open ? 1 : 0 }} transition={move} />
          </div>
          <m.div
            className={css.leaving}
            initial={false}
            animate={{ x: open ? 0 : -170 }}
            transition={move}
          >
            <Van width={130} />
          </m.div>
          <ul className={css.ways}>
            {(['phone', 'email', 'address'] as const).map((way) => (
              <li key={way}>
                <button
                  type="button"
                  title={t.copyIt}
                  onClick={() =>
                    navigator.clipboard.writeText(ways[way]).then(
                      () => setCopied(way),
                      () => setCopied(null),
                    )
                  }
                >
                  <span>{t.way[way]}</span>
                  <b dir={way === 'address' ? undefined : 'ltr'}>{ways[way]}</b>
                  <small aria-live="polite">{copied === way ? t.copiedIt : t.copyIt}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={css.hours}>
          <label>
            <span>{t.atHour(clock(at))}</span>
            <input
              type="range"
              min="0"
              max="1435"
              step="5"
              value={at}
              onChange={(e) => setAt(e.target.valueAsNumber)}
              onDoubleClick={() => setAt(minuteInDubai())}
            />
          </label>
          <p>{t.exampleHelp}</p>
        </div>
      </main>
      <Road slim />
    </div>
  );
}
