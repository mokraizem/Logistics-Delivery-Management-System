import { AnimatePresence, animate, useMotionValue, useSpring, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useState } from 'react';
import type { SavedOrder } from '../../shared/orders.ts';
import { PLACES } from '../../shared/places.ts';
import { useDepot } from '../api.ts';
import { useText } from '../lang.tsx';
import { Skyline, Sun } from '../scene/Scene.tsx';
import css from './windscreen.module.css';

/** The fastest a van may go on the roads of Dubai, and the end of its dial. */
const FASTEST = 140;
/** From the first mark of a dial to its last, in degrees. */
const SWEEP = 240;

/** The road as the driver sees it. The sign over it shows where this trip goes. */
export function Windscreen({
  stop,
  due,
  done,
  all,
  kmh,
  onSign,
}: {
  stop?: SavedOrder;
  due?: string;
  done: number;
  all: number;
  kmh: number;
  onSign: () => void;
}) {
  const text = useText();
  const t = text.drive;
  const depot = useDepot();
  const [flash, setFlash] = useState(0);
  // The wheel turns with the hand and comes back by itself, like a real one.
  const turn = useMotionValue(0);
  const smooth = useSpring(turn, { stiffness: 120, damping: 20 });
  const view = useTransform(
    smooth,
    (deg) => `translateX(${deg * -0.35}px) rotateZ(${deg / 60}deg)`,
  );
  const far = useTransform(smooth, (deg) => deg * -0.6);

  const town = stop?.town ?? depot;
  return (
    <m.section
      className={css.cab}
      data-moving={stop?.stage === 'moving' || undefined}
      onPan={(_, { offset }) => turn.set(Math.max(-110, Math.min(110, offset.x * 0.8)))}
      onPanEnd={() => animate(turn, 0, { type: 'spring', stiffness: 60, damping: 9 })}
    >
      <div className={css.outside} aria-hidden="true">
        <Sun className={css.sun} />
        <m.div style={{ x: far }} className={css.city}>
          <Skyline />
        </m.div>
        <m.div className={css.world} style={{ transform: view }}>
          <i className={css.distance} />
          <div className={css.road}>
            <i />
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <svg
              key={i}
              aria-hidden="true"
              viewBox="0 0 90 170"
              data-side={i % 2 ? 'left' : 'right'}
              style={{ animationDelay: `${i * -1.5}s` }}
            >
              {i % 3 ? (
                <>
                  <path d="M43 170V14q0-8-9-8H12v4h20q6 0 6 6v154z" />
                  <path d="M4 5h22v6H4z" />
                </>
              ) : (
                <>
                  <path d="M42 170q-5-60 2-118h6q-4 58 0 118z" />
                  <path d="M47 54Q24 26 4 46q18-6 30 6-20 0-24 20 14-14 34-14-8 12-2 28 2-18 8-28 14 4 20 22 6-22-14-26 14-6 28 4-10-24-37-4z" />
                </>
              )}
            </svg>
          ))}
        </m.div>
        {flash > 0 && <i key={flash} className={css.flash} />}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <m.button
          key={stop?.id ?? 'depot'}
          type="button"
          className={css.sign}
          disabled={!stop}
          initial={{ scale: 0.25, y: 50, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 2.2, y: -190, opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.4, 0, 0.2, 1] }}
          onClick={onSign}
        >
          <svg viewBox="0 0 24 28" width="24" height="28" aria-hidden="true">
            <path d="M12 27V4M3 13l9-9 9 9" />
          </svg>
          {/* Road signs in Dubai carry both languages, whatever the reader speaks. */}
          <span>
            <b lang="ar">{PLACES[town]?.ar}</b>
            <b>{town}</b>
          </span>
          <small>{stop ? due : t.toDepot}</small>
        </m.button>
      </AnimatePresence>

      <div className={css.dash}>
        <svg
          className={css.hood}
          viewBox="0 0 400 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 34Q200-14 400 34V100H0z" />
        </svg>
        <Dial share={kmh / FASTEST} label={t.speed(kmh)} big={String(kmh)} small="km/h" />
        <m.button
          type="button"
          className={css.wheel}
          style={{ rotate: smooth }}
          aria-label={t.wheel}
          title={t.wheel}
          onClick={() => setFlash((n) => n + 1)}
        >
          <svg viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r="70" />
            <path d="M12 74h48l8 34h24l8-34h48M68 108l6 40M92 108l-6 40" />
            <rect x="52" y="62" width="56" height="46" rx="16" />
            <path d="M68 76l9 9-9 9M82 76l9 9-9 9" />
          </svg>
        </m.button>
        <Dial
          share={all ? done / all : 0}
          label={t.delivered(done, all)}
          big={`${done}/${all}`}
          marks={all}
        />
      </div>
    </m.section>
  );
}

/** A round dial with a needle: how fast it goes, or how much of the day is done. */
function Dial({
  share,
  label,
  big,
  small,
  marks = 7,
}: {
  share: number;
  label: string;
  big: string;
  small?: string;
  marks?: number;
}) {
  const from = -SWEEP / 2;
  const steps = Math.min(Math.max(marks, 1), 14);
  return (
    <svg className={css.dial} viewBox="-50 -50 100 100" role="img" aria-label={label}>
      <title>{label}</title>
      <circle r="47" />
      {Array.from({ length: steps + 1 }, (_, i) => from + (i / steps) * SWEEP).map((deg) => (
        <path key={deg} d="M0-41v7" transform={`rotate(${deg})`} />
      ))}
      <m.g
        initial={{ rotate: from }}
        animate={{ rotate: from + Math.min(1, share) * SWEEP }}
        transition={{ type: 'spring', stiffness: 50, damping: 12 }}
      >
        {/* Unseen, but it makes the needle turn around the middle of the dial. */}
        <circle r="38" />
        <path d="M-1.500 6L0-38 1.500 6z" />
      </m.g>
      <circle r="4" />
      <text y="26">{big}</text>
      {small && <text y="38">{small}</text>}
    </svg>
  );
}
