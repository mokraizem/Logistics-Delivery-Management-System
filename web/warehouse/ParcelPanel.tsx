import { useMutation, useQuery } from '@tanstack/react-query';
import * as m from 'motion/react-m';
import { type FormEvent, useState } from 'react';
import { clock } from '../../shared/clock.ts';
import {
  INSIDE,
  type Parcel,
  type ParcelEvent,
  type Shipment,
  type Spot,
  type Warehouse,
} from '../../shared/warehouse.ts';
import { api, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import type { Note } from '../lists/Lists.tsx';
import { minutesOf } from '../orders/minutes.ts';
import css from './warehouse.module.css';

type Props = {
  parcel: Parcel;
  order?: Shipment;
  where: string;
  /** Other warehouses it can go to. */
  targets: Warehouse[];
  /** Shelves with nothing on them. */
  shelves: string[];
  onMove: (to: Spot) => void;
  onOrder: (id: number) => void;
  onNote: (note: Note) => void;
  onClose: () => void;
};

/** One package: its count, its order, where it can go, and what happened to it. */
export function ParcelPanel({ parcel: p, order, where, targets, shelves, ...on }: Props) {
  const text = useText();
  const t = text.warehouse;
  const [problem, setProblem] = useState<string | null>(null);
  const events = useQuery({
    queryKey: ['orders', 'stock', p.id, p.step, p.shelf, p.warehouse, p.count],
    queryFn: () => api<ParcelEvent[]>(`parcels/${p.id}/events`),
  }).data;
  const save = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body: object }) =>
      api(path, method, body),
    onMutate: () => setProblem(null),
    onError: (e) => setProblem(text.problem[problemOf(e)]),
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders', 'stock'] }),
  });

  function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = {
      name: String(form.get('name')),
      was: p.count,
      count: Number(form.get('count')),
      day: form.has('day') ? String(form.get('day')) : p.day,
      at: form.has('at') ? minutesOf(form.get('at')) : p.at,
    };
    save.mutate(
      { path: `parcels/${p.id}`, method: 'PATCH', body },
      { onSuccess: () => on.onNote({ text: t.saved(body.name) }) },
    );
  }
  function pick(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = { order: Number(form.get('order')), count: Number(form.get('take')) };
    save.mutate(
      { path: `parcels/${p.id}/pick`, method: 'POST', body },
      { onSuccess: () => on.onNote({ text: t.picked(body.count, body.order) }) },
    );
  }
  const inside = INSIDE.includes(p.step);

  return (
    <m.aside
      className={css.panel}
      aria-label={t.number(p.id)}
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onKeyDown={(e) => e.key === 'Escape' && on.onClose()}
    >
      <header>
        <div>
          <h2 dir="auto">{p.name}</h2>
          <p>
            {t.number(p.id)}
            {t.and}
            {where}
          </p>
        </div>
        <button type="button" onClick={on.onClose}>
          {text.panel.close}
        </button>
      </header>
      {order && (
        <button type="button" className={css.ticket} onClick={() => on.onOrder(order.id)}>
          <b>{t.order(order.id)}</b>
          <bdi>{order.customer}</bdi>
          <span>
            {text.stage[order.stage]}
            {order.start !== null && t.and + t.leaves(order.start, order.driver ?? '')}
          </span>
        </button>
      )}
      {/* The fields follow what a colleague saves meanwhile. */}
      <form key={`${p.name} ${p.count} ${p.day} ${p.at}`} onSubmit={change}>
        <label>
          {t.what}
          <input name="name" required minLength={2} maxLength={200} defaultValue={p.name} />
        </label>
        <label>
          {t.count}
          <input name="count" type="number" required min={0} max={99_999} defaultValue={p.count} />
        </label>
        {p.step === 'coming' && (
          <>
            <label>
              {t.day}
              <input name="day" type="date" required defaultValue={p.day} />
            </label>
            <label>
              {t.at}
              <input name="at" type="time" required defaultValue={clock(p.at)} />
            </label>
          </>
        )}
        <button type="submit" data-main disabled={save.isPending}>
          {text.lists.save}
        </button>
      </form>
      {p.step !== 'sent' && (
        <form>
          <label data-wide>
            {t.moveTo}
            <select
              value=""
              onChange={(e) => {
                const [step, shelf = null] = e.target.value.split(' ');
                if (targets.some((w) => w.id === step))
                  on.onMove({ warehouse: step as string, step: 'coming', shelf: null });
                else on.onMove({ warehouse: p.warehouse, step: step as Spot['step'], shelf });
              }}
            >
              <option value="" disabled>
                {t.choose}
              </option>
              {(['arrived', 'ready'] as const)
                .filter((s) => s !== p.step)
                .map((s) => (
                  <option key={s} value={s}>
                    {t.place[s]}
                  </option>
                ))}
              {targets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
              {shelves.map((s) => (
                <option key={s} value={`shelf ${s}`}>
                  {t.shelf(s)}
                </option>
              ))}
            </select>
          </label>
        </form>
      )}
      {inside && !p.order && (
        <form onSubmit={pick}>
          <h3>{t.pick}</h3>
          <label>
            {t.orderNumber}
            <input name="order" type="number" required min={1} />
          </label>
          <label>
            {t.count}
            <input name="take" type="number" required min={1} max={p.count} />
          </label>
          <button type="submit" disabled={save.isPending}>
            {t.take}
          </button>
        </form>
      )}
      <p role="alert">{problem}</p>
      <h3>{t.history}</h3>
      <ol>
        {events?.toReversed().map((e) => (
          <li key={e.at + e.what}>
            <bdi>{t.did(e.what, e.note)}</bdi>
            <span>
              {new Intl.DateTimeFormat(text.locale, {
                ...{ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
                timeZone: 'Asia/Dubai',
              }).format(new Date(e.at))}
              {t.and}
              <bdi>{e.who}</bdi>
            </span>
          </li>
        ))}
      </ol>
    </m.aside>
  );
}
