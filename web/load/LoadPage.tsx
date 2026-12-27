import { useMutation, useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'motion/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import { isTruck } from '../../shared/fleet.ts';
import { holdOf, type Load, type Spot } from '../../shared/load.ts';
import type { Team } from '../../shared/orders.ts';
import { api, problemOf, queries, useMe } from '../api.ts';
import { night } from '../appearance.ts';
import { useText } from '../lang.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import { Skyline, Sun, Van } from '../scene/Scene.tsx';
import type { Dock, Shown } from './dock.ts';
import css from './load.module.css';
import {
  along,
  arrange,
  carried,
  colorOf,
  drop,
  inTheWay,
  nearest,
  type Piece,
  type Placed,
  pack,
  settle,
  spotsOf,
} from './pack.ts';

const volume = (p: Piece) => (p.length * p.width * p.height) / 1_000_000;
const key = (day: string) => ['orders', 'loads', day];

export function LoadPage() {
  const text = useText();
  const t = text.load;
  const { role } = useMe();
  const [day, setDay] = useState(today);
  const [chosen, setChosen] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const { data: loads, error } = useQuery({
    queryKey: key(day),
    queryFn: () => api<Load[]>(`loads?day=${day}`),
    refetchInterval: 30_000,
  });
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
    enabled: role !== 'warehouse_manager',
  }).data;
  const all = useMemo(
    () => new Map(loads?.map((l) => [l.driver, { ...arrange(l, holdOf(l)), hold: holdOf(l) }])),
    [loads],
  );
  // The vehicle with the most to load is the first one to look at.
  const load =
    loads?.find((l) => l.driver === chosen) ??
    loads?.reduce((a, b) => (b.stops.length > a.stops.length ? b : a), loads[0] as Load);
  const at = load && all.get(load.driver);

  return (
    <main className={`${orderCss.page} ${css.page}`}>
      <div className={css.main}>
        <header className={css.top}>
          <Skyline className={css.city} />
          <Sun className={css.sun} />
          <h1>{t.title}</h1>
          <input
            type="date"
            aria-label={text.board.day}
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
          <p>{t.help}</p>
        </header>
        <nav className={css.vehicles} aria-label={t.vehicles}>
          {loads?.map((l) => {
            const it = all.get(l.driver);
            const room = it ? (it.hold.length * it.hold.width * it.hold.height) / 1_000_000 : 1;
            const used = (it?.placed ?? []).reduce((sum, p) => sum + volume(p), 0) / room;
            return (
              <button
                key={l.driver}
                type="button"
                aria-pressed={l === load}
                onClick={() => setChosen(l.driver)}
              >
                <Van width={isTruck(l.capacity) ? 74 : 52} big={isTruck(l.capacity)} />
                <b dir="auto">{l.vehicle}</b>
                <bdi>{l.name}</bdi>
                <span>{l.stops.length ? t.full(Math.round(used * 100)) : t.stops(0)}</span>
                <i style={{ width: `${used * 100}%` }} aria-hidden="true" />
              </button>
            );
          })}
        </nav>
        {load && at ? (
          <Bay key={`${day} ${load.driver}`} day={day} load={load} {...at} onOpen={setOpen} />
        ) : (
          <p className={css.empty} role={error ? 'alert' : undefined}>
            {error ? text.problem[problemOf(error)] : loads && t.none}
          </p>
        )}
      </div>
      {open !== null && (
        <OrderPage key={open} id={String(open)} team={team} onOpen={() => setOpen(null)} />
      )}
    </main>
  );
}

