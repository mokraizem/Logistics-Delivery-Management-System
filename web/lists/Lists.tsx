import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import type { FormEvent, ReactNode } from 'react';
import { Button, GridList, GridListItem, useDragAndDrop } from 'react-aria-components';
import { useRtl, useText } from '../lang.tsx';
import css from './lists.module.css';

export type Item = {
  id: string;
  list: string;
  name: string;
  detail: string;
  /** What needs attention, such as an ended subscription. */
  alert?: string;
  closed?: boolean;
};
export type Note = { text: string; problem?: boolean; undo?: () => void } | null;

type Props = {
  title: string;
  help: string;
  add: string;
  empty: string;
  lists: { id: string; name: string }[];
  items: Item[];
  open: string | null;
  note: Note;
  onAdd: () => void;
  onOpen: (id: string) => void;
  onMove: (id: string, list: string) => void;
  children: ReactNode;
};

/** Things sorted into named lists. Drag one to another list, by mouse, touch or keyboard. */
export function Lists(p: Props) {
  const t = useText().lists;
  return (
    <main className={css.page}>
      <div className={css.lists}>
        <header>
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
          <button type="button" data-main onClick={p.onAdd}>
            {p.add}
          </button>
        </header>
        <div className={css.columns}>
          {p.lists.map((l) => (
            <List key={l.id} {...p} list={l} items={p.items.filter((i) => i.list === l.id)} />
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
}: Pick<Props, 'items' | 'empty' | 'open' | 'onOpen' | 'onMove'> & {
  list: { id: string; name: string };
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
      <h2>
        {list.name} <span>{items.length}</span>
      </h2>
      <GridList
        aria-label={list.name}
        className={css.list ?? ''}
        items={items}
        dependencies={[open]}
        dragAndDropHooks={dragAndDropHooks}
        onAction={(key) => onOpen(String(key))}
        renderEmptyState={() => <p>{empty}</p>}
      >
        {(i) => (
          <GridListItem
            id={i.id}
            textValue={i.name}
            className={css.item ?? ''}
            data-open={open === i.id || undefined}
            data-closed={i.closed || undefined}
          >
            <Button slot="drag">
              <svg viewBox="0 0 8 16" width="8" height="16" aria-hidden="true">
                <path d="M1.500 3v.01M6.500 3v.01M1.500 8v.01M6.500 8v.01M1.500 13v.01M6.500 13v.01" />
              </svg>
            </Button>
            <b dir="auto">{i.name}</b>
            <span>{i.detail}</span>
            {i.alert && <em>{i.alert}</em>}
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
  const away = useRtl() ? -24 : 24;
  return (
    <m.aside
      className={css.panel}
      aria-label={title}
      initial={{ x: away, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: away, opacity: 0 }}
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
