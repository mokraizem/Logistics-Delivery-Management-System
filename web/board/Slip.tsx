import type { Stage } from '../../shared/orders.ts';
import { useText } from '../lang.tsx';
import css from './board.module.css';
import type { Order } from './plan.ts';

const MARK: Record<Stage, string> = {
  waiting: 'M2.5 4.5h11v8h-11zM2.5 7.5h11',
  assigned: 'M2.5 4.5h11v8h-11zM5 8.7l2 2 4-4',
  moving: 'M3 4l4 4-4 4M8.5 4l4 4-4 4',
  delivered: 'M2.5 8.500l3.7 3.7 7.3-8',
  cancelled: 'M3.5 3.500l9 9M12.5 3.500l-9 9',
  held: 'M5.5 2.500h5l3 3v5l-3 3h-5l-3-3v-5zM8 5v3.600M8 10.800v.2',
};

export function Mark({ stage }: { stage: Stage }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className={css.mark}>
      <path d={MARK[stage]} />
    </svg>
  );
}

/** One order drawn as a waybill: a stub with the stage, torn along a perforation from the body. */
export function Slip({ order, detail, due }: { order: Order; detail: string; due?: string }) {
  return (
    <span className={css.slip} data-stage={order.stage}>
      <span className={css.stub}>
        <Mark stage={order.stage} />
      </span>
      <span className={css.body}>
        <b>{useText().place(order.town)}</b>
        <span>{detail}</span>
      </span>
      {due && <span className={css.due}>{due}</span>}
    </span>
  );
}
