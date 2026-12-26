import { type Company, PLANS, today } from '../../shared/api.ts';
import { useText } from '../lang.tsx';
import { Lists, Panel } from './Lists.tsx';
import { District } from './Places.tsx';
import { useList } from './use-list.ts';

export function Companies() {
  const text = useText();
  const t = text.companies;
  const list = useList<Company>('companies');
  const day = new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'UTC' });

  const company = list.data.find((c) => c.id === list.open);

  return (
    <Lists
      {...t}
      note={list.note}
      ground="street"
      place={(_, props) => (
        <District {...props} size={(id) => list.data.find((c) => c.id === id)?.people ?? 0} />
      )}
      open={list.open}
      onAdd={() => list.show('new')}
      onOpen={list.show}
      onMove={(id, plan) => list.move(id, 'plan', plan, text.plan)}
      lists={PLANS.map((id) => ({ id, name: text.plan[id] }))}
      items={list.data.map((c) => {
        const date = day.format(new Date(c.paidUntil));
        const ended = c.paidUntil < today();
        return {
          id: c.id,
          list: c.plan,
          name: c.name,
          detail: `${t.people(c.people)}${ended ? '' : `. ${t.paidUntil(date)}`}`,
          alert: c.active ? (ended ? t.ended(date) : undefined) : t.closed,
          closed: !c.active || ended,
        };
      })}
    >
      {list.open && (list.open === 'new' || company) && (
        <Panel
          key={list.open}
          title={company?.name ?? t.add}
          busy={list.busy}
          problem={list.problem}
          onClose={() => list.show(null)}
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
                {t.until}
                <input name="paidUntil" type="date" defaultValue={company.paidUntil} required />
              </label>
              <label data-check>
                <input name="active" type="checkbox" defaultChecked={company.active} />
                {t.open}
              </label>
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
