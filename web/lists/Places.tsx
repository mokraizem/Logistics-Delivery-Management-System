import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import type { Item } from './Lists.tsx';
import css from './places.module.css';

export type PlaceProps = {
  items: Item[];
  /** The one under the mouse or in the panel. */
  lit: string | null;
  onLight: (id: string | null) => void;
  onOpen: (id: string) => void;
};

// Both places repeat, for the mouse, what the list below them offers to everyone.
export const handles = ({ onLight, onOpen, lit }: PlaceProps, i: Item) => ({
  type: 'button' as const,
  tabIndex: -1,
  title: `${i.name}. ${i.alert ?? i.detail}`,
  'data-lit': lit === i.id || undefined,
  'data-closed': i.closed || undefined,
  onClick: () => onOpen(i.id),
  onMouseEnter: () => onLight(i.id),
  onMouseLeave: () => onLight(null),
});

const ACROSS = 4;
const WIDE = ACROSS * 11 + 5;

/** A district for every plan: a company is a tower with one lit window for each of its people. */
export function District({ size, ...p }: PlaceProps & { size: (id: string) => number }) {
  return (
    <div className={css.district} aria-hidden="true">
      {p.items.length === 0 && <Site />}
      {p.items.map((i, n) => {
        const people = size(i.id);
        const floors = Math.min(10, 4 + Math.ceil(people / 3));
        return (
          <button key={i.id} {...handles(p, i)}>
            <svg
              aria-hidden="true"
              width={WIDE}
              height={floors * 10 + 32}
              viewBox={`0 -14 ${WIDE} ${floors * 10 + 32}`}
            >
              <Shell high={floors * 10 + 18} kind={n % 3} />
              {Array.from({ length: ACROSS * floors }, (_, w) => {
                // Spread the lit windows over the front instead of filling it from the top.
                const at = floors % 7 ? (w * 7) % (ACROSS * floors) : w;
                return (
                  <path
                    key={at}
                    data-on={(w < people && !i.closed) || undefined}
                    d={`M${(at % ACROSS) * 11 + 5} ${Math.floor(at / ACROSS) * 10 + 6}h6v5h-6z`}
                  />
                );
              })}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

/** The tower itself: a ledge on every floor, the shaded side, what stands on the roof, and the door. */
function Shell({ high, kind }: { high: number; kind: number }) {
  const floors = Array.from({ length: (high - 18) / 10 }, (_, i) => `M0 ${i * 10 + 14}h${WIDE}`);
  return (
    <>
      <path data-part="wall" d={`M0 0h${WIDE}v${high}H0z`} />
      <path data-part="shade" d={`M${WIDE - 6} 0h6v${high}h-6z`} />
      <path data-part="line" d={floors.join('')} />
      <path data-part="ledge" d={`M0-2h${WIDE}v4H0zM0 ${high - 16}h${WIDE}v2H0z`} />
      <path
        data-part="ledge"
        d={
          [
            'M6-8h9v6H6zM19-6h7v4h-7zM36-9h6v7h-6z', // cooling units and a stair head
            'M12-7h25v5H12zM24-14h1.500v7H24z', // a penthouse with its mast
            'M31-12h12v7H31zM33-5h1.500v3H33zM39.500-5H41v3h-1.500zM7-6h12v4H7z', // a water tank
          ][kind]
        }
      />
      <path data-part="glass" d={`M4 ${high - 11}h12v8H4zM33 ${high - 11}h10v8H33z`} />
      <path data-part="door" d={`M20 ${high - 11}h9v11h-9z`} />
      <path
        data-part="awning"
        d={`M2 ${high - 13}h16l1.500 3h-19zM31 ${high - 13}h14l1.500 3h-17z`}
      />
    </>
  );
}

/** Nobody has built here yet. */
function Site() {
  return (
    <svg aria-hidden="true" className={css.site} width="96" height="92" viewBox="0 0 96 92">
      <path d="M30 92V10M22 18h70M30 10L22 18M30 8l44 10M80 18v26" />
      <path d="M74 44h12v7H74zM40 92V74h30v18M40 83h30M55 74v18" />
    </svg>
  );
}

/** A metro line with a station for every role; its people wait on the platform. */
export function Station({ here, ...p }: PlaceProps & { here: boolean }) {
  const still = useReducedMotion();
  return (
    <div className={css.station} aria-hidden="true">
      <svg aria-hidden="true" className={css.shell} viewBox="0 0 200 74" preserveAspectRatio="none">
        <path d="M2 74Q20 4 100 4t98 70h-16Q168 20 100 20T18 74z" />
        <path d="M46 74V30M73 74V22M100 74V19M127 74V22M154 74V30" />
      </svg>
      {here && (
        <m.svg
          layoutId="train"
          className={css.train}
          width="172"
          height="30"
          viewBox="0 0 172 30"
          transition={still ? { duration: 0 } : { type: 'spring', duration: 1.1, bounce: 0.05 }}
        >
          <path d="M16 2h140q12 6 15 24H1Q4 8 16 2z" />
          <path d="M22 8h24v9H22zM52 8h24v9H52zM96 8h24v9H96zM126 8h24v9h-24z" />
          <path d="M1 22h170v4H1z" />
        </m.svg>
      )}
      <div>
        {p.items.slice(0, 9).map((i) => (
          <button key={i.id} {...handles(p, i)}>
            <svg aria-hidden="true" width="14" height="28" viewBox="0 0 14 28">
              <circle cx="7" cy="5" r="4" />
              <path d="M3 11h8q2 0 2 3v6h-2v8H8v-7H6v7H3v-8H1v-6q0-3 2-3z" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
