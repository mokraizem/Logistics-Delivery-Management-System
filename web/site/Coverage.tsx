import { animate } from 'animejs';
import { Children, useEffect, useRef, useState } from 'react';
import { DEPOT } from '../../shared/places.ts';
import { road } from '../../shared/roads.ts';
import { driveMinutes } from '../board/plan.ts';
import { useText } from '../lang.tsx';
import { CITY, draw, type LonLat, spot } from '../map/chart.ts';
import { DragPin, TOWNS } from '../map/DragPin.tsx';
import mapCss from '../map/map.module.css';
import { Pin, useChart } from '../map/use-chart.tsx';
import { Van } from '../scene/Scene.tsx';
import css from './site.module.css';

/** Room for the house that stands over the northernmost area, and for the buttons. */
const ALL = { padding: { top: 72, right: 24, bottom: 24, left: 24 }, duration: 0 };
/** Where we deliver, and how long the drive takes between any two areas. */
export function Coverage() {
  const text = useText();
  const t = text.site;
  const box = useRef<HTMLDivElement>(null);
  const map = useChart(box);
  const [from, setFrom] = useState(DEPOT);
  const [to, setTo] = useState('Deira');
  const [over, setOver] = useState<string | null>(null);
  const time = (a: string, b: string) => (a === b ? t.same : t.minutes(driveMinutes(a, b)));

  useEffect(() => {
    if (!map) return;
    // The wheel scrolls the page, and so does one finger; the buttons zoom.
    map.scrollZoom.disable();
    if (matchMedia('(pointer: coarse)').matches) map.dragPan.disable();
    map.fitBounds(CITY, ALL);
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const line = road(from, to).map((p): LonLat => [p.lon, p.lat]);
    const drawn = { points: 0 };
    const pen = animate(drawn, {
      points: line.length,
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1400,
      ease: 'inOutSine',
      onUpdate: () => draw(map, 'route', [line.slice(0, Math.ceil(drawn.points))]),
      onComplete: () => draw(map, 'route', [line]),
    });
    return () => {
      pen.pause();
    };
  }, [map, from, to]);

  const pick = (label: string, town: string, set: (town: string) => void) => (
    <select key={label} aria-label={label} value={town} onChange={(e) => set(e.target.value)}>
      {TOWNS.map((p) => (
        <option key={p} value={p}>
          {text.place(p)}
        </option>
      ))}
    </select>
  );

  return (
    <section>
      <h2>
        {Children.toArray(
          t.drives(
            pick(t.start, from, setFrom),
            pick(t.end, to, setTo),
            <output key="time">{time(from, to)}</output>,
          ),
        )}
      </h2>
      <p>{t.coverage}</p>
      <div className={`${mapCss.map} ${css.map}`}>
        <div ref={box} />
        {map && (
          <>
            {TOWNS.map((town) => (
              <Pin key={town} map={map} at={spot(town)}>
                <button
                  type="button"
                  className={css.area}
                  data-over={over === town || undefined}
                  onClick={() => setTo(town)}
                  onDoubleClick={() => map.easeTo({ center: spot(town), zoom: 13 })}
                >
                  {text.place(town)}
                  <small>{time(from, town)}</small>
                </button>
              </Pin>
            ))}
            <DragPin map={map} town={from} onOver={setOver} onDrop={setFrom} className={css.end}>
              <Van width={52} />
            </DragPin>
            <DragPin map={map} town={to} onOver={setOver} onDrop={setTo} className={css.end}>
              <svg width="38" height="36" viewBox="0 0 38 36" aria-hidden="true">
                <path d="M19 1L37 16h-4v18H5V16H1z" />
                <path d="M15 22h8v12h-8z" />
              </svg>
            </DragPin>
            <fieldset className={mapCss.zoom} aria-label={text.live.zoom}>
              <button
                type="button"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
              >
                {t.swap}
              </button>
              <button type="button" aria-label={text.live.closer} onClick={() => map.zoomIn()}>
                +
              </button>
              <button type="button" aria-label={text.live.further} onClick={() => map.zoomOut()}>
                −
              </button>
              <button type="button" onClick={() => map.fitBounds(CITY, { ...ALL, duration: 600 })}>
                {t.all}
              </button>
            </fieldset>
          </>
        )}
      </div>
    </section>
  );
}
