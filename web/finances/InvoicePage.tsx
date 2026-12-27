import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { type PanInfo, useDragControls } from 'motion/react';
import * as m from 'motion/react-m';
import { useRef, useState } from 'react';
import { sum } from '../../shared/finances.ts';
import { EXAMPLE, type Invoice, totalOf, vatOf } from '../../shared/invoice.ts';
import { api, problemOf, useMe } from '../api.ts';
import { useText } from '../lang.tsx';
import lists from '../lists/lists.module.css';
import { Skyline, Sun } from '../scene/Scene.tsx';
import { fils } from '../text.ts';
import css from './invoice.module.css';

/** The counting house of the souk: the invoice lies on the desk, and the printer stands beside it. */
export function InvoicePage() {
  const text = useText();
  const t = text.invoice;
  const { id } = useParams({ strict: false });
  const boss = useMe().role === 'company_admin';
  const { data, error } = useQuery({
    queryKey: ['invoices', id],
    queryFn: () => api<Invoice>(`invoices/${id}`),
  });
  const printer = useRef<HTMLButtonElement>(null);
  const grip = useDragControls();
  const [over, setOver] = useState(false);
  const onPrinter = ({ point }: PanInfo) => {
    const at = printer.current?.getBoundingClientRect();
    if (!at) return false;
    const [x, y] = [point.x - scrollX, point.y - scrollY];
    return x > at.left && x < at.right && y > at.top && y < at.bottom;
  };
  if (!data)
    return (
      error && (
        <p role="alert" className={css.missing}>
          {text.problem[problemOf(error)]}
        </p>
      )
    );

  const { seller, lines, rate } = data;
  const net = sum(lines, (l) => l.fee);
  const day = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const on = (d: string) => day.format(new Date(d));
  return (
    <main className={`${lists.page} ${css.page}`} data-invoice>
      <div className={css.view}>
        <Skyline className={css.city} />
        <Sun className={css.sun} />
        <header>
          <h1>{t.title(data.number)}</h1>
          <p>{data.paid ? t.isPaid : t.isOpen}</p>
          <Link to={boss ? '/finances' : '/orders'}>{boss ? t.toFinances : t.toOrders}</Link>
        </header>
      </div>
      <div className={css.desk}>
        <m.article
          className={css.sheet}
          data-hour // printed, it has an hour of its own: day
          aria-label={t.title(data.number)}
          drag
          dragListener={false}
          dragControls={grip}
          dragSnapToOrigin
          whileDrag={{ scale: 0.4, rotate: -2, zIndex: 2 }}
          onDrag={(_, info) => setOver(onPrinter(info))}
          onDragEnd={(_, info) => {
            setOver(false);
            // After the sheet lies on the desk again, or it would be printed small.
            if (onPrinter(info)) setTimeout(print, 700);
          }}
        >
          {/* The head of the letter is where the sheet is picked up; the words below it can be selected. */}
          <header title={t.drag} onPointerDown={(e) => grip.start(e, { snapToCursor: true })}>
            <h2>
              {rate ? t.tax : t.plain}
              <span lang={t.otherLang}>{rate ? t.otherTax : t.otherPlain}</span>
            </h2>
            <b>{data.number}</b>
          </header>
          {seller.trn === EXAMPLE.trn && <p className={css.example}>{t.example}</p>}
          <div className={css.who}>
            <Party
              title={t.from}
              name={seller.name}
              more={[seller.address, seller.phone]}
              trn={seller.trn}
            />
            <Party
              title={t.to}
              name={data.customer}
              more={[data.customerAddress]}
              trn={data.customerTrn}
            />
            <dl>
              <dt>{t.date}</dt>
              <dd>{on(data.day)}</dd>
              <dt>{t.currency}</dt>
              <dd>AED</dd>
            </dl>
          </div>
          <table>
            <thead>
              <tr>
                <th>{t.what}</th>
                <th>{t.delivered}</th>
                <th>{t.count}</th>
                <th>{t.price}</th>
                {rate > 0 && <th>{t.vat(rate)}</th>}
                <th>{t.total}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.order}>
                  <td>
                    <Link to="/orders/$id" params={{ id: String(l.order) }}>
                      {t.line(l.order, text.place(l.town))}
                    </Link>
                    <small dir="auto">{text.board.kg(l.goods, l.kg)}</small>
                  </td>
                  <td>{on(l.day)}</td>
                  <td>1</td>
                  <td>{fils(l.fee * 100)}</td>
                  {rate > 0 && <td>{fils(vatOf(l.fee, rate))}</td>}
                  <td>{fils(totalOf(l.fee, rate))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className={css.sums}>
            {rate > 0 && (
              <>
                <dt>{t.net}</dt>
                <dd>{fils(net * 100)}</dd>
                <dt>{t.vat(rate)}</dt>
                <dd>{fils(vatOf(net, rate))}</dd>
              </>
            )}
            <dt>{t.toPay}</dt>
            <dd>AED {fils(totalOf(net, rate))}</dd>
          </dl>
          {data.paid && <strong className={css.stamp}>{t.stamp}</strong>}
        </m.article>
        <button
          ref={printer}
          type="button"
          className={css.printer}
          data-over={over || undefined}
          onClick={() => print()}
        >
          <svg viewBox="0 0 120 104" width="120" height="104" aria-hidden="true">
            <path className={css.feed} d="M34 6h52v38H34z" />
            <path className={css.body} d="M10 36h100q6 0 6 6v36q0 6-6 6H10q-6 0-6-6V42q0-6 6-6z" />
            <path className={css.slot} d="M24 60h72v8H24z" />
            <path className={css.out} d="M32 64h56v34H32z" />
            <path className={css.ink} d="M40 74h40M40 81h40M40 88h24" />
            <circle className={css.lamp} cx="102" cy="48" r="4" />
          </svg>
          {t.print}
        </button>
      </div>
    </main>
  );
}

function Party({
  title,
  name,
  more,
  trn,
}: {
  title: string;
  name: string;
  more: (string | null)[];
  trn: string | null;
}) {
  const t = useText().invoice;
  return (
    <p>
      <small>{title}</small>
      <b dir="auto">{name}</b>
      {more.map((line) => line && <bdi key={line}>{line}</bdi>)}
      {trn && <span>{t.trn(trn)}</span>}
    </p>
  );
}
