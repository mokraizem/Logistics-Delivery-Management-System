import { animate } from 'animejs';
import type { Marker } from 'maplibre-gl';
import { useCallback, useEffect, useRef } from 'react';
import type { SavedOrder } from '../../shared/orders.ts';
import type { Live } from '../../shared/shipments.ts';
import { useText } from '../lang.tsx';
import { draw, type LonLat, spot } from '../map/chart.ts';
import mapCss from '../map/map.module.css';
import { Pin, useChart } from '../map/use-chart.tsx';
import { Van } from '../scene/Scene.tsx';
import css from './shipments.module.css';

/** The van and the road it still has ahead, on the streets of Dubai. */
export function Track({ live, order }: { live: Live; order: SavedOrder }) {
  const text = useText();
  const t = text.shipments;
  const box = useRef<HTMLDivElement>(null);
  const map = useChart(box);
  const pin = useRef<Marker | null>(null);
  const keep = useCallback((it: Marker | null) => {
    pin.current = it;
  }, []);
  const { lon, lat } = live;
  const home = spot(order.town);

  function show() {
    const all: LonLat[] = [[lon, lat], home, ...live.ahead];
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    map?.fitBounds([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], {
      ...{ padding: { top: 48, bottom: 32, left: 64, right: 64 }, maxZoom: 14, duration: 600 },
    });
  }
  // Once; afterwards the reader moves the map.
  useEffect(show, [map]);

  useEffect(() => {
    if (!map) return;
    draw(map, 'route', [[[lon, lat], ...live.ahead]]);
    const from = pin.current?.getLngLat();
    if (!from) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pin.current?.setLngLat([lon, lat]);
      return;
    }
    const at = { lon: from.lng, lat: from.lat };
    // As long as it takes until the next report, so the van never stands still in between.
    const drive = animate(at, {
      ...{ lon, lat, duration: 5000, ease: 'linear' },
      onUpdate: () => pin.current?.setLngLat([at.lon, at.lat]),
    });
    return () => {
      drive.pause();
    };
  }, [map, lon, lat, live.ahead]);

  return (
    <section className={`${mapCss.map} ${css.track}`} aria-label={t.map}>
      <div ref={box} />
      {map && (
        <>
          <Pin map={map} at={home}>
            <div className={mapCss.town} data-depot>
              <span>{text.place(order.town)}</span>
            </div>
          </Pin>
          <Pin map={map} at={[lon, lat]} front keep={keep}>
            <button type="button" className={css.onMap} title={t.arrives(live.left)} onClick={show}>
              <Van width={46} />
            </button>
          </Pin>
          <p>{t.arrives(live.left)}</p>
          <fieldset className={mapCss.zoom} aria-label={text.live.zoom}>
            <button type="button" aria-label={text.live.closer} onClick={() => map.zoomIn()}>
              +
            </button>
            <button type="button" aria-label={text.live.further} onClick={() => map.zoomOut()}>
              −
            </button>
            <button type="button" onClick={show}>
              {text.routes.whole}
            </button>
          </fieldset>
        </>
      )}
    </section>
  );
}
