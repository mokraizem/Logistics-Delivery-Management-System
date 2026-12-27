import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type Company, PLANS, type Plan, today } from '../../shared/api.ts';
import { LIMITS, over, type Payment, type PlanTerms } from '../../shared/subscription.ts';
import { api, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import { Lists, type Note, Panel } from './Lists.tsx';
import { PaymentList } from './PaymentList.tsx';
import { District } from './Places.tsx';
import { useList } from './use-list.ts';

export function Companies() {
  const text = useText();
  const t = text.companies;
  const list = useList<Company>('companies');
  const day = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'UTC' });

  const company = list.data.find((c) => c.id === list.open);
  const { data: plans } = useQuery({
    queryKey: ['plans'],
    queryFn: () => api<PlanTerms[]>('plans'),
  });
  const terms = (id: Plan) => plans?.find((p) => p.id === id);
  const [changing, setChanging] = useState<Plan | null>(null);
  const plan = changing && terms(changing);
  function show(id: string | null) {
    setChanging(null);
    list.show(id);
  }
  /** What everyone pays together in a month. */
  const income = list.data
    .filter((c) => c.active && c.paidUntil >= today())
    .reduce((sum, c) => sum + (terms(c.plan)?.price ?? 0), 0);

  return (
    <Lists
      {...t}
      help={plans ? `${t.income(income)}\n${t.help}` : t.help}
      note={list.note}
      ground="street"
      place={(_, props) => (
        <District {...props} size={(id) => list.data.find((c) => c.id === id)?.people ?? 0} />
      )}
      open={list.open}
      onAdd={() => show('new')}
      onOpen={show}
      onMove={(id, plan) => list.move(id, 'plan', plan, text.plan)}
      lists={PLANS.map((id) => {
        const p = terms(id);
        const about = p && {
          text: `${t.price(p.price)}\n${t.allows(p)}`,
          ...(p.example && { mark: t.example }),
          label: t.change(text.plan[id]),
          go: () => {
            list.show(null);
            setChanging(id);
          },
        };
        return { id, name: text.plan[id], ...(about && { about }) };
      })}
      items={list.data.map((c) => {
        const date = day.format(new Date(c.paidUntil));
        const ended = c.paidUntil < today();
        const p = terms(c.plan);
        const full = p ? over(c.used, p) : [];
        return {
          id: c.id,
          list: c.plan,
          name: c.name,
          detail: `${t.people(c.people)}${ended ? '' : `. ${t.until(date)}`}`,
          alert: !c.active
            ? t.closed
            : ended
              ? t.ended(date)
              : full.map((what) => t.over(what, c.used[what], p?.[what] ?? 0)).join('\n') ||
                undefined,
          closed: !c.active || ended,
        };
      })}
    >
      {plan && (
        <PlanPanel
          key={plan.id}
          plan={plan}
          onClose={() => setChanging(null)}
          onSaved={() => {
            setChanging(null);
            list.say({ text: text.lists.saved(text.plan[plan.id]) });
          }}
        />
      )}
      {list.open && (list.open === 'new' || company) && (
        <Panel
          key={list.open}
          title={company?.name ?? t.add}
          busy={list.busy}
          problem={list.problem}
          onClose={() => show(null)}
          onSave={(form) => {
            const body = Object.fromEntries(form) as { name: string };
            list.submit(company ? { ...body, active: form.has('active') } : body);
          }}
        >
          <label>
            {t.company}
            <input name="name" defaultValue={company?.name} minLength={2} maxLength={80} required />
          </label>
          {company ? (
            <>
              <label>
                {t.plan}
                <select name="plan" defaultValue={company.plan}>
                  {PLANS.map((p) => (
                    <option key={p} value={p}>
                      {text.plan[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.end}
                <input
                  // A payment moves it.
                  key={company.paidUntil}
                  name="paidUntil"
                  type="date"
                  defaultValue={company.paidUntil}
                  required
                />
              </label>
              <label data-check>
                <input name="active" type="checkbox" defaultChecked={company.active} />
                {t.open}
              </label>
              {company.licence && <Registered company={company} />}
              <Payments
                key={company.plan}
                company={company}
                price={terms(company.plan)?.price ?? 0}
                onDone={list.say}
              />
            </>
          ) : (
            <>
              <label>
                {t.adminName}
                <input name="adminName" minLength={2} maxLength={80} required />
              </label>
              <label>
                {t.adminEmail}
                <input name="adminEmail" type="email" dir="ltr" required />
              </label>
              <FirstPassword />
            </>
          )}
        </Panel>
      )}
    </Lists>
  );
}

function PlanPanel({
  plan,
  onClose,
  onSaved,
}: {
  plan: PlanTerms;
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = useText();
  const t = text.companies;
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const most = (what: string) => (form.get(what) ? Number(form.get(what)) : null);
      const limits = Object.fromEntries(LIMITS.map((what) => [what, most(what)]));
      return api(`plans/${plan.id}`, 'PATCH', { price: Number(form.get('price')), ...limits });
    },
    onSuccess: () => {
      queries.invalidateQueries({ queryKey: ['plans'] });
      onSaved();
    },
  });
  return (
    <Panel
      title={t.change(text.plan[plan.id])}
      busy={save.isPending}
      problem={save.error && text.problem[problemOf(save.error)]}
      onClose={onClose}
      onSave={save.mutate}
    >
      <label>
        {t.priceOf}
        <input
          name="price"
          type="number"
          min={0}
          max={1_000_000}
          defaultValue={plan.price}
          required
        />
      </label>
      {LIMITS.map((what) => (
        <label key={what}>
          {t.most[what]}
          <input
            name={what}
            type="number"
            min={1}
            max={1_000_000}
            defaultValue={plan[what] ?? ''}
            placeholder={t.noLimit}
          />
        </label>
      ))}
      <p>{t.limitHelp}</p>
    </Panel>
  );
}

/** What a company said about itself when it registered. */
function Registered({ company: c }: { company: Company }) {
  const text = useText();
  const t = text.register;
  const lines = [
    [t.licence, c.licence],
    [t.trn, c.trn],
    [text.orders.phone, c.phone],
    [t.street, c.address && text.join(c.address, text.place(c.depot))],
  ];
  return (
    <fieldset>
      <legend>{text.companies.registered}</legend>
      {lines.map(
        ([name, value]) =>
          value && (
            <p key={name}>
              {name}
              <b dir="auto">{value}</b>
            </p>
          ),
      )}
    </fieldset>
  );
}

const MONTHS = [1, 3, 6, 12];

/** What a company has paid so far, and a new payment, which moves the end of its subscription. */
function Payments({
  company,
  price,
  onDone,
}: {
  company: Company;
  price: number;
  onDone: (note: Note) => void;
}) {
  const text = useText();
  const t = text.companies;
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState(price);
  const path = `companies/${company.id}/payments`;
  const { data } = useQuery({ queryKey: [path], queryFn: () => api<Payment[]>(path) });
  const send = useMutation({
    mutationFn: (back?: number) =>
      back
        ? api<{ id: number }>(`${path}/${back}`, 'DELETE')
        : api<{ id: number }>(path, 'POST', { months, amount }),
    onSuccess: ({ id }, back) => {
      onDone(
        back
          ? { text: t.takenBack }
          : { text: t.received(company.name, amount), undo: () => send.mutate(id) },
      );
      queries.invalidateQueries({ queryKey: [path] });
      queries.invalidateQueries({ queryKey: ['companies'] });
    },
    onError: (e) => onDone({ text: text.problem[problemOf(e)], problem: true }),
  });
  const right = Number.isInteger(amount) && amount >= 0 && amount <= 1_000_000;
  return (
    <fieldset>
      <legend>{t.payments}</legend>
      <label>
        {t.months}
        <select
          value={months}
          onChange={(e) => {
            setMonths(Number(e.target.value));
            setAmount(price * Number(e.target.value));
          }}
        >
          {MONTHS.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        {t.amount}
        <input
          type="number"
          min={0}
          max={1_000_000}
          value={Number.isNaN(amount) ? '' : amount}
          onChange={(e) => setAmount(e.target.valueAsNumber)}
        />
      </label>
      <button
        type="button"
        disabled={!right || send.isPending}
        onClick={() => send.mutate(undefined)}
      >
        {t.record}
      </button>
      {data?.length === 0 ? <p>{t.noPayments}</p> : <PaymentList payments={data ?? []} />}
    </fieldset>
  );
}

export function FirstPassword() {
  return (
    <label>
      {useText().lists.first}
      <input
        name="password"
        type="text"
        dir="ltr"
        autoComplete="off"
        minLength={12}
        maxLength={128}
        required
      />
    </label>
  );
}
