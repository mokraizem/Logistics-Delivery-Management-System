import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import * as m from 'motion/react-m';
import { type ReactNode, useState } from 'react';
import { today } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import { feeOf } from '../../shared/finances.ts';
import {
  canEdit,
  nextStages,
  type OneOrder,
  type OrderDetails,
  type OrderEvent,
  SHEET,
  type Stage,
  type Team,
} from '../../shared/orders.ts';
import { PLACES } from '../../shared/places.ts';
import { showCode } from '../../shared/tracking.ts';
import { api, pricesQuery, problemOf, queries, useMe } from '../api.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import { Together, together } from '../lists/Together.tsx';
import { minutesOf } from './minutes.ts';
import css from './orders.module.css';
import { Way } from './Way.tsx';

type Props = {
  id: string;
  team?: Team;
  /** What a new order starts with. */
  draft?: Partial<OrderDetails>;
  onOpen: (id?: string) => void;
};

export function OrderPage({ id, team, draft, onOpen }: Props) {
  const text = useText();
  const t = text.orders;
  const { role } = useMe();
  const [editing, setEditing] = useState(id === 'new');
  const [asking, setAsking] = useState<Stage | null>(null);

  const { data: o, error } = useQuery({
    queryKey: ['orders', id],
    queryFn: () => api<OneOrder>(`orders/${encodeURIComponent(id)}`),
    enabled: id !== 'new',
  });
  const refresh = () => queries.invalidateQueries({ queryKey: ['orders'] });

  const save = useMutation({
    mutationFn: (details: OrderDetails) =>
      id === 'new'
        ? api<{ id: number }>('orders', 'POST', details)
        : api<{ id: number }>(`orders/${id}`, 'PUT', details),
    onSuccess: (saved) => {
      setEditing(false);
      if (id === 'new') onOpen(String(saved.id));
      return refresh();
    },
  });
  const go = useMutation({
    mutationFn: (body: { from: Stage; to: Stage; driverId?: string; note?: string }) =>
      api(`orders/${id}/stage`, 'POST', body),
    onSuccess: () => setAsking(null),
    onSettled: refresh,
  });

  const failed = save.error ?? go.error ?? error;
  const alert = <p role="alert">{failed && text.problem[problemOf(failed)]}</p>;
  const close = () => onOpen();

  let content: ReactNode = alert;
  if (editing && (id === 'new' || o))
    content = (
      <Details order={o ?? draft} team={team} onSave={save.mutate}>
        {alert}
        <div className={css.actions}>
          <button type="submit" data-main disabled={save.isPending}>
            {text.lists.save}
          </button>
          <button
            type="button"
            onClick={() => {
              save.reset();
              if (id === 'new') close();
              else setEditing(false);
            }}
          >
            {text.lists.cancel}
          </button>
        </div>
      </Details>
    );
  else if (o)
    content = (
      <>
        <dl>
          <dt>{t.columns.town}</dt>
          <dd>
            <b>{text.place(o.town)}</b>
            <br />
            <bdi>{o.address}</bdi>
          </dd>
          <dt>{t.columns.day}</dt>
          <dd>
            {new Intl.DateTimeFormat(text.locale, { dateStyle: 'full', timeZone: 'UTC' }).format(
              new Date(o.day),
            )}
            <br />
            {text.panel.span(o.from, o.to)}
          </dd>
          <dt>{t.phone}</dt>
          <dd>
            <a href={`tel:${o.phone}`} dir="ltr">
              {o.phone}
            </a>
          </dd>
          <dt>{t.columns.goods}</dt>
          <dd>
            {text.board.kg(o.goods, o.kg)}
            {o.size && (
              <>
                <br />
                {t.measures(o.size)}
              </>
            )}
          </dd>
          <dt>{t.columns.driver}</dt>
          <dd>
            <bdi>{o.driver ?? t.nobody}</bdi>
            {o.start !== null && (
              <>
                <br />
                {t.planned(o.start)}
              </>
            )}
          </dd>
          {o.bill && (
            <>
              <dt>{t.price}</dt>
              <dd>
                {o.bill.fee === null ? t.noPrice : text.companies.aed(o.bill.fee)}
                {o.bill.paid && `, ${t.paid}`}
                {o.bill.invoice && (
                  <>
                    <br />
                    <Link to="/invoices/$id" params={{ id: String(o.bill.invoice.id) }}>
                      {text.invoice.title(o.bill.invoice.number)}
                    </Link>
                  </>
                )}
              </dd>
            </>
          )}
          <dt>{t.tracking}</dt>
          <dd>
            <Link to="/track/$code" params={{ code: showCode(o.code) }} target="_blank">
              {showCode(o.code)}
            </Link>
          </dd>
        </dl>
        {o.hold && <p className={css.why}>{text.hold(o.hold)}</p>}
        {asking ? (
          <Ask
            what={asking}
            team={team}
            current={o.driverId}
            busy={go.isPending}
            onCancel={() => setAsking(null)}
            onGo={(more) => go.mutate({ from: o.stage, to: asking, ...more })}
          />
        ) : (
          <div className={css.actions}>
            {/* A driver delivers with proof, and that is asked for on their own screen. */}
            {role === 'driver' && nextStages(role, o.stage).length > 0 && o.day === today() && (
              <Link to="/drive/$id" params={{ id }} data-main>
                {t.toDrive}
              </Link>
            )}
            {(role === 'driver' ? [] : nextStages(role, o.stage)).map((to, i) => (
              <button
                key={to}
                type="button"
                data-main={(i === 0 && to !== 'cancelled') || undefined}
                disabled={go.isPending}
                onClick={() => {
                  if (to === 'assigned' || to === 'held' || to === 'cancelled') setAsking(to);
                  else go.mutate({ from: o.stage, to });
                }}
              >
                {to === o.stage ? t.other : t.next[to]}
              </button>
            ))}
            {canEdit(role, o.stage) && (
              <button type="button" onClick={() => setEditing(true)}>
                {t.edit}
              </button>
            )}
          </div>
        )}
        {alert}
        <History events={o.events} />
      </>
    );

  return (
    <m.aside
      className={css.order}
      aria-label={id === 'new' ? t.add : t.label(Number(id))}
      data-stage={o?.stage ?? 'waiting'}
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      <header>
        <div>
          <h2 dir="auto">{o?.customer ?? (role === 'customer' ? t.request : t.add)}</h2>
          {o && (
            <p>
              <span key={o.stage} className={css.stamp}>
                <Mark stage={o.stage} />
                {text.stage[o.stage]}
              </span>
              <span>{t.label(o.id)}</span>
            </p>
          )}
          {o && <Bars text={String(o.id)} />}
        </div>
        <button type="button" onClick={close}>
          {text.panel.close}
        </button>
      </header>
      {o && <Way stage={o.stage} />}
      {content}
    </m.aside>
  );
}

