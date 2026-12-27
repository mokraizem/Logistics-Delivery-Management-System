import { type PanInfo, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { type ReactNode, useRef, useState } from 'react';
import { today } from '../../shared/api.ts';
import { type Bill, sum } from '../../shared/finances.ts';
import { useText } from '../lang.tsx';
import { Skyline, useWheels, Van } from '../scene/Scene.tsx';
import scene from '../scene/scene.module.css';
import { House } from '../shipments/Street.tsx';
import css from './finances.module.css';

export type Debt = { name: string; bills: Bill[]; owes: number };
const COINS = 40;

/** The gold souk: a shop for every customer who owes money, with a coin in it for each delivery. */
export function Souk({
  debts,
  open,
  onOpen,
  onPaid,
  onBox,
  quiet,
  children,
}: {
  debts: Debt[];
  /** Customers who paid lately and owe nothing. Their shops are closed. */
  quiet: string[];
  open: string | null;
  onOpen: (name: string) => void;
  onPaid: (debt: Debt) => void;
  onBox: () => void;
  children: ReactNode;
}) {
  const text = useText();
  const t = text.finances;
  const box = useRef<HTMLButtonElement>(null);
  const [over, setOver] = useState(false);
  const inBox = ({ point }: PanInfo) => {
    const at = box.current?.getBoundingClientRect();
    if (!at) return false;
    const [x, y] = [point.x - scrollX, point.y - scrollY];
    // Coins are small; near the box is close enough.
    return x > at.left - 24 && x < at.right + 24 && y > at.top - 24 && y < at.bottom + 24;
  };
  return (
    <div className={css.souk}>
      <Skyline className={css.city} />
      <i className={css.sun} aria-hidden="true" />
      {children}
      <div className={css.street}>
        <button
          ref={box}
          type="button"
          className={css.box}
          data-over={over || undefined}
          title={t.boxHelp}
          onClick={onBox}
        >
          <svg
            className={scene.parts}
            viewBox="0 0 96 76"
            width="96"
            height="76"
            aria-hidden="true"
          >
            <path data-part="door" d="M6 34h84v40H6z" />
            <path className={css.lid} d="M4 34q0-20 18-20h52q18 0 18 20z" />
            <path
              className={css.gold}
              d="M4 32h88v6H4zM22 38h6v36h-6zM68 38h6v36h-6zM40 34h16v18H40z"
            />
            <path data-part="dark" d="M46 40h4v7h-4z" />
          </svg>
          <b>{t.box}</b>
        </button>
        <ul aria-label={t.souk}>
          {debts.map((d, i) => (
            <Shop
              key={d.name}
              debt={d}
              kind={i % 3}
              open={open === d.name}
              onOpen={() => onOpen(d.name)}
              onPaid={() => onPaid(d)}
              onDrag={(info) => setOver(inBox(info))}
              onDrop={(info) => {
                setOver(false);
                if (inBox(info)) onPaid(d);
              }}
            />
          ))}
          {quiet.map((name) => (
            <li key={name} data-quiet>
              <button type="button" title={t.boxHelp} onClick={onBox}>
                <Front kind={name.length % 3} closed />
                <b dir="auto">{name}</b>
                <span>{t.nothingOwed}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className={css.houses}>
          <House kind={2} />
          <House kind={0} />
        </div>
      </div>
      <Passing />
    </div>
  );
}

/** The van in front of the shops. It can be pushed along the road. */
function Passing() {
  const x = useMotionValue(0);
  const road = useRef<HTMLDivElement>(null);
  return (
    <div ref={road} className={css.road} aria-hidden="true">
      <m.div drag="x" dragConstraints={road} dragElastic={0} style={{ x }}>
        <Van width={56} turn={useWheels(x, 56)} />
      </m.div>
    </div>
  );
}

const WALL = ['wall', 'white', 'wall'];
const TOP = [
  'M4 32V10h10v8h11v-8h10v8h11v-8h10v8h11v-8h10v8h11v-8h10v8h11v-8h10v8h11v-8h10v22z',
  'M4 32V16h136v16zM58 16V2h28v14z',
  'M4 32V14h50q18-16 36 0h50v18z',
];

function Shop({
  debt,
  kind,
  open,
  onOpen,
  onPaid,
  onDrag,
  onDrop,
}: {
  debt: Debt;
  kind: number;
  open: boolean;
  onOpen: () => void;
  onPaid: () => void;
  onDrag: (info: PanInfo) => void;
  onDrop: (info: PanInfo) => void;
}) {
  const text = useText();
  const t = text.finances;
  const dragged = useRef(false);
  const press = () => !dragged.current && onOpen();
  const days = Math.round(
    (Date.parse(today()) - Date.parse(debt.bills[0]?.day ?? today())) / 86_400_000,
  );
  return (
    <li data-open={open || undefined}>
      <button
        type="button"
        aria-pressed={open}
        title={t.shop(debt.name, debt.owes, debt.bills.length)}
        onClick={press}
        onDoubleClick={onPaid}
      >
        <Front kind={kind} />
        <b dir="auto">{debt.name}</b>
        <span>{text.companies.aed(debt.owes)}</span>
        <small>{days ? t.since(days) : t.today}</small>
      </button>
      <m.div
        className={css.coins}
        aria-hidden="true"
        drag
        dragSnapToOrigin
        dragMomentum={false}
        whileDrag={{ scale: 1.12, zIndex: 5 }}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDrag={(_, info) => onDrag(info)}
        onDragEnd={(_, info) => {
          onDrop(info);
          // The click that ends a drag is not a press.
          setTimeout(() => {
            dragged.current = false;
          });
        }}
        onClick={press}
        onDoubleClick={onPaid}
      >
        <Coins n={Math.min(COINS, debt.bills.length)} />
      </m.div>
    </li>
  );
}

/** The front of a shop. The shutter is down when nothing is owed. */
function Front({ kind, closed }: { kind: number; closed?: boolean }) {
  return (
    <svg className={scene.parts} viewBox="0 0 144 132" width="144" height="132" aria-hidden="true">
      <path data-part={WALL[kind]} d="M4 30h136v102H4z" />
      <path data-part={WALL[kind]} d={TOP[kind]} />
      <path data-part="shade" d="M126 30h14v102h-14zM4 30h136v3H4z" />
      <path data-part="door" d="M14 52h116v80H14z" />
      <path className={css.inside} d="M20 132V78q0-22 52-22t52 22v54z" />
      <path data-part="awning" d="M10 40h124l6 14H4z" />
      <path data-part="white" d="M28 40h17l-3 14H22zM63 40h18v14H63zM99 40h17l6 14h-20z" />
      <path className={css.gold} d="M22 24h100v11H22z" />
      <path data-part="dark" d="M36 28h22v3H36zM62 28h12v3H62zM78 28h30v3H78z" />
      <path
        data-part="line"
        d="M8 60h6M8 76h6M8 92h6M8 108h6M130 68h6M130 84h6M130 100h6M130 116h6M4 124h10M130 124h10"
      />
      <path
        className={css.chain}
        d="M30 74q8 22 16 0M34 74q4 12 8 0M98 74q8 22 16 0M102 74q4 12 8 0"
      />
      <path data-part="wire" d="M72 56v6" />
      {closed && (
        <>
          <path data-part="gate" d="M20 56h104v76H20z" />
          <path
            data-part="line"
            d="M20 64h104M20 72h104M20 80h104M20 88h104M20 96h104M20 104h104M20 112h104M20 120h104"
          />
        </>
      )}
      <path className={css.lantern} d="M66 62h12l3 6-5 8h-8l-5-8z" />
    </svg>
  );
}

/** Piles of five. */
export function Coins({ n }: { n: number }) {
  const piles = Math.ceil(n / 5);
  const wide = Math.min(4, Math.max(1, piles)) * 22;
  return (
    <svg viewBox={`0 0 ${wide} 48`} width={wide} height="48" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const pile = Math.floor(i / 5);
        // The second row of piles stands behind the first.
        const back = pile > 3;
        return {
          key: i,
          x: 11 + (pile % 4) * 22 + (back ? 4 : 0),
          y: (back ? 24 : 43) - (i % 5) * 4,
          back,
        };
      })
        .sort((a, b) => Number(b.back) - Number(a.back))
        .map(({ key, x, y }) => (
          <g key={key} transform={`translate(${x} ${y})`} className={css.coin}>
            <path d="M-9-2v3q0 3.500 9 3.500T9 1v-3z" />
            <ellipse cy="-2" rx="9" ry="3.500" />
          </g>
        ))}
    </svg>
  );
}

/** What all bills of one customer come to. */
export function debtsOf(owed: Bill[]): Debt[] {
  const all = new Map<string, Bill[]>();
  for (const bill of owed) all.set(bill.customer, [...(all.get(bill.customer) ?? []), bill]);
  return [...all]
    .map(([name, bills]) => ({ name, bills, owes: sum(bills, (b) => b.fee) }))
    .sort((a, b) => b.owes - a.owes);
}
