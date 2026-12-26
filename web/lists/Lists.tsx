import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { type FormEvent, type ReactNode, startTransition, useState } from 'react';
import { Button, GridList, GridListItem, useDragAndDrop } from 'react-aria-components';
import type { Stage } from '../../shared/orders.ts';
import { useText } from '../lang.tsx';
import { Skyline } from '../scene/Scene.tsx';
import css from './lists.module.css';
import type { PlaceProps } from './Places.tsx';

export type Item = {
  id: string;
  list: string;
  name: string;
  detail: string;
  /** What needs attention, such as an ended subscription. */
  alert?: string;
  closed?: boolean;
  /** Gives it the color of an order. */
  stage?: Stage;
  actions?: { text: string; go: () => void }[];
};
/** What a list itself stands for, such as the price of a plan. A click changes it. */
export type About = { text: string; mark?: string; label: string; go: () => void };
export type Note = { text: string; problem?: boolean; undo?: () => void } | null;

type Props = {
  title: string;
  help: string;
  empty: string;
  lists: { id: string; name: string; about?: About }[];
  items: Item[];
  open: string | null;
  note: Note;
  /** Lists that fill themselves have no button to add. */
  add?: string;
  onAdd?: () => void;
  onOpen: (id: string) => void;
  onMove: (id: string, list: string) => void;
  /** What stands above a list: a district of the city, or a station on the line. */
  place: (list: string, props: PlaceProps) => ReactNode;
  ground: 'street' | 'rail' | 'road';
  children: ReactNode;
};

/** Things sorted into named lists. Drag one to another list, by mouse, touch or keyboard. */
export function Lists(p: Props) {
  const t = useText().lists;
  const [hovered, setHovered] = useState<string | null>(null);
  const lit = hovered ?? p.open;
  return (
    <main className={css.page}>
      <div className={css.lists}>
        <header>
          <Skyline className={css.city} />
          <i className={css.sun} aria-hidden="true" />
          <div>
            <h1>{p.title}</h1>
            <p>{p.help}</p>
          </div>
          <p role="status" data-problem={p.note?.problem || undefined}>
            {p.note?.text}
          </p>
          {p.note?.undo && (
            <button type="button" onClick={p.note.undo}>
              {t.undo}
            </button>
          )}
          {p.add && (
            <button type="button" data-main onClick={p.onAdd}>
              {p.add}
            </button>
          )}
        </header>
        <div className={css.columns} data-ground={p.ground}>
          {p.lists.map((l) => (
            <List
              key={l.id}
              {...p}
              list={l}
              items={p.items.filter((i) => i.list === l.id)}
              lit={lit}
              onLight={setHovered}
            />
          ))}
        </div>
      </div>
      <AnimatePresence>{p.children}</AnimatePresence>
    </main>
  );
}

function List({
  list,
  items,
  empty,
  open,
  onOpen,
  onMove,
  place,
  lit,
  onLight,
}: Pick<Props, 'items' | 'empty' | 'open' | 'onOpen' | 'onMove' | 'place'> &
  Pick<PlaceProps, 'lit' | 'onLight'> & {
    list: { id: string; name: string; about?: About };
  }) {
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ item: String(id) })),
    acceptedDragTypes: ['item'],
    getDropOperation: () => 'move',
    async onRootDrop(e) {
      for (const dropped of e.items)
        if (dropped.kind === 'text') onMove(await dropped.getText('item'), list.id);
    },
  });
  return (
    <section>
      {place(list.id, { items, lit, onLight, onOpen })}
      <h2>
        {list.name} <span>{items.length}</span>
      </h2>
      {list.about && (
        <button
          type="button"
          className={css.about}
          title={list.about.label}
          onClick={list.about.go}
        >
          {list.about.text}
          {list.about.mark && <mark>{list.about.mark}</mark>}
        </button>
      )}
      <GridList
        aria-label={list.name}
        className={css.list ?? ''}
        items={items}
        dependencies={[open, lit, items]}
        dragAndDropHooks={dragAndDropHooks}
        // The pressed row answers at once, the panel follows.
        onAction={(key) => startTransition(() => onOpen(String(key)))}
        renderEmptyState={() => <p>{empty}</p>}
      >
        {(i) => (
          <GridListItem
            id={i.id}
            textValue={i.name}
            className={css.item ?? ''}
            data-open={open === i.id || undefined}
            data-lit={lit === i.id || undefined}
            onHoverStart={() => onLight(i.id)}
            onHoverEnd={() => onLight(null)}
            data-closed={i.closed || undefined}
            data-stage={i.stage}
          >
            <Button slot="drag">
              <svg viewBox="0 0 8 16" width="8" height="16" aria-hidden="true">
                <path d="M1.500 3v.01M6.500 3v.01M1.500 8v.01M6.500 8v.01M1.500 13v.01M6.500 13v.01" />
              </svg>
            </Button>
            <b dir="auto">{i.name}</b>
            <span>{i.detail}</span>
            {i.alert && <em>{i.alert}</em>}
            {i.actions && i.actions.length > 0 && (
              <div className={css.actions}>
                {i.actions.map((a) => (
                  <Button key={a.text} onPress={a.go}>
                    {a.text}
                  </Button>
                ))}
              </div>
            )}
          </GridListItem>
        )}
      </GridList>
    </section>
  );
}

export function Panel({
  title,
  problem,
  busy,
  onSave,
  onClose,
  children,
}: {
  title: string;
  problem: string | null;
  busy: boolean;
  onSave: (form: FormData) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useText().lists;
  return (
    <m.aside
      className={css.panel}
      aria-label={title}
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          onSave(new FormData(e.currentTarget));
        }}
      >
        <h2 dir="auto">{title}</h2>
        {children}
        <p role="alert">{problem}</p>
        <div>
          <button type="submit" data-main disabled={busy}>
            {t.save}
          </button>
          <button type="button" onClick={onClose}>
            {t.cancel}
          </button>
        </div>
      </form>
    </m.aside>
  );
}
