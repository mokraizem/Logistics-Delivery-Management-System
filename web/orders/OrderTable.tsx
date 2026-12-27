import { memo } from 'react';
import {
  Button,
  Cell,
  Column,
  ColumnResizer,
  ResizableTableContainer,
  Row,
  type SortDescriptor,
  Table,
  TableBody,
  TableHeader,
  TableLayout,
  useDragAndDrop,
  Virtualizer,
} from 'react-aria-components';
import { clock } from '../../shared/clock.ts';
import type { SavedOrder } from '../../shared/orders.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import css from './orders.module.css';

const WIDTHS = {
  id: 88,
  stage: 128,
  town: '2fr',
  customer: '2fr',
  goods: '2fr',
  kg: 88,
  day: 172,
  driver: '1.500fr',
} as const;
const COLUMNS = Object.keys(WIDTHS) as (keyof typeof WIDTHS)[];
// A phone has room for three columns, so the other five stand inside them.
const SMALL: typeof COLUMNS = ['stage', 'town', 'day'];

type Props = {
  orders: SavedOrder[];
  sort: SortDescriptor;
  onSort: (sort: SortDescriptor) => void;
  open?: string;
  onOpen: (id: string) => void;
  empty?: string;
  small: boolean;
  drags: boolean;
};

/** Kept apart from the search box, so that typing never waits for the table. */
export const OrderTable = memo(function OrderTable({
  orders,
  sort,
  onSort,
  open,
  onOpen,
  empty,
  small,
  drags,
}: Props) {
  const text = useText();
  const t = text.orders;
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((id) => ({ order: String(id) })),
    // Without this the whole row, as wide as the table, would hang on the pointer.
    renderDragPreview: ([item]) => {
      const o = orders.find((x) => String(x.id) === item?.order);
      return (
        <div className={css.held} data-stage={o?.stage}>
          {o && <Mark stage={o.stage} />}
          {item?.order}
        </div>
      );
    },
  });
  const columns = small ? SMALL : COLUMNS;
  const day = new Intl.DateTimeFormat(text.locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const cell = (o: SavedOrder, column: (typeof COLUMNS)[number]) => {
    if (column === 'stage')
      return (
        <>
          <span data-stage={o.stage}>
            <Mark stage={o.stage} />
            {text.stage[o.stage]}
          </span>
          {small && <b>{o.id}</b>}
          {small && <bdi>{t.kg(o.kg)}</bdi>}
        </>
      );
    if (column === 'town')
      return (
        <span>
          <b>{text.place(o.town)}</b>
          <bdi>{o.address}</bdi>
          {small && <bdi>{o.customer}</bdi>}
          {small && <bdi>{o.goods}</bdi>}
        </span>
      );
    if (column === 'day')
      return (
        <span>
          {day.format(new Date(o.day))}
          <bdi>
            {clock(o.from)}–{clock(o.to)}
          </bdi>
          {small && <bdi>{o.driver ?? '–'}</bdi>}
        </span>
      );
    if (column === 'kg') return t.kg(o.kg);
    return <bdi>{o[column] ?? '–'}</bdi>;
  };

  return (
    <ResizableTableContainer className={css.table ?? ''}>
      {/* Only the rows in view exist, so a long list stays quick. */}
      <Virtualizer
        layout={TableLayout}
        layoutOptions={{ rowHeight: small ? 92 : 40, headingHeight: 32 }}
      >
        <Table
          key={String(drags)}
          aria-label={t.title}
          sortDescriptor={sort}
          onSortChange={onSort}
          onRowAction={(id) => onOpen(String(id))}
          dragAndDropHooks={drags ? dragAndDropHooks : undefined}
        >
          <TableHeader>
            {drags && (
              <Column width={28} minWidth={28}>
                <span className={css.unseen}>{t.drivers}</span>
              </Column>
            )}
            {columns.map((c) => (
              <Column
                key={c}
                id={c}
                isRowHeader={c === (small ? 'town' : 'id')}
                allowsSorting={c !== 'goods'}
                defaultWidth={small && c !== 'town' ? 116 : WIDTHS[c]}
                minWidth={72}
                className={css[c] ?? ''}
              >
                {({ sortDirection }) => (
                  <div>
                    <span tabIndex={-1}>{t.columns[c]}</span>
                    {sortDirection && (
                      <svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true">
                        <path d={sortDirection === 'ascending' ? 'M0 6h8L4 1z' : 'M0 2h8L4 7z'} />
                      </svg>
                    )}
                    {!small && <ColumnResizer className={css.resizer ?? ''} />}
                  </div>
                )}
              </Column>
            ))}
          </TableHeader>
          <TableBody
            items={orders}
            dependencies={[text, open, columns]}
            renderEmptyState={() => <p>{empty}</p>}
          >
            {(o) => (
              <Row
                id={o.id}
                textValue={t.label(o.id)}
                className={css.row ?? ''}
                data-open={open === String(o.id) || undefined}
              >
                {drags && (
                  <Cell>
                    <Button slot="drag" aria-label={t.drag(o.id)}>
                      <svg viewBox="0 0 8 16" width="8" height="16" aria-hidden="true">
                        <path d="M1.500 3v.01M6.500 3v.01M1.500 8v.01M6.500 8v.01M1.500 13v.01M6.500 13v.01" />
                      </svg>
                    </Button>
                  </Cell>
                )}
                {columns.map((c) => (
                  <Cell key={c} className={css[c] ?? ''}>
                    {cell(o, c)}
                  </Cell>
                ))}
              </Row>
            )}
          </TableBody>
        </Table>
      </Virtualizer>
    </ResizableTableContainer>
  );
});
