import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import * as m from 'motion/react-m';
import { type CSSProperties, type KeyboardEvent, startTransition, useRef, useState } from 'react';
import { Button, GridList, GridListItem, useDragAndDrop } from 'react-aria-components';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import type { BoardDay, Team } from '../../shared/orders.ts';
import { api, problemOf } from '../api.ts';
import { DAY, type Driver, dayOf, needs, type Order, whereAt } from '../board/plan.ts';
import { doing } from '../board/RouteMap.tsx';
import { Mark } from '../board/Slip.tsx';
import { boardQuery, usePlan } from '../board/use-plan.ts';
import { useText } from '../lang.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import { DaySky } from './DaySky.tsx';
import css from './today.module.css';

const LENGTH = DAY.to - DAY.from;
const within = (n: number) => Math.min(DAY.to, Math.max(DAY.from, n));
const left = (minute: number) => `${((within(minute) - DAY.from) / LENGTH) * 100}%`;
const wide = (minutes: number) => `${(minutes / LENGTH) * 100}%`;
/** How wide a stop's name can be before it runs into the next one, in parts of the stop itself. */
const room = (o: Order & { start: number }, next?: { start: number }) =>
  next && `calc(${((next.start - o.start) / o.minutes) * 100}% - 4px)`;
const HOURS = Array.from({ length: LENGTH / 120 }, (_, i) => DAY.from + i * 120);

