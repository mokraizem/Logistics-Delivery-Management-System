import { Link } from '@tanstack/react-router';
import * as m from 'motion/react-m';
import { clock } from '../../shared/clock.ts';
import { useText } from '../lang.tsx';
import css from './board.module.css';
import { canMove, DAY, type Driver, type Order, STEP } from './plan.ts';
import { Mark } from './Slip.tsx';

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
  const text = useText();
  const t = text.panel;
  const fixed = !canMove(o);
  return (
    <m.aside
      className={css.panel}
      aria-label={t.label(o.id)}
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header>
        <h2 dir="auto">{o.customer}</h2>
        <button type="button" className={css.plain} onClick={onClose}>
          {t.close}{' '}
        </button>
      </header>
      <p className={css.stage}>
        <Mark stage={o.stage} /> {text.stage[o.stage]}
      </p>
      {o.hold && <p>{text.hold(o.hold)}</p>}
      <dl>
        <dt>{t.order}</dt>
        <dd>{o.id}</dd>
        <dt>{t.to}</dt>
        <dd>{text.place(o.town)}</dd>
        <dt>{t.goods}</dt>
        <dd>{text.board.kg(o.goods, o.kg)}</dd>
        <dt>{t.expects}</dt>
        <dd>{t.span(o.from, o.to)}</dd>
      </dl>
      <fieldset disabled={fixed}>
        <label>
          {t.driver}
          <select value={o.driver ?? ''} onChange={(e) => onDriver(e.target.value)}>
            <option value="">{t.nobody}</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}, {d.vehicle}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.arrives}
          <select
            value={o.start ?? ''}
            disabled={o.start === null}
            onChange={(e) => onStart(Number(e.target.value))}
          >
            {o.start === null && <option value="">{t.driverFirst}</option>}
            {range(DAY.from, DAY.to - STEP).map((at) => (
              <option key={at} value={at}>
                {clock(at)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.door}
          <select value={o.minutes} onChange={(e) => onMinutes(Number(e.target.value))}>
            {range(STEP * 2, 240).map((n) => (
              <option key={n} value={n}>
                {t.minutes(n)}{' '}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      <Link to="/orders/$id" params={{ id: String(o.id) }} viewTransition>
        {t.whole}
      </Link>
      {warnings.map((w) => (
        <p key={w} className={css.warning}>
          {w}
        </p>
      ))}
    </m.aside>
  );
}
