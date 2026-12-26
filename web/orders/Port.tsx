import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { type OrderList, STAGES, type Stage } from '../../shared/orders.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import css from './port.module.css';

const MOST = 9; // containers in the fullest stack, three on each floor

/**
 * The quay of the port: every stage is a stack of containers, as high as it has orders, and the
 * ship carries all of them. Choosing one sends the crane there and filters the table below.
 */
export function Port({
  counts,
  stage,
  onStage,
}: {
  counts: OrderList['counts'];
  stage: Stage | null;
  onStage: (stage: Stage | null) => void;
}) {
  const text = useText();
  const quay = useRef<HTMLFieldSetElement>(null);
  const still = useReducedMotion();
  const x = useMotionValue(-200);
  const drop = useMotionValue(0);
  const full = Math.max(MOST, ...Object.values(counts));

  useLayoutEffect(() => {
    const box = quay.current;
    if (!box) return;
    const at = () => {
      const on = box.querySelector<HTMLElement>('[aria-pressed="true"]');
      return on ? on.offsetLeft + on.offsetWidth / 2 - CRANE / 2 : 0;
    };
    let arrived = false;
    // Also called when the quay changes size; then the crane stands where it belongs at once.
    const watch = new ResizeObserver(() => arrived && x.set(at()));
    watch.observe(box);
    const from = x.get() < 0 ? at() : x.get();
    x.set(from);
    const drive = animate(x, at(), still ? { duration: 0 } : { duration: 0.7, ease: 'easeInOut' });
    drive.then(() => {
      arrived = true;
      if (!still && stage) animate(drop, [0, 26, 26, 0], { duration: 1.4, ease: 'easeInOut' });
    });
    return () => {
      watch.disconnect();
      drive.stop();
    };
  }, [stage, still, x, drop]);

  // The chosen stack can be outside a narrow screen.
  useEffect(() => {
    if (stage)
      quay.current
        ?.querySelector('[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [stage]);

  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return (
    <fieldset className={css.quay} ref={quay}>
      <legend>{text.orders.stages}</legend>
      <button
        type="button"
        className={css.ship}
        aria-pressed={stage === null}
        onClick={() => onStage(null)}
      >
        <Ship counts={counts} total={total} />
        <span>
          {text.orders.all} <b>{total}</b>
        </span>
      </button>
      {STAGES.map((s) => (
        <button
          key={s}
          type="button"
          data-stage={s}
          aria-pressed={stage === s}
          onClick={() => onStage(stage === s ? null : s)}
        >
          <i>
            {Array.from({ length: Math.ceil(((counts[s] ?? 0) / full) * MOST) }, (_, i) => (
              <i key={i} style={{ transitionDelay: `${i * 18}ms` }} />
            ))}
          </i>
          <span>
            <Mark stage={s} />
            {text.stage[s]} <b>{counts[s] ?? 0}</b>
          </span>
        </button>
      ))}
      <m.svg
        className={css.crane}
        style={{ x }}
        width={CRANE}
        height="116"
        viewBox="0 0 150 116"
        aria-hidden="true"
        data-stage={stage ?? undefined}
      >
        <path
          className={css.steel}
          d="M20 116V30M130 116V30M4 30h142M20 62h110M20 62L46 30M130 62l-26-32M75 30V8L20 30M75 8l55 22"
        />
        <path className={css.feet} d="M12 113h16M122 113h16" />
        <m.g style={{ y: drop }}>
          <path className={css.rope} d="M62 4v30M88 4v30" />
          <path className={css.feet} d="M56 35h38" />
        </m.g>
        <path className={css.cabin} d="M60 26h30v9H60z" />
      </m.svg>
    </fieldset>
  );
}

const CRANE = 150;

/** Every container on deck stands for a share of all orders, in the color of its stage. */
function Ship({ counts, total }: { counts: OrderList['counts']; total: number }) {
  const cells = STAGES.flatMap((s) =>
    Array.from({ length: Math.round(((counts[s] ?? 0) / (total || 1)) * 15) }, () => s),
  );
  return (
    <svg width="168" height="84" viewBox="0 0 168 84" aria-hidden="true">
      {cells.slice(0, 15).map((s, i) => (
        <rect
          key={i}
          data-stage={s}
          x={38 + Math.floor(i / 3) * 21}
          y={46 - (i % 3) * 10}
          width="20"
          height="9"
        />
      ))}
      <path className={css.bridge} d="M10 56V22h20v34z" />
      <path className={css.windows} d="M12 27h16v4H12z" />
      <path className={css.funnel} d="M15 22V10h9v12z" />
      <path className={css.hull} d="M4 55h148l12-5-12 34H12z" />
      <path className={css.keel} d="M9.200 74h145l-3.600 10H12z" />
    </svg>
  );
}