// Code 39: nine lines per sign, dark and light in turn, 1 is a wide one.
const CODE39: Record<string, string> = {
  '0': '000110100',
  '1': '100100001',
  '2': '001100001',
  '3': '101100000',
  '4': '000110001',
  '5': '100110000',
  '6': '001110000',
  '7': '000100101',
  '8': '100100100',
  '9': '001100100',
  '*': '010010100',
};

/** The order number as a barcode. */
function Bars({ text }: { text: string }) {
  let x = 0;
  let path = '';
  for (const sign of `*${text}*`) {
    [...(CODE39[sign] ?? '')].forEach((line, i) => {
      const width = line === '1' ? 3 : 1;
      if (i % 2 === 0) path += `M${x} 0h${width}v1h-${width}z`;
      x += width;
    });
    x += 1;
  }
  return (
    <svg
      className={css.bars}
      viewBox={`0 0 ${x} 1`}
      width={x * 1.5}
      height="32"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

/** The one thing a step needs to know before it can happen. */
function Ask({
  what,
  team,
  current,
  busy,
  onGo,
  onCancel,
}: {
  what: Stage;
  team?: Team;
  current: string | null;
  busy: boolean;
  onGo: (more: { driverId?: string; note?: string }) => void;
  onCancel: () => void;
}) {
  const text = useText();
  const t = text.orders;
  return (
    <form
      className={css.ask}
      onSubmit={(e) => {
        e.preventDefault();
        onGo(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      {what === 'assigned' && (
        <label>
          {t.choose}
          <select name="driverId" defaultValue={current ?? ''} required>
            <option value="" disabled />
            {team?.drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {what === 'held' && (
        <label>
          {t.why}
          <textarea name="note" rows={3} minLength={3} maxLength={300} dir="auto" required />
        </label>
      )}
      {what === 'cancelled' && <p>{t.sure}</p>}
      <div className={css.actions}>
        <button type="submit" data-main disabled={busy}>
          {t.next[what]}
        </button>
        <button type="button" onClick={onCancel}>
          {what === 'cancelled' ? t.keep : text.lists.cancel}
        </button>
      </div>
    </form>
  );
}

function Details({
  order: o,
  team,
  onSave,
  children,
}: {
  order?: Partial<OrderDetails>;
  team?: Team;
  onSave: (details: OrderDetails) => void;
  children: ReactNode;
}) {
  const text = useText();
  const t = text.orders;
  const me = useMe();
  const [kg, setKg] = useState(o?.kg ?? 0);
  const prices = useQuery(pricesQuery).data;
  return (
    <form
      className={css.details}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const word = (name: string) => String(form.get(name) ?? '');
        onSave({
          customer: me.role === 'customer' ? me.name : word('customer'),
          customerId: word('customerId') || null,
          phone: word('phone'),
          town: word('town'),
          address: word('address'),
          goods: word('goods'),
          kg: Number(word('kg')),
          size: together(form, ['pieces', 'length', 'width', 'height']),
          minutes: Number(word('minutes')),
          day: word('day'),
          from: minutesOf(form.get('from')),
          to: minutesOf(form.get('to')),
        });
      }}
    >
      {team && (
        <>
          <label>
            {t.columns.customer}
            <input
              name="customer"
              defaultValue={o?.customer}
              minLength={2}
              maxLength={80}
              required
            />
          </label>
          <label>
            {t.account}
            <select name="customerId" defaultValue={o?.customerId ?? ''}>
              <option value="">{t.noAccount}</option>
              {team.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        {t.phone}
        <input
          name="phone"
          type="tel"
          dir="ltr"
          placeholder="+971 50 123 4567"
          pattern="\+971[\s\d\-]{8,16}"
          title="+971 50 123 4567"
          defaultValue={o?.phone}
          required
        />
      </label>
      <label>
        {t.area}
        <select name="town" defaultValue={o?.town ?? ''} required>
          <option value="" disabled />
          {Object.keys(PLACES).map((p) => (
            <option key={p} value={p}>
              {text.place(p)}
            </option>
          ))}
        </select>
      </label>
      <label data-wide>
        {t.address}
        <input
          name="address"
          dir="auto"
          defaultValue={o?.address}
          minLength={3}
          maxLength={200}
          required
        />
      </label>
      <label data-wide>
        {t.columns.goods}
        <input
          name="goods"
          dir="auto"
          defaultValue={o?.goods}
          minLength={2}
          maxLength={200}
          required
        />
      </label>
      <label>
        {t.weight}
        <input
          name="kg"
          type="number"
          min={1}
          max={40000}
          defaultValue={o?.kg}
          onChange={(e) => setKg(e.target.valueAsNumber || 0)}
          required
        />
      </label>
      <label>
        {t.minutes}
        <input
          name="minutes"
          type="number"
          min={5}
          max={480}
          defaultValue={o?.minutes ?? 30}
          required
        />
      </label>
      <Together title={t.size} fields={t.sizes} values={o?.size} />
      <label data-wide>
        {t.day}
        <input name="day" type="date" defaultValue={o?.day ?? today()} required />
      </label>
      <label>
        {t.from}
        <input name="from" type="time" defaultValue={clock(o?.from ?? 540)} required />
      </label>
      <label>
        {t.to}
        <input name="to" type="time" defaultValue={clock(o?.to ?? 1020)} required />
      </label>
      {prices && kg > 0 && kg !== o?.kg && (
        <p data-wide role="status">
          {t.willCost(feeOf(prices, kg))}
        </p>
      )}
      {children}
    </form>
  );
}

function History({ events }: { events: OrderEvent[] }) {
  const text = useText();
  const t = text.orders;
  const when = new Intl.DateTimeFormat(text.locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Dubai',
  });
  return (
    <section>
      <h3>{t.history}</h3>
      <ol>
        {events.map((e) => (
          <li key={e.at + e.what} data-stage={e.what}>
            <b>{t.event[e.what]}</b>
            {e.note && (
              <bdi>
                {e.what === 'delivered'
                  ? t.receivedBy(e.note)
                  : e.what === 'held'
                    ? text.hold(e.note)
                    : e.note}
              </bdi>
            )}
            {e.signature && (
              <svg
                className={css.signature}
                viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
                role="img"
                aria-label={t.signature}
              >
                <path d={e.signature} />
              </svg>
            )}
            {e.photo && (
              <a href={e.photo} target="_blank" rel="noreferrer">
                <img src={e.photo} alt={t.photo} loading="lazy" />
              </a>
            )}
            <small>
              {when.format(new Date(e.at))} <bdi>{e.who}</bdi>
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}
