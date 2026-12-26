import { Link } from '@tanstack/react-router';
import { COMPANY_ROLES, type Person } from '../../shared/api.ts';
import { useMe } from '../api.ts';
import { useText } from '../lang.tsx';
import { FirstPassword } from './Companies.tsx';
import { Lists, Panel } from './Lists.tsx';
import { Station } from './Places.tsx';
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
      ground="rail"
      place={(role, props) => (
        <Station
          {...props}
          here={role === (list.data.find((p) => p.id === props.lit)?.role ?? COMPANY_ROLES[0])}
        />
      )}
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
            const body = Object.fromEntries(form) as { name: string };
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
          {person?.id !== me && (
            <label>
              {t.role}
              <select name="role" defaultValue={person?.role ?? 'dispatcher'}>
                {COMPANY_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {text.role[r]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {person?.role === 'driver' && <Link to="/fleet">{t.fleet}</Link>}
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
