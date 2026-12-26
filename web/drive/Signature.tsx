import { type Dispatch, type PointerEvent, type SetStateAction, useRef } from 'react';
import { SHEET } from '../../shared/orders.ts';
import { useText } from '../lang.tsx';
import css from './drive.module.css';

const inside = (n: number, end: number) => Math.round(Math.min(end, Math.max(0, n)));

/** A sheet to sign on. The strokes are kept as an SVG path, which stays sharp and is tiny. */
export function Signature({
  value,
  onSign,
}: {
  value: string;
  onSign: Dispatch<SetStateAction<string>>;
}) {
  const t = useText().drive;
  const last = useRef<string | null>(null);

  function point(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = inside(((e.clientX - box.left) / box.width) * SHEET.width, SHEET.width);
    const y = inside(((e.clientY - box.top) / box.height) * SHEET.height, SHEET.height);
    return `${x} ${y}`;
  }
  return (
    <div className={css.sheet}>
      <svg
        viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
        role="img"
        aria-label={t.sign}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = point(e);
          const at = last.current;
          onSign((path) => `${path}M${at}L${at}`);
        }}
        onPointerMove={(e) => {
          const next = point(e);
          if (last.current === null || next === last.current) return;
          last.current = next;
          onSign((path) => `${path}L${next}`);
        }}
        onLostPointerCapture={() => {
          last.current = null;
        }}
      >
        <path d="M16 92h288M18 78l8 8M26 78l-8 8" />
        <path d={value} />
      </svg>
      {value ? (
        <button type="button" onClick={() => onSign('')}>
          {t.clear}
        </button>
      ) : (
        <p>{t.signHelp}</p>
      )}
    </div>
  );
}
