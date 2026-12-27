import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useLayoutEffect, useRef } from 'react';
import type { Stage } from '../../shared/orders.ts';
import { Skyline, Sun, useWheels, Van } from '../scene/Scene.tsx';
import css from './way.module.css';

const VAN = 62;
/** How far along the road the van is: from the gate of the depot to the door. */
const AT: Record<Stage, number> = {
  waiting: 0,
  cancelled: 0,
  assigned: 0.2,
  held: 0.44,
  moving: 0.6,
  delivered: 1,
};

/** The road from the depot to the customer. The van drives on when the stage changes. */
export function Way({ stage }: { stage: Stage }) {
  const road = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);
  const still = useReducedMotion();
  const was = useRef(0);

  function drive(from: number, to: number) {
    const long = (road.current?.clientWidth ?? 0) - VAN;
    x.set(from * long);
    was.current = to;
    const seconds = still ? 0 : 0.5 + Math.abs(to - from) * 2.2;
    animate(x, to * long, { duration: seconds, ease: 'easeInOut' });
  }
  useLayoutEffect(() => {
    drive(was.current, AT[stage]);
    return () => x.stop();
  }, [stage]);

  return (
    <div className={css.way} data-at={stage} aria-hidden="true">
      <Sun className={css.sun} />
      <Skyline className={css.city} />
      <svg aria-hidden="true" className={css.depot} width="92" height="52" viewBox="0 0 92 52">
        <path d="M0 14h86v38H0z" />
        <path d="M0 6h92v9H0z" />
        <path d="M8 24h20v28H8zM34 24h20v28H34zM60 24h20v28H60z" />
        <path
          className={css.lines}
          d="M8 30h20M8 36h20M8 42h20M8 48h20M34 30h20M34 36h20M60 30h20M31 15v37M57 15v37M83 15v37"
        />
        <path
          className={css.trim}
          d="M48 1h12v5H48zM64 3h8v3h-8zM16 20h4v2h-4zM42 20h4v2h-4zM68 20h4v2h-4z"
        />
      </svg>
      <svg aria-hidden="true" className={css.home} width="64" height="62" viewBox="0 0 64 62">
        <path d="M6 20h54v42H6z" />
        <path d="M2 12h62v9H2z" />
        <path d="M34 36h14v26H34z" />
        <path d="M14 28h12v10H14zM14 44h12v10H14z" />
        <path
          className={css.lines}
          d="M20 28v10M14 33h12M20 44v10M14 49h12M12 39h16M12 55h16M41 36v26M6 24h54M2 16h62"
        />
        <path
          className={css.trim}
          d="M12 4h9v8h-9zM30 7h8v5h-8zM45 48h1.500v3H45zM31 32h20v3H31z"
        />
        <path
          className={css.plant}
          d="M28 62v-6q-3-6 2-7 5 1 2 7v6zM51 62v-5q-3-5 2-6 5 1 2 6v5z"
        />
      </svg>
      {stage === 'held' && (
        <svg aria-hidden="true" className={css.barrier} width="44" height="34" viewBox="0 0 44 34">
          <path d="M8 12v22M36 12v22" />
          <path d="M2 6h40v11H2z" />
          <path d="M6 6h8l-5 11H2v-2zM22 6h8l-5 11h-8zM38 6h4v7l-2 4h-7z" />
        </svg>
      )}
      <div ref={road}>
        <m.button
          type="button"
          tabIndex={-1}
          style={{ x, width: VAN }}
          onClick={() => drive(0, AT[stage])}
        >
          <Van turn={wheels} width={VAN} />
        </m.button>
      </div>
    </div>
  );
}
