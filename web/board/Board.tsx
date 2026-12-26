import { AnimatePresence, type PanInfo, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import {
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import css from './board.module.css';
import { orders as demoOrders, drivers, NOW } from './demo.ts';
import { OrderMenu } from './OrderMenu.tsx';
import { OrderPanel } from './OrderPanel.tsx';
import {
  canMove,
  clock,
  DAY,
  type Driver,
  dayOf,
  firstFree,
  judge,
  legs,
  type Order,
  place,
  type Slot,
  STEP,
  type Stage,
  slotsFor,
  type Verdict,
} from './plan.ts';
import { Mark, Slip, STAGE } from './Slip.tsx';

const PX = 168 / 60; // pixels per minute
const ROW = 72;
const RULER = 32;
const NAMES = 184;
const EDGE = 48; // distance from the edge where dragging starts to scroll
const HOURS = Array.from({ length: (DAY.to - DAY.from) / 60 }, (_, i) => DAY.from + i * 60);
const left = (t: number) => (t - DAY.from) * PX;
const snap = (t: number) => Math.round(t / STEP) * STEP;
const kg = (n: number) => n.toLocaleString('en-GB');

type Drag = { ids: number[]; id: number; mode: 'move' | 'stretch' };
type Target =
  | { kind: 'driver'; driver: Driver; slots: Slot[]; minutes?: number; verdict: Verdict }
  | { kind: 'waiting' }
  | null;
type Note = { text: string; problem?: boolean };

export function Board() {
  const [orders, setOrders] = useState(demoOrders);
  const [past, setPast] = useState<Order[][]>([]);
  const [note, setNote] = useState<Note>({ text: '' });
  const [selected, setSelected] = useState<number[]>([]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<Target>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; ids: number[] } | null>(null);
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<Stage | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const grab = useRef({ dx: 0, dy: 0, x: 0, y: 0, stretch: false, moved: false });
  const from = useRef(new Map<number, DOMRect>());
  const ghostX = useMotionValue(0);
  const ghostY = useMotionValue(0);

  const get = (id: number) => orders.find((o) => o.id === id) as Order;
  const driverOf = (id: string | null) => drivers.find((d) => d.id === id);
  const element = (id: number) => root.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);

  // ---- Changing the plan -------------------------------------------------

  function commit(next: Order[], text: string, dropped?: DOMRect) {
    for (const o of next) {
      if (o === get(o.id)) continue;
      const rect =
        (dropped && drag?.id === o.id && dropped) || element(o.id)?.getBoundingClientRect();
      if (rect) from.current.set(o.id, rect);
    }
    setPast([...past, orders]);
    setOrders(next);
    setNote({ text });
  }

  // Every changed slip travels from where it was, or from where it was dropped, to its new place.
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [id, was] of from.current) {
      const el = element(id);
      if (!el || still) continue;
      const is = el.getBoundingClientRect();
      el.animate(
        [{ transform: `translate(${was.x - is.x}px, ${was.y - is.y}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
    }
    from.current.clear();
  }, [orders]);

  function undo() {
    const last = past.at(-1);
    if (!last) return;
    for (const o of last) {
      const rect = o !== get(o.id) && element(o.id)?.getBoundingClientRect();
      if (rect) from.current.set(o.id, rect);
    }
    setOrders(last);
    setPast(past.slice(0, -1));
    setNote({ text: 'Last change undone' });
  }

  function move(slots: Slot[], driver: Driver, dropped?: DOMRect) {
    const { problem, warnings } = judge(orders, slots, driver, NOW);
    if (problem) return setNote({ text: `Not moved. ${problem}.`, problem: true });
    const same = slots.every((s) => get(s.id).driver === driver.id && get(s.id).start === s.start);
    if (same) return;
    const what = slots.length === 1 ? `Order ${slots[0]?.id}` : `${slots.length} orders`;
    const first = Math.min(...slots.map((s) => s.start));
    commit(
      place(orders, slots, driver.id),
      `${what} assigned to ${driver.name}, ${clock(first)}.${warnings.length ? ` ${warnings.join('. ')}.` : ''}`,
      dropped,
    );
  }

  function stretch(id: number, minutes: number) {
    const o = get(id);
    const next = orders.map((x) => (x.id === id ? { ...x, minutes } : x));
    const driver = driverOf(o.driver);
    if (driver && o.start !== null) {
      const { problem } = judge(next, [{ id, start: o.start }], driver, NOW);
      if (problem) return setNote({ text: `Not changed. ${problem}.`, problem: true });
    }
    if (minutes !== o.minutes) commit(next, `Order ${id} now takes ${minutes} minutes at the door`);
  }

  function unassign(ids: number[], dropped?: DOMRect) {
    const going = ids.filter((id) => get(id).stage === 'assigned');
    if (!going.length) return;
    commit(
      orders.map((o) =>
        going.includes(o.id) ? { ...o, driver: null, start: null, stage: 'waiting' } : o,
      ),
      going.length === 1
        ? `Order ${going[0]} moved to waiting`
        : `${going.length} orders moved to waiting`,
      dropped,
    );
  }

  /** Plans each order into the driver's first free time, or says why it cannot. */
  function fit(ids: number[], driver: Driver): Slot[] | string {
    let plan = orders;
    const slots: Slot[] = [];
    for (const id of ids) {
      const start = firstFree(plan, id, driver, NOW);
      if (start === null) {
        const verdict = judge(
          plan,
          [{ id, start: Math.max(snap(NOW + STEP), driver.from) }],
          driver,
          NOW,
        );
        return verdict.problem?.includes('another stop') || !verdict.problem
          ? 'No free time left'
          : verdict.problem;
      }
      slots.push({ id, start });
      plan = place(plan, [{ id, start }], driver.id);
    }
    return slots;
  }

  function assign(ids: number[], driver: Driver) {
    const slots = fit(ids, driver);
    if (typeof slots === 'string') setNote({ text: `Not moved. ${slots}.`, problem: true });
    else move(slots, driver);
  }

  function shift(ids: number[], minutes: number) {
    const placed = ids.map(get).filter((o) => o.driver && o.start !== null);
    const driver = driverOf(placed[0]?.driver ?? null);
    if (!driver) return;
    if (placed.some((o) => o.driver !== driver.id))
      return setNote({
        text: 'Not moved. Select stops of one driver to shift them together.',
        problem: true,
      });
    move(
      placed.map((o) => ({ id: o.id, start: (o.start ?? 0) + minutes })),
      driver,
    );
  }

  // ---- Dragging ----------------------------------------------------------

  function retarget(d: Drag) {
    const pane = scroller.current;
    if (!pane) return;
    const { x, y, dx } = grab.current;
    const box = pane.getBoundingClientRect();
    const minute = (px: number) => snap(DAY.from + (px - box.left - NAMES + pane.scrollLeft) / PX);
    let next: Target = null;

    if (d.mode === 'stretch') {
      const o = get(d.id);
      const driver = driverOf(o.driver) as Driver;
      const start = o.start ?? 0;
      const minutes = Math.min(240, Math.max(STEP * 2, minute(x) - start));
      const slots = [{ id: o.id, start }];
      const changed = orders.map((q) => (q.id === o.id ? { ...q, minutes } : q));
      next = {
        kind: 'driver',
        driver,
        slots,
        minutes,
        verdict: judge(changed, slots, driver, NOW),
      };
    } else if (tray.current?.contains(document.elementFromPoint(x, y))) {
      next = { kind: 'waiting' };
    } else if (x > box.left + NAMES && x < box.right && y > box.top && y < box.bottom) {
      const top = parseFloat(getComputedStyle(pane).paddingTop) + RULER;
      const driver = drivers[Math.floor((y - box.top - top + pane.scrollTop) / ROW)];
      if (driver) {
        const slots = slotsFor(orders, d.ids, d.id, minute(x - dx));
        next = { kind: 'driver', driver, slots, verdict: judge(orders, slots, driver, NOW) };
      }
    }
    setTarget((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    grab.current = {
      dx: Math.min(e.clientX - box.left, 120),
      dy: e.clientY - box.top,
      x: e.clientX,
      y: e.clientY,
      stretch: (e.target as HTMLElement).hasAttribute('data-stretch'),
      moved: false,
    };
  }

  function onPanStart(id: number) {
    const o = get(id);
    grab.current.moved = true;
    if (!canMove(o)) {
      const why =
        o.stage === 'held'
          ? `is on hold. ${o.hold}`
          : `is ${STAGE[o.stage].toLowerCase()} and stays where it is.`;
      return setNote({ text: `Order ${id} ${why}`, problem: true });
    }
    const ids = selected.includes(id) ? selected.filter((s) => canMove(get(s))) : [id];
    if (!selected.includes(id)) setSelected([id]);
    setHovered(null);
    ghostX.set(grab.current.x - grab.current.dx);
    ghostY.set(grab.current.y - grab.current.dy);
    setDrag({ ids, id, mode: grab.current.stretch ? 'stretch' : 'move' });
  }

  function onPan(_: unknown, info: PanInfo) {
    if (!drag) return;
    grab.current.x = info.point.x;
    grab.current.y = info.point.y;
    ghostX.set(info.point.x - grab.current.dx);
    ghostY.set(info.point.y - grab.current.dy);
    retarget(drag);
  }

  function onPanEnd() {
    if (!drag) return;
    const { x, y, dx, dy } = grab.current;
    const dropped = new DOMRect(x - dx, y - dy);
    if (drag.mode === 'stretch' && target?.kind === 'driver' && target.minutes)
      stretch(drag.id, target.minutes);
    else if (target?.kind === 'waiting') unassign(drag.ids, dropped);
    else if (target?.kind === 'driver' && drag.mode === 'move')
      move(target.slots, target.driver, dropped);
    setDrag(null);
    setTarget(null);
  }

  const scrollStep = useEffectEvent(() => {
    const pane = scroller.current;
    if (!pane || !drag) return;
    const box = pane.getBoundingClientRect();
    const { x, y } = grab.current;
    if (x < box.left + NAMES || y < box.top) return;
    const by = (d1: number, d2: number) => (d1 < EDGE ? -8 : d2 < EDGE ? 8 : 0);
    const [sx, sy] = [
      by(x - box.left - NAMES, box.right - x),
      by(y - box.top - RULER, box.bottom - y),
    ];
    if (!sx && !sy) return;
    pane.scrollBy(sx, sy);
    retarget(drag);
  });

  const cancel = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!drag) setSelected([]);
      setDrag(null);
      setTarget(null);
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      undo();
    }
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => cancel(e);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Open at the present, with the last hour and a half in view.
  useLayoutEffect(() => {
    scroller.current?.scrollTo(left(NOW - 90), 0);
  }, []);

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    let frame = requestAnimationFrame(function step() {
      scrollStep();
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  // ---- Selecting and commands -------------------------------------------

  function onClick(e: MouseEvent, id: number) {
    if (grab.current.moved) return;
    const many = e.ctrlKey || e.metaKey || e.shiftKey;
    if (!many) setSelected([id]);
    else setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  }

  function openMenu(ids: number[], x: number, y: number) {
    setSelected(ids);
    setHovered(null);
    setMenu({ x, y, ids });
  }

  function onContextMenu(e: MouseEvent<HTMLElement>, id: number) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const byKey = e.clientX === 0 && e.clientY === 0;
    openMenu(
      selected.includes(id) ? selected : [id],
      byKey ? box.left : e.clientX,
      byKey ? box.bottom : e.clientY,
    );
  }

  function onKeyDown(e: React.KeyboardEvent, id: number) {
    const o = get(id);
    if (e.key === 'Enter') setOpened(id);
    else if (e.key === ' ')
      setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
    else if (e.shiftKey && e.key === 'ArrowLeft') shift([id], -STEP);
    else if (e.shiftKey && e.key === 'ArrowRight') shift([id], STEP);
    else if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && o.start !== null) {
      const next =
        drivers[drivers.findIndex((d) => d.id === o.driver) + (e.key === 'ArrowUp' ? -1 : 1)];
      if (next) move([{ id, start: o.start }], next);
    } else return;
    e.preventDefault();
  }

  function command(name: string) {
    const ids = menu?.ids ?? [];
    const first = ids[0];
    if (first === undefined) return;
    if (name === 'open') setOpened(first);
    if (name === 'earlier') shift(ids, -STEP);
    if (name === 'later') shift(ids, STEP);
    if (name === 'waiting') unassign(ids);
    if (name === 'release')
      commit(
        orders.map((o) =>
          ids.includes(o.id) && o.stage === 'held'
            ? { ...o, stage: 'waiting', hold: undefined }
            : o,
        ),
        `Order ${first} released`,
      );
  }

  const chosen = menu?.ids.map(get) ?? [];
  const disabled = [
    ...(chosen.length === 1 ? [] : ['open']),
    ...(chosen.every(canMove) ? [] : ['assign']),
    ...(chosen.every((o) => o.stage === 'assigned') ? [] : ['earlier', 'later', 'waiting']),
    ...(chosen.length === 1 && chosen[0]?.stage === 'held' ? [] : ['release']),
  ];

  // ---- Drawing -----------------------------------------------------------

  const words = query.trim().toLowerCase();
  const faded = (o: Order) =>
    (stage !== null && o.stage !== stage) ||
    (words !== '' && !`${o.id} ${o.customer} ${o.town}`.toLowerCase().includes(words));

  const slip = (o: Order) => ({
    'data-id': o.id,
    role: 'button',
    tabIndex: 0,
    'aria-pressed': selected.includes(o.id),
    'aria-label': `Order ${o.id}, ${o.customer}, ${o.town}, ${STAGE[o.stage]}${o.start === null ? '' : `, ${clock(o.start)}`}`,
    'data-faded': faded(o) || undefined,
    'data-lifted': drag?.ids.includes(o.id) || undefined,
    'data-fixed': !canMove(o) || undefined,
    onPointerDown,
    onPanStart: () => onPanStart(o.id),
    onPan,
    onPanEnd,
    onClick: (e: MouseEvent) => onClick(e, o.id),
    onDoubleClick: () => setOpened(o.id),
    onContextMenu: (e: MouseEvent<HTMLElement>) => onContextMenu(e, o.id),
    onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, o.id),
    onHoverStart: () => !drag && setHovered(o.id),
    onHoverEnd: () => setHovered(null),
    onFocus: () => setHovered(o.id),
    onBlur: () => setHovered(null),
  });

  const looking = drag ? get(drag.id) : hovered === null ? undefined : get(hovered);
  const openOrder = opened === null ? undefined : get(opened);
  const waiting = orders.filter((o) => o.driver === null);
  const warningsFor = (o: Order) => {
    const driver = driverOf(o.driver);
    return driver && o.start !== null && canMove(o)
      ? judge(orders, [{ id: o.id, start: o.start }], driver, NOW).warnings
      : [];
  };

  return (
    <div className={css.app} ref={root} data-dragging={drag?.mode}>
      <aside
        className={css.tray}
        ref={tray}
        aria-label="Waiting orders"
        data-over={
          (target?.kind === 'waiting' && drag?.ids.some((id) => get(id).driver)) || undefined
        }
      >
        <h2>Waiting for a driver</h2>
        {waiting.length === 0 && (
          <p>Every order has a driver. New orders appear here as they are confirmed.</p>
        )}
        <div className={css.pile}>
          {waiting.map((o) => (
            <m.div key={o.id} className={css.waiting} {...slip(o)}>
              <Slip order={o} detail={`${o.customer}, ${kg(o.kg)} kg`} />
            </m.div>
          ))}
        </div>
        <fieldset className={css.stages}>
          <legend>Show only</legend>
          {(Object.keys(STAGE) as Stage[]).map((s) => (
            <button
              key={s}
              type="button"
              data-stage={s}
              aria-pressed={stage === s}
              onClick={() => setStage(stage === s ? null : s)}
            >
              <Mark stage={s} />
              {STAGE[s]}
              <span>{orders.filter((o) => o.stage === s).length}</span>
            </button>
          ))}
        </fieldset>
      </aside>

      <main className={css.pane}>
        <header className={css.toolbar}>
          <div>
            <h1>Dispatch board</h1>
            <p>Saturday 26 December, demo data</p>
          </div>
          <p role="status" className={css.note} data-problem={note.problem || undefined}>
            {note.text}
          </p>
          <button type="button" onClick={undo} disabled={past.length === 0}>
            Undo
          </button>
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              openMenu(selected, box.left, box.bottom + 4);
            }}
          >
            {selected.length > 1 ? `Move ${selected.length} orders` : 'Move order'}
          </button>
          <input
            type="search"
            aria-label="Find an order"
            placeholder="Order, customer or town"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </header>

        <div className={css.scroller} ref={scroller} data-pane>
          <div className={css.grid} style={{ width: NAMES + left(DAY.to) }}>
            <div className={css.ruler} style={{ height: RULER, paddingLeft: NAMES }}>
              {HOURS.map((h) => (
                <span key={h} style={{ width: 60 * PX }}>
                  {clock(h)}
                </span>
              ))}
              <b style={{ left: NAMES + left(NOW) }}>{clock(NOW)}</b>
            </div>

            {drivers.map((d) => {
              const day = legs(orders, d);
              const load = dayOf(orders, d.id).reduce((sum, o) => sum + o.kg, 0);
              const here = target?.kind === 'driver' && target.driver.id === d.id ? target : null;
              return (
                <section key={d.id} className={css.row} style={{ height: ROW }} aria-label={d.name}>
                  <div className={css.driver} style={{ width: NAMES }}>
                    <b>{d.name}</b>
                    <span>{d.vehicle}</span>
                    <span>
                      {kg(load)} of {kg(d.capacity)} kg
                    </span>
                  </div>
                  <div className={css.lane}>
                    <i className={css.off} style={{ left: 0, width: left(d.from) }} />
                    <i className={css.off} style={{ left: left(d.to), right: 0 }} />
                    {day.map(({ order: o, drive, free }) => (
                      <i
                        key={o.id}
                        className={css.drive}
                        data-short={(canMove(o) && o.start - free < drive) || undefined}
                        style={{
                          left: left(o.start - Math.min(drive, o.start - free)),
                          width: Math.min(drive, o.start - free) * PX,
                        }}
                      />
                    ))}
                    {day.map(({ order: o }) => (
                      <m.div
                        key={o.id}
                        className={css.stop}
                        style={{ left: left(o.start), width: o.minutes * PX - 2 }}
                        {...slip(o)}
                      >
                        <Slip order={o} detail={clock(o.start)} />
                        {canMove(o) && <i data-stretch className={css.handle} />}
                      </m.div>
                    ))}
                    {here?.slots.map((s) => (
                      <i
                        key={s.id}
                        className={css.landing}
                        data-refused={here.verdict.problem !== null || undefined}
                        style={{
                          left: left(s.start),
                          width: (here.minutes ?? get(s.id).minutes) * PX - 2,
                        }}
                      />
                    ))}
                  </div>
                </section>
              );
            })}

            {looking && canMove(looking) && (
              <i
                className={css.expected}
                style={{
                  left: NAMES + left(looking.from),
                  width: (looking.to - looking.from) * PX,
                  top: RULER,
                }}
              />
            )}
            <i className={css.now} style={{ left: NAMES + left(NOW), top: RULER }} />
          </div>
        </div>

        {hovered !== null && !menu && looking && (
          <Hint
            order={looking}
            el={element(looking.id)}
            warnings={warningsFor(looking)}
            orders={orders}
          />
        )}
      </main>

      <AnimatePresence>
        {openOrder && (
          <OrderPanel
            key={openOrder.id}
            order={openOrder}
            drivers={drivers}
            warnings={warningsFor(openOrder)}
            onDriver={(id) => {
              const driver = driverOf(id);
              if (driver) assign([openOrder.id], driver);
              else unassign([openOrder.id]);
            }}
            onStart={(start) => {
              const driver = driverOf(openOrder.driver);
              if (driver) move([{ id: openOrder.id, start }], driver);
            }}
            onMinutes={(minutes) => stretch(openOrder.id, minutes)}
            onClose={() => {
              setOpened(null);
              element(openOrder.id)?.focus();
            }}
          />
        )}
      </AnimatePresence>

      {drag?.mode === 'move' && (
        <m.div className={css.ghost} style={{ x: ghostX, y: ghostY }}>
          <Slip
            order={get(drag.id)}
            detail={
              target?.kind === 'driver'
                ? clock(target.slots.find((s) => s.id === drag.id)?.start ?? 0)
                : get(drag.id).customer
            }
          />
          {drag.ids.length > 1 && <b className={css.count}>{drag.ids.length}</b>}
          {target?.kind === 'driver' && <Reason verdict={target.verdict} />}
        </m.div>
      )}

      <span ref={anchor} className={css.anchor} style={{ left: menu?.x, top: menu?.y }} />
      {menu && (
        <OrderMenu
          anchor={anchor}
          disabled={disabled}
          choices={drivers.map((d) => {
            const slots = chosen.every(canMove) ? fit(menu.ids, d) : 'Cannot be moved';
            return typeof slots === 'string'
              ? { id: d.id, name: d.name, note: slots, possible: false }
              : {
                  id: d.id,
                  name: d.name,
                  note: `${d.vehicle}, ${clock(slots[0]?.start ?? 0)}`,
                  possible: true,
                };
          })}
          onCommand={command}
          onAssign={(id) => assign(menu.ids, driverOf(id) as Driver)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function Reason({ verdict }: { verdict: Verdict }) {
  const text = verdict.problem ?? verdict.warnings[0];
  return text ? (
    <span className={css.reason} data-refused={verdict.problem !== null || undefined}>
      {text}
    </span>
  ) : null;
}

/** What the slip has no room for: the drive before it, the expected time, and any conflict. */
function Hint({
  order: o,
  el,
  warnings,
  orders,
}: {
  order: Order;
  el?: HTMLElement | null;
  warnings: string[];
  orders: Order[];
}) {
  const box = el?.getBoundingClientRect();
  if (!box) return null;
  const driver = drivers.find((d) => d.id === o.driver);
  const leg = driver && legs(orders, driver).find((l) => l.order.id === o.id);
  const below = box.bottom + 150 < innerHeight;
  return (
    <div
      role="tooltip"
      className={css.hint}
      style={{
        left: Math.min(box.left, innerWidth - 276),
        top: below ? box.bottom + 6 : undefined,
        bottom: below ? undefined : innerHeight - box.top + 6,
      }}
    >
      <b>{o.customer}</b>
      <span>
        {STAGE[o.stage]}, {o.goods}
      </span>
      <span>
        Expected {clock(o.from)} to {clock(o.to)}
      </span>
      {leg && (
        <span>
          {leg.drive} min drive from {leg.from}
        </span>
      )}
      {o.hold && <span className={css.warning}>{o.hold}</span>}
      {warnings.map((w) => (
        <span key={w} className={css.warning}>
          {w}
        </span>
      ))}
    </div>
  );
}
