import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { type Finances, sum } from '../../shared/finances.ts';
import { totalOf, VAT, vatOf } from '../../shared/invoice.ts';
import { useText } from '../lang.tsx';
import css from './finances.module.css';
import type { Debt } from './Souk.tsx';

const say = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name)).trim();

/** An invoice for everything a shop has no invoice for yet. */
export function NewInvoice({
  debt,
  money,
  busy,
  onMake,
}: {
  debt: Debt;
  money: Finances;
  busy: boolean;
  onMake: (body: { orders: number[]; address: string | null; trn: string }) => void;
}) {
  const text = useText();
  const t = text.invoice;
  const bills = debt.bills.filter((b) => !b.invoice);
  if (!bills.length) return null;
  const before = money.invoices.find((i) => i.customer === debt.name);
  const net = sum(bills, (b) => b.fee);
  const rate = money.seller.trn ? VAT : 0;
  const stop = !money.seller.address
    ? t.noAddress
    : bills.some((b) => b.fee === null)
      ? text.finances.unpriced
      : null;
  return (
    <details className={css.write}>
      <summary>{t.write(bills.length)}</summary>
      {stop ? (
        <p>{stop}</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const orders = bills.map((b) => b.id);
            onMake({ orders, address: say(form, 'address') || null, trn: say(form, 'trn') });
          }}
        >
          <Field label={t.theirAddress}>
            <input
              name="address"
              dir="auto"
              minLength={3}
              maxLength={200}
              defaultValue={before?.customerAddress ?? ''}
            />
          </Field>
          <Trn label={t.theirTrn} value={before?.customerTrn} />
          <p>{t.sure(net * 100, vatOf(net, rate), totalOf(net, rate))}</p>
          <button type="submit" data-main disabled={busy}>
            {t.make}
          </button>
        </form>
      )}
    </details>
  );
}

/** The invoices so far, and what stands on the next ones about this company. */
export function Invoices({
  money: { invoices, seller },
  busy,
  onSave,
}: {
  money: Finances;
  busy: boolean;
  onSave: (body: { address: string; phone: string | null; trn: string }) => void;
}) {
  const text = useText();
  const t = text.invoice;
  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ day: 'numeric', month: 'short', timeZone: 'UTC' },
  });
  return (
    <section className={css.invoices}>
      <h2>{t.all}</h2>
      {invoices.length ? (
        <ul>
          {invoices.map((i) => (
            <li key={i.id} data-paid={i.paid || undefined}>
              <Link to="/invoices/$id" params={{ id: String(i.id) }}>
                <b>{i.number}</b>
                <span dir="auto">{i.customer}</span>
                <span>{day.format(new Date(i.day))}</span>
                <b>{t.aed(totalOf(i.net, i.rate))}</b>
                <small>{i.paid ? text.orders.paid : t.open}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.none}</p>
      )}
      <form
        key={`${seller.address} ${seller.phone} ${seller.trn}`}
        aria-label={t.details}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const [address, trn] = [say(form, 'address'), say(form, 'trn')];
          onSave({ address, phone: say(form, 'phone') || null, trn });
        }}
      >
        <h3>{t.details}</h3>
        <Field label={t.address}>
          <input
            name="address"
            dir="auto"
            minLength={3}
            maxLength={200}
            defaultValue={seller.address ?? ''}
            required
          />
        </Field>
        <Field label={text.orders.phone}>
          <input
            name="phone"
            type="tel"
            dir="ltr"
            placeholder="+971 4 123 4567"
            pattern="\+971[\s\d\-]{8,16}"
            title="+971 4 123 4567"
            defaultValue={seller.phone ?? ''}
          />
        </Field>
        <Trn label={t.ourTrn} value={seller.trn} />
        <p>{seller.trn ? t.withVat : t.withoutVat}</p>
        <button type="submit" disabled={busy}>
          {t.save}
        </button>
      </form>
    </section>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  // biome-ignore lint/a11y/noLabelWithoutControl: the field is the child
  <label>
    {label}
    {children}
  </label>
);

function Trn({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <Field label={label}>
      <input
        name="trn"
        dir="ltr"
        inputMode="numeric"
        pattern="(\s*\d){15}\s*"
        title={useText().register.trnHelp}
        maxLength={24}
        defaultValue={value ?? ''}
      />
    </Field>
  );
}
