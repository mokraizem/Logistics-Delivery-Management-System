import * as m from 'motion/react-m';
import css from './board.module.css';
import { canMove, clock, DAY, type Driver, type Order, STEP } from './plan.ts';
import { Mark, STAGE } from './Slip.tsx';

type Props = {
  order: Order;
  drivers: Driver[];
  warnings: string[];
  onDriver: (driver: string) => void;
  onStart: (start: number) => void;
  onMinutes: (minutes: number) => void;
  onClose: () => void;
};

const range = (from: number, to: number) =>
  Array.from({ length: (to - from) / STEP + 1 }, (_, i) => from + i * STEP);

export function OrderPanel({
  order: o,
  drivers,
  warnings,
  onDriver,
  onStart,
  onMinutes,
  onClose,
}: Props) {
  const fixed = !canMove(o);
  return (
    <m.aside
      className={css.panel}
      aria-label={`Order ${o.id}`}
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header>
        <h2>{o.customer}</h2>
        <button type="button" className={css.plain} onClick={onClose}>
          Close
        </button>
      </header>
      <p className={css.stage}>
        <Mark stage={o.stage} /> {STAGE[o.stage]}
      </p>
      {o.hold && <p>{o.hold}</p>}
      <dl>
        <dt>Order</dt>
        <dd>{o.id}</dd>
        <dt>Deliver to</dt>
        <dd>{o.town}</dd>
        <dt>Goods</dt>
        <dd>
          {o.goods}, {o.kg.toLocaleString('en-GB')} kg
        </dd>
        <dt>Customer expects</dt>
        <dd>
          {clock(o.from)} to {clock(o.to)}
        </dd>
      </dl>
      <fieldset disabled={fixed}>
        <label>
          Driver
          <select value={o.driver ?? ''} onChange={(e) => onDriver(e.target.value)}>
            <option value="">Nobody yet</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}, {d.vehicle}
              </option>
            ))}
          </select>
        </label>
        <label>
          Arrives
          <select
            value={o.start ?? ''}
            disabled={o.start === null}
            onChange={(e) => onStart(Number(e.target.value))}
          >
            {o.start === null && <option value="">Choose a driver first</option>}
            {range(DAY.from, DAY.to - STEP).map((t) => (
              <option key={t} value={t}>
                {clock(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Time at the door
          <select value={o.minutes} onChange={(e) => onMinutes(Number(e.target.value))}>
            {range(STEP * 2, 240).map((t) => (
              <option key={t} value={t}>
                {t} minutes
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {warnings.map((w) => (
        <p key={w} className={css.warning}>
          {w}
        </p>
      ))}
    </m.aside>
  );
}