export function Today() {
  const text = useText();
  const { data, error } = useQuery(boardQuery(today()));
  if (data) return <Now data={data} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

/** What needs a person now, worst first, beside what every driver is doing. */
function Now({ data }: { data: BoardDay }) {
  const text = useText();
  const t = text.today;
  const navigate = useNavigate();
  const { orders, drivers, now, past, note, undo, refuse, fit, move } = usePlan(data);
  const [open, setOpen] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [ahead, setAhead] = useState<number | null>(null);
  const lane = useRef<HTMLDivElement>(null);
  const time = ahead ?? within(now);
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
  }).data;

  const list = needs(orders, data.overdue, drivers, now);
  const known = new Map([...data.overdue, ...orders].map((o) => [o.id, o]));
  const lit = hovered ?? open;
  const homeless = orders.find((o) => o.id === lit && o.start === null && o.stage !== 'held');

  function assign(id: number, driver: Driver) {
    if (!orders.some((o) => o.id === id)) return refuse({ is: 'other_day', id });
    const slots = fit([id], driver);
    if (Array.isArray(slots)) move(slots, driver);
    else refuse(slots);
  }

  const whole = (id: number) =>
    navigate({ to: '/orders/$id', params: { id: String(id) }, viewTransition: true });

  const { dragAndDropHooks: dragging } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ order: String(id) })),
    renderDragPreview: ([item]) => (
      <div className={orderCss.held} data-stage={known.get(Number(item?.order))?.stage}>
        {item?.order}
      </div>
    ),
  });
  const { dragAndDropHooks: dropping } = useDragAndDrop({
    acceptedDragTypes: ['order'],
    getDropOperation: (target) => (target.type === 'item' ? 'move' : 'cancel'),
    async onItemDrop(e) {
      const driver = drivers.find((d) => d.id === e.target.key);
      for (const item of e.items)
        if (item.kind === 'text' && driver) assign(Number(await item.getText('order')), driver);
    },
  });

  function look(to: number) {
    const at = within(Math.round(to / 5) * 5);
    setAhead(at === within(now) ? null : at);
  }
  function lookAt(x: number) {
    const box = lane.current?.getBoundingClientRect();
    if (box) look(DAY.from + ((x - box.left) / box.width) * LENGTH);
  }
  function onTimeKey(e: KeyboardEvent) {
    const by = { ArrowLeft: -15, ArrowRight: 15, PageUp: 60, PageDown: -60 }[e.key];
    if (by) look(time + by);
    else if (e.key === 'Home') setAhead(null);
    else return;
    e.preventDefault();
  }

  const count = (stage: Order['stage']) => orders.filter((o) => o.stage === stage).length;
  return (
    <main className={`${orderCss.page} ${css.page}`} data-open={open !== null || undefined}>
      <section className={css.needs}>
        <h1>{t.needs(list.length)}</h1>
        <p>{list.length ? t.help : t.calm}</p>
        <GridList
          aria-label={t.list}
          items={list}
          dependencies={[text, open, lit, data]}
          dragAndDropHooks={dragging}
          onAction={(id) => startTransition(() => setOpen(Number(id)))}
        >
          {(n) => {
            const o = known.get(n.id) as Order;
            const handler = data.planners.find((p) => p.id === o.handler);
            return (
              <GridListItem
                id={n.id}
                textValue={`${n.id}, ${o.customer}`}
                className={css.need ?? ''}
                data-stage={o.stage}
                data-lit={lit === n.id || undefined}
                onHoverStart={() => setHovered(n.id)}
                onHoverEnd={() => setHovered(null)}
              >
                <Button slot="drag" aria-label={text.orders.drag(n.id)}>
                  <Mark stage={o.stage} />
                </Button>
                {/* The list has keys for opening; a double click is the mouse's shortcut. */}
                {/* biome-ignore lint/a11y/noStaticElementInteractions: see above */}
                <div onDoubleClick={() => whole(n.id)}>
                  <b>{text.place(o.town)}</b>
                  <bdi>
                    {o.customer}, {n.id}
                  </bdi>
                  <span>
                    {t.why(n)}
                    {handler && `\n${text.problems.has(handler.name)}`}
                  </span>
                </div>
              </GridListItem>
            );
          }}
        </GridList>
      </section>

      <section className={css.day}>
        <DaySky minute={time} left={left(time)} onLook={lookAt} onNow={() => setAhead(null)}>
          <div>
            <h2>{t.done(count('delivered'), orders.length, count('moving'))}</h2>
            {data.demo && <p>{text.board.demo(now)}</p>}
          </div>
          <p role="status" data-problem={note?.problem || undefined}>
            {note?.text}
          </p>
          {past.length > 0 && (
            <button type="button" onClick={undo}>
              {text.board.undo}
            </button>
          )}
          {ahead !== null && (
            <button type="button" onClick={() => setAhead(null)}>
              {text.map.now}
            </button>
          )}
        </DaySky>
        <div className={css.lanes}>
          <div className={css.ruler}>
            <div ref={lane}>
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  tabIndex={-1}
                  style={{ left: left(h) }}
                  onClick={() => look(h)}
                >
                  {clock(h)}
                </button>
              ))}
              <i className={css.line} style={{ left: left(time) }} />
              <m.b
                role="slider"
                tabIndex={0}
                aria-label={t.time}
                aria-valuemin={DAY.from}
                aria-valuemax={DAY.to}
                aria-valuenow={time}
                aria-valuetext={clock(time)}
                title={t.timeHelp}
                style={{ left: left(time) }}
                onPan={(_, info) => lookAt(info.point.x)}
                onDoubleClick={() => setAhead(null)}
                onKeyDown={onTimeKey}
              >
                {clock(time)}
              </m.b>
            </div>
          </div>
          <GridList
            aria-label={t.drivers}
            items={drivers}
            dependencies={[text, orders, lit, time, open]}
            dragAndDropHooks={dropping}
          >
            {(d) => {
              const free = homeless && fit([homeless.id], d);
              const first = Array.isArray(free) ? free[0] : undefined;
              return (
                <GridListItem id={d.id} textValue={d.name} className={css.driver ?? ''}>
                  <div>
                    <b>{d.name}</b>
                    <span>
                      {d.off
                        ? text.board.off
                        : d.vehicle
                          ? doing(text.map, whereAt(orders, d, time), d, time)
                          : text.board.noVehicle}
                    </span>
                  </div>
                  <div className={css.lane}>
                    <i style={{ left: left(d.from), right: `calc(100% - ${left(d.to)})` }} />
                    {dayOf(orders, d.id).map((o, i, day) => (
                      <button
                        key={o.id}
                        type="button"
                        data-stage={o.stage}
                        data-lit={lit === o.id || undefined}
                        aria-label={text.board.order(
                          o.id,
                          o.customer,
                          o.town,
                          text.stage[o.stage],
                          o.start,
                        )}
                        style={{ left: left(o.start), width: wide(o.minutes) }}
                        onClick={() => setOpen(o.id)}
                        onDoubleClick={() => whole(o.id)}
                        onMouseEnter={() => setHovered(o.id)}
                        onMouseLeave={() => setHovered(null)}
                      >
                        <small style={{ '--room': room(o, day[i + 1]) } as CSSProperties}>
                          {text.place(o.town)}
                        </small>
                      </button>
                    ))}
                    {homeless && first && (
                      <button
                        type="button"
                        data-first
                        aria-label={t.give(d.name, first.start)}
                        style={{ left: left(first.start), width: wide(homeless.minutes) }}
                        onClick={() => assign(homeless.id, d)}
                      >
                        <small>{clock(first.start)}</small>
                      </button>
                    )}
                  </div>
                </GridListItem>
              );
            }}
          </GridList>
        </div>
      </section>
      {open !== null && (
        <OrderPage key={open} id={String(open)} team={team} onOpen={() => setOpen(null)} />
      )}
    </main>
  );
}
