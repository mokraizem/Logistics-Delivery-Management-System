import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { Stage } from '../../shared/orders.ts';
import { useText } from '../lang.tsx';
import { Skyline, useWheels, Van } from '../scene/Scene.tsx';
import { Depot, Villa } from './Buildings.tsx';
import css from './site.module.css';

/** What everyone waits for, in this order. Holding and planning again happen in between. */
export const STEPS = ['created', 'assigned', 'moving', 'delivered'] as const;
export type Step = (typeof STEPS)[number];
const VAN = 92;
const LAST = STEPS.length - 1;

/** The road from the depot to the door, with a sign for every step. The van can be driven back to look at an earlier one. */
export function Journey({
  stage,
  share = 0,
  reached,
  time,
  back,
  onBack,
}: {
  stage?: Stage;
  /** How much of the drive is done, measured on the real road. */
  share?: number;
  /** The last step that has happened, or all of them while nothing is being followed. */
  reached: number;
  time: (step: Step) => string | undefined;
  back: Step | null;
  onBack: (step: Step | null) => void;
}) {
  const text = useText();
  const t = text.site;
  const lane = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);
  const dragged = useRef(false);
  const hour = new Intl.DateTimeFormat(text.locale, {
    ...{ hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Dubai' },
  });
  // Without a delivery the van waits at the depot, and every sign explains its step.
  const now = stage ? (reached + (stage === 'moving' ? share * 0.94 : 0)) / LAST : 0;
  const to = back ? STEPS.indexOf(back) / LAST : now;
  const long = useCallback(() => (lane.current?.clientWidth ?? VAN) - VAN, []);

  const drive = useCallback(() => {
    const far = Math.abs(to * long() - x.get()) / (long() || 1);
    animate(x, to * long(), { duration: still ? 0 : 0.4 + far * 4, ease: 'easeInOut' });
  }, [to, long, still, x]);
  useLayoutEffect(() => {
    if (!dragged.current) drive();
    addEventListener('resize', drive);
    return () => removeEventListener('resize', drive);
  }, [drive]);

  function look(i: number) {
    onBack(stage && i === reached ? null : (STEPS[i] ?? null));
  }

  return (
    <div className={css.journey} data-held={stage === 'held' || undefined}>
      <i className={css.disc} aria-hidden="true" />
      <Skyline className={css.far} />
      <Depot className={css.depot} />
      <Villa className={css.home} />
      <div className={css.lane} ref={lane}>
        <ol>
          {STEPS.map((step, i) => {
            const then = time(step);
            return (
              <li key={step} style={{ left: `${(i / LAST) * 100}%` }}>
                <button
                  type="button"
                  data-stage={
                    i > reached || !stage
                      ? 'waiting'
                      : (['assigned', 'assigned', 'moving', 'delivered'] as const)[i]
                  }
                  data-ahead={i > reached || undefined}
                  aria-pressed={back === step}
                  disabled={i > reached}
                  onClick={() => look(i)}
                >
                  <b>{t.step[step]}</b>
                  {then && <span>{hour.format(new Date(then))}</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <m.button
          type="button"
          className={css.rider}
          aria-label={t.drive}
          title={t.drive}
          style={{ x, width: VAN }}
          drag="x"
          dragMomentum={false}
          dragElastic={0}
          dragConstraints={{ left: 0, right: (stage ? now : 1) * long() }}
          onDragStart={() => {
            dragged.current = true;
          }}
          onDrag={() => {
            const i = Math.min(reached, Math.round((x.get() / long()) * LAST));
            if (STEPS[i] !== back) look(i);
          }}
          onDragEnd={() => {
            dragged.current = false;
            drive();
          }}
          onDoubleClick={() => {
            // The whole way once more, from the depot.
            x.set(0);
            drive();
          }}
        >
          <Van turn={wheels} width={VAN} />
        </m.button>
      </div>
    </div>
  );
}
