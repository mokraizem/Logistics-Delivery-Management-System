import { animate, type PanInfo, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import type { SavedOrder, Stage } from '../../shared/orders.ts';
import type { Address } from '../../shared/shipments.ts';
import { useText } from '../lang.tsx';
import { Skyline, useWheels, Van } from '../scene/Scene.tsx';
import scene from '../scene/scene.module.css';
import css from './shipments.module.css';

const PLOT = 156; // the ground of one house, in pixels
const YARD = 188; // the depot and the van that waits in front of it
const VAN = 58;
/** How far a van is while nobody knows better. */
const AT: Partial<Record<Stage, number>> = { assigned: 0.04, moving: 0.5, held: 0.44 };

type Props = {
  houses: Address[];
  /** `share` is how much of the way is done, measured on the road. */
  orders: { order: SavedOrder; share?: number; house: number }[];
  lit: number | null;
  onLight: (id: number | null) => void;
  onOrder: (id: number) => void;
  onHouse: (address: Address) => void;
  /** Without an address when the van was only pressed. */
  onRequest: (address?: Address) => void;
  children: ReactNode;
};

/** The customer's own street: a house for every address, and a van for everything on its way. */
export function Street({ houses, orders, onRequest, children, ...on }: Props) {
  const text = useText();
  const t = text.shipments;
  const still = useReducedMotion() ?? false;
  const plots = useRef<HTMLUListElement>(null);
  const [over, setOver] = useState<number | null>(null);
  const dragged = useRef(false);
  const x = useMotionValue(0);
  const wheels = useWheels(x, 66);
  const driving = orders.filter((o) => AT[o.order.stage] !== undefined);

  /** The house over which the van is held. */
  function houseAt({ point }: PanInfo) {
    const all = [...(plots.current?.children ?? [])];
    const i = all.findIndex((el) => {
      const { left, right } = el.getBoundingClientRect();
      return point.x - scrollX >= left && point.x - scrollX < right;
    });
    return i < 0 || i >= houses.length ? null : i;
  }

  return (
    <div className={css.street}>
      <Skyline className={css.city} />
      <i className={css.sun} aria-hidden="true" />
      {children}
      <div className={css.scroll}>
        <div className={css.road} style={{ minWidth: YARD + PLOT * Math.max(houses.length, 1) }}>
          <svg
            className={`${scene.parts} ${css.depot}`}
            width="118"
            height="70"
            viewBox="0 0 118 70"
            aria-hidden="true"
          >
            <path data-part="wall" d="M0 18h112v52H0z" />
            <path data-part="band" d="M0 8h118v11H0z" />
            <path data-part="gate" d="M10 32h26v38H10zM44 32h26v38H44zM78 32h26v38H78z" />
            <path
              data-part="line"
              d="M10 40h26M10 48h26M10 56h26M44 40h26M44 48h26M78 40h26M78 48h26M78 56h26M78 64h26"
            />
            <path
              data-part="trim"
              d="M20 1h16v7H20zM60 3h10v5H60zM21 26h5v3h-5zM55 26h5v3h-5zM89 26h5v3h-5z"
            />
          </svg>
          <ul ref={plots} style={{ marginLeft: YARD }} aria-label={t.street}>
            {houses.map((h, i) => (
              <li
                key={h.id || h.town + h.address}
                style={{ width: PLOT }}
                data-over={over === i || undefined}
                data-lit={orders.some((o) => o.house === i && o.order.id === on.lit) || undefined}
                data-new={!h.id || undefined}
              >
                <button
                  type="button"
                  title={text.join(text.place(h.town), h.address)}
                  onClick={() => on.onHouse(h)}
                  onDoubleClick={() => onRequest(h)}
                >
                  <House kind={i % 3} />
                  <b dir="auto">{h.name || t.save}</b>
                  <span>{text.place(h.town)}</span>
                </button>
              </li>
            ))}
          </ul>
          {driving.map(({ order, share, house }, i) => (
            <Coming
              key={order.id}
              order={order}
              still={still}
              // Two on the way to the same door do not hide each other.
              to={
                YARD -
                VAN / 2 +
                (house + 0.4) * PLOT * (share ?? AT[order.stage] ?? 0) -
                driving.slice(0, i).filter((o) => o.house === house).length * 14
              }
              label={text.orders.label(order.id)}
              onLight={on.onLight}
              onOpen={() => on.onOrder(order.id)}
            />
          ))}
          <m.button
            type="button"
            className={css.fresh}
            aria-label={text.orders.request}
            drag="x"
            dragSnapToOrigin
            dragMomentum={false}
            style={{ x }}
            onDragStart={() => {
              dragged.current = true;
            }}
            onDrag={(_, info) => setOver(houseAt(info))}
            onDragEnd={(_, info) => {
              const i = houseAt(info);
              setOver(null);
              if (i !== null) onRequest(houses[i]);
              // The click that ends a drag is not a press.
              setTimeout(() => {
                dragged.current = false;
              });
            }}
            onClick={() => {
              if (!dragged.current) onRequest();
            }}
          >
            <Van turn={wheels} width={66} text="+" />
          </m.button>
        </div>
      </div>
    </div>
  );
}

function Coming({
  order,
  to,
  still,
  label,
  onLight,
  onOpen,
}: {
  order: SavedOrder;
  to: number;
  still: boolean;
  label: string;
  onLight: (id: number | null) => void;
  onOpen: () => void;
}) {
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);
  useLayoutEffect(() => {
    const drive = animate(x, to, { duration: still ? 0 : 1.6, ease: 'easeInOut' });
    return () => drive.stop();
  }, [to, still, x]);
  return (
    <m.button
      type="button"
      tabIndex={-1}
      className={css.van}
      data-stage={order.stage}
      style={{ x }}
      title={label}
      onMouseEnter={() => onLight(order.id)}
      onMouseLeave={() => onLight(null)}
      onClick={onOpen}
    >
      <Van turn={wheels} width={VAN} />
    </m.button>
  );
}

