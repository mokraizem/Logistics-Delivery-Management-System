import type { Payment } from '../../shared/subscription.ts';
import { useText } from '../lang.tsx';
import css from './lists.module.css';

export function PaymentList({ payments }: { payments: Payment[] }) {
  const text = useText();
  const day = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'Asia/Dubai' });
  return (
    <ul className={css.payments}>
      {payments.map((p) => (
        <li key={p.id}>
          <b>{text.companies.aed(p.amount)}</b>
          <span>{day.format(new Date(p.at))}</span>
          <span>{text.companies.until(day.format(new Date(p.paidUntil)))}</span>
        </li>
      ))}
    </ul>
  );
}
