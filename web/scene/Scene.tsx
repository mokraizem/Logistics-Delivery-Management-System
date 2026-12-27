import { type MotionValue, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { night } from '../appearance.ts';
import { skyline } from './houses.ts';
import css from './scene.module.css';

/** The delivery van. It drives on the sign-in page, the board and every order. */
export function Van({ turn, text, width = 116, big }: Props) {
  return (
    <svg
      className={css.van}
      viewBox={big ? '-54 -10 170 66' : '0 0 116 56'}
      width={width}
      aria-hidden="true"
    >
      <path className={css.beam} d="M104 34l70-11v24z" />
      <path className={css.body} d={big ? 'M-50-8H70v52H-50z' : 'M4 6h66v38H4z'} />
      {text ? (
        <text
          x={big ? 10 : 37}
          y={big ? 27 : 32}
          textAnchor="middle"
          className={css.plate}
          data-big={big}
        >
          {text}
        </text>
      ) : (
        <>
          <path className={css.dawn} d="M22 14h2a11 11 0 0 1 0 22h-2z" />
          <path className={css.arrow} d="M41 15.500l9 9.500-9 9.500" />
        </>
      )}
      <path className={css.cab} d="M72 12h17l15 18v14H72z" />
      <path className={css.glass} d="M77 17h10l10 13H77z" />
      {(big ? [-28, -6, 86] : [22, 86]).map((cx) => (
        <m.g key={cx} className={css.wheel} style={{ rotate: turn }}>
          <circle cx={cx} cy="46" r="8" />
          <path d={`M${cx - 5} 46h10M${cx} 41v10`} />
        </m.g>
      ))}
    </svg>
  );
}
type Props = {
  /** How far the wheels have turned, in degrees. */
  turn?: MotionValue<number>;
  /** Written on the side instead of the arrows. */
  text?: string;
  width?: number;
  /** A truck: the same cab with a longer, higher box. */
  big?: boolean;
};

export const useWheels = (x: MotionValue<number>, width: number) =>
  useTransform(x, (at) => (at / (Math.PI * 16 * (width / 116))) * 360);

/** The sun sets while the van drives into the night, and then the moon comes up. `className` says where they stand. */
export function Sun({ className }: { className?: string }) {
  const y = useTransform(night, [0, 0.5], ['0%', '150%']);
  const x = useTransform(night, [0, 0.5], ['0%', '-70%']);
  const opacity = useTransform(night, [0.36, 0.5], [1, 0]);
  const stars = useTransform(night, [0.55, 0.95], [0, 0.9]);
  return (
    <>
      <m.i className={css.stars} style={{ opacity: stars }} aria-hidden="true" />
      <div className={`${css.sun} ${className}`} aria-hidden="true">
        <m.i style={{ x, y, opacity }} />
      </div>
      <Moon className={className} />
    </>
  );
}

export function Moon({ className }: { className?: string }) {
  const y = useTransform(night, [0.5, 1], ['150%', '0%']);
  const x = useTransform(night, [0.5, 1], ['-70%', '0%']);
  const opacity = useTransform(night, [0.5, 0.64], [0, 1]);
  return (
    <div className={`${css.moon} ${className}`} aria-hidden="true">
      <m.i style={{ x, y, opacity }} />
    </div>
  );
}

// The landmarks behind the houses, every 900 pixels: the tall tower, the sail, the ring, the frame,
// the twisted tower, and the big wheel.
const FAR =
  'M545 72V56h3V44h3V32h3V20h2.500V8h1l.5-8 .5 8h1v12h2.500v12h3v12h3v12h3v16z' +
  'M168 72V22q19 15 22 50z' +
  'M684 72l5-13h18l5 13zM698 34a16 13 0 1 0 .1 0zM698 41a7 6 0 1 1-.1 0z' +
  'M286 72V30h24v42h-4V34h-16v38z' +
  'M420 72q-3-14 1-26t2-26l11-3q2 14-1 27t0 28z' +
  'M452 72V38l9-10v44zM465 72V46l8-9v35z' +
  'M328 72l10-24h2l10 24h-3l-8-19-8 19z';
/** What is drawn on them: floors and ribs, the mast of the sail, writing in the ring. */
const FAR_LINES =
  'M554 70V34M557.500 70V10M561 70V34M548 56h19M551 44h13M554 32h7' +
  'M172 70V29M168 34l12 3M168 44l18 4M168 54l20 4M168 64l21 3M164 72V14' +
  'M688 48q8-10 19 0M686 54q3 4 6 5M704 59q5-1 7-6M692 38q6-4 12 1' +
  'M286 37h24M288 30v42M308 30v42M286 50h4M286 60h4M306 50h4M306 60h4' +
  'M421 62l12-3M422 52l12-3M423 42l11-3M423 32l12-3M428 70q-2-24 1-50' +
  'M455 70V36M458 70V33M468 70V44M471 70V41M461 28v-6M473 37v-6';
const WHEEL =
  'M339 20a27 27 0 1 0 .1 0M339 24a23 23 0 1 0 .1 0M339 20v54M312 47h54M320 28l38 38M358 28l-38 38M329 22l20 50M349 22l-20 50M314 37l50 20M314 57l50-20';
const CABINS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return `M${(339 + Math.cos(a) * 27).toFixed(1)} ${(47 + Math.sin(a) * 27).toFixed(1)}h0`;
}).join('');

const CITY = Object.entries(skyline());

/** Dubai seen from the road, 72 pixels high. After dark its windows are lit. */
export function Skyline({ className }: { className?: string }) {
  return (
    <svg className={`${css.skyline} ${className}`} width="100%" height="72" aria-hidden="true">
      {[0, 900, 1800].map((x) => (
        <g key={x} transform={`translate(${x})`}>
          <path d={FAR} className={css.far} fillRule="evenodd" />
          <path d={FAR_LINES} className={css.ribs} />
          <path d={WHEEL} className={css.wire} />
          <path d={CABINS} className={css.cabins} />
        </g>
      ))}
      {CITY.map(([part, d]) => (
        <path key={part} d={d} data-part={part} />
      ))}
    </svg>
  );
}
