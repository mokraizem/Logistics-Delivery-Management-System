import {
  type GeoJSONSource,
  type LayerSpecification,
  type LngLatBoundsLike,
  Map as MapLibre,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { PLACES } from '../../shared/places.ts';
import dubaiUrl from './dubai.json?url';
import streets1 from './streets-1.json?url';
import streets2 from './streets-2.json?url';
import streets3 from './streets-3.json?url';
import tallUrl from './tall.json?url';

setWorkerUrl(workerUrl);

export type LonLat = [lon: number, lat: number];

/** The areas we deliver to, with room for their names. */
export const CITY: LngLatBoundsLike = [
  [55.06, 24.965],
  [55.45, 25.325],
];

/** Room for the controls that float over the map. */
export const EDGE = { top: 32, right: 24, bottom: 88, left: 24 };

const LIGHT = {
  land: '#e8e9ea',
  water: '#c6dcec',
  green: '#d3e2d0',
  street: '#f4f4f5',
  road: '#ffffff',
  edge: '#cfd2d6',
  motorway: '#9db7df',
  metro: '#a3a7ae',
  route: '#1c4fa8',
  trail: '#1c1d1f',
  tower: '#c3d1da',
  pane: '#8fb0c6',
  roof: '#a9bac6',
  high: '#8fc0e4',
  low: '#e2ecf0',
  lit: '#8fb0c6', // the rooms where someone stays after dark
};
const DARK: typeof LIGHT = {
  land: '#1f2022',
  water: '#15222e',
  green: '#22301f',
  street: '#2a2b2e',
  road: '#393b3f',
  edge: '#17181a',
  motorway: '#3f5a8a',
  metro: '#55585d',
  route: '#8db4f5',
  trail: '#f1f1f2',
  tower: '#3b4d6b',
  pane: '#24334d',
  roof: '#566b8e',
  high: '#0d1528',
  low: '#2c3c58',
  lit: '#ffd48a',
};

/** Those colors at an hour, 0 is day and 1 is night. */
function colorsAt(t: number) {
  const part = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16);
  const mix = (a: string, b: string) =>
    `rgb(${[1, 3, 5].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)).join(', ')})`;
  return Object.fromEntries(
    Object.entries(LIGHT).map(([k, day]) => [k, mix(day, DARK[k as keyof typeof LIGHT])]),
  ) as typeof LIGHT;
}
const skyOf = (c: typeof LIGHT) => ({
  'sky-color': c.high,
  'horizon-color': c.low,
  'fog-color': c.low,
  'sky-horizon-blend': 0.7,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.75,
});
/** Which color each layer has. */
const PAINT: Record<string, keyof typeof LIGHT> = {
  ...{ land: 'land', green: 'green', water: 'water', rail: 'metro', route: 'route' },
  ...{ tertiary: 'road', secondary: 'road', trunk: 'road', motorway: 'motorway', trail: 'trail' },
  ...{ 'secondary edge': 'edge', 'trunk edge': 'edge', 'motorway edge': 'edge' },
  ...{ [streets1]: 'street', [streets2]: 'street', [streets3]: 'street', roofs: 'roof' },
};

const nothing = { type: 'FeatureCollection' as const, features: [] };
const wide = (at10: number, at16: number) =>
  ['interpolate', ['exponential', 1.6], ['zoom'], 10, at10, 16, at16] as unknown as number;

/** A piece of a front, four windows wide and four floors high, that repeats around every tower. */
function front(c: typeof LIGHT) {
  const size = 64;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
  const pen = sheet.getContext('2d') as CanvasRenderingContext2D;
  pen.fillStyle = c.tower;
  pen.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) {
    const [x, y] = [(i % 4) * 16, (i >> 2) * 16];
    pen.fillStyle = (i * 7) % 5 < 2 ? c.lit : c.pane;
    pen.fillRect(x + 4, y + 4, 8, 9);
    pen.fillStyle = 'rgb(20 40 66 / 0.16)';
    pen.fillRect(x, y + 14, 16, 2);
  }
  return pen.getImageData(0, 0, size, size);
}

