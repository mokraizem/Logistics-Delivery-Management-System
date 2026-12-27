import { useMutation } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
import type { FormEvent, ReactNode } from 'react';
import { api, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import { Password } from '../Password.tsx';
import sign from '../sign-in.module.css';

/** The sign-in service answers with a status, not with one of our own problems. */
async function ask(path: string, body: object) {
  const answer = await fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  return answer?.status ?? 503;
}

/** Asks for a link by email. */
export function Forgot() {
  const text = useText();
  const t = text.forgot;
  const send = useMutation({
    mutationFn: (email: string) => ask('request-password-reset', { email }),
  });
  const said =
    send.data === 200
      ? t.sent
      : send.data === 400
        ? t.noMail
        : send.data === 429
          ? text.signIn.slow
          : send.data && text.problem.failed;
  return (
    <Sign
      title={t.title}
      busy={send.isPending}
      submit={t.send}
      said={said}
      onSubmit={(form) => send.mutate(String(form.get('email')))}
    >
      <label>
        {text.signIn.email}
        <input name="email" type="email" dir="ltr" autoComplete="username" required />
      </label>
    </Sign>
  );
}

/** Where that link leads: the new password. */
export function Reset() {
  const text = useText();
  const t = text.forgot;
  const token = new URLSearchParams(useLocation().searchStr).get('token');
  const save = useMutation({
    mutationFn: (newPassword: string) => ask('reset-password', { token, newPassword }),
    // It signs out everywhere, here too.
    onSuccess: () => queries.resetQueries(),
  });
  const said =
    save.data === 200 ? t.changed : save.data === 400 ? t.old : save.data && text.problem.failed;
  return (
    <Sign
      title={t.fresh}
      busy={save.isPending || save.data === 200}
      submit={t.save}
      said={said}
      onSubmit={(form) => save.mutate(String(form.get('password')))}
    >
      <Password fresh />
    </Sign>
  );
}

/** Signed in, but the address is not confirmed yet. */
export function Confirm() {
  const text = useText();
  const t = text.forgot;
  const again = useMutation({ mutationFn: () => api('register/again', 'POST', {}) });
  return (
    <section className={sign.sign}>
      <h1>{t.confirm}</h1>
      <p>{t.confirmHelp}</p>
      <button type="button" onClick={() => queries.invalidateQueries({ queryKey: ['me'] })}>
        {t.done}
      </button>
      <button
        type="button"
        data-quiet
        disabled={again.isPending || again.isSuccess}
        onClick={() => again.mutate()}
      >
        {t.again}
      </button>
      <button
        type="button"
        data-quiet
        onClick={async () => {
          await api('auth/sign-out', 'POST', {});
          location.assign('/');
        }}
      >
        {t.other}
      </button>
      <p role="status">{again.isSuccess ? t.sentAgain : again.isError && text.problem.failed}</p>
    </section>
  );
}

function Sign({
  title,
  submit,
  busy,
  said,
  onSubmit,
  children,
}: {
  title: string;
  submit: string;
  busy: boolean;
  said: ReactNode;
  onSubmit: (form: FormData) => void;
  children: ReactNode;
}) {
  return (
    <form
      className={sign.sign}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
    >
      <h1>{title}</h1>
      {children}
      <button type="submit" disabled={busy}>
        {submit}
      </button>
      <Link to="/">{useText().forgot.back}</Link>
      <p role="status">{said}</p>
    </form>
  );
}
