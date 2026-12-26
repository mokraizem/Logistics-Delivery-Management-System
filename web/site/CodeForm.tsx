import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { readCode, showCode } from '../../shared/tracking.ts';
import { useText } from '../lang.tsx';
import css from './site.module.css';

/** One field and one button: the answer is one step away. */
export function CodeForm({ code = '' }: { code?: string }) {
  const t = useText().site;
  const go = useNavigate();
  const [bad, setBad] = useState(false);
  return (
    <form
      className={css.code}
      onSubmit={(e) => {
        e.preventDefault();
        const typed = readCode(String(new FormData(e.currentTarget).get('code')));
        setBad(!typed);
        if (typed) go({ to: '/track/$code', params: { code: showCode(typed) } });
      }}
    >
      <label>
        {t.code}
        <input
          key={code}
          name="code"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="7F3A-92C1-B04E"
          maxLength={40}
          required
          defaultValue={code}
          aria-describedby="code-problem"
        />
      </label>
      <button type="submit">{t.find}</button>
      <p role="alert" id="code-problem">
        {bad && t.badCode}
      </p>
    </form>
  );
}
