import { useState } from 'react';
import { COMPANY_ROLES, type Person } from '../../shared/api.ts';
import { useMe } from '../api.ts';
import { clock } from '../board/plan.ts';
import { useText } from '../lang.tsx';
import { minutesOf } from '../orders/minutes.ts';
import { FirstPassword } from './Companies.tsx';
import { Lists, Panel } from './Lists.tsx';
import { useList } from './use-list.ts';

export function People() {
  const text = useText();
  const t = text.people;
  const me = useMe().id;
  const list = useList<Person>('people');
  const person = list.data.find((p) => p.id === list.open);

  return (
    <Lists
      {...t}
      note={list.note}
      open={list.open}
      onAdd={() => list.show('new')}
      onOpen={list.show}
      onMove={(id, role) => list.move(id, 'role', role, text.role)}
      lists={COMPANY_ROLES.map((id) => ({ id, name: text.role[id] }))}
      items={list.data.map((p) => ({
        id: p.id,
        list: p.role,
        name: p.name,
        detail: p.id === me ? t.you : p.email,
        alert: p.active ? undefined : t.closed,
        closed: !p.active,
      }))}
    >
      {list.open && (list.open === 'new' || person) && (
        <Panel
          key={list.open}
          title={person?.name ?? t.add}
          busy={list.busy}
          problem={list.problem}
          onClose={() => list.show(null)}
          onSave={(form) => {
            const { from, to, ...rest } = Object.fromEntries(form) as Record<string, string>;
            const body = {
              ...(rest as { name: string }),
              ...(from !== undefined && {
                capacity: Number(rest.capacity),
                shiftFrom: minutesOf(from),
                shiftTo: minutesOf(to),
              }),
            };
            list.submit(
              person && person.id !== me ? { ...body, active: form.has('active') } : body,
            );
          }}
        >
          <label>
            {text.lists.name}
            <input name="name" defaultValue={person?.name} minLength={2} maxLength={80} required />
          </label>
          {!person && (
            <label>
              {t.email}
              <input name="email" type="email" dir="ltr" required />
            </label>
          )}
          {person?.id !== me && <Role person={person} />}
          {!person && <FirstPassword />}
          {person && person.id !== me && (
            <label data-check>
              <input name="active" type="checkbox" defaultChecked={person.active} />
              {t.open}
            </label>
          )}
        </Panel>
      )}
    </Lists>
  );
}

/** The role, and for a driver what they drive and when. */
function Role({ person }: { person?: Person }) {
  const text = useText();
  const t = text.people;
  const [role, setRole] = useState<string>(person?.role ?? 'dispatcher');
  return (
    <>
      <label>
        {t.role}
        <select name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {COMPANY_ROLES.map((r) => (
            <option key={r} value={r}>
              {text.role[r]}
            </option>
          ))}
        </select>
      </label>
      {role === 'driver' && (
        <>
          <label>
            {t.vehicle}
            <input name="vehicle" dir="auto" defaultValue={person?.vehicle} maxLength={40} />
          </label>
          <label>
            {t.capacity}
            <input
              name="capacity"
              type="number"
              min={0}
              max={40000}
              defaultValue={person?.capacity ?? 1200}
              required
            />
          </label>
          <label>
            {t.from}
            <input
              name="from"
              type="time"
              defaultValue={clock(person?.shiftFrom ?? 480)}
              required
            />
          </label>
          <label>
            {t.to}
            <input name="to" type="time" defaultValue={clock(person?.shiftTo ?? 1020)} required />
          </label>
        </>
      )}
    </>
  );
}