/** Three houses of the same street: a villa, a corner house with a shop, and a low one with a wind tower. */
export function House({ kind }: { kind: number }) {
  return (
    <svg
      className={`${scene.parts} ${css.house}`}
      width="112"
      height="84"
      viewBox="0 0 112 84"
      aria-hidden="true"
    >
      {kind === 0 && (
        <>
          <path data-part="wall" d="M10 34h92v50H10z" />
          <path data-part="wall" d="M28 14h56v22H28z" />
          <path data-part="shade" d="M92 34h10v50H92zM76 14h8v20h-8z" />
          <path data-part="roof" d="M6 30h100v6H6zM24 9h64v6H24z" />
          <path
            data-part="glass"
            d="M36 19h12v10H36zM54 19h18v10H54zM18 44h18v14H18zM74 44h16v14H74z"
          />
          <path data-part="door" d="M46 48h18v36H46z" />
          <path data-part="trim" d="M42 43h26v4H42zM60 66h2v5h-2zM18 62h18v3H18zM74 62h16v3H74z" />
          <path
            data-part="line"
            d="M27 44v14M18 51h18M82 44v14M63 19v10M55 48v36M10 72h36M64 72h38"
          />
        </>
      )}
      {kind === 1 && (
        <>
          <path data-part="wall" d="M14 8h84v76H14z" />
          <path data-part="shade" d="M88 8h10v76H88z" />
          <path data-part="roof" d="M10 3h92v7H10z" />
          <path
            data-part="glass"
            d="M22 18h14v14H22zM46 18h14v14H46zM70 18h12v14H70zM20 52h32v24H20z"
          />
          <path data-part="door" d="M62 50h18v34H62z" />
          <path data-part="awning" d="M16 42h72l4 9H12z" />
          <path data-part="trim" d="M20 34h18v3H20zM44 34h18v3H44zM68 34h16v3H68z" />
          <path
            data-part="line"
            d="M29 18v14M53 18v14M36 52v24M71 50v34M28 42l-3 9M44 42l-2 9M60 42v9M76 42l2 9"
          />
        </>
      )}
      {kind === 2 && (
        <>
          <path data-part="wall" d="M6 40h100v44H6zM72 6h24v36H72z" />
          <path data-part="shade" d="M96 40h10v44H96zM90 6h6v34h-6z" />
          <path data-part="roof" d="M2 36h104v6H2zM69 3h30v5H69z" />
          <path
            data-part="glass"
            d="M76 12h4v18h-4zM82 12h4v18h-4zM14 50h12v18H14zM32 50h12v18H32zM80 50h12v18H80z"
          />
          <path data-part="door" d="M54 52q8-9 16 0v32H54z" />
          <path data-part="trim" d="M12 70h16v3H12zM30 70h16v3H30zM78 70h16v3H78zM66 68h2v5h-2z" />
          <path
            data-part="line"
            d="M20 50v18M38 50v18M86 50v18M62 48v36M6 78h48M70 78h36M72 34h24"
          />
        </>
      )}
      <path
        data-part="green"
        d="M2 84v-8q-4-4 0-9 6-3 8 3 1 4-3 6v8zM104 84v-6q-4-3 1-8 7 0 6 6-1 3-3 3v5z"
      />
    </svg>
  );
}
