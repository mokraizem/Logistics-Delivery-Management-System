import { useQuery } from '@tanstack/react-query';
import { animate, type JSAnimation } from 'animejs';
import { AnimatePresence, type PanInfo, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import type { BoardDay, Stage } from '../../shared/orders.ts';
import { problemOf } from '../api.ts';
import { useText } from '../lang.tsx';
import { Skyline, Sun, Van } from '../scene/Scene.tsx';
import css from './board.module.css';
import { OrderMenu } from './OrderMenu.tsx';
import { OrderPanel } from './OrderPanel.tsx';
import {
  canMove,
  DAY,
  type Driver,
  dayOf,
  judge,
  legs,
  type Order,
  type Slot,
  STEP,
  slotsFor,
  type Verdict,
} from './plan.ts';
import { RouteMap } from './RouteMap.tsx';
import { Mark, Slip } from './Slip.tsx';
import { Truck } from './Truck.tsx';
import { boardQuery, usePlan } from './use-plan.ts';

const ZOOM = { min: 1.2, start: 168 / 60, max: 5 }; // pixels per minute
const ROW = 72;
const RULER = 48;
// shortcut: read once, so a tablet turned on its side keeps its width until the page loads again.
const NAMES = innerWidth <= 700 ? 136 : 236;
const EDGE = 48; // distance from the edge where dragging starts to scroll
const HOURS = Array.from({ length: (DAY.to - DAY.from) / 60 }, (_, i) => DAY.from + i * 60);

const snap = (t: number) => Math.round(t / STEP) * STEP;
const within = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const STAGES: Stage[] = ['waiting', 'assigned', 'moving', 'delivered', 'held'];

type Drag = { ids: number[]; id: number; mode: 'move' | 'stretch' };
type Target =
  | { kind: 'driver'; driver: Driver; slots: Slot[]; minutes?: number; verdict: Verdict }
  | { kind: 'waiting' }
  | null;

export function Board() {
  const text = useText();
  const [day, setDay] = useState(today);
  const { data, error } = useQuery(boardQuery(day));
  if (data) return <Day key={data.day} data={data} onDay={setDay} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

function Day({ data, onDay }: { data: BoardDay; onDay: (day: string) => void }) {
  const text = useText();
  const t = text.board;
  const plan = usePlan(data);
  const { orders, drivers, now, past, note, setNote, refuse, fit } = plan;
  /** The minute the screen opens on, also for a day that is not today. */
  const present = within(now, DAY.from, DAY.to);
  const [marked, setSelected] = useState<number[]>([]);
  const selected = marked.filter((id) => orders.some((o) => o.id === id));
  const [hovered, setHovered] = useState<number | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [lifted, setDrag] = useState<Drag | null>(null);
  // Someone else may cancel an order while it hangs on this pointer.
  const drag = lifted?.ids.every((id) => orders.some((o) => o.id === id)) ? lifted : null;
  const [target, setTarget] = useState<Target>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; ids: number[] } | null>(null);
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<Stage | null>(null);

  const [px, setPx] = useState(ZOOM.start);
  /** Another time than now, when someone looks ahead. */
  const [ahead, setTime] = useState<number | null>(null);
  const time = ahead ?? present;
  const [picked, setPicked] = useState<string | null>(null);
  const [looked, setLooked] = useState<string | null>(null);
  const [mapHeight, setMapHeight] = useState(() => within(innerHeight / 3, 160, 300));
  const [playing, setPlaying] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const atEdge = useRef(0); // frames the dragged slip has rested at an edge
  const onMap = useRef<SVGGElement>(null);
  const keep = useRef<{ minute: number; at: number } | null>(null);
  const day = useRef<JSAnimation>(null);
  const grab = useRef({ dx: 0, dy: 0, x: 0, y: 0, stretch: false, moved: false });
  const from = useRef(new Map<number, DOMRect>());
  const ghostX = useMotionValue(0);
  const ghostY = useMotionValue(0);

  /** Minutes between the front of the van and where it is held. */
  const grip = useRef(0);
  const left = (at: number) => (at - DAY.from) * px;
  /** Pixels from the left edge. */
  const inset = (box: DOMRect, x: number) => x - box.left;
  const get = (id: number) => orders.find((o) => o.id === id) as Order;
  const driverOf = (id: string | null) => drivers.find((d) => d.id === id);
  const element = (id: number) => root.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);

  // ---- Changing the plan -------------------------------------------------

  /** Remembers where each changed slip is, so that it can travel to its new place. */
  function leave(next: Order[], dropped?: DOMRect) {
    for (const o of next) {
      if (o === get(o.id)) continue;
      const rect =
        (dropped && drag?.id === o.id && dropped) || element(o.id)?.getBoundingClientRect();
      if (rect) from.current.set(o.id, rect);
    }
  }

  function commit(next: Order[], text: string, dropped?: DOMRect) {
    leave(next, dropped);
    plan.commit(next, text);
  }

  // Every changed slip travels from where it was, or from where it was dropped, to its new place.
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [id, was] of from.current) {
      const el = element(id);
      if (!el || still) continue;
      const is = el.getBoundingClientRect();
      el.animate(
        [
          {
            transform: `translate(${was.x - is.x}px, ${was.y - is.y}px)`,
          },
          { transform: 'none' },
        ],
        { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
      // A newly assigned order gets its stage stamped on the stub.
      if (
        orders.find((o) => o.id === id)?.stage === 'assigned' &&
        plan.before?.find((o) => o.id === id)?.stage === 'waiting'
      )
        el.querySelector('svg')?.animate(
          [
            { transform: 'scale(2.6) rotate(-14deg)', opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          {
            duration: 160,
            delay: 140,
            fill: 'backwards',
            easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)',
          },
        );
    }
    from.current.clear();
  }, [orders]);

  function undo() {
    const last = plan.before;
    if (last) leave(orders.map((o) => last.find((was) => was.id === o.id) ?? o));
    plan.undo();
  }

  const move = (slots: Slot[], driver: Driver, dropped?: DOMRect) =>
    plan.move(slots, driver, (next, text) => commit(next, text, dropped));

  function stretch(id: number, minutes: number) {
    const o = get(id);
    const next = orders.map((x) => (x.id === id ? { ...x, minutes } : x));
    const driver = driverOf(o.driver);
    if (driver && o.start !== null) {
      const { problem } = judge(next, [{ id, start: o.start }], driver, now);
      if (problem) return setNote({ text: t.notChanged(text.issue(problem)), problem: true });
    }
    if (minutes !== o.minutes) commit(next, t.takes(id, minutes));
  }

  function unassign(ids: number[], dropped?: DOMRect) {
    const going = ids.filter((id) => get(id).stage === 'assigned');
    if (!going.length) return;
    commit(
      orders.map((o) =>
        going.includes(o.id) ? { ...o, driver: null, start: null, stage: 'waiting' } : o,
      ),
      t.toWaiting(going),
      dropped,
    );
  }

  function assign(ids: number[], driver: Driver) {
    const slots = fit(ids, driver);
    if (Array.isArray(slots)) move(slots, driver);
    else refuse(slots);
  }

  function shift(ids: number[], minutes: number) {
    const placed = ids.map(get).filter((o) => o.driver && o.start !== null);
    const driver = driverOf(placed[0]?.driver ?? null);
    if (!driver) return;
    if (placed.some((o) => o.driver !== driver.id)) return refuse({ is: 'mixed' });
    move(
      placed.map((o) => ({ id: o.id, start: (o.start ?? 0) + minutes })),
      driver,
    );
  }

  // ---- Dragging ----------------------------------------------------------

  function minuteAt(x: number) {
    const pane = scroller.current;
    return pane
      ? DAY.from + (inset(pane.getBoundingClientRect(), x) - NAMES + pane.scrollLeft) / px
      : present;
  }

  function aim(d: Drag): Target {
    const pane = scroller.current;
    if (!pane) return null;
    const { x, y, dx } = grab.current;
    const box = pane.getBoundingClientRect();
    const minute = (at: number) => snap(minuteAt(at));
    const under = document.elementFromPoint(x, y);
    const van = driverOf(
      under?.closest<SVGElement | HTMLElement>('[data-van]')?.dataset.van ?? null,
    );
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
        verdict: judge(changed, slots, driver, now),
      };
    } else if (tray.current?.contains(under)) {
      next = { kind: 'waiting' };
    } else if (van) {
      const slots = fit(d.ids, van);
      next = Array.isArray(slots)
        ? { kind: 'driver', driver: van, slots, verdict: judge(orders, slots, van, now) }
        : { kind: 'driver', driver: van, slots: [], verdict: { problem: slots, warnings: [] } };
    } else if (
      inset(box, x) > NAMES &&
      inset(box, x) < box.width &&
      y > box.top &&
      y < box.bottom
    ) {
      const top = parseFloat(getComputedStyle(pane).paddingTop) + RULER;
      const driver = drivers[Math.floor((y - box.top - top + pane.scrollTop) / ROW)];
      if (driver) {
        const slots = slotsFor(orders, d.ids, d.id, minute(x - dx), driver.traffic);
        next = { kind: 'driver', driver, slots, verdict: judge(orders, slots, driver, now) };
      }
    }
    return next;
  }

  function retarget(d: Drag) {
    const next = aim(d);
    setTarget((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }

  function onPointerDown(e: PointerEvent<Element>) {
    const box = e.currentTarget.getBoundingClientRect();
    grab.current = {
      dx: Math.min(inset(box, e.clientX), 120),
      dy: e.clientY - box.top,
      x: e.clientX,
      y: e.clientY,
      stretch: (e.target as HTMLElement).hasAttribute('data-stretch'),
      moved: false,
    };
  }

  const ghostLeft = (x: number) => x - grab.current.dx;

  function onPanStart(id: number) {
    const o = get(id);
    grab.current.moved = true;
    if (!canMove(o)) {
      const why =
        o.stage === 'held'
          ? text.issue({ is: 'held', id, hold: o.hold ?? '' })
          : t.stays(id, o.stage);
      return setNote({ text: why, problem: true });
    }
    const ids = selected.includes(id) ? selected.filter((s) => canMove(get(s))) : [id];
    if (!selected.includes(id)) setSelected([id]);
    setHovered(null);
    ghostX.set(ghostLeft(grab.current.x));
    ghostY.set(grab.current.y - grab.current.dy);
    setDrag({ ids, id, mode: grab.current.stretch ? 'stretch' : 'move' });
  }

  function onPan(_: unknown, info: PanInfo) {
    if (!drag) return;
    grab.current.x = info.point.x;
    grab.current.y = info.point.y;
    ghostX.set(ghostLeft(info.point.x));
    ghostY.set(info.point.y - grab.current.dy);
    retarget(drag);
  }

  function onPanEnd(_: unknown, info: PanInfo) {
    if (!drag) return;
    const { dx, dy } = grab.current;
    const { x, y } = info.point;
    // A quick release can beat the last render, so aim again from where it was let go.
    grab.current.x = x;
    grab.current.y = y;
    const target = aim(drag);
    const dropped = new DOMRect(x - dx, y - dy);
    if (drag.mode === 'stretch' && target?.kind === 'driver' && target.minutes)
      stretch(drag.id, target.minutes);
    else if (target?.kind === 'waiting') unassign(drag.ids, dropped);
    else if (target?.kind === 'driver' && target.slots.length === 0)
      refuse(target.verdict.problem ?? { is: 'full' });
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
    const along = inset(box, x);
    if (along < NAMES || y < box.top || y > box.bottom) {
      atEdge.current = 0;
      return;
    }
    const by = (d1: number, d2: number) => (d1 < EDGE ? -8 : d2 < EDGE ? 8 : 0);
    const [sx, sy] = [
      by(along - NAMES, box.width - along),
      by(y - box.top - RULER, box.bottom - y),
    ];
    // Passing over an edge is not a wish to scroll; resting there is.
    atEdge.current = sx || sy ? atEdge.current + 1 : 0;
    if (atEdge.current < 12) return;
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
    scroller.current?.scrollTo((present - 90 - DAY.from) * px, 0);
  }, []);

  // ---- Time: zooming, looking ahead, playing the day ---------------------

  function zoom(to: number, around?: number) {
    const pane = scroller.current;
    if (!pane) return;
    const box = pane.getBoundingClientRect();
    const x = around ?? (box.left + box.right + NAMES) / 2;
    keep.current = { minute: minuteAt(x), at: inset(box, x) - NAMES };
    setPx(within(to, ZOOM.min, ZOOM.max));
  }

  // The minute under the pointer stays under the pointer.
  useLayoutEffect(() => {
    if (keep.current && scroller.current)
      scroller.current.scrollLeft = (keep.current.minute - DAY.from) * px - keep.current.at;
    keep.current = null;
  }, [px]);

  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(px * Math.exp(-e.deltaY / 400), e.clientX);
  });

  useEffect(() => {
    const pane = scroller.current;
    const wheel = (e: WheelEvent) => onWheel(e);
    pane?.addEventListener('wheel', wheel, { passive: false });
    return () => pane?.removeEventListener('wheel', wheel);
  }, []);

  function showShift(d: Driver) {
    const pane = scroller.current;
    if (!pane) return;
    keep.current = { minute: d.from, at: 8 };
    setPx(within((pane.clientWidth - NAMES - 16) / (d.to - d.from), ZOOM.min, ZOOM.max));
  }

  function look(t: number) {
    day.current?.pause();
    setPlaying(false);
    const to = within(Math.round(t / 5) * 5, DAY.from, DAY.to);
    setTime(to === present ? null : to);
  }

  function play() {
    if (playing) return look(time);
    const at = { t: time >= DAY.to ? present : time };
    setPlaying(true);
    day.current = animate(at, {
      t: DAY.to,
      duration: (DAY.to - at.t) * 25,
      ease: 'linear',
      onUpdate: () => setTime(Math.round(at.t)),
      onComplete: () => setPlaying(false),
    });
  }

  useEffect(() => () => void day.current?.pause(), []);

  function onTimeKey(e: React.KeyboardEvent) {
    const by = { ArrowLeft: -15, ArrowRight: 15, PageUp: 60, PageDown: -60 }[e.key];
    if (by) look(time + by);
    else if (e.key === 'Home') look(present);
    else return;
    e.preventDefault();
  }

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

  function onContextMenu(e: MouseEvent<Element>, id: number) {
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
            ? { ...o, stage: 'waiting', hold: null, driver: null }
            : o,
        ),
        t.released(first),
      );
  }

  const chosen = menu?.ids.flatMap((id) => get(id) ?? []) ?? [];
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
    (words !== '' &&
      !`${o.id} ${o.customer} ${o.town} ${text.place(o.town)}`.toLowerCase().includes(words));

  const slip = (o: Order) => ({
    'data-id': o.id,
    role: 'button',
    tabIndex: 0,
    'aria-pressed': selected.includes(o.id),
    'aria-label': t.order(o.id, o.customer, o.town, text.stage[o.stage], o.start),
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

  // The same order on the map: same mouse, but the keyboard uses the board.
  const marker = (o: Order) => ({
    onPointerDown,
    onPanStart: () => onPanStart(o.id),
    onPan,
    onPanEnd,
    onClick: (e: MouseEvent) => onClick(e, o.id),
    onDoubleClick: () => setOpened(o.id),
    onContextMenu: (e: MouseEvent) => onContextMenu(e, o.id),
    'data-faded': faded(o) || undefined,
    onMouseEnter: (e: MouseEvent<SVGGElement>) => {
      if (drag) return;
      onMap.current = e.currentTarget;
      setHovered(o.id);
    },
    onMouseLeave: () => {
      onMap.current = null;
      setHovered(null);
    },
  });

  const looking = orders.find((o) => o.id === (drag?.id ?? hovered));
  const adding = drag?.mode === 'move' ? drag.ids.map(get) : [];
  const firstTimes = new Map(
    adding.length
      ? drivers.map((d) => [
          d.id,
          fit(
            adding.map((o) => o.id),
            d,
          ),
        ])
      : [],
  );
  const shown =
    target?.kind === 'driver' ? target.driver.id : (looked ?? looking?.driver ?? picked);
  const openOrder = orders.find((o) => o.id === opened);
  const waiting = orders
    .filter((o) => o.start === null)
    .sort((a, b) => Number(a.stage === 'held') - Number(b.stage === 'held') || a.to - b.to);
  const warningsFor = (o: Order) => {
    const driver = driverOf(o.driver);
    return driver && o.start !== null && canMove(o)
      ? judge(orders, [{ id: o.id, start: o.start }], driver, now).warnings.map(text.issue)
      : [];
  };

  return (
    <div className={css.app} ref={root} data-dragging={drag?.mode}>
      <aside
        className={css.tray}
        ref={tray}
        aria-label={t.waitingList}
        data-over={
          (target?.kind === 'waiting' && drag?.ids.some((id) => get(id)?.driver)) || undefined
        }
      >
        <h2>{t.waiting}</h2>
        {waiting.length === 0 && <p>{t.noneWaiting}</p>}
        <div className={css.pile}>
          {waiting.map((o) => (
            <m.div key={o.id} className={css.waiting} {...slip(o)}>
              <Slip
                order={o}
                detail={t.kg(o.customer, o.kg)}
                due={o.stage === 'held' ? undefined : t.by(o.to)}
              />
            </m.div>
          ))}
        </div>
        <fieldset className={css.stages}>
          <legend>{t.showOnly}</legend>
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              data-stage={s}
              aria-pressed={stage === s}
              onClick={() => setStage(stage === s ? null : s)}
            >
              <Mark stage={s} />
              {text.stage[s]}
              <span>{orders.filter((o) => o.stage === s).length}</span>
            </button>
          ))}
        </fieldset>
      </aside>

      <main className={css.work}>
        <section className={css.pane} aria-label={t.plan}>
          <header className={css.toolbar}>
            <Sun className={css.sun} />
            <Skyline className={css.city} />
            <div>
              <h1>{t.title}</h1>
              <label>
                <input
                  type="date"
                  aria-label={t.day}
                  value={data.day}
                  onChange={(e) => e.target.value && onDay(e.target.value)}
                />
                {data.demo && t.demo(now)}
              </label>
            </div>
            <p role="status" className={css.note} data-problem={note?.problem || undefined}>
              {note?.text}
            </p>
            <button type="button" onClick={undo} disabled={past.length === 0}>
              {t.undo}{' '}
            </button>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                openMenu(selected, box.left, box.bottom + 4);
              }}
            >
              {t.moveOrders(selected.length)}
            </button>
            <div className={css.zoom}>
              <button
                type="button"
                aria-label={t.moreHours}
                onClick={() => zoom(px / 1.3)}
                disabled={px <= ZOOM.min}
              >
                <svg
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                  className={css.mark}
                >
                  <path d="M3.5 8h9" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={t.fewerHours}
                onClick={() => zoom(px * 1.3)}
                disabled={px >= ZOOM.max}
              >
                <svg
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                  className={css.mark}
                >
                  <path d="M3.5 8h9M8 3.5v9" />
                </svg>
              </button>
            </div>
            <input
              type="search"
              aria-label={t.find}
              placeholder={t.findHint}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </header>

          <div className={css.scroller} ref={scroller} data-pane>
            <div
              className={css.grid}
              style={{ width: NAMES + left(DAY.to), '--names': `${NAMES}px` } as CSSProperties}
            >
              <div className={css.ruler} style={{ height: RULER, paddingInlineStart: NAMES }}>
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    tabIndex={-1}
                    style={{ width: 60 * px }}
                    onClick={(e) => look(minuteAt(e.clientX))}
                  >
                    {clock(h)}
                  </button>
                ))}
                <m.b
                  className={css.plate}
                  role="slider"
                  tabIndex={0}
                  aria-label={t.timeShown}
                  aria-valuemin={DAY.from}
                  aria-valuemax={DAY.to}
                  aria-valuenow={time}
                  aria-valuetext={clock(time)}
                  title={t.timeHelp}
                  style={{ insetInlineStart: NAMES + left(time) }}
                  onPanStart={(_, { point, offset }) => {
                    grip.current = time - minuteAt(point.x - offset.x);
                  }}
                  onPan={(_, info) => look(minuteAt(info.point.x) + grip.current)}
                  onDoubleClick={() => look(present)}
                  onKeyDown={onTimeKey}
                >
                  <Van width={84} text={clock(time)} />
                </m.b>
              </div>

              {drivers.map((d) => {
                const stops = legs(orders, d);
                const load = dayOf(orders, d.id);
                const free = d.capacity - load.reduce((sum, o) => sum + o.kg, 0);
                const first = firstTimes.get(d.id);
                const here = target?.kind === 'driver' && target.driver.id === d.id ? target : null;
                return (
                  <section
                    key={d.id}
                    className={css.row}
                    style={{ height: ROW }}
                    aria-label={d.name}
                  >
                    <button
                      type="button"
                      className={css.driver}
                      style={{ width: NAMES }}
                      aria-pressed={picked === d.id}
                      data-no={(first && !Array.isArray(first)) || undefined}
                      onClick={() => setPicked(picked === d.id ? null : d.id)}
                      onDoubleClick={() => showShift(d)}
                      onMouseEnter={() => setLooked(d.id)}
                      onMouseLeave={() => setLooked(null)}
                    >
                      <b>{d.name}</b>
                      <span>
                        {d.off ? t.off : d.vehicle ? t.free(d.vehicle, free) : t.noVehicle}
                      </span>
                      {first && (
                        <span className={css.first}>
                          {Array.isArray(first) ? t.freeAt(first[0]?.start ?? 0) : t.noFit}
                        </span>
                      )}
                      {d.vehicle && (
                        <Truck
                          driver={d}
                          load={load}
                          lit={looking?.id}
                          extra={
                            here
                              ? adding
                                  .filter((o) => o.driver !== d.id)
                                  .reduce((sum, o) => sum + o.kg, 0)
                              : 0
                          }
                        />
                      )}
                    </button>
                    <div className={css.lane} style={{ backgroundSize: `${60 * px}px 100%` }}>
                      <i className={css.off} style={{ insetInlineStart: 0, width: left(d.from) }} />
                      <i
                        className={css.off}
                        style={{ insetInlineStart: left(d.to), insetInlineEnd: 0 }}
                      />
                      {stops.map(({ order: o, drive, free: ready }) => (
                        <i
                          key={o.id}
                          className={css.drive}
                          data-short={(canMove(o) && o.start - ready < drive) || undefined}
                          style={{
                            insetInlineStart: left(o.start - Math.min(drive, o.start - ready)),
                            width: Math.min(drive, o.start - ready) * px,
                          }}
                        />
                      ))}
                      {stops.map(({ order: o }) => (
                        <m.div
                          key={o.id}
                          className={css.stop}
                          style={{ insetInlineStart: left(o.start), width: o.minutes * px - 2 }}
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
                            insetInlineStart: left(s.start),
                            width: (here.minutes ?? get(s.id).minutes) * px - 2,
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
                    insetInlineStart: NAMES + left(looking.from),
                    width: (looking.to - looking.from) * px,
                    top: RULER,
                  }}
                />
              )}
              {ahead !== null && (
                <i
                  className={css.now}
                  data-real
                  style={{ insetInlineStart: NAMES + left(now), top: RULER }}
                />
              )}
              <i className={css.now} style={{ insetInlineStart: NAMES + left(time), top: RULER }} />
            </div>
          </div>

          {hovered !== null && !menu && looking && (
            <Hint
              drivers={drivers}
              order={looking}
              el={onMap.current ?? element(looking.id)}
              warnings={warningsFor(looking)}
              orders={orders}
            />
          )}
        </section>

        <section className={css.map} style={{ height: mapHeight }} aria-label={text.map.title}>
          <m.div
            className={css.splitter}
            role="separator"
            tabIndex={0}
            aria-orientation="horizontal"
            aria-label={text.map.height}
            aria-valuenow={mapHeight}
            aria-valuemin={44}
            aria-valuemax={560}
            onPan={(_, info) =>
              setMapHeight(within(innerHeight - info.point.y, 44, Math.min(560, innerHeight - 260)))
            }
            onDoubleClick={() => setMapHeight(mapHeight > 44 ? 44 : 300)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') setMapHeight(within(mapHeight + 40, 44, 560));
              if (e.key === 'ArrowDown') setMapHeight(within(mapHeight - 40, 44, 560));
            }}
          />
          <header>
            <h2>{text.map.at(time)}</h2>
            <button type="button" onClick={play}>
              {playing ? text.map.pause : text.map.play}
            </button>
            {ahead !== null && (
              <button type="button" onClick={() => look(present)}>
                {text.map.now}
              </button>
            )}
          </header>
          <RouteMap
            time={time}
            orders={orders}
            drivers={drivers}
            shown={shown}
            lit={looking?.id}
            target={
              target?.kind === 'driver'
                ? { driver: target.driver.id, refused: target.verdict.problem !== null }
                : null
            }
            marker={marker}
            onPick={(id) => setPicked(picked === id ? null : id)}
            onLook={setLooked}
          />
        </section>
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
              target?.kind === 'driver' && target.slots.length > 0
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
            const slots = chosen.every(canMove) ? fit(menu.ids, d) : null;
            return Array.isArray(slots)
              ? {
                  id: d.id,
                  name: d.name,
                  note: `${d.vehicle}, ${clock(slots[0]?.start ?? 0)}`,
                  possible: true,
                }
              : {
                  id: d.id,
                  name: d.name,
                  note: slots ? text.issue(slots) : t.cannotMove,
                  possible: false,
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
  const { issue } = useText();
  const what = verdict.problem ?? verdict.warnings[0];
  return what ? (
    <span className={css.reason} data-refused={verdict.problem !== null || undefined}>
      {issue(what)}{' '}
    </span>
  ) : null;
}

/** What the slip has no room for: the drive before it, the expected time, and any conflict. */
function Hint({
  order: o,
  el,
  warnings,
  orders,
  drivers,
}: {
  drivers: Driver[];
  order: Order;
  el?: Element | null;
  warnings: string[];
  orders: Order[];
}) {
  const text = useText();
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
        {text.stage[o.stage]}, {o.goods}
      </span>
      <span>{text.board.expected(o.from, o.to)}</span>
      {leg && <span>{text.board.drive(leg.drive, leg.from)}</span>}
      {o.hold && <span className={css.warning}>{text.hold(o.hold)}</span>}
      {warnings.map((w) => (
        <span key={w} className={css.warning}>
          {w}
        </span>
      ))}
    </div>
  );
}
