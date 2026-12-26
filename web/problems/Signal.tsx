import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { handles, type PlaceProps } from '../lists/Places.tsx';
import { Van } from '../scene/Scene.tsx';
import css from './signal.module.css';

const LAMPS = ['red', 'amber', 'green'] as const;

/** A traffic light on the road. Every problem is a van in front of it, and drives on to the next. */
export function Signal({ shows, ...p }: PlaceProps & { shows: (typeof LAMPS)[number] }) {
  const still = useReducedMotion();
  return (
    <div className={css.signal} data-shows={shows} aria-hidden="true">
      <div>
        {p.items.slice(0, 4).map((i) => (
          <m.button
            key={i.id}
            layoutId={`van ${i.id}`}
            data-stage={i.stage}
            transition={still ? { duration: 0 } : { duration: 0.9, ease: 'easeInOut' }}
            {...handles(p, i)}
          >
            <Van width={46} />
          </m.button>
        ))}
      </div>
      <svg aria-hidden="true" width="26" height="80" viewBox="0 0 26 80">
        <path d="M13 54v26" />
        <rect x="2" y="2" width="22" height="54" rx="7" />
        {LAMPS.map((lamp, i) => (
          <circle
            key={lamp}
            cx="13"
            cy={12 + i * 17}
            r="6.500"
            data-lamp={(lamp === shows && p.items.length > 0 && lamp) || undefined}
          />
        ))}
      </svg>
    </div>
  );
}
