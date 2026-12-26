import { useState } from 'react';
import css from './together.module.css';

/** Whole numbers that only say something together: all of them, or none. */
export function Together<K extends string>({
  title,
  fields,
  values,
}: {
  title: string;
  fields: Record<K, string>;
  values: Record<K, number> | null | undefined;
}) {
  const [some, setSome] = useState(!!values);
  return (
    <fieldset
      className={css.together}
      data-wide
      onChange={(e) =>
        setSome([...e.currentTarget.querySelectorAll('input')].some((i) => i.value !== ''))
      }
    >
      <legend>{title}</legend>
      {(Object.keys(fields) as K[]).map((name) => (
        <label key={name}>
          {fields[name]}
          <input
            name={name}
            type="number"
            min={1}
            max={name === 'pieces' ? 60 : 2000}
            defaultValue={values?.[name]}
            required={some}
          />
        </label>
      ))}
    </fieldset>
  );
}

export function together<K extends string>(form: FormData, names: readonly K[]) {
  if (names.every((n) => !form.get(n))) return null;
  return Object.fromEntries(names.map((n) => [n, Number(form.get(n))])) as Record<K, number>;
}
