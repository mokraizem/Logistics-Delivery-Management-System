import type { Map as MapLibre, Marker } from 'maplibre-gl';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { PLACES } from '../../shared/places.ts';
import { meters } from '../../shared/roads.ts';
import { spot } from './chart.ts';
import { Pin } from './use-chart.tsx';

export const TOWNS = Object.keys(PLACES);
const nearest = ({ lng: lon, lat }: { lng: number; lat: number }) => {
  const far = (town: string) => {
    const [x, y] = spot(town);
    return meters({ lon, lat }, { lon: x, lat: y });
  };
  return TOWNS.reduce((best, town) => (far(town) < far(best) ? town : best));
};

/** Something that stands in an area and can be dragged to another one. The page also offers a list for it. */
export function DragPin({
  map,
  town,
  onOver,
  onDrop,
  className,
  children,
}: {
  map: MapLibre;
  town: string;
  onOver: (town: string | null) => void;
  onDrop: (town: string) => void;
  className?: string | undefined;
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
      <div className={className}>{children}</div>
    </Pin>
  );
}
