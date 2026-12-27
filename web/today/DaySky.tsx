import * as m from 'motion/react-m';
import type { CSSProperties, ReactNode } from 'react';
import { clock } from '../../shared/clock.ts';
import { Skyline } from '../scene/Scene.tsx';
import css from './day-sky.module.css';
import { skyAt } from './sky.ts';

/** The sky over the day: the sun stands above the time it is, and is pulled along to look ahead. */
export function DaySky({
  minute,
  left,
  onLook,
  onNow,
  children,
}: {
  minute: number;
  /** Where that minute is between the first and the last hour. */
  left: string;
  onLook: (x: number) => void;
  onNow: () => void;
  children: ReactNode;
}) {
  const { sun, height, red, dark } = skyAt(minute);
  return (
    <header
      className={css.sky}
      data-hour
      data-night={dark > 0.4 || undefined}
      style={{ '--red': red, '--dark': `${dark * 100}%` } as CSSProperties}
    >
      <i className={css.stars} aria-hidden="true" />
      <div className={css.arc}>
        {/* The slider below does the same from the keyboard. */}
        <m.i
          className={css.sun}
          data-moon={!sun || undefined}
          title={clock(minute)}
          style={{ left, bottom: `${(height * 0.62 + 0.04) * 100}%` }}
          onPan={(_, info) => onLook(info.point.x)}
          onDoubleClick={onNow}
        />
      </div>
      <Skyline className={css.city} />
      {children}
    </header>
  );
}
