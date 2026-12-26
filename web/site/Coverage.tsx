import { animate } from 'animejs';
import type { Map as MapLibre, Marker } from 'maplibre-gl';
import { Children, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { DEPOT, PLACES } from '../../shared/places.ts';
import { meters, road } from '../../shared/roads.ts';
import { driveMinutes } from '../board/plan.ts';
import { useText } from '../lang.tsx';
import { CITY, draw, type LonLat, spot } from '../map/chart.ts';
import mapCss from '../map/map.module.css';
import { Pin, useChart } from '../map/use-chart.tsx';
import { Van } from '../scene/Scene.tsx';
import css from './site.module.css';

/** Room for the house that stands over the northernmost area, and for the buttons. */
const ALL = { padding: { top: 72, right: 24, bottom: 24, left: 24 }, duration: 0 };
const TOWNS = Object.keys(PLACES);
const nearest = ({ lng: lon, lat }: { lng: number; lat: number }) => {
  const far = (town: string) => {
    const [x, y] = spot(town);
    return meters({ lon, lat }, { lon: x, lat: y });
  };
  return TOWNS.reduce((best, town) => (far(town) < far(best) ? town : best));
};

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
            <End map={map} town={from} onOver={setOver} onDrop={setFrom}>
              <Van width={52} />
            </End>
            <End map={map} town={to} onOver={setOver} onDrop={setTo}>
              <svg width="38" height="36" viewBox="0 0 38 36" aria-hidden="true">
                <path d="M19 1L37 16h-4v18H5V16H1z" />
                <path d="M15 22h8v12h-8z" />
              </svg>
            </End>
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

/** One end of the drive, to be dragged to another area. The lists in the sentence do the same. */
function End({
  map,
  town,
  onOver,
  onDrop,
  children,
}: {
  map: MapLibre;
  town: string;
  onOver: (town: string | null) => void;
  onDrop: (town: string) => void;
  children: ReactNode;
}) {
  const [pin, setPin] = useState<Marker | null>(null);
  const keep = useCallback((it: Marker | null) => setPin(it), []);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  useEffect(() => {
    pin?.setLngLat(spot(town));
  }, [pin, town]);
  useEffect(() => {
    if (!pin) return;
    pin.setDraggable(true);
    const move = () => onOver(nearest(pin.getLngLat()));
    const end = () => {
      const to = nearest(pin.getLngLat());
      pin.setLngLat(spot(to));
      onOver(null);
      drop.current(to);
    };
    pin.on('drag', move);
    pin.on('dragend', end);
    return () => {
      pin.off('drag', move);
      pin.off('dragend', end);
    };
  }, [pin, onOver]);
  return (
    <Pin map={map} at={spot(town)} front keep={keep}>
      <div className={css.end}>{children}</div>
    </Pin>
  );
}
