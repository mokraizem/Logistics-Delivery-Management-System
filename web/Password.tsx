import { useState } from 'react';
import { useText } from './lang.tsx';
import css from './sign-in.module.css';

/** The password on the signs of the main page. `fresh` is one that somebody makes up now. */
export function Password({ fresh }: { fresh?: boolean }) {
  const text = useText();
  const t = text.signIn;
  const [shown, setShown] = useState(false);
  return (
    <label>
      {fresh ? text.register.password : t.password}
      <span className={css.password}>
        <input
          name="password"
          type={shown ? 'text' : 'password'}
          dir="ltr"
          autoComplete={fresh ? 'new-password' : 'current-password'}
          {...(fresh && { minLength: 12, maxLength: 128 })}
          required
        />
        <button type="button" onClick={() => setShown(!shown)}>
          {shown ? t.hide : t.show}
        </button>
      </span>
    </label>
  );
}
