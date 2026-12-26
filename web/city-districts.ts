import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  type Scene,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bricks, dye, type Part } from './city-details.ts';

/** A block without buildings of its own. */
export type Ground = { x: number; z: number; kind: 'park' | 'pitch' | 'mosque' | 'cars' };
type Streets = { block: number; far: number; back: number; south: readonly [number, number] };

const PAINT = ['#f4f5f3', '#c5d4de', '#4f93d1', '#d9665b', '#3f4a55', '#e0b13a'];
const DRONES = 7;

/** What lies between the buildings: parks, pitches, mosques, parked cars, marks on the streets, drones. */
export function addDistricts(scene: Scene, grounds: Ground[], s: Streets) {
  const mixed = new MeshLambertMaterial({ vertexColors: true });
  const dummy = new Object3D();
  type Spot = { x: number; y?: number; z: number; w: number; h: number; d: number; turn?: number };
  const many = (shape: BufferGeometry, all: (Spot & { color?: string })[], shadow = true) => {
    const mesh = new InstancedMesh(shape, mixed, all.length);
    all.forEach((b, i) => {
      dummy.position.set(b.x, b.y ?? 0, b.z);
      dummy.rotation.set(0, b.turn ?? 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new Color(b.color ?? '#ffffff'));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  /** The same number for the same place, so the city looks alike every time. */
  const luck = (x: number, z: number) =>
    Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

  // ---- Streets: broken lines, crossings, parked cars, trees ----
  const lines: (Spot & { color?: string })[] = [];
  const cars: (Spot & { color?: string })[] = [];
  const trees: Spot[] = [];
  const spans = [[s.back, 0] as const, s.south];
  const edge = s.far * s.block;
  const kerb = (x: number, z: number, along: boolean) => {
    const l = luck(x, z);
    const [px, pz] = along ? [x, z + (l > 0.5 ? 0.42 : -0.42)] : [x + (l > 0.5 ? 0.42 : -0.42), z];
    if (l < 0.3 || l > 0.75)
      cars.push({
        ...{ x: px, z: pz, w: 0.74, h: 0.8, d: 0.62, turn: along ? 0 : Math.PI / 2 },
        color: PAINT[Math.floor(l * 997) % PAINT.length],
      });
    else if (l < 0.52)
      trees.push({
        ...{ x: along ? x : x + 0.78, z: along ? z + 0.78 : z },
        ...{ w: 0.34, h: 0.34 + l * 0.3, d: 0.34 },
      });
  };
  for (const [from, to] of spans) {
    for (let z = from; z <= to; z += s.block)
      for (let x = -edge; x < edge; x += s.block) {
        for (const at of [1.5, 2.5, 3.5]) lines.push({ x: x + at, z, w: 0.5, h: 0.01, d: 0.05 });
        for (const at of [1.7, 3.2]) kerb(x + at, z, true);
        // Stripes to walk over, at every second corner.
        if (luck(x, z) < 0.5)
          for (const k of [-2, -1, 0, 1, 2])
            lines.push({ x: x + 0.8, z: z + k * 0.2, w: 0.32, h: 0.01, d: 0.1 });
      }
    for (let x = -edge; x <= edge; x += s.block)
      for (let z = from; z < to; z += s.block) {
        for (const at of [1.5, 2.5, 3.5]) lines.push({ x, z: z + at, w: 0.05, h: 0.01, d: 0.5 });
        for (const at of [1.7, 3.2]) kerb(x, z + at, false);
      }
  }

  // ---- Parks, pitches, mosques, car parks ----
  const still: BufferGeometry[] = [];
  for (const { x, z, kind } of grounds) {
    const at = (all: Part[]) =>
      still.push(...bricks(all.map(([a, y, b, ...more]) => [x + a, y, z + b, ...more])));
    if (kind === 'park') {
      at([
        [0, -0.02, 0, 3.7, 0.05, 3.7, '#8fb679'],
        [0, 0.02, 0, 0.35, 0.02, 3.7, '#e6dcc3'],
        [0, 0.02, 0.5, 3.7, 0.02, 0.35, '#e6dcc3'],
        [-1.6, 0, 1.5, 0.5, 0.12, 0.16, '#8a6b45'],
        [0.5, 0, -1.3, 0.5, 0.12, 0.16, '#8a6b45'],
      ]);
      still.push(
        dye(new CylinderGeometry(0.62, 0.66, 0.12, 20).translate(x - 1, 0.06, z - 0.8), '#e9ecec'),
        dye(new CylinderGeometry(0.52, 0.52, 0.02, 20).translate(x - 1, 0.13, z - 0.8), '#6fb4d3'),
        dye(new CylinderGeometry(0.05, 0.09, 0.5, 8).translate(x - 1, 0.35, z - 0.8), '#ffffff'),
      );
      for (let i = 0; i < 9; i++) {
        const [a, b] = [luck(x + i, z), luck(z, x + i)];
        trees.push({
          x: x + (a > 0.5 ? 0.5 + a : -1.7 + a * 1.6),
          z: z + (b > 0.6 ? 0.6 + b : 0.9 - b * 0.5 - (a > 0.5 ? 2.2 * b : 0)),
          ...{ w: 0.42 + a * 0.24, h: 0.5 + b * 0.3, d: 0.42 + a * 0.24 },
        });
      }
    } else if (kind === 'pitch') {
      const white = '#ffffff';
      at([
        [0, -0.02, 0, 3.7, 0.04, 2.7, '#6da568'],
        ...[-1.25, 0, 1.25].map((a): Part => [a, 0.021, 0, 0.6, 0.004, 2.5, '#7bb375']),
        [0, 0.02, 1.2, 3.4, 0.012, 0.05, white],
        [0, 0.02, -1.2, 3.4, 0.012, 0.05, white],
        ...[-1.7, 0, 1.7].map((a): Part => [a, 0.02, 0, 0.05, 0.012, 2.4, white]),
        ...[-1.75, 1.75].flatMap((a): Part[] => [
          [a, 0, -0.35, 0.05, 0.34, 0.05, white],
          [a, 0, 0.35, 0.05, 0.34, 0.05, white],
          [a, 0.34, 0, 0.05, 0.05, 0.75, white],
        ]),
        ...[-1.7, 1.7].flatMap((a): Part[] => [
          [a, 0, 1.6, 0.07, 2, 0.07, '#9aa1a7'],
          [a, 2, 1.6, 0.6, 0.24, 0.1, '#f6f1d8'],
        ]),
        [0, 0, -1.65, 3, 0.2, 0.3, '#c9d3da'],
        [0, 0.2, -1.8, 3, 0.2, 0.3, '#aebdc8'],
      ]);
    } else if (kind === 'mosque') {
      const stone = '#f3eee1';
      at([
        [0, 0, 0, 3.8, 0.08, 3.8, '#dcd5c3'],
        [0, 0.08, -0.4, 2.3, 1.1, 2.1, stone],
        [0, 1.18, -0.4, 2.4, 0.1, 2.2, '#e3dcc8'],
        [0, 0.08, 1, 1.6, 0.7, 0.7, stone],
        ...[-0.5, 0, 0.5].map((a): Part => [a, 0.08, 1.36, 0.3, 0.5, 0.02, '#4c6b7d']),
      ]);
      still.push(
        dye(new CylinderGeometry(0.72, 0.72, 0.24, 24).translate(x, 1.4, z - 0.4), stone),
        dye(
          new SphereGeometry(0.74, 24, 12, 0, 7, 0, Math.PI / 2).translate(x, 1.5, z - 0.4),
          '#7fb0a4',
        ),
        dye(new ConeGeometry(0.05, 0.4, 8).translate(x, 2.4, z - 0.4), '#d9b14c'),
      );
      for (const side of [-1, 1])
        still.push(
          ...[
            [0.13, 0.16, 2.9, 1.45],
            [0.22, 0.22, 0.12, 2.3],
            [0.1, 0.1, 0.5, 3.1],
          ].map(([a, b, h, y]) =>
            dye(
              new CylinderGeometry(a, b, h, 12).translate(x + side * 1.5, y as number, z + 1.3),
              stone,
            ),
          ),
          dye(new ConeGeometry(0.15, 0.44, 12).translate(x + side * 1.5, 3.55, z + 1.3), '#7fb0a4'),
        );
    } else {
      at([[0, -0.02, 0, 3.7, 0.03, 3.7, '#83888e']]);
      for (let i = 0; i < 16; i++) {
        const [a, b] = [x - 1.5 + (i % 8) * 0.43, z + (i < 8 ? -1 : 1)];
        lines.push({ x: a - 0.21, z: b, w: 0.03, h: 0.02, d: 0.9 });
        if (luck(a, b) < 0.72)
          cars.push({
            ...{ x: a, z: b, w: 0.74, h: 0.8, d: 0.66, turn: Math.PI / 2 },
            color: PAINT[Math.floor(luck(b, a) * 97) % PAINT.length],
          });
      }
    }
  }
  // ---- The promenade between the highway and the sign: lawns, a cycle path, stalls, a bus stop ----
  const front: Part[] = [
    [-43, -0.03, 9.6, 68, 0.05, 1.5, '#8fb679'],
    [-43, -0.03, 11.2, 68, 0.05, 1.1, '#c9785c'],
    [-43, 0, 11.2, 68, 0.03, 0.05, '#ffffff'],
    [-43, -0.03, 13, 68, 0.05, 1.8, '#d9d8d2'],
    [54, -0.03, 10.6, 60, 0.05, 5, '#b9bcbd'],
  ];
  for (let i = 0; i < 26; i++) {
    const x = -11 - i * 2.5;
    trees.push({ x, z: 9.3 + luck(x, 1) * 0.6, w: 0.45, h: 0.55 + luck(x, 2) * 0.2, d: 0.45 });
    if (i % 3 === 1)
      front.push(
        [x - 1.2, 0, 10.3, 0.8, 0.2, 0.24, '#8a6b45'],
        [x - 1.2, 0.2, 10.42, 0.8, 0.2, 0.05, '#8a6b45'],
      );
    if (i % 4 === 2)
      // A stall under a striped roof.
      front.push(
        [x, 0, 12.9, 1.1, 0.6, 0.7, '#f4f5f3'],
        ...[-0.5, -0.25, 0, 0.25, 0.5].map(
          (a, k): Part => [x + a, 0.86, 12.9, 0.25, 0.08, 1.1, k % 2 ? '#ffffff' : '#d9665b'],
        ),
        [x - 0.55, 0.6, 13.3, 0.05, 0.3, 0.05, '#8d959d'],
        [x + 0.55, 0.6, 13.3, 0.05, 0.3, 0.05, '#8d959d'],
      );
  }
  for (const x of [-20, -46])
    front.push(
      [x, 0, 7.45, 2, 0.9, 0.05, '#a9c9d8'],
      [x, 0.9, 7.2, 2.2, 0.07, 0.7, '#1c4fa8'],
      [x, 0.24, 7.3, 1.4, 0.06, 0.22, '#8a6b45'],
      [x + 1.4, 0, 7.2, 0.05, 1.2, 0.05, '#8d959d'],
      [x + 1.4, 1.2, 7.2, 0.34, 0.34, 0.05, '#d9665b'],
    );
  // Trucks and containers in the yard beside the depot.
  for (let i = 0; i < 9; i++) {
    const x = 24 + i * 5;
    front.push(
      [x, 0.2, 9.4, 3, 0.95, 0.9, ['#ffffff', '#4f93d1', '#f6d94a'][i % 3] as string],
      [x + 1.95, 0.1, 9.4, 0.75, 0.85, 0.85, '#f6d94a'],
      [x + 2.1, 0.55, 9.4, 0.5, 0.3, 0.87, '#3a4650'],
      [x, 0, 9.4, 3, 0.2, 0.7, '#33404d'],
      [x + 0.6, 0, 12, 2, 0.8, 0.9, ['#7cc684', '#e58aa0', '#4f93d1'][i % 3] as string],
      [x + 0.6, 0.8, 12, 2, 0.8, 0.9, ['#f6d94a', '#ffffff', '#e58aa0'][i % 3] as string],
    );
  }
  still.push(...bricks(front));

  const town = new Mesh(mergeGeometries(still), mixed);
  town.castShadow = town.receiveShadow = true;
  scene.add(town);

  // Only their upper side is ever seen, and there are thousands.
  many(
    dye(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 1, 0), '#ffffff'),
    lines,
    false,
  );
  many(
    mergeGeometries(
      bricks([
        [0, 0.06, 0, 0.86, 0.2, 0.4, '#ffffff'],
        [-0.04, 0.26, 0, 0.46, 0.16, 0.36, '#3a4650'],
      ]),
    ),
    cars,
  );
  many(
    mergeGeometries([
      dye(new CylinderGeometry(0.12, 0.16, 1, 5).translate(0, 0.5, 0), '#7d6448'),
      dye(new IcosahedronGeometry(0.9).translate(0, 1.55, 0), '#6d9b5d'),
      dye(new IcosahedronGeometry(0.65).translate(0.45, 1.25, 0.2), '#82ad6b'),
    ]),
    trees,
  );

  // ---- In the air: parcels that take the short way, and a helicopter over the bay ----
  const drones = new InstancedMesh(
    mergeGeometries(
      bricks([
        [0, 0, 0, 0.5, 0.1, 0.24, '#33404d'],
        [0, 0.04, 0, 1.1, 0.04, 0.07, '#33404d'],
        [0, 0.04, 0, 0.07, 0.04, 1.1, '#33404d'],
        ...[-0.55, 0.55].flatMap((a): Part[] => [
          [a, 0.09, 0, 0.44, 0.02, 0.44, '#dfe7ec'],
          [0, 0.09, a, 0.44, 0.02, 0.44, '#dfe7ec'],
        ]),
        [0, -0.36, 0, 0.4, 0.32, 0.36, '#f6d94a'],
      ]),
    ),
    mixed,
    DRONES,
  );
  drones.frustumCulled = false;
  scene.add(drones);
  const copter = new Group();
  copter.add(
    new Mesh(
      mergeGeometries([
        dye(new SphereGeometry(0.6, 16, 10).scale(1.5, 0.95, 0.9), '#d9665b'),
        ...bricks([
          [-1.7, 0.05, 0, 2, 0.2, 0.18, '#d9665b'],
          [-2.6, 0.1, 0, 0.3, 0.7, 0.08, '#ffffff'],
          [0.5, 0.02, 0, 0.6, 0.36, 0.9, '#33404d'],
          [0, -0.8, 0.45, 1.5, 0.07, 0.07, '#55585d'],
          [0, -0.8, -0.45, 1.5, 0.07, 0.07, '#55585d'],
          [0, 0.5, 0, 0.1, 0.3, 0.1, '#55585d'],
        ]),
      ]),
      mixed,
    ),
  );
  const rotor = new Mesh(
    mergeGeometries(
      bricks([
        [0, 0.8, 0, 4, 0.03, 0.16, '#33404d'],
        [0, 0.8, 0, 0.16, 0.03, 4, '#33404d'],
      ]),
    ),
    mixed,
  );
  copter.add(rotor);
  scene.add(copter);

  return {
    move(clock: number) {
      for (let i = 0; i < DRONES; i++) {
        // Each flies its own long loop out of the depot and back.
        const a = clock * (0.1 + i * 0.009) + i * 0.9;
        const [wide, long] = [14 + i * 5, 10 + ((i * 7) % 5) * 6];
        const [x, z] = [Math.sin(a) * wide + (i % 2 ? 14 : -4), Math.cos(a) * long - (i % 3) * 8];
        dummy.position.set(x, 6.5 + (i % 4) * 1.6 + Math.sin(clock * 1.3 + i) * 0.15, z);
        dummy.rotation.set(0, a, -0.12);
        dummy.scale.setScalar(0.8);
        dummy.updateMatrix();
        drones.setMatrixAt(i, dummy.matrix);
      }
      drones.instanceMatrix.needsUpdate = true;
      const b = clock * 0.07 + 2;
      copter.position.set(Math.sin(b) * 46, 15 + Math.sin(b * 3), -12 + Math.cos(b) * 40);
      copter.rotation.set(0, b, -0.1);
      rotor.rotation.y = clock * 21;
    },
  };
}
