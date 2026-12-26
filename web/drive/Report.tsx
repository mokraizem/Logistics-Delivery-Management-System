import { type ReactNode, useState } from 'react';
import { REASONS } from '../../shared/orders.ts';
import { useText } from '../lang.tsx';
import css from './drive.module.css';
import { shrink } from './photo.ts';
import { Signature } from './Signature.tsx';

export type Told = { to: 'delivered' | 'held'; note?: string; signature?: string; photo?: string };

const intoView = (form: HTMLFormElement | null) => form?.scrollIntoView({ block: 'nearest' });

/** What the driver tells the office at the door: who took it, or what went wrong. */
export function Report({
  to,
  busy,
  onSend,
  onCancel,
  children,
}: {
  to: Told['to'];
  busy: boolean;
  onSend: (told: Told) => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const text = useText();
  const t = text.drive;
  const [signature, setSignature] = useState('');
  const [photo, setPhoto] = useState('');
  const [bad, setBad] = useState(false);
  const [over, setOver] = useState(false);

  const take = (file?: File) => {
    if (!file) return;
    shrink(file).then(
      (url) => {
        setPhoto(url);
        setBad(false);
      },
      () => setBad(true),
    );
  };
  const delivered = to === 'delivered';
  return (
    <form
      ref={intoView}
      className={css.report}
      aria-label={delivered ? t.deliver : t.trouble}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const word = (name: string) => String(form.get(name) ?? '').trim();
        const note = delivered
          ? word('receiver')
          : [word('reason'), word('more')].filter(Boolean).join('. ');
        onSend({
          to,
          note: note || undefined,
          signature: (delivered && signature) || undefined,
          photo: photo || undefined,
        });
      }}
    >
      {delivered ? (
        <>
          <label>
            {t.receiver}
            <input
              name="receiver"
              dir="auto"
              autoComplete="off"
              minLength={2}
              maxLength={80}
              required={!photo || Boolean(signature)}
            />
          </label>
          <Signature value={signature} onSign={setSignature} />
        </>
      ) : (
        <>
          <fieldset>
            <legend>{t.what}</legend>
            {REASONS.map((r) => (
              <label key={r}>
                <input type="radio" name="reason" value={r} required />
                <span>{text.reason[r]}</span>
              </label>
            ))}
          </fieldset>
          <label>
            {t.more}
            <textarea name="more" rows={2} maxLength={250} dir="auto" />
          </label>
        </>
      )}
      <label
        className={css.photo}
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files[0]);
        }}
      >
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => take(e.currentTarget.files?.[0])}
        />
        {photo ? (
          <img src={photo} alt="" />
        ) : (
          <svg width="28" height="24" viewBox="0 0 28 24" aria-hidden="true">
            <path d="M2 6h6l2-4h8l2 4h6v16H2z" />
            <circle cx="14" cy="13" r="5" />
          </svg>
        )}
        <span>
          <b>{photo ? t.another : t.photo}</b> <small>{t.drop}</small>
        </span>
      </label>
      {bad && <p role="alert">{t.notPhoto}</p>}
      {delivered && !photo && <p>{t.proof}</p>}
      {children}
      <button type="submit" data-main disabled={busy || (delivered && !photo && !signature)}>
        {delivered ? t.confirm : t.report}
      </button>
      <button type="button" onClick={onCancel}>
        {text.lists.cancel}
      </button>
    </form>
  );
}
