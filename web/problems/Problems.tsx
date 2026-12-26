import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { today } from '../../shared/api.ts';
import type { BoardDay, Team } from '../../shared/orders.ts';
import { api, problemOf, queries, useMe } from '../api.ts';
import { bestFix, type Need, needs, type Order } from '../board/plan.ts';
import { boardQuery, usePlan } from '../board/use-plan.ts';
import { useText } from '../lang.tsx';
import { type Item, Lists } from '../lists/Lists.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import { Signal } from './Signal.tsx';

const NEW = 'new';
const SOLVED = 'solved';

export function Problems() {
  const text = useText();
  const { data, error } = useQuery(boardQuery(today()));
  if (data) return <Junction data={data} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

/**
 * Every problem of today: new, with whoever takes care of it, or solved. A problem is what the plan
 * says is wrong, so nobody can call it solved while it is still there.
 */
function Junction({ data }: { data: BoardDay }) {
  const text = useText();
  const t = text.problems;
  const me = useMe().id;
  const { orders, drivers, now, past, note, setNote, undo, commit, move } = usePlan(data);
  const [open, setOpen] = useState<string | null>(null);
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
  }).data;

  const planners = [...data.planners].sort((a, b) => Number(b.id === me) - Number(a.id === me));
  const nameOf = (id?: string | null) => planners.find((p) => p.id === id)?.name;
  const known = new Map([...data.overdue, ...orders].map((o) => [String(o.id), o]));
  const found = needs(orders, data.overdue, drivers, now);
  const needOf = new Map(found.map((n) => [String(n.id), n]));

  const hand = useMutation({
    mutationFn: ({ id, ...body }: { id: number; from: string | null; to: string | null }) =>
      api(`orders/${id}/handler`, 'POST', body),
    onError: (e) => setNote({ text: text.problem[problemOf(e)], problem: true }),
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders'] }),
  });
  function give(o: Order, to: string | null) {
    const first = o.handler ?? null;
    if (first === to) return;
    const go = (from: string | null, to: string | null, undo?: () => void) => {
      setNote(null); // a second press on Undo has nothing to press
      const name = nameOf(to);
      const say = name ? t.handed(o.id, name) : t.back(o.id);
      hand.mutate({ id: o.id, from, to }, { onSuccess: () => setNote({ text: say, undo }) });
    };
    go(first, to, () => go(to, first));
  }

  function onMove(id: string, list: string) {
    const o = known.get(id);
    const need = needOf.get(id);
    if (!o) return;
    if (list === SOLVED) {
      if (need) setNote({ text: t.still(text.today.why(need)), problem: true });
    } else if (list === NEW && !need) setNote({ text: t.fine(o.id), problem: true });
    else give(o, list === NEW ? null : list);
  }

  /** What most likely solves it, in one click. */
  function fixOf(n: Need, o: Order) {
    if (n.why === 'held')
      return {
        text: text.menu.release,
        go: () =>
          commit(
            orders.map((x) =>
              x.id === o.id ? { ...x, stage: 'waiting', hold: null, driver: null, start: null } : x,
            ),
            text.board.released(o.id),
          ),
      };
    if (n.why === 'late' || n.why === 'overdue') return null;
    const best = bestFix(orders, o.id, drivers, now);
    if (!best || (n.why === 'tight' && !best.clean)) return null;
    return {
      text: t.assign(best.driver.name, best.start),
      go: () => move([{ id: o.id, start: best.start }], best.driver),
    };
  }

  const itemOf = (o: Order, list: string, detail: string, actions: Item['actions']): Item => ({
    id: String(o.id),
    list,
    name: `${text.place(o.town)}, ${o.id}`,
    detail,
    stage: o.stage,
    actions,
  });
  const items = [
    ...found.flatMap((n) => {
      const o = known.get(String(n.id));
      if (!o) return [];
      const handler = nameOf(o.handler) ? (o.handler as string) : NEW;
      const fix = fixOf(n, o);
      return itemOf(o, handler, text.today.why(n), [
        ...(fix ? [fix] : []),
        ...(handler === NEW ? [{ text: t.take, go: () => give(o, me) }] : []),
      ]);
    }),
    ...orders.flatMap((o) => {
      const name = nameOf(o.handler);
      return name && !needOf.has(String(o.id)) ? itemOf(o, SOLVED, t.by(name), []) : [];
    }),
  ];

  return (
    // A handover brings its own way back; after a change of plan, the plan does.
    <Lists
      title={t.title}
      help={t.help}
      empty={t.empty}
      ground="road"
      note={
        note && {
          ...note,
          undo: 'undo' in note ? note.undo : past.length && !note.problem ? undo : undefined,
        }
      }
      open={open}
      onOpen={setOpen}
      onMove={onMove}
      lists={[
        { id: NEW, name: t.new },
        ...planners.map((p) => ({ id: p.id, name: p.id === me ? t.you : p.name })),
        { id: SOLVED, name: t.solved },
      ]}
      items={items}
      place={(list, props) => (
        <Signal {...props} shows={list === NEW ? 'red' : list === SOLVED ? 'green' : 'amber'} />
      )}
    >
      {open && <OrderPage key={open} id={open} team={team} onOpen={() => setOpen(null)} />}
    </Lists>
  );
}
