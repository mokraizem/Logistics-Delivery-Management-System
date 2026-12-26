import { useRef, useState } from 'react';
import { clock } from '../../shared/clock.ts';
import type { FleetDriver } from '../../shared/fleet.ts';
import { STEP } from '../board/plan.ts';
import css from './fleet.module.css';

const DAY = 1440;
/** No shift is shorter than this, so there is always something to grab. */
const SHORTEST = 60;
type Hours = { from: number; to: number };
type Grip = 'from' | 'to' | 'both';

const at = (minute: number) => `${(minute / DAY) * 100}%`;

/** The hours of a driver under the sky of that day. Pull an end to stretch it, the middle to move it. */
export function Shift({
  driver: d,
  hours,
  title,
  onChange,
  onOpen,
}: {
  driver: Pick<FleetDriver, 'orders'>;
  hours: Hours;
  title: string;
  onChange: (hours: Hours) => void;
  onOpen: () => void;
}) {
  const lane = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState<(Hours & { x: number; grip: Grip }) | null>(null);
  const shown = pull ?? hours;

  function moved(x: number): Hours {
    if (!pull) return hours;
    const share = (x - pull.x) / (lane.current?.clientWidth || 1);
    const by = Math.round((share * DAY) / STEP) * STEP;
    const { from, to } = hours;
    if (pull.grip === 'from') return { from: Math.min(to - SHORTEST, Math.max(0, from + by)), to };
    if (pull.grip === 'to') return { from, to: Math.max(from + SHORTEST, Math.min(DAY, to + by)) };
    const step = Math.max(-from, Math.min(DAY - to, by));
    return { from: from + step, to: to + step };
  }

  return (
    <div className={css.lane} ref={lane}>
      {/* The same can be done with the time fields that a click on the driver opens. */}
      <button
        type="button"
        className={css.shift}
        title={title}
        aria-label={title}
        data-pulled={pull ? true : undefined}
        style={{ left: at(shown.from), right: at(DAY - shown.to) }}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const box = e.currentTarget.getBoundingClientRect();
          const end = Math.min(14, box.width / 4);
          const grip =
            e.clientX < box.left + end ? 'from' : e.clientX > box.right - end ? 'to' : 'both';
          setPull({ ...hours, x: e.clientX, grip });
        }}
        onPointerMove={(e) => pull && setPull({ ...pull, ...moved(e.clientX) })}
        onPointerCancel={() => setPull(null)}
        onPointerUp={(e) => {
          if (!pull) return;
          const next = moved(e.clientX);
          setPull(null);
          if (next.from !== hours.from || next.to !== hours.to) onChange(next);
        }}
        onDoubleClick={onOpen}
        onClick={(e) => e.detail === 0 && onOpen()} // pressed with the keyboard
      >
        <span>{clock(shown.from)}</span>
        <span>{clock(shown.to % DAY)}</span>
      </button>
      {d.orders.map((o) => (
        <i
          key={o.id}
          data-stage={o.stage}
          style={{ left: at(o.start), width: at(o.minutes) }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
