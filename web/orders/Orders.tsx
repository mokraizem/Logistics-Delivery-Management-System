import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useCallback, useDeferredValue, useState, useSyncExternalStore } from 'react';
import { GridList, GridListItem, type SortDescriptor, useDragAndDrop } from 'react-aria-components';
import {
  canCreate,
  isPlanner,
  nextStages,
  type SavedOrder,
  STAGES,
  type Stage,
  type Team,
} from '../../shared/orders.ts';
import { api, problemOf, queries, useMe } from '../api.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import type { Note } from '../lists/Lists.tsx';
import { OrderPage } from './OrderPage.tsx';
import { OrderTable } from './OrderTable.tsx';
import css from './orders.module.css';

// The table shares out its width among the columns it is given, so CSS alone cannot hide them.
const phone = matchMedia('(max-width: 700px)');
const watchPhone = (tell: () => void) => {
  phone.addEventListener('change', tell);
  return () => phone.removeEventListener('change', tell);
};
const NOBODY = 'nobody';
const NONE: SavedOrder[] = [];

const stageOf = (driver: string) => (driver === NOBODY ? 'waiting' : 'assigned');

export function Orders() {
  const text = useText();
  const t = text.orders;
  const { role } = useMe();
  const { id: open } = useParams({ strict: false });
  const navigate = useNavigate();
  const show = useCallback(
    (id?: string) => navigate(id ? { to: '/orders/$id', params: { id } } : { to: '/orders' }),
    [navigate],
  );

  const [find, setFind] = useState('');
  const [stage, setStage] = useState<Stage | null>(null);
  const [sort, setSort] = useState<SortDescriptor>({ column: 'day', direction: 'ascending' });
  const [note, setNote] = useState<Note>(null);

  const words = useDeferredValue(find);
  const search = new URLSearchParams({
    find: words,
    sort: String(sort.column),
    down: String(sort.direction === 'descending'),
    ...(stage && { stage }),
  }).toString();
  const { data, error } = useQuery({
    queryKey: ['orders', 'list', search],
    queryFn: () => api<{ orders: SavedOrder[]; more: boolean }>(`orders?${search}`),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const orders = data?.orders ?? NONE;
  const team = useQuery({
    queryKey: ['orders', 'list', 'team'],
    queryFn: () => api<Team>('team'),
    enabled: isPlanner(role),
  }).data;

  const go = useMutation({
    mutationFn: ({ id, ...body }: { id: number; from: Stage; to: Stage; driverId?: string }) =>
      api(`orders/${id}/stage`, 'POST', body),
    onError: (e) => setNote({ text: text.problem[problemOf(e)], problem: true }),
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders'] }),
  });

  function give(id: number, to: string) {
    const o = orders.find((x) => x.id === id);
    const from = o?.driverId ?? NOBODY;
    if (!o || (from === to && o.stage === stageOf(to))) return;
    if (!nextStages(role, o.stage).includes(stageOf(to)))
      return setNote({ text: t.fixed(id, text.stage[o.stage]), problem: true });
    const put = (was: Stage, driverId: string, undo?: () => void) => {
      const name = team?.drivers.find((d) => d.id === driverId)?.name;
      go.mutate(
        { id, from: was, to: stageOf(driverId), driverId: name && driverId },
        {
          onSuccess: () => setNote({ text: name ? t.assigned(id, name) : t.unassigned(id), undo }),
        },
      );
    };
    // An order on hold needs a reason to go back there, so that one has no undo.
    put(o.stage, to, o.stage === 'held' ? undefined : () => put(stageOf(to), from));
  }

  const small = useSyncExternalStore(watchPhone, () => phone.matches);
  const drags = isPlanner(role) && !small; // a phone has no room for the drivers; the order page assigns
  return (
    <main className={css.page}>
      <div className={css.main}>
        <header>
          <h1>{t.title}</h1>
          <input
            type="search"
            aria-label={t.find}
            placeholder={t.findHint}
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
          <p role="status" data-problem={error || note?.problem || undefined}>
            {error ? text.problem[problemOf(error)] : (note?.text ?? (data?.more && t.more))}
          </p>
          {note?.undo && (
            <button type="button" onClick={note.undo}>
              {text.lists.undo}
            </button>
          )}
          {canCreate(role) && (
            <button type="button" data-main onClick={() => show('new')}>
              {role === 'customer' ? t.request : t.add}
            </button>
          )}
        </header>
        <fieldset className={css.stages}>
          <legend>{t.stages}</legend>
          <button type="button" aria-pressed={stage === null} onClick={() => setStage(null)}>
            {t.all}
          </button>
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
            </button>
          ))}
        </fieldset>
        <hr data-stage={stage ?? undefined} />
        <OrderTable
          orders={useDeferredValue(orders)}
          sort={useDeferredValue(sort)}
          onSort={setSort}
          open={useDeferredValue(open)}
          onOpen={show}
          empty={data && (words || stage ? t.none : t.empty)}
          small={small}
          drags={drags}
        />
      </div>
      {open ? (
        <OrderPage key={open} id={open} team={team} onOpen={show} />
      ) : (
        team && drags && <Drivers team={team} onGive={give} />
      )}
    </main>
  );
}

/** Everyone who can take an order. Dropping on the first line takes the driver off again. */
function Drivers({
  team,
  onGive,
}: {
  team: Team;
  onGive: (order: number, driver: string) => void;
}) {
  const t = useText().orders;
  const { dragAndDropHooks } = useDragAndDrop({
    acceptedDragTypes: ['order'],
    getDropOperation: (target) => (target.type === 'item' ? 'move' : 'cancel'),
    async onItemDrop(e) {
      for (const item of e.items)
        if (item.kind === 'text') onGive(Number(await item.getText('order')), String(e.target.key));
    },
  });
  return (
    <aside className={css.drivers}>
      <h2>{t.drivers}</h2>
      <GridList
        aria-label={t.drivers}
        items={[{ id: NOBODY, name: t.nobody }, ...team.drivers]}
        dependencies={[t]}
        dragAndDropHooks={dragAndDropHooks}
      >
        {(d) => (
          <GridListItem id={d.id} textValue={d.name} className={css.taker ?? ''}>
            <bdi>{d.name}</bdi>
            {'open' in d && <span>{t.carries(d.open)}</span>}
          </GridListItem>
        )}
      </GridList>
    </aside>
  );
}
