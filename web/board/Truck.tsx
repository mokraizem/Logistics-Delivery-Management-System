import css from './board.module.css';
import type { Driver, Order } from './plan.ts';

const HOLD = { van: 38, truck: 62 };

/** The vehicle from the side, loaded with its orders. Each box is as wide as its share of the weight. */
export function Truck({
  driver,
  load,
  extra,
  lit,
}: {
  driver: Driver;
  load: Order[];
  extra: number;
  lit?: number;
}) {
  const big = driver.capacity > 3500;
  const hold = big ? HOLD.truck : HOLD.van;
  const share = (kg: number) => (kg / driver.capacity) * hold;
  const used = load.reduce((sum, o) => sum + o.kg, 0);
  let x = 2;
  return (
    <svg
      viewBox={`0 0 ${hold + 22} 26`}
      width={hold + 22}
      height="26"
      aria-hidden="true"
      className={css.truck}
    >
      <rect className={css.hold} x="1" y="1" width={hold + 2} height="19" rx="2" />
      {load.map((o) => {
        const width = share(o.kg);
        x += width;
        return (
          <rect
            key={o.id}
            className={css.box}
            data-stage={o.stage}
            data-lit={lit === o.id || undefined}
            x={x - width}
            y="2"
            width={Math.max(width - 0.75, 0.75)}
            height="17"
          />
        );
      })}
      {extra > 0 && (
        <rect
          className={css.extra}
          data-refused={used + extra > driver.capacity || undefined}
          x={Math.min(x, hold)}
          y="2"
          width={Math.max(Math.min(share(extra), hold + 2 - x), 2)}
          height="17"
        />
      )}
      <path className={css.cab} d={`M${hold + 4} ${big ? 4 : 5}h8l5 7v8h-13z`} />
      <circle className={css.wheel} cx="10" cy="21" r="3.5" />
      {big && <circle className={css.wheel} cx="19" cy="21" r="3.5" />}
      <circle className={css.wheel} cx={hold + 12} cy="21" r="3.5" />
    </svg>
  );
}
