import { notifyManager, queryOptions, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { BoardDay } from '../../shared/orders.ts';
import { api, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import type { Note } from '../lists/Lists.tsx';
import { type Driver, firstFree, type Issue, judge, type Order, place, type Slot } from './plan.ts';

export const boardQuery = (day: string) =>
  queryOptions({
    queryKey: ['orders', 'board', day],
    queryFn: () => api<BoardDay>(`board?day=${day}`),
    refetchInterval: 15_000,
  });

const KEY = ['plan'];
const slotOf = ({ driver, start, minutes }: Order) => ({ driver, start, minutes });

/** One day's plan: a change shows at once, is then saved, and can be undone. */
export function usePlan(data: BoardDay) {
  const text = useText();
  const t = text.board;
  const { day, now, drivers } = data;
  // What is on screen while a change is on its way to the server.
  const [draft, setDraft] = useState<Order[] | null>(null);
  /** The changed orders as they were, step by step. */
  const [past, setPast] = useState<Order[][]>([]);
  const [note, setNote] = useState<Note>(null);
  const orders = draft ?? data.orders;

  const save = useMutation({
    mutationKey: KEY,
    scope: { id: 'plan' }, // one after the other, in the order they were made
    mutationFn: (changes: object[]) => api('board/plan', 'POST', { day, changes }),
    onError: (e) => {
      setPast([]);
      setNote({ text: text.problem[problemOf(e)], problem: true });
    },
    onSettled: async () => {
      if (queries.isMutating({ mutationKey: KEY }) > 1) return;
      await queries.invalidateQueries({ queryKey: ['orders'] });
      // The fresh orders reach the screen a moment after this; drop the draft only behind them,
      // or the old plan shows for one frame and an undo in that frame is lost.
      notifyManager.schedule(() => {
        if (!queries.isMutating({ mutationKey: KEY })) setDraft(null);
      });
    },
  });

  function put(next: Order[]) {
    const changed = orders.flatMap((o) => {
      const to = next.find((n) => n.id === o.id);
      return to && to !== o ? [{ o, to }] : [];
    });
    setDraft(next);
    save.mutate(
      changed.map(({ o, to }) => ({
        id: o.id,
        was: { ...slotOf(o), stage: o.stage },
        to: { ...slotOf(to), hold: to.hold },
      })),
    );
    return changed.map(({ o }) => o);
  }

  function commit(next: Order[], text: string) {
    const was = put(next);
    setPast([...past, was]);
    setNote({ text });
  }

  function undo() {
    const last = past.at(-1);
    if (!last) return;
    put(orders.map((o) => last.find((was) => was.id === o.id) ?? o));
    setPast(past.slice(0, -1));
    setNote({ text: t.undone });
  }

  const refuse = (problem: Issue) =>
    setNote({ text: t.notMoved(text.issue(problem)), problem: true });

  /** Plans each order into the driver's first free time, or says why it cannot. */
  function fit(ids: number[], driver: Driver): Slot[] | Issue {
    let plan = orders;
    const slots: Slot[] = [];
    for (const id of ids) {
      const start = firstFree(plan, id, driver, now);
      if (start === null) {
        const later = Math.max(Math.ceil(now / 15) * 15, driver.from);
        const { problem } = judge(plan, [{ id, start: later }], driver, now);
        return problem && problem.is !== 'overlap' ? problem : { is: 'full' };
      }
      slots.push({ id, start });
      plan = place(plan, [{ id, start }], driver.id);
    }
    return slots;
  }

  function move(slots: Slot[], driver: Driver, save = commit) {
    const { problem, warnings } = judge(orders, slots, driver, now);
    if (problem) return refuse(problem);
    const same = slots.every((s) =>
      orders.some((o) => o.id === s.id && o.driver === driver.id && o.start === s.start),
    );
    if (same) return;
    save(
      place(orders, slots, driver.id),
      t.assigned(
        slots.map((s) => s.id),
        driver.name,
        Math.min(...slots.map((s) => s.start)),
        warnings.map(text.issue),
      ),
    );
  }

  return {
    orders,
    drivers,
    now,
    past,
    note,
    setNote,
    commit,
    undo,
    refuse,
    fit,
    move,
    /** The orders as they were before the last change, for the slip that travels. */
    before: past.at(-1),
  };
}
