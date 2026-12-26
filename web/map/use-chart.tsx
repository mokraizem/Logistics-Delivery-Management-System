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
import { isDark } from '../appearance.ts';
import { useText } from '../lang.tsx';
import { type LonLat, makeChart } from './chart.ts';

const darkness = matchMedia('(prefers-color-scheme: dark)');

/** The map of Dubai in a box of the page, by day or by night. Nothing until it has loaded. */
export function useChart(
  box: RefObject<HTMLDivElement | null>,
  onArea: (inside: (at: LonLat) => boolean) => void = () => {},
) {
  const [map, setMap] = useState<MapLibre | null>(null);
  const [dark, setDark] = useState(isDark);
  const area = useRef(onArea);
  area.current = onArea;
  const { streets } = useText().live;
  useEffect(() => map?.getCanvas().setAttribute('aria-label', streets), [map, streets]);

  useEffect(() => {
    const change = () => setDark(isDark());
    darkness.addEventListener('change', change);
    return () => darkness.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!box.current) return;
    const made = makeChart(box.current, dark, (inside) => area.current(inside));
    made.once('load', () => setMap(made));
    return () => {
      setMap(null);
      made.remove();
    };
  }, [box, dark]);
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
