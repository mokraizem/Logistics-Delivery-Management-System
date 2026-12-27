import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { Deliverer } from '../../shared/api.ts';
import { PLACES } from '../../shared/places.ts';
import { api, problemOf, signIn } from '../api.ts';
import { useText } from '../lang.tsx';
import { minutesOf } from '../orders/minutes.ts';
import { Password } from '../Password.tsx';
import { Van } from '../scene/Scene.tsx';
import sign from '../sign-in.module.css';
import { Depot, Shop } from '../site/Buildings.tsx';
import css from './register.module.css';

/** First the question, then the form that fits the answer. */
export function Register({ who }: { who: string | undefined }) {
  if (who === 'customer') return <CustomerForm />;
  if (who === 'company') return <CompanyForm />;
  return <Question />;
}

function Question() {
  const t = useText().register;
  return (
    <section className={`${sign.sign} ${css.wide}`}>
      <h1>{t.question}</h1>
      <div className={css.exits}>
        {(['customer', 'company'] as const).map((who) => (
          <Link key={who} to="/register/$who" params={{ who }}>
            <span className={css.view}>
              {who === 'customer' ? <Shop /> : <Depot />}
              <span>
                <Van width={64} />
              </span>
            </span>
            <b>{t[who]}</b>
            <span>{t[`${who}Is`]}</span>
          </Link>
        ))}
      </div>
      <Link to="/">{t.back}</Link>
    </section>
  );
}

/** Sends the form, and signs the new person in with what they just typed. */
function Form({
  who,
  className,
  body,
  children,
}: {
  who: 'customer' | 'company';
  className?: string;
  body: (form: FormData) => object;
  children: ReactNode;
}) {
  const text = useText();
  const t = text.register;
  const send = useMutation({
    mutationFn: async (form: FormData) => {
      await api(`register/${who}`, 'POST', body(form));
      return signIn(String(form.get('email')), String(form.get('password')));
    },
  });
  // The account exists, only the way in is busy for a moment.
  const made = send.data !== undefined && send.data !== 200;
  return (
    <form
      className={`${sign.sign} ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(new FormData(e.currentTarget));
      }}
      data-problem={send.isError || undefined}
    >
      <h1>{t[`${who}Title`]}</h1>
      {children}
      <button type="submit" disabled={send.isPending || send.isSuccess}>
        {t.submit}
      </button>
      <Link to="/register">{t.other}</Link>
      <p role="alert">{made ? t.made : send.error && text.problem[problemOf(send.error)]}</p>
    </form>
  );
}

function Email() {
  return (
    <label>
      {useText().signIn.email}
      <input name="email" type="email" dir="ltr" autoComplete="username" maxLength={200} required />
    </label>
  );
}

function CustomerForm() {
  const t = useText().register;
  const { data } = useQuery({
    queryKey: ['register'],
    queryFn: () => api<Deliverer[]>('register/companies'),
  });
  return (
    <Form who="customer" body={Object.fromEntries}>
      <label>
        {t.yourName}
        <input name="name" autoComplete="name" minLength={2} maxLength={80} required />
      </label>
      <label>
        {t.deliverer}
        <select name="company" key={data?.length} defaultValue="" required>
          <option value="" disabled>
            {data?.length === 0 ? t.none : t.choose}
          </option>
          {data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <Email />
      <Password fresh />
    </Form>
  );
}

function CompanyForm() {
  const text = useText();
  const t = text.register;
  return (
    <Form
      who="company"
      className={css.long}
      body={(form) => {
        const { from, to, ...rest } = Object.fromEntries(form);
        return { ...rest, hours: { from: minutesOf(from), to: minutesOf(to) } };
      }}
    >
      <fieldset className={css.fields}>
        <legend>{t.theCompany}</legend>
        <label>
          {text.companies.company}
          <input name="name" autoComplete="organization" minLength={2} maxLength={80} required />
        </label>
        <label>
          {text.orders.phone}
          <input
            name="phone"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            placeholder="+971 4 123 4567"
            pattern="\+971[\s\d\-]{8,16}"
            title="+971 4 123 4567"
            required
          />
        </label>
        <label>
          {t.licence}
          <input
            name="licence"
            dir="ltr"
            pattern="[A-Za-z0-9][A-Za-z0-9\/. \-]{2,29}"
            title={t.licenceHelp}
            maxLength={30}
            required
          />
        </label>
        <label>
          {t.trn}
          <input
            name="trn"
            dir="ltr"
            inputMode="numeric"
            pattern="(\s*\d){15}\s*"
            title={t.trnHelp}
            maxLength={24}
          />
        </label>
        <label>
          {t.depot}
          <select name="depot" defaultValue="" required>
            <option value="" disabled>
              {t.choose}
            </option>
            {Object.keys(PLACES).map((p) => (
              <option key={p} value={p}>
                {text.place(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.street}
          <input
            name="address"
            autoComplete="street-address"
            minLength={3}
            maxLength={200}
            required
          />
        </label>
        <label>
          {t.from}
          <input name="from" type="time" defaultValue="08:00" required />
        </label>
        <label>
          {t.to}
          <input name="to" type="time" defaultValue="17:00" required />
        </label>
      </fieldset>
      <fieldset className={css.fields}>
        <legend>{t.you}</legend>
        <label>
          {t.yourName}
          <input name="adminName" autoComplete="name" minLength={2} maxLength={80} required />
        </label>
        <Email />
        <Password fresh />
        <p>{t.trial}</p>
      </fieldset>
    </Form>
  );
}