export function makeChart(
  container: HTMLElement,
  start: number,
  onArea: (inside: (at: LonLat) => boolean) => void,
) {
  let c = colorsAt(start);
  const line = (id: string, color: string, width: number, extra = {}): LayerSpecification => ({
    id,
    type: 'line',
    source: 'dubai',
    filter: ['==', ['get', 'kind'], id.replace(' edge', '')],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width, ...extra },
  });
  const area = (id: string, color: string): LayerSpecification => ({
    id,
    type: 'fill',
    source: 'dubai',
    filter: ['==', ['get', 'kind'], id],
    paint: { 'fill-color': color },
  });
  const drawn = (id: string, color: string, width: number, extra = {}): LayerSpecification => ({
    id,
    type: 'line',
    source: id,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width, ...extra },
  });

  const map = new MapLibre({
    container,
    bounds: CITY,
    fitBoundsOptions: { padding: EDGE },
    maxBounds: [
      [54.9, 24.8],
      [55.6, 25.4],
    ],
    maxZoom: 17,
    maxPitch: 75,
    // A double click means something else on a vehicle, so the page decides.
    doubleClickZoom: false,
    boxZoom: {
      boxZoomEnd: (map, a, b) => {
        const [x, y] = [
          [Math.min(a.x, b.x), Math.max(a.x, b.x)],
          [Math.min(a.y, b.y), Math.max(a.y, b.y)],
        ] as [LonLat, LonLat];
        onArea((at) => {
          const p = map.project(at);
          return p.x >= x[0] && p.x <= x[1] && p.y >= y[0] && p.y <= y[1];
        });
      },
    },
    attributionControl: { compact: false },
    style: {
      version: 8,
      sources: {
        dubai: {
          type: 'geojson',
          data: dubaiUrl,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>',
        },
        trail: { type: 'geojson', data: nothing },
        route: { type: 'geojson', data: nothing },
      },
      // Tilted, the map ends at the same sky as the other pages.
      light: { anchor: 'viewport', color: '#ffffff', intensity: 0.22 },
      sky: skyOf(c),
      layers: [
        { id: 'land', type: 'background', paint: { 'background-color': c.land } },
        area('green', c.green),
        area('water', c.water),
        line('tertiary', c.road, wide(0.4, 9)),
        line('secondary edge', c.edge, wide(1.2, 14)),
        line('trunk edge', c.edge, wide(2, 17)),
        line('secondary', c.road, wide(0.7, 12)),
        line('trunk', c.road, wide(1.3, 15)),
        line('motorway edge', c.edge, wide(2.2, 20)),
        line('motorway', c.motorway, wide(1.4, 17)),
        line('rail', c.metro, wide(1, 3), { 'line-dasharray': [3, 2] }),
        drawn('route', c.route, wide(4, 9)),
        drawn('trail', c.trail, wide(2, 4), { 'line-dasharray': [0.1, 2] }),
      ],
    },
  });
  map.touchPitch.disable();

  // Small streets and towers matter only from close by, so they wait until someone gets there.
  map.on('zoomend', () => {
    if (map.getZoom() < 12.5 || map.getSource('tall')) return;
    for (const url of [streets1, streets2, streets3]) {
      map.addSource(url, { type: 'geojson', data: url });
      map.addLayer(
        {
          id: url,
          type: 'line',
          source: url,
          minzoom: 12.5,
          paint: { 'line-color': c.street, 'line-width': wide(0.3, 7) },
        },
        'tertiary',
      );
    }
    // Every building of 45 meters and more, as high as it really is.
    map.addImage('front', front(c), { pixelRatio: 2 });
    map.addSource('tall', { type: 'geojson', data: tallUrl });
    map.addLayer({
      id: 'tall',
      type: 'fill-extrusion',
      source: 'tall',
      minzoom: 12.5,
      paint: {
        'fill-extrusion-color': c.tower,
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, ['get', 'h']],
        // The picture brings its own color: a front with windows, lit here and there after dark.
        'fill-extrusion-pattern': 'front',
      },
    });
    // A roof over it, or the windows would go on there.
    map.addLayer({
      id: 'roofs',
      type: 'fill-extrusion',
      source: 'tall',
      minzoom: 13.5,
      paint: {
        'fill-extrusion-color': c.roof,
        'fill-extrusion-base': ['get', 'h'],
        'fill-extrusion-height': ['+', ['get', 'h'], 3],
      },
    });
  });
  map.on('dblclick', (e) => {
    if (e.originalEvent.target === map.getCanvas())
      map.easeTo({ zoom: map.getZoom() + 1, around: e.lngLat });
  });
  function setTime(t: number) {
    c = colorsAt(t);
    for (const { id, type } of map.getStyle().layers) {
      const color = PAINT[id];
      if (color) map.setPaintProperty(id, `${type}-color` as 'line-color', c[color]);
    }
    map.setSky(skyOf(c));
    if (map.hasImage('front')) map.updateImage('front', front(c));
  }
  return { map, setTime };
}

export function draw(map: MapLibre, what: 'route' | 'trail', lines: LonLat[][]) {
  map.getSource<GeoJSONSource>(what)?.setData({
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: lines },
  });
}

export const spot = (town: string): LonLat => {
  const [lat, lon] = PLACES[town]?.at ?? [0, 0];
  return [lon, lat];
};
