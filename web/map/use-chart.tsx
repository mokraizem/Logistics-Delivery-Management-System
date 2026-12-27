import { type Map as MapLibre, Marker } from 'maplibre-gl';
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { night } from '../appearance.ts';
import { useText } from '../lang.tsx';
import { type LonLat, makeChart } from './chart.ts';

/** The map of Dubai in a box of the page, by day or by night. Nothing until it has loaded. */
export function useChart(
  box: RefObject<HTMLDivElement | null>,
  onArea: (inside: (at: LonLat) => boolean) => void = () => {},
) {
  const [map, setMap] = useState<MapLibre | null>(null);
  const area = useRef(onArea);
  area.current = onArea;
  const { streets } = useText().live;
  useEffect(() => map?.getCanvas().setAttribute('aria-label', streets), [map, streets]);

  useEffect(() => {
    if (!box.current) return;
    const { map: made, setTime } = makeChart(box.current, night.get(), (inside) =>
      area.current(inside),
    );
    let stop = () => {};
    made.once('load', () => {
      setMap(made);
      // Every fiftieth of the way is enough: it fades from one to the next by itself.
      let step = Math.round(night.get() * 50);
      setTime(step / 50);
      stop = night.on('change', (t) => {
        if (Math.round(t * 50) === step) return;
        step = Math.round(t * 50);
        setTime(step / 50);
      });
    });
    return () => {
      stop();
      setMap(null);
      made.remove();
    };
  }, [box]);
  return map;
}

/** Puts something from the page at a place on the map. */
export function Pin({
  map,
  at: [lon, lat],
  front,
  keep,
  children,
}: {
  map: MapLibre;
  at: LonLat;
  front?: boolean;
  keep?: (pin: Marker | null) => void;
  children: ReactNode;
}) {
  const [pin] = useState(
    () => new Marker({ element: document.createElement('div'), anchor: 'center' }),
  );
  // Whoever keeps the pin also moves it.
  const start = useRef({ lon, lat, front, keep });
  useLayoutEffect(() => {
    const { lon, lat, front, keep } = start.current;
    pin.setLngLat([lon, lat]).addTo(map);
    if (front) pin.getElement().style.zIndex = '1';
    keep?.(pin);
    return () => {
      keep?.(null);
      pin.remove();
    };
  }, [map, pin]);
  return createPortal(children, pin.getElement());
}
