import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  type Raycaster,
  type Scene,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The same shape in one color, ready to be merged with others into a single draw call. */
export function dye(shape: BufferGeometry, color: string | ((x: number, z: number) => string)) {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  flat.deleteAttribute('uv');
  const at = flat.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  const c = new Color();
  for (let i = 0; i < at.count; i++) {
    const f = i - (i % 3); // one color for a whole face
    const middle = (axis: 'getX' | 'getY' | 'getZ') =>
      (at[axis](f) + at[axis](f + 1) + at[axis](f + 2)) / 3;
    c.set(typeof color === 'string' ? color : color(middle('getX'), middle('getZ')));
    c.toArray(colors, i * 3);
  }
  return flat.setAttribute('color', new BufferAttribute(colors, 3));
}
export type Part = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
];
export const bricks = (parts: Part[]) =>
  parts.map(([x, y, z, w, h, d, color]) =>
    dye(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), color),
  );

function triangles(points: number[]) {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  shape.computeVertexNormals();
  return shape;
}

/** Nine leaves that rise from the trunk and hang down at the tip. */
export function palmCrown() {
  const points: number[] = [];
  for (let i = 0; i < 9; i++) {
    const at = (r: number, y: number, turn: number) => {
      const a = (i / 9) * Math.PI * 2 + turn;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    const [root, left, right, tip] = [
      at(0, 0, 0),
      at(0.55, 0.42, 0.3),
      at(0.55, 0.42, -0.3),
      at(1.15, -0.25, 0),
    ];
    points.push(...root, ...left, ...right, ...left, ...tip, ...right);
  }
  return triangles(points);
}

const CONTAINERS = ['#f6d94a', '#4f93d1', '#7cc684', '#e58aa0', '#ffffff'];
const WHEEL = { x: -15.5, y: 7.2, z: -48, r: 6 };
const CABINS = 24;
const GOLD = '#c9a24b';
const STATION_WINDOWS = [-8.4, -7.2, -6, -4.8];

/** Everything around the buildings: the big wheel, the Gulf, the air, the road lamps and the cranes. */
export function addDetails(scene: Scene, highway: number) {
  const mixed = new MeshLambertMaterial({ vertexColors: true });
  const shape = (parts: BufferGeometry[], shadow = false) => {
    const mesh = new Mesh(mergeGeometries(parts), mixed);
    mesh.castShadow = shadow;
    return mesh;
  };
  const light = (color: string, opacity = 0) =>
    new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

  // ---- What stands still, in one piece ----
  const lamps = Array.from({ length: 16 }, (_, i) => (i - 8) * 5 + 2);
  const station = new CylinderGeometry(1.5, 1.5, 5.4, 20, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .scale(1, 0.95, 1)
    .translate(-6.6, 1.95, 2.5);
  scene.add(
    shape(
      [
        ...bricks([
          ...lamps.flatMap((x): Part[] => [
            [x, 0, highway + 2, 0.07, 2.5, 0.07, '#9aa1a7'],
            [x, 2.5, highway + 1.6, 0.07, 0.06, 0.9, '#9aa1a7'],
          ]),
          ...Array.from({ length: 80 }, (_, i): Part => {
            const side = i % 2 ? 0.95 : -0.95;
            return [((i >> 1) - 20) * 2, 0, highway + side, 0.8, 0.02, 0.06, '#ffffff'];
          }),
          // Ribs over the golden station, and the platform under it.
          ...[-9, -7.8, -6.6, -5.4, -4.2].map((x): Part => [x, 3.3, 2.5, 0.1, 0.1, 0.9, '#f0d48d']),
          ...STATION_WINDOWS.map((x): Part => [x, 2.16, 3.94, 1, 0.52, 0.16, '#33404d']),
          [-6.6, 1.7, 2.5, 5.8, 0.24, 3, '#dfe2e2'],
          [-6.6, 0, 2.5, 1.4, 1.7, 1.4, '#cdd4d8'],
          // The tower crane's mast.
          [-3.2, 0, -26, 0.35, 11.6, 0.35, '#e0b13a'],
          // The legs of the wheel.
          [WHEEL.x, 0, WHEEL.z, 5, 0.6, 2.4, '#dfe5e8'],
        ]),
        dye(station, GOLD),
        ...[-1, 1].map((side) =>
          dye(
            new BoxGeometry(0.34, WHEEL.y + 0.6, 0.34)
              .rotateZ(side * 0.3)
              .translate(WHEEL.x + side * 1.15, WHEEL.y / 2, WHEEL.z - 0.6),
            '#f2f5f6',
          ),
        ),
      ],
      true,
    ),
  );

  // ---- Lights that come on at night ----
  const bulbs = light('#ffe2a0');
  const pools = light('#ffcf7a');
  const add = (parts: BufferGeometry[], material: MeshBasicMaterial) => {
    const mesh = new Mesh(mergeGeometries(parts), material);
    scene.add(mesh);
    return mesh;
  };
  add(
    [
      ...lamps.map((x) => new BoxGeometry(0.3, 0.08, 0.42).translate(x, 2.44, highway + 1.2)),
      ...STATION_WINDOWS.map((x) => new BoxGeometry(1, 0.52, 0.02).translate(x, 2.42, 4.03)),
      // The doors of the depot stand open to the light at night.
      ...[-2.6, -1, 0.6, 2.2, 3.8].map((x) =>
        new BoxGeometry(1.1, 0.5, 0.02).translate(x, 0.3, 11.27),
      ),
    ],
    bulbs,
  );
  add(
    lamps.map((x) =>
      new CylinderGeometry(1.5, 1.5, 0.01, 20).scale(1, 1, 0.75).translate(x, 0.03, highway + 0.6),
    ),
    pools,
  );
  // Red lamps that keep planes away from the tall tower and the crane.
  const beacons = light('#ff4a3d');
  add(
    [
      [12.5, 22.6, -17.5],
      [-3.2, 12.6, -26],
    ].map(([x = 0, y = 0, z = 0]) => new SphereGeometry(0.2, 8, 6).translate(x, y, z)),
    beacons,
  );

  // ---- The big wheel ----
  const wheel = new Group();
  const { r } = WHEEL;
  wheel.position.set(WHEEL.x, WHEEL.y, WHEEL.z);
  const spokes = Array.from({ length: 12 }, (_, i) =>
    dye(new BoxGeometry(0.06, r * 2, 0.06).rotateZ((i / 12) * Math.PI), '#dbe3e8'),
  );
  wheel.add(
    shape([
      dye(new TorusGeometry(r, 0.17, 6, 60), '#f7f9fa'),
      dye(new CylinderGeometry(0.55, 0.55, 0.8, 16).rotateX(Math.PI / 2), '#f7f9fa'),
      ...spokes,
    ]),
  );
  const cabin = new SphereGeometry(0.3, 10, 8);
  const cabins = new InstancedMesh(cabin, new MeshLambertMaterial(), CABINS);
  const cabinLight = light('#ffffff');
  cabinLight.fog = false;
  const lit = new InstancedMesh(cabin.clone().scale(1.1, 1.1, 1.1), cabinLight, CABINS);
  const dummy = new Object3D();
  for (let i = 0; i < CABINS; i++) {
    const a = (i / CABINS) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * (r + 0.3), Math.sin(a) * (r + 0.3), 0);
    dummy.updateMatrix();
    for (const mesh of [cabins, lit]) {
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new Color(CONTAINERS[i % 5]));
    }
  }
  wheel.add(cabins, lit);
  // The wheel is thin, so a disc nobody sees takes the clicks.
  const disc = new Mesh(
    new CylinderGeometry(r + 0.6, r + 0.6, 0.2, 24).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ visible: false }),
  );
  wheel.add(disc);
  scene.add(wheel);

  // ---- The Gulf: one container ship, three dhows, and the light on the water ----
  const freighter = shape([
    ...bricks([
      [0, -0.2, 0, 13, 1.3, 1.9, '#24425f'],
      [0, -0.2, 0.02, 13.02, 0.4, 1.92, '#a8443a'],
      [-5.2, 1.1, 0, 1.5, 2.6, 1.7, '#f4f6f6'],
      [-5.2, 3.2, 0, 1.7, 0.35, 1.9, '#33404d'],
      [-5.6, 3.5, 0, 0.5, 0.9, 0.5, '#1c4fa8'],
      ...Array.from({ length: 21 }, (_, i): Part => {
        const color = CONTAINERS[(i * 7 + (i >> 2)) % 5] ?? '#ffffff';
        return [-3.3 + (i % 7) * 1.34, 1.1 + Math.floor(i / 7) * 0.62, 0, 1.28, 0.58, 1.7, color];
      }).filter((_, i) => i !== 14 && i !== 20),
    ]),
    dye(triangles([6.5, 1.1, 0.95, 6.5, -0.2, 0.95, 8, 1.3, 0]), '#24425f'),
  ]);
  const dhow = mergeGeometries([
    ...bricks([
      [0, 0, 0, 3, 0.45, 0.8, '#7a5230'],
      [-1.2, 0.45, 0, 0.8, 0.5, 0.7, '#8d6239'],
      [0.1, 0.4, 0, 0.08, 3.3, 0.08, '#5b3d24'],
    ]),
    dye(triangles([1.5, 0, 0.4, 2.4, 0.9, 0, 1.5, 0.45, 0.4]), '#7a5230'),
    dye(triangles([-1.7, 0.95, 0.06, 1.7, 0.75, 0.06, 0.5, 4, 0.06]), '#fbf6ea'),
  ]);
  const ships = [
    { mesh: freighter, z: -88, speed: 0.55, x: -14 },
    ...[-58, -66, -76].map((z, i) => ({
      mesh: new Mesh(dhow, mixed),
      z,
      speed: [0.5, -0.36, 0.42][i] ?? 0.4,
      x: [-9, 13, -26][i] ?? 0,
    })),
  ];
  for (const s of ships) {
    s.mesh.scale.set(s.speed < 0 ? -1.15 : 1.15, 1.15, 1.15);
    scene.add(s.mesh);
  }
  mixed.side = 2; // sails and leaves are seen from both sides

  const shine = light('#fff1c9');
  const glitter = add(
    Array.from({ length: 26 }, (_, i) => {
      const z = -46 - i * 3.6;
      const wide = 1.4 + ((i * 37) % 11) * 0.28;
      return new PlaneGeometry(wide, 0.5 + i * 0.05)
        .rotateX(-Math.PI / 2)
        .translate((((i * 29) % 13) - 6) * 0.2, 0, z);
    }),
    shine,
  );

  // ---- In the air ----
  const plane = shape([
    ...bricks([
      [0, 0, 0, 5, 0.55, 0.55, '#f7f9fa'],
      [-2.3, 0.5, 0, 0.7, 1.1, 0.1, '#1c4fa8'],
      [-2.3, 0.4, 0, 0.6, 0.08, 1.8, '#dfe5e8'],
      [0.2, 0.05, 0, 0.9, 0.1, 5.2, '#dfe5e8'],
      [2.3, 0.25, 0, 0.5, 0.2, 0.57, '#33404d'],
    ]),
  ]);
  const strobe = new Mesh(new SphereGeometry(0.3, 8, 6), light('#ffffff'));
  plane.add(strobe);
  scene.add(plane);

  const stripes = ['#f6d94a', '#1c4fa8', '#ffffff', '#e58aa0'];
  const envelope = new SphereGeometry(2, 24, 14)
    .scale(1, 1.08, 1)
    .translate(0, 3.6, 0)
    .toNonIndexed();
  const balloon = shape([
    dye(envelope, (x, z) => {
      const slice = Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 12);
      return stripes[slice % stripes.length] ?? '#ffffff';
    }),
    dye(new CylinderGeometry(1.35, 0.4, 1.1, 16, 1, true).translate(0, 1.7, 0), '#f6d94a'),
    ...bricks([[0, 0, 0, 0.8, 0.6, 0.8, '#7a5230']]),
  ]);
  const burner = new Mesh(
    new SphereGeometry(2.04, 24, 14).scale(1, 1.08, 1).translate(0, 3.6, 0),
    light('#ffb347'),
  );
  balloon.add(burner);
  scene.add(balloon);

  const wing = triangles([0, 0, 0.12, 0, 0, -0.12, 0.62, 0.34, -0.05]);
  const birds = new InstancedMesh(
    mergeGeometries([wing, wing.clone().scale(-1, 1, 1)]),
    new MeshBasicMaterial({ color: '#3f4c59', side: 2 }),
    7,
  );
  birds.frustumCulled = false;
  scene.add(birds);

  // ---- Cranes: one on a building site, one over the containers ----
  const jib = shape(
    bricks([
      [2.6, 0, 0, 8, 0.28, 0.28, '#e0b13a'],
      [-2.4, 0, 0, 2.2, 0.28, 0.28, '#e0b13a'],
      [-3, -0.5, 0, 0.9, 0.7, 0.6, '#8d959d'],
      [0.35, -0.7, 0.3, 0.5, 0.7, 0.4, '#f4f5f3'],
      [0, 0.28, 0, 0.16, 1, 0.16, '#e0b13a'],
      [5, -3, 0, 0.04, 3, 0.04, '#55585d'],
      [5, -3.4, 0, 0.9, 0.4, 0.5, '#8d959d'],
    ]),
  );
  jib.position.set(-3.2, 11.6, -26);
  const gantry = shape(
    bricks([
      ...[8.9, 11.9].flatMap((z): Part[] => [
        [-0.9, 0, z, 0.2, 3.1, 0.2, '#e0b13a'],
        [0.9, 0, z, 0.2, 3.1, 0.2, '#e0b13a'],
        [0, 0.1, z, 2.1, 0.24, 0.3, '#33404d'],
      ]),
      [-0.9, 3.1, 10.4, 0.22, 0.26, 3.4, '#e0b13a'],
      [0.9, 3.1, 10.4, 0.22, 0.26, 3.4, '#e0b13a'],
      [0, 3.2, 10.4, 1.7, 0.4, 0.7, '#f4f5f3'],
    ]),
    true,
  );
  const lifted = shape(
    bricks([
      [0, 0, 10.4, 2, 0.8, 0.9, '#f6d94a'],
      [-0.6, 0.8, 10.4, 0.03, 1.2, 0.03, '#33404d'],
      [0.6, 0.8, 10.4, 0.03, 1.2, 0.03, '#33404d'],
    ]),
  );
  gantry.add(lifted);
  scene.add(jib, gantry);

  // ---- Every frame ----
  let night = 0;
  let turn = 0;
  let push = 0;
  let rise = 0;
  let up = 0;
  function move(clock: number, dt: number) {
    push *= Math.exp(-dt * 0.55);
    turn += dt * (0.06 + push);
    wheel.rotation.z = -turn;
    for (const s of ships) {
      s.x += s.speed * dt;
      if (Math.abs(s.x) > 62) s.x = -Math.sign(s.speed) * 62;
      s.mesh.position.set(s.x, Math.sin(clock * 0.9 + s.z) * 0.07, s.z);
      s.mesh.rotation.z = Math.sin(clock * 0.7 + s.z) * 0.012;
    }
    // Level, above the big sentence.
    const flight = (clock + 6) % 46;
    plane.position.set(-75 + flight * 5, 35, -96);
    strobe.visible = night > 0.3 && clock % 1.2 < 0.12;
    beacons.opacity = night * (0.35 + 0.65 * Math.max(0, Math.sin(clock * 2.4)));

    rise = Math.max(0, rise - dt);
    up += ((rise > 0 ? 9 : 0) - up) * (1 - Math.exp(-dt * 0.8));
    balloon.position.set(
      7 + Math.sin(clock * 0.05) * 3, // beside the big sentence, not in front of it
      11.5 + Math.sin(clock * 0.3) * 0.5 + up,
      -34,
    );
    balloon.rotation.y = clock * 0.12;
    const flame = rise > 0 ? 0.75 : Math.max(0, Math.sin(clock * 0.8) - 0.55) * 1.3;
    (burner.material as MeshBasicMaterial).opacity = flame * (0.25 + night * 0.5);

    for (let i = 0; i < 7; i++) {
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      dummy.position.set(
        ((clock * 2.6 + 20) % 110) - 55 - Math.abs(row) * 1.1,
        15.5 + Math.sin(clock * 0.4) + Math.abs(row) * 0.25,
        -28 + row * 1.2,
      );
      dummy.rotation.set(0.25, -Math.PI / 2 - 0.5, 0);
      dummy.scale.set(1, Math.sin(clock * 7 + i * 0.9) * 1.2, 1);
      dummy.updateMatrix();
      birds.setMatrixAt(i, dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;

    jib.rotation.y = 0.5 + Math.sin(clock * 0.09) * 1.3;
    // The gantry waits over a stack while its container goes down and comes up again.
    const trip = (clock * 0.09) % 2;
    const along = Math.min(1, Math.max(0, ((trip < 1 ? trip : 2 - trip) - 0.25) * 2));
    gantry.position.x = 7.2 + along * along * (3 - 2 * along) * 4.4;
    lifted.position.y = along > 0 && along < 1 ? 1.75 : 1.65;
  }

  return {
    move,
    /** `sun` is the color of the light in the sky, `x` where it stands over the water. */
    setNight(to: number, sun: Color, x: number, strength: number) {
      night = to;
      bulbs.opacity = to;
      pools.opacity = to * 0.32;
      cabinLight.opacity = to;
      shine.color.copy(sun);
      shine.opacity = strength;
      glitter.position.x = x;
      birds.visible = to < 0.4;
    },
    /** What the mouse is on: the wheel or the balloon. Clicking sends it off. */
    toy(ray: Raycaster) {
      if (ray.intersectObject(balloon, false).length)
        return () => {
          rise = 5;
        };
      if (ray.intersectObject(disc).length)
        return () => {
          push = Math.min(4, push + 1.6);
        };
      return null;
    },
  };
}
