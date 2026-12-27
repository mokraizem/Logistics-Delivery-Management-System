import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Children, type CSSProperties, useState } from 'react';
import { today } from '../../shared/api.ts';
import {
  type Bill,
  COSTS,
  type Cost,
  type CostKind,
  feeOf,
  type Finances as Money,
  type Prices,
  sum,
} from '../../shared/finances.ts';
import { api, pricesQuery, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import type { Note } from '../lists/Lists.tsx';
import lists from '../lists/lists.module.css';
import css from './finances.module.css';
import { Invoices, NewInvoice } from './Invoicing.tsx';
import { Coins, type Debt, debtsOf, Souk } from './Souk.tsx';

type Act = { method: string; path: string; body?: unknown; say?: string; undo?: Act };
const BOX = '\n'; // no customer has this name

export function Finances() {
  const text = useText();
  const t = text.finances;
  const { data, error } = useQuery({
    queryKey: ['finances'],
    queryFn: () => api<Money>('finances'),
  });
  const { data: prices } = useQuery(pricesQuery);
  const [open, setOpen] = useState<string | null>(null);
  const [chosen, setChosen] = useState(today().slice(0, 7));
  const [note, setNote] = useState<Note>(null);
  const go = useNavigate();
  const save = useMutation({
    mutationFn: ({ method, path, body }: Act) => api<{ id?: number }>(path, method, body),
    onError: (e) => setNote({ text: text.problem[problemOf(e)], problem: true }),
    onSettled: () => {
      for (const key of ['finances', 'prices', 'orders'])
        queries.invalidateQueries({ queryKey: [key] });
    },
  });
  const act = (a: Act, done?: (id?: number) => void) =>
    save.mutate(a, {
      onSuccess: ({ id }) => {
        const { undo } = a;
        if (a.say) setNote({ text: a.say, ...(undo && { undo: () => act(undo) }) });
        done?.(id);
      },
    });

  if (!data || !prices) return error && <p role="alert">{text.problem[problemOf(error)]}</p>;

  const debts = debtsOf(data.owed);
  const debt = debts.find((d) => d.name === open);
  const name = (month: string) =>
    new Intl.DateTimeFormat(text.locale, { month: 'long', timeZone: 'UTC' }).format(
      new Date(month),
    );
  const month = data.months.find((m) => m.month === chosen) ?? data.months.at(-1);
  const now = data.months.at(-1);
  if (!month || !now) return null;

  const mark = (orders: number[], paid: boolean, say: string): Act => ({
    ...{ method: 'POST', path: 'finances/paid', body: { orders, paid }, say },
  });
  function pay(name: string, bills: Bill[]) {
    if (save.isPending) return;
    if (bills.some((b) => b.fee === null)) {
      setOpen(name);
      return setNote({ text: t.unpriced, problem: true });
    }
    const ids = bills.map((b) => b.id);
    act({
      ...mark(
        ids,
        true,
        t.paid(
          name,
          sum(bills, (b) => b.fee),
        ),
      ),
      undo: mark(ids, false, t.unpaid),
    });
  }
  const cost = ({ id: _, ...body }: Cost): Act => ({
    ...{ method: 'POST', path: 'finances/costs', body },
    say: t.added(t.kind[body.kind], body.amount),
  });
  const remove = (id: number): Act => ({
    ...{ method: 'DELETE', path: `finances/costs/${id}`, say: t.removed },
  });

  return (
    <main className={`${lists.page} ${css.page}`}>
      <Souk
        debts={debts}
        quiet={[...new Set(data.paid.map((b) => b.customer))].filter(
          (name) => !debts.some((d) => d.name === name),
        )}
        open={open}
        onOpen={(name) => setOpen(open === name ? null : name)}
        onPaid={(d: Debt) => pay(d.name, d.bills)}
        onBox={() => setOpen(open === BOX ? null : BOX)}
      >
        <header>
          <h1>{t.title(name(now.month), now.income - now.costs)}</h1>
          <p>{t.owed(sum(debts, (d) => d.owes))}</p>
        </header>
      </Souk>

      {debt && (
        <section className={css.bills} aria-label={debt.name}>
          <header>
            <h2>{t.shop(debt.name, debt.owes, debt.bills.length)}</h2>
            <button
              type="button"
              data-main
              disabled={save.isPending}
              onClick={() => pay(debt.name, debt.bills)}
            >
              {t.allPaid}
            </button>
            <button type="button" onClick={() => setOpen(null)}>
              {text.panel.close}
            </button>
          </header>
          <Bills bills={debt.bills} action={t.onePaid} onAction={(b) => pay(b.customer, [b])}>
            {(b) =>
              b.invoice ? (
                <b>{text.companies.aed(b.fee ?? 0)}</b>
              ) : (
                <input
                  // Another price from the server replaces what stands here.
                  key={b.fee}
                  type="number"
                  min={0}
                  max={1_000_000}
                  aria-label={t.feeOf(b.id)}
                  defaultValue={b.fee ?? ''}
                  placeholder={text.orders.noPrice}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  onBlur={(e) => {
                    const fee = e.target.valueAsNumber;
                    if (fee === b.fee) return;
                    if (!e.target.checkValidity() || Number.isNaN(fee)) {
                      e.target.value = String(b.fee ?? '');
                      return;
                    }
                    const set = (fee: number): Act => ({
                      ...{ method: 'PUT', path: `finances/fee/${b.id}`, body: { fee } },
                      say: text.lists.saved(text.orders.label(b.id)),
                    });
                    act({ ...set(fee), ...(b.fee !== null && { undo: set(b.fee) }) });
                  }}
                />
              )
            }
          </Bills>
          <NewInvoice
            key={debt.name}
            debt={debt}
            money={data}
            busy={save.isPending}
            onMake={(body) =>
              act({ method: 'POST', path: 'invoices', body }, (id) =>
                go({ to: '/invoices/$id', params: { id: String(id) } }),
              )
            }
          />
        </section>
      )}
      {open === BOX && (
        <section className={css.bills} aria-label={t.lately}>
          <header>
            <h2>{data.paid.length ? t.lately : t.nothingPaid}</h2>
            <button type="button" onClick={() => setOpen(null)}>
              {text.panel.close}
            </button>
          </header>
          <Bills
            bills={data.paid}
            action={t.back}
            onAction={(b) =>
              act({
                ...mark([b.id], false, t.unpaid),
                undo: mark([b.id], true, t.paid(b.customer, b.fee ?? 0)),
              })
            }
            named
          >
            {(b) => <b>{text.companies.aed(b.fee ?? 0)}</b>}
          </Bills>
        </section>
      )}

      <div className={css.parts}>
        <Months months={data.months} chosen={month.month} name={name} onChoose={setChosen} />
        <Spent
          key={month.month}
          month={month.month}
          name={name(month.month)}
          costs={data.costs.filter((c) => c.day.startsWith(month.month))}
          busy={save.isPending}
          onAdd={(c, done) =>
            save.mutate(cost(c), {
              onSuccess: ({ id }) => {
                setNote({
                  text: t.added(t.kind[c.kind], c.amount),
                  ...(id && { undo: () => act(remove(id)) }),
                });
                setChosen(c.day.slice(0, 7));
                done();
              },
            })
          }
          onRemove={(c) => act({ ...remove(c.id), undo: cost(c) })}
        />
        <PriceList
          key={`${prices.start} ${prices.kg} ${prices.more}`}
          prices={prices}
          busy={save.isPending}
          onSave={({ example, ...body }) => {
            const { example: _, ...was } = prices;
            const put = (body: Omit<Prices, 'example'>): Act => ({
              ...{ method: 'PUT', path: 'prices', body, say: t.saved },
            });
            act({ ...put(body), undo: put(was) });
          }}
        />
        <Invoices
          money={data}
          busy={save.isPending}
          onSave={(body) =>
            act({ method: 'PATCH', path: 'settings', body, say: text.settings.saved })
          }
        />
      </div>

      <div className={css.note} data-shown={note !== null || undefined}>
        <p role="status" data-problem={note?.problem || undefined}>
          {note?.text}
        </p>
        {note?.undo && (
          <button type="button" onClick={note.undo} disabled={save.isPending}>
            {text.lists.undo}
          </button>
        )}
      </div>
    </main>
  );
}

function Bills({
  bills,
  action,
  onAction,
  named,
  children,
}: {
  bills: Bill[];
  action: string;
  onAction: (bill: Bill) => void;
  named?: boolean;
  children: (bill: Bill) => React.ReactNode;
}) {
  const text = useText();
  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ day: 'numeric', month: 'short', timeZone: 'UTC' },
  });
  return (
    <ul>
      {bills.map((b) => (
        <li key={b.id}>
          <Link to="/orders/$id" params={{ id: String(b.id) }}>
            {text.orders.label(b.id)}
          </Link>
          <span>{day.format(new Date(b.day))}</span>
          <span dir="auto">
            {named ? b.customer : text.place(b.town)}
            {b.invoice && (
              <>
                {', '}
                <Link to="/invoices/$id" params={{ id: String(b.invoice.id) }}>
                  {text.invoice.title(b.invoice.number)}
                </Link>
              </>
            )}
          </span>
          {children(b)}
          <button
            type="button"
            aria-label={text.join(action, text.orders.label(b.id))}
            onClick={() => onAction(b)}
          >
            {action}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Months({
  months,
  chosen,
  name,
  onChoose,
}: {
  months: Money['months'];
  chosen: string;
  name: (month: string) => string;
  onChoose: (month: string) => void;
}) {
  const text = useText();
  const t = text.finances;
  const most = Math.max(1, ...months.flatMap((m) => [m.income, m.costs]));
  return (
    <section>
      <h2>{t.months}</h2>
      <div className={css.legend}>
        <span>
          <i data-of="income" />
          {t.income}
        </span>
        <span>
          <i data-of="costs" />
          {t.costs}
        </span>
      </div>
      <div className={css.months}>
        {months.map((m) => (
          <button
            key={m.month}
            type="button"
            aria-pressed={m.month === chosen}
            title={t.month(name(m.month), m.income, m.costs)}
            onClick={() => onChoose(m.month)}
          >
            <span>
              {(['income', 'costs'] as const).map((of) => (
                <i key={of} data-of={of} style={{ '--part': m[of] / most } as CSSProperties} />
              ))}
            </span>
            <b>{name(m.month)}</b>
            <small>
              {t.left} {(m.income - m.costs).toLocaleString('en-GB')}
            </small>
          </button>
        ))}
      </div>
      <p>{t.monthsHelp}</p>
    </section>
  );
}

function Spent({
  month,
  name,
  costs,
  busy,
  onAdd,
  onRemove,
}: {
  month: string;
  name: string;
  costs: Cost[];
  busy: boolean;
  onAdd: (cost: Cost, done: () => void) => void;
  onRemove: (cost: Cost) => void;
}) {
  const text = useText();
  const t = text.finances;
  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ day: 'numeric', month: 'short', timeZone: 'UTC' },
  });
  const most = Math.max(1, ...costs.map((c) => c.amount));
  return (
    <section>
      <h2>{t.spent(name)}</h2>
      {costs.length === 0 && <p>{t.noCosts}</p>}
      <ul className={css.costs}>
        {costs.map((c) => (
          <li key={c.id}>
            <b>{t.kind[c.kind]}</b>
            <span dir="auto">{c.note}</span>
            <span>{day.format(new Date(c.day))}</span>
            <b>{text.companies.aed(c.amount)}</b>
            <button
              type="button"
              aria-label={t.remove(t.kind[c.kind], c.amount)}
              title={t.remove(t.kind[c.kind], c.amount)}
              disabled={busy}
              onClick={() => onRemove(c)}
            >
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                <path d="M2 2l8 8M10 2l-8 8" />
              </svg>
            </button>
            <i style={{ '--part': c.amount / most } as CSSProperties} />
          </li>
        ))}
      </ul>
      <form
        aria-label={t.addCost}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const say = (name: string) => String(new FormData(form).get(name));
          const kind = say('kind') as CostKind;
          const body = { kind, amount: Number(say('amount')), day: say('day') };
          onAdd({ ...body, id: 0, note: say('note').trim() || null }, () => form.reset());
        }}
      >
        <label>
          {t.what}
          <select name="kind">
            {COSTS.map((kind) => (
              <option key={kind} value={kind}>
                {t.kind[kind]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.amount}
          <input name="amount" type="number" min={1} max={1_000_000} required />
        </label>
        <label>
          {t.day}
          <input
            name="day"
            type="date"
            defaultValue={today().startsWith(month) ? today() : `${month}-01`}
            required
          />
        </label>
        <label>
          {t.note}
          <input name="note" maxLength={200} dir="auto" />
        </label>
        <button type="submit" disabled={busy}>
          {t.add}
        </button>
      </form>
    </section>
  );
}

const HEAVY = 500;

/** The price as a sentence, and the scales of the gold trader to try it. */
function PriceList({
  prices,
  busy,
  onSave,
}: {
  prices: Prices;
  busy: boolean;
  onSave: (prices: Prices) => void;
}) {
  const t = useText().finances;
  const [now, setNow] = useState(prices);
  const [weight, setWeight] = useState(120);
  const right = [now.start, now.kg, now.more].every(Number.isInteger);
  const fee = right ? feeOf(now, weight) : 0;
  const field = (name: 'start' | 'kg' | 'more', label: string, max: number) => (
    <input
      key={name}
      type="number"
      aria-label={label}
      min={0}
      max={max}
      value={Number.isNaN(now[name]) ? '' : now[name]}
      onChange={(e) => setNow({ ...now, [name]: e.target.valueAsNumber })}
      required
    />
  );
  return (
    <section>
      <h2>{t.prices}</h2>
      {prices.example && <mark>{t.example}</mark>}
      <form
        className={css.prices}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(now);
        }}
      >
        <p>
          {Children.toArray(
            t.sentence(
              field('start', t.start, 1_000_000),
              field('kg', t.upTo, 40_000),
              field('more', t.more, 10_000),
            ),
          )}
        </p>
        <button type="submit" disabled={busy || !right}>
          {t.savePrices}
        </button>
      </form>
      <div className={css.scales} aria-hidden="true">
        <svg viewBox="0 0 260 120" width="260" height="120" aria-hidden="true">
          <path d="M127 14h6v92h-6zM96 106h68v8H96zM40 20h180v4H40zM126 8h8v14h-8z" />
          <path d="M50 24L24 84M50 24l26 60M210 24l-26 60M210 24l26 60" data-line />
          <path d="M18 84h64q-6 12-32 12T18 84zM178 84h64q-6 12-32 12t-32-12z" />
          <g style={{ scale: 0.4 + (0.6 * weight) / HEAVY }} className={css.carton}>
            <path d="M28 40h44v44H28z" />
            <path d="M28 40h44v44H28zM50 40v44M28 52h44" data-line />
          </g>
        </svg>
        <div>
          <Coins n={Math.max(1, Math.min(20, Math.round(fee / 10)))} />
        </div>
      </div>
      <label className={css.weigh}>
        {t.weigh}
        <input
          type="range"
          min={10}
          max={HEAVY}
          step={10}
          value={weight}
          aria-valuetext={t.weighs(weight, fee)}
          onChange={(e) => setWeight(e.target.valueAsNumber)}
        />
      </label>
      <p className={css.result}>{t.weighs(weight, fee)}</p>
      <p>{t.newOnly}</p>
    </section>
  );
}