/** One vehicle at the dock, and the list of what goes into it. */
function Bay({
  day,
  load,
  hold,
  placed,
  left,
  onOpen,
}: {
  day: string;
  load: Load;
  hold: ReturnType<typeof holdOf>;
  placed: Placed[];
  left: Piece[];
  onOpen: (id: number) => void;
}) {
  const text = useText();
  const t = text.load;
  const [past, setPast] = useState<(Spot[] | null)[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Piece | null>(null);
  const [row, setRow] = useState<number | null>(null);
  /** How many pieces are in while someone looks at the order of loading. Null: all of them. */
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState<{ text: string; problem?: boolean } | null>(null);

  const save = useMutation({
    mutationFn: (spots: Spot[] | null) =>
      api(`loads/${encodeURIComponent(load.driver)}`, 'PUT', { day, spots }),
    // Shown at once; the list from the server follows.
    onMutate: async (spots) => {
      await queries.cancelQueries({ queryKey: key(day) });
      queries.setQueryData<Load[]>(key(day), (all) =>
        all?.map((l) => (l.driver === load.driver ? { ...l, spots } : l)),
      );
    },
    onError: (e) => setNote({ text: text.problem[problemOf(e)], problem: true }),
    onSettled: () => queries.invalidateQueries({ queryKey: key(day) }),
  });
  function change(spots: Spot[] | null, says: string) {
    setPast((p) => [...p.slice(-19), load.spots]);
    setNote({ text: says });
    setStep(null);
    setPlaying(false);
    save.mutate(spots);
  }

  const order = useMemo(() => carried(placed), [placed]);
  const inNow = useMemo(
    () => (step === null ? placed : order.slice(0, step)),
    [order, placed, step],
  );
  const nameOf = (p: Piece) => t.piece(p.n + 1, p.order);
  const find = (id: string | null) =>
    placed.find((p) => p.key === id) ?? left.find((p) => p.key === id);

  const move = (to: Placed) =>
    change(
      spotsOf(settle([...placed.filter((p) => p.key !== to.key), to], hold)),
      t.moved(nameOf(to)),
    );
  function takeOut(id: string) {
    const piece = placed.find((p) => p.key === id);
    if (!piece) return;
    const rest = placed.filter((p) => p !== piece);
    change(spotsOf(settle(rest, hold)), t.out(nameOf(piece)));
  }
  function putIn(pieces: Piece[]) {
    const all = pack([...placed, ...pieces], hold, spotsOf(placed)).placed;
    if (all.length === placed.length) return setNote({ text: t.noRoom, problem: true });
    change(spotsOf(all), pieces.length === 1 && pieces[0] ? t.moved(nameOf(pieces[0])) : t.packed);
  }
  function turn(id: string) {
    const piece = placed.find((p) => p.key === id);
    if (!piece) return;
    const others = placed.filter((p) => p !== piece);
    // Around its middle, as a person would do it.
    const shift = (along(piece) - along({ ...piece, turned: !piece.turned })) / 2;
    const to = nearest(
      { ...piece, turned: !piece.turned, x: piece.x + shift, z: piece.z - shift },
      others,
      hold,
    );
    if (to) move(to);
    else setNote({ text: t.noRoom, problem: true });
  }
  /** To the next place in a direction where the piece can stand. */
  function push(id: string, dx: number, dz: number) {
    const piece = placed.find((p) => p.key === id);
    if (!piece) return;
    const others = placed.filter((p) => p !== piece);
    for (let far = 10; far < 700; far += 10) {
      const to = drop({ ...piece, x: piece.x + dx * far, z: piece.z + dz * far }, others, hold);
      if (to && (to.x !== piece.x || to.z !== piece.z)) return move(to);
    }
  }
  function onKeyDown(e: KeyboardEvent) {
    if (!picked || (e.target as HTMLElement).matches('input')) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (way) push(picked, way[0] as number, way[1] as number);
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) turn(picked);
    else if (e.key === 'Delete' || e.key === 'Backspace') takeOut(picked);
    else if (e.key === 'Escape') setPicked(null);
    else return;
    e.preventDefault();
  }

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setStep((s) => Math.min(order.length, (s ?? 0) + 1)), 700);
    return () => clearInterval(timer);
  }, [playing, order.length]);
  useEffect(() => {
    if (step === order.length) setPlaying(false);
  }, [step, order.length]);

  const weight = placed.reduce((sum, p) => sum + p.kg, 0);
  const room = placed.reduce((sum, p) => sum + volume(p), 0);
  const space = (hold.length * hold.width * hold.height) / 1_000_000;
  const chosen = find(picked);
  const isIn = placed.some((p) => p.key === picked);
  const lit = row ?? hovered?.stop ?? null;

  const queue = useMemo(() => [...left, ...order], [left, order]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keys for the piece that a button inside has chosen
    <div className={css.bay} onKeyDown={onKeyDown}>
      <section className={css.dock} aria-label={t.dock}>
        <View
          shown={{ hold, truck: isTruck(load.capacity), queue, placed: inNow, picked, lit }}
          title={hovered ? nameOf(hovered) : ''}
          onPick={setPicked}
          onMove={move}
          onOut={takeOut}
          onTurn={turn}
          onHover={setHovered}
        />
        <div className={css.tools}>
          <p role="status" data-problem={note?.problem || undefined}>
            {note?.text ?? (chosen ? nameOf(chosen) : '')}
          </p>
          {chosen && isIn && (
            <>
              <button type="button" onClick={() => turn(chosen.key)}>
                {t.turn}
              </button>
              <button type="button" onClick={() => takeOut(chosen.key)}>
                {t.takeOut}
              </button>
            </>
          )}
          {chosen && !isIn && (
            <button type="button" onClick={() => putIn([chosen])}>
              {t.putIn}
            </button>
          )}
          <button
            type="button"
            disabled={past.length === 0}
            onClick={() => {
              save.mutate(past.at(-1) ?? null);
              setPast(past.slice(0, -1));
              setNote({ text: text.board.undone });
            }}
          >
            {text.board.undo}
          </button>
        </div>
        {order.length > 0 && (
          <div className={css.steps}>
            <button
              type="button"
              data-main
              onClick={() => {
                if (!playing && (step === null || step === order.length)) setStep(0);
                setPlaying(!playing);
              }}
            >
              {playing ? t.stop : t.show}
            </button>
            <input
              type="range"
              aria-label={t.step}
              min={0}
              max={order.length}
              value={step ?? order.length}
              onChange={(e) => {
                setPlaying(false);
                setStep(Number(e.target.value));
              }}
            />
            <span>{t.steps(step ?? order.length, order.length)}</span>
          </div>
        )}
      </section>
      <section className={css.list}>
        <h2>{t.order}</h2>
        <p>{load.stops.length ? t.orderHelp : t.empty}</p>
        {load.stops.length > 0 && (
          <div className={css.sum}>
            <p data-problem={weight > load.capacity || undefined}>
              {t.weight(Math.round(weight), load.capacity)}
              <meter max={load.capacity} value={weight} aria-label={text.orders.columns.kg} />
            </p>
            <p>
              {t.room(Math.round((room / space) * 100))}
              <meter max={space} value={room} aria-label={text.fleet.inside} />
            </p>
          </div>
        )}
        {left.length > 0 && (
          <p className={css.left}>
            {t.left(left.length)}
            <button type="button" onClick={() => putIn(left)}>
              {t.rest}
            </button>
          </p>
        )}
        <ol>
          {load.stops
            .map((o, i) => ({ o, stop: i + 1 }))
            .reverse()
            .map(({ o, stop }) => {
              const inside = placed.filter((p) => p.stop === stop);
              const pieces = [...inside, ...left.filter((p) => p.stop === stop)].sort(
                (a, b) => a.n - b.n,
              );
              const blocked = new Set(inside.flatMap((p) => inTheWay(p, placed).map((x) => x.key)));
              return (
                <li
                  key={o.id}
                  data-lit={lit === stop || undefined}
                  style={{ '--stop': colorOf(stop) } as CSSProperties}
                  onMouseEnter={() => setRow(stop)}
                  onMouseLeave={() => setRow(null)}
                >
                  <b>{stop}</b>
                  <div>
                    <button type="button" onClick={() => onOpen(o.id)}>
                      {text.place(o.town)}, {o.start !== null && clock(o.start)}
                    </button>
                    <bdi>{o.customer}</bdi>
                    <span>{text.board.kg(o.goods, o.kg)}</span>
                    {!o.size && <small>{t.guess}</small>}
                    {blocked.size > 0 && <em>{t.blocked(blocked.size)}</em>}
                    <div>
                      {pieces.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          aria-label={nameOf(p)}
                          aria-pressed={picked === p.key}
                          data-out={left.includes(p) || undefined}
                          onClick={() => {
                            setNote(null);
                            setPicked(p.key);
                          }}
                        >
                          {p.n + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span>{t.isIn(inside.length, pieces.length)}</span>
                </li>
              );
            })}
        </ol>
        {load.stops.length > 0 && (
          <footer>
            <button type="button" disabled={!load.spots} onClick={() => change(null, t.packed)}>
              {t.again}
            </button>
            <small>{t.keys}</small>
            {!load.hold && <small>{t.guessHold}</small>}
          </footer>
        )}
      </section>
    </div>
  );
}

type Hands = Parameters<typeof import('./dock.ts').startDock>[3];

/** Three.js arrives with this page only. Without WebGL the list and its buttons still do everything. */
function View({ shown, title, ...hands }: { shown: Shown; title: string } & Hands) {
  const t = useText().load;
  const canvas = useRef<HTMLCanvasElement>(null);
  const dock = useRef<Dock>(null);
  const still = useReducedMotion() ?? false;
  const latest = useRef({ shown, hands });
  latest.current = { shown, hands };

  useEffect(() => {
    let gone = false;
    import('./dock.ts')
      .then(async ({ startDock }) => {
        // The numbers on the pieces are painted once, so their font has to be there.
        await document.fonts.load('700 84px "Overpass Variable"');
        if (gone || !canvas.current) return;
        dock.current = startDock(canvas.current, still, night.get(), {
          onPick: (id) => latest.current.hands.onPick(id),
          onMove: (to) => latest.current.hands.onMove(to),
          onOut: (id) => latest.current.hands.onOut(id),
          onTurn: (id) => latest.current.hands.onTurn(id),
          onHover: (p) => latest.current.hands.onHover(p),
        });
        dock.current.show(latest.current.shown);
      })
      .catch(() => {
        if (canvas.current) canvas.current.hidden = true;
      });
    const stop = night.on('change', (t) => dock.current?.setTime(t));
    return () => {
      gone = true;
      stop();
      dock.current?.stop();
      dock.current = null;
    };
  }, [still]);
  const { hold, truck, queue, placed, picked, lit } = shown;
  useEffect(() => {
    dock.current?.show({ hold, truck, queue, placed, picked, lit });
  }, [hold, truck, queue, placed, picked, lit]);

  return (
    <>
      <canvas ref={canvas} title={title} />
      <button type="button" className={css.front} onClick={() => dock.current?.front()}>
        {t.front}
      </button>
    </>
  );
}
