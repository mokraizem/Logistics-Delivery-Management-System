import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Fog,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  RepeatWrapping,
  Scene,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addDetails, palmCrown } from './city-details.ts';
import { addDistricts, type Ground } from './city-districts.ts';
import { addSign } from './city-sign.ts';

/** The sky at the horizon by day, at sunset and at night. sign-in.module.css paints the same three. */
const HORIZON: [Rgb, Rgb, Rgb] = [
  [226, 236, 240],
  [246, 184, 128],
  [44, 60, 88],
];
type Rgb = [number, number, number];

// Orders keep the colors they have everywhere else in the app.
const ASSIGNED = '#f6d94a';
const MOVING = '#4f93d1';
const DELIVERED = '#7cc684';
const PAPER = ['#f4f5f3', '#dde5e9', '#c5d4de', '#ebe5d9', '#aec3d1'];

const ROOFS = ['#1c4fa8', '#e0b13a', '#5f9a6b'];
const STEEL = '#9aa7b0';
const CLOTH = '#d98f5f';

const BLOCK = 5; // from one street to the next
const COLS = 9; // streets on each side of the middle
const ROWS = 7;
const FAR = 17; // streets on each side where the city ends
const SOUTH = 13; // rows behind the depot, on the side the camera starts from
const IN_FRONT = COLS * 2 * 4; // deliveries that go out by themselves stay in the four nearest rows
const HIGHWAY = 5.4;
const DEPOT = { x: -5, z: 9.4 };

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; color: string };
type Block = { x: number; z: number; boxes: number[]; state: 'idle' | 'busy' };
type Van = { block: Block; path: Vector2[]; gone: number };

/** The same city every time. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (from: number, to: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** The camera goes around on a circle of this size. */
const CIRCLE = { x: 0, z: -10, r: 62 };

function plan() {
  const random = dice(48216);
  const boxes: Box[] = [];
  const blocks: Block[] = [];
  const add = (block: Block, box: Omit<Box, 'x' | 'z'> & { x?: number; z?: number }) => {
    block.boxes.push(boxes.length);
    boxes.push({ ...box, x: block.x + (box.x ?? 0), z: block.z + (box.z ?? 0) });
  };
  const color = () => PAPER[Math.floor(random() * PAPER.length)] as string;
  /** One large building or four small ones. */
  function fill(block: Block, tall: number, mark: number, odd: number) {
    const halves = random() < 0.55 ? 2 : 1;
    for (let i = 0; i < halves * halves; i++) {
      const size = halves === 2 ? 1.6 : 3.2;
      const w = size * mix(0.7, 1, random());
      const d = size * mix(0.7, 1, random());
      const h = tall * mix(0.35, 1.15, random() ** 1.6) + 0.4;
      const at = halves === 2 ? { x: (i % 2) * 1.9 - 0.95, z: (i >> 1) * 1.9 - 0.95 } : {};
      const paint = color();
      add(block, { ...at, y: 0, w, h, d, color: paint });
      const [ax, az] = [at.x ?? 0, at.z ?? 0];
      if (h > 3.4) {
        // Two steps towards the top, then a mast, or tanks and a place to land.
        const up = h * 0.16;
        add(block, { ...at, y: h, w: w * 0.74, h: up, d: d * 0.74, color: paint });
        const top = h + up;
        if (i % 2 === Math.abs(odd) % 2) {
          add(block, { ...at, y: top, w: w * 0.44, h: 0.4, d: d * 0.44, color: paint });
          add(block, { ...at, y: top + 0.4, w: 0.07, h: 1.3, d: 0.07, color: STEEL });
        } else {
          add(block, { ...at, y: top, w: w * 0.5, h: 0.1, d: d * 0.5, color: '#8fa3b0' });
          const tank = { y: top, w: w * 0.13, h: 0.34, d: w * 0.13, color: STEEL };
          for (const side of [-1, 1]) add(block, { ...tank, x: ax + side * w * 0.29, z: az });
        }
        // Fins that run up the corners.
        for (const side of [-1, 1])
          add(block, {
            ...{ x: ax + side * w * 0.5, z: az + d * 0.5, y: 0 },
            ...{ w: 0.12, h: h + 0.22, d: 0.12, color: '#ffffff' },
          });
      } else {
        // A stair head and a cooling unit, so that roofs seen from above are not empty.
        const [x, z] = [(at.x ?? 0) + w * 0.2, (at.z ?? 0) + d * 0.18];
        add(block, { x, z, y: h, w: w * 0.3, h: 0.26, d: d * 0.34, color: paint });
        // Cloth over a terrace on some roofs, a dish on others.
        if ((Math.abs(mark) + i) % 3 === 0)
          add(block, {
            x: x - w * 0.36,
            z,
            y: h + 0.2,
            w: w * 0.3,
            h: 0.04,
            d: d * 0.4,
            color: CLOTH,
          });
        else add(block, { x, z, y: h + 0.26, w: 0.05, h: 0.34, d: 0.05, color: STEEL });
        const unit = { w: w * 0.22, h: 0.15, d: d * 0.22, color: '#b9c0c5' };
        add(block, { ...unit, x: x - w * 0.42, z: z - d * 0.36, y: h });
      }
    }
  }
  for (let row = 0; row < ROWS; row++)
    for (let col = -COLS; col < COLS; col++) {
      const block: Block = {
        x: (col + 0.5) * BLOCK,
        z: -(row + 0.5) * BLOCK,
        boxes: [],
        state: 'idle',
      };
      if (row === 0 && col === 1) continue; // the ring stands here
      blocks.push(block);
      if (row === 3 && col === 2) {
        // The tall one: every step up is narrower.
        let y = 0;
        for (const [w, h] of [
          [3.4, 3.4],
          [2.9, 3],
          [2.4, 3],
          [1.9, 2.8],
          [1.4, 2.6],
          [0.95, 2.4],
          [0.5, 2.2],
          [0.14, 3],
        ] as const) {
          add(block, { y, w, h, d: w * 0.86, color: '#d6e1e8' });
          y += h;
        }
      } else if (row === 1 && col === 5) {
        // The picture frame.
        const gold = '#dfb75c';
        for (const x of [-1.5, 1.5]) add(block, { x, y: 0, w: 0.7, h: 7.4, d: 0.8, color: gold });
        for (const y of [0, 7.4]) add(block, { y, w: 3.7, h: 0.7, d: 0.8, color: gold });
      } else {
        // Towers stand along the highway and around the tall one; houses fill the rest.
        const near = Math.max(0, 1 - Math.hypot(col - 2, (row - 3) * 1.3) / 7);
        const tall = near * 7 + (row === 0 ? 1.5 : 0) + 0.8;
        fill(block, tall, row + col, row);
      }
    }

  // The rest of the city, so that there is no side without one.
  const grounds: Ground[] = [];
  for (let row = -SOUTH; row < ROWS; row++)
    for (let col = -FAR; col < FAR; col++) {
      if (row >= 0 && Math.abs(col + 0.5) < COLS) continue; // built above
      const z = row >= 0 ? -(row + 0.5) * BLOCK : (-row + 2.5) * BLOCK;
      const block: Block = { x: (col + 0.5) * BLOCK, z, boxes: [], state: 'idle' };
      const luck = random();
      const out = Math.hypot(block.x - CIRCLE.x, z - CIRCLE.z);
      const inFront = z > 0 && z < 45 && Math.abs(block.x) < 8 + (52 - z) * 0.75;
      if (z > 0 && z < 26 && Math.abs(col + 0.5) < 7) {
        // Warehouses around the depot.
        blocks.push(block);
        const w = 4;
        add(block, { y: 0, w, h: 0.95, d: 3.1, color: '#eef0ef' });
        add(block, {
          y: 0.95,
          w: w + 0.1,
          h: 0.14,
          d: 3.2,
          color: ROOFS[(col + 90) % 3] as string,
        });
        for (const x of [-1.2, 0, 1.2])
          add(block, { x, y: 1.09, w: 0.5, h: 0.06, d: 2.4, color: '#bcd6e4' });
        continue;
      }
      if (luck < 0.17) {
        const kind =
          luck < 0.09 ? 'park' : luck < 0.12 ? 'pitch' : luck < 0.145 ? 'mosque' : 'cars';
        if (!(kind === 'mosque' && inFront)) {
          grounds.push({ x: block.x, z, kind });
          continue;
        }
      }
      blocks.push(block);
      // Low where the camera passes, and two more groups of towers outside its circle.
      const marina = Math.max(0, 1 - Math.hypot(block.x + 74, z + 22) / 26);
      const south = Math.max(0, 1 - Math.hypot(block.x - 34, z - 74) / 34);
      const tall =
        out > CIRCLE.r + 9
          ? 2.6 + 11 * Math.max(marina, south)
          : out > 48
            ? 2.4
            : 1.6 + random() * 2;
      fill(block, inFront ? Math.min(tall, Math.max(0.5, (z - 14) * 0.13)) : tall, col + row, row);
    }
  return { boxes, blocks, grounds };
}

/** A small vehicle made of colored boxes, facing +x. White parts take the color of the vehicle. */
function vehicle(parts: [x: number, y: number, w: number, h: number, d: number, color: string][]) {
  return mergeGeometries(
    parts.map(([x, y, w, h, d, color]) => {
      const box = new BoxGeometry(w, h, d).translate(x, y + h / 2, 0);
      const c = new Color(color);
      const count = box.attributes.position?.count ?? 0;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
      return box.setAttribute('color', new BufferAttribute(colors, 3));
    }),
  );
}

/** The skin of the ring: lines of writing cut into steel, with light behind them at night. */
function written(night: { value: number }) {
  const [skin, light] = ['#ccd5da', '#000000'].map((ground, i) => {
    const sheet = document.createElement('canvas');
    [sheet.width, sheet.height] = [1024, 256];
    const pen = sheet.getContext('2d');
    if (pen) {
      const random = dice(1971);
      pen.fillStyle = ground;
      pen.fillRect(0, 0, 1024, 256);
      pen.strokeStyle = i ? '#ffd48a' : '#6d8291';
      pen.lineCap = 'round';
      for (let row = 0; row < 5; row++)
        for (let x = 10; x < 1000; x += 34 + random() * 40) {
          const y = 28 + row * 50;
          const long = 18 + random() * 34;
          pen.lineWidth = 5 + random() * 4;
          pen.beginPath();
          pen.moveTo(x, y);
          pen.quadraticCurveTo(x + long / 2, y + 26 * random(), x + long, y - 4);
          if (random() < 0.5) pen.lineTo(x + long, y - 20);
          pen.stroke();
        }
    }
    const map = new CanvasTexture(sheet);
    map.colorSpace = SRGBColorSpace;
    return map;
  });
  const material = new MeshLambertMaterial({ map: skin, emissiveMap: light, emissive: '#ffffff' });
  material.onBeforeRender = () => {
    material.emissiveIntensity = night.value;
  };
  material.addEventListener('dispose', () => {
    skin?.dispose();
    light?.dispose();
  });
  return material;
}

/** The sail: a line of glass on every floor. */
function floors() {
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [32, 32];
  const pen = sheet.getContext('2d');
  if (pen) {
    pen.fillStyle = '#f7f8f8';
    pen.fillRect(0, 0, 32, 32);
    pen.fillStyle = '#8fb3c6';
    pen.fillRect(3, 12, 26, 12);
  }
  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(1.6, 2.4);
  const material = new MeshLambertMaterial({ map });
  material.addEventListener('dispose', () => map.dispose());
  return material;
}

export type City = {
  setTime: (t: number) => void;
  /** The big sentence, and whether it is read from the right. No lines take it down. */
  write: (lines: readonly string[], rtl: boolean) => void;
  stop: () => void;
};

/** Draws the city on the canvas. `t` runs from day (0) to night (1). */
export function startCity(canvas: HTMLCanvasElement, still: boolean, first: number): City {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const fog = new Fog(0, 58, 170);
  scene.fog = fog;
  const camera = new PerspectiveCamera(26, 1, 1, 400);

  const sun = new DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, {
    left: -88,
    right: 88,
    top: 72,
    bottom: -72,
    near: 1,
    far: 240,
  });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.05;
  sun.target.position.set(0, 0, 10);
  const sky = new AmbientLight(0xffffff, 1);
  scene.add(sun, sun.target, sky);

  const night = { value: 0 };
  const facade = new MeshLambertMaterial();
  facade.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 at, side, spot; flat varying vec3 size; flat varying float style, low;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        at = (instanceMatrix * vec4(position, 1.0)).xyz; side = normal; spot = position;
        size = vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
        low = instanceMatrix[3].y;
        style = floor(fract(sin(dot(instanceMatrix[3].xz, vec2(3.17, 7.31))) * 917.3) * 4.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 at, side, spot; flat varying vec3 size; flat varying float style, low; uniform float night;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `if (abs(side.y) < 0.5) {
          bool turned = abs(side.x) > 0.5;
          float across = turned ? at.z : at.x;
          // Where on the front this is, in shares of its width, and how far from its corners.
          float edge = (0.5 - abs(turned ? spot.z : spot.x)) * (turned ? size.z : size.x);
          float under = (1.0 - spot.y) * size.y;
          vec2 grid = vec2(across * (style < 1.0 ? 2.8 : 3.6), at.y * 2.5);
          vec2 cell = floor(grid), in_ = fract(grid);
          float pane;
          if (style < 1.0) pane = step(0.2, in_.x) * step(0.3, in_.y); // single windows
          else if (style < 2.0) pane = step(0.42, in_.y); // a band of glass on every floor
          else if (style < 3.0) pane = step(0.36, in_.x) * step(0.1, in_.y); // tall fins of glass
          else pane = step(0.3, in_.x) * step(0.46, in_.y); // flats
          float home = step(0.62, fract(sin(dot(cell, vec2(12.9898, 78.233)) + side.x) * 43758.5453));
          vec3 glass = mix(vec3(0.50, 0.63, 0.73), vec3(0.72, 0.83, 0.89), in_.y);
          float wall = 1.0;
          if (style >= 3.0) wall -= 0.2 * step(in_.y, 0.16) + 0.07 * step(0.16, in_.y) * step(in_.y, 0.42); // balconies
          if (style < 2.0) wall -= 0.1 * step(in_.y, 0.1); // the edge of every floor
          // Corners and the top are solid, and buildings from a few floors up have shops below.
          float solid = step(edge, 0.09) + step(under, 0.14);
          bool street = low < 0.05 && at.y < 0.42 && size.y > 0.9;
          if (street) {
            vec2 shop = vec2(fract(across * 1.7), at.y);
            pane = step(0.12, shop.x) * step(0.05, shop.y) * step(shop.y, 0.3);
            wall = shop.y > 0.33 ? 0.62 : 0.86; // an awning over the window
            home = step(0.3, fract(floor(across * 1.7) * 0.37 + side.x));
            glass = vec3(0.42, 0.55, 0.65);
          }
          pane *= 1.0 - min(solid, 1.0);
          float far = clamp(1.0 - fwidth(grid.x) * 1.4, 0.0, 1.0); // no flicker in the distance
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, wall, far), glass * diffuseColor.rgb, pane * mix(0.4, 0.85, far));
          totalEmissiveRadiance += pane * home * night * vec3(1.0, 0.72, 0.34);
        } else if (side.y > 0.5) {
          // A ledge around the roof, and tar inside it.
          vec2 rim = (0.5 - abs(spot.xz)) * size.xz;
          diffuseColor.rgb *= min(rim.x, rim.y) < 0.07 ? 1.06 : 0.86;
        }`,
      );
  };

  // ---- What never moves ----
  const dummy = new Object3D();
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const paint = (color: string) => new MeshLambertMaterial({ color });
  const place = (mesh: InstancedMesh, i: number, b: Omit<Box, 'color'>) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  const many = (geometry: BufferGeometry, material: MeshLambertMaterial, all: Box[]) => {
    const mesh = new InstancedMesh(geometry, material, all.length);
    all.forEach((b, i) => {
      place(mesh, i, b);
      mesh.setColorAt(i, new Color(b.color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };

  const { boxes, blocks, grounds } = plan();
  const buildings = many(box, facade, boxes);
  const blockOf = new Map(blocks.flatMap((b) => b.boxes.map((i) => [i, b] as const)));

  const flat = (w: number, d: number, x: number, y: number, z: number, color: string) => {
    const mesh = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint(color));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const back = -ROWS * BLOCK;
  const wide = FAR * 2 * BLOCK;
  const south = [15, (SOUTH + 3) * BLOCK] as const; // the streets behind the depot
  const deep = south[1] - south[0];
  const sand = flat(700, 700, 0, -0.05, back - 6 + 350, '#e2d6bd');
  const gulf = flat(700, 400, 0, -0.06, back - 6 - 200, '#5fa3bd');
  for (const it of [sand, gulf]) {
    // Far away they turn into air, so only the towers hide the sun and the moon, not the edge of the sea.
    it.renderOrder = -1;
    it.material.transparent = true;
    it.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        '#include <fog_fragment>\ngl_FragColor.a *= 1.0 - fogFactor;',
      );
    };
  }
  flat(wide, -back, 0, -0.03, back / 2, '#d9d8d2'); // pavement
  const asphalt = '#6d7278';
  flat(wide, deep, 0, -0.03, south[0] + deep / 2, '#d9d8d2');
  for (let i = -FAR; i <= FAR; i++) {
    flat(1.1, -back, i * BLOCK, -0.01, back / 2, asphalt);
    flat(1.1, deep, i * BLOCK, -0.01, south[0] + deep / 2, asphalt);
  }
  for (let z = south[0]; z <= south[1]; z += BLOCK) flat(wide, 1.1, 0, -0.01, z, asphalt);
  for (let i = 0; i <= ROWS; i++) flat(wide, 1.1, 0, -0.01, -i * BLOCK, asphalt);
  flat(700, 3.6, 0, 0, HIGHWAY, asphalt);
  flat(700, 0.07, 0, 0.01, HIGHWAY, '#ffffff');
  for (const i of [-12, -7, -1, 5, 10]) flat(1.3, 15, i * BLOCK, 0.005, 7.5, asphalt); // ways over to the other side
  flat(26, 6, DEPOT.x + 11, -0.02, DEPOT.z + 1.6, '#b9bcbd');

  const crates = ['#f6d94a', '#4f93d1', '#7cc684', '#e58aa0', '#ffffff'];
  const random = dice(7);
  const pieces: Box[] = [
    // The depot, its doors, and containers in the colors of the five stages.
    { x: 0.6, y: 0, z: 10, w: 8.6, h: 1.5, d: 2.4, color: '#f4f5f3' },
    ...[-2.6, -1, 0.6, 2.2, 3.8].map((x) => ({
      x,
      y: 0,
      z: 11.2,
      w: 1.1,
      h: 1.15,
      d: 0.1,
      color: '#8d959d',
    })),
    { x: 0.6, y: 1.5, z: 10, w: 8.8, h: 0.35, d: 2.6, color: '#1c4fa8' },
    // Slats on its shutters, a lamp over each, and skylights and fans on the roof.
    ...[-2.6, -1, 0.6, 2.2, 3.8].flatMap((x, i) => [
      ...[0.62, 0.76, 0.9, 1.04].map((y) => ({
        x,
        y,
        z: 11.25,
        w: 1.1,
        h: 0.03,
        d: 0.06,
        color: '#6f7880',
      })),
      { x, y: 1.26, z: 11.28, w: 0.26, h: 0.08, d: 0.16, color: '#f6d94a' },
      { x, y: 1.85, z: 9.7, w: 0.9, h: 0.08, d: 0.9, color: '#bcd6e4' },
      { x: x + 0.8, y: 1.85, z: 10.5 - (i % 2) * 0.5, w: 0.34, h: 0.26, d: 0.34, color: '#c3cacf' },
    ]),

    ...Array.from({ length: 14 }, (_, i) => ({
      x: 7 + (i % 5) * 2.2,
      y: Math.floor(i / 10) * 0.8,
      z: 9.8 + (Math.floor(i / 5) % 2) * 1.1,
      w: 2,
      h: 0.8,
      d: 0.9,
      color: crates[Math.floor(random() * crates.length)] as string,
    })),
    // The metro: a track on legs.
    { x: 0, y: 1.9, z: 2.5, w: 400, h: 0.22, d: 0.95, color: '#eceeee' },
    ...Array.from({ length: 41 }, (_, i) => ({
      x: (i - 20) * 5 + 2.5,
      y: 0,
      z: 2.5,
      w: 0.34,
      h: 1.9,
      d: 0.34,
      color: '#dcdfe0',
    })),
  ];
  many(box, new MeshLambertMaterial(), pieces);

  const palms = Array.from({ length: 56 }, (_, i) => {
    const spot =
      i < 36 ? { x: (i - 18) * 2.6 + 1.2, z: 7.8 } : { x: (random() - 0.5) * 90, z: back - 2 };
    return { ...spot, s: mix(0.8, 1.25, random()) };
  }).filter((p) => p.x < DEPOT.x - 1 || p.x > 19 || p.z < 0);
  many(
    new CylinderGeometry(0.5, 0.7, 1, 5).translate(0, 0.5, 0),
    paint('#8f7a5e'),
    palms.map((p) => ({ x: p.x, y: 0, z: p.z, w: 0.13, h: 1.3 * p.s, d: 0.13, color: '#ffffff' })),
  );
  many(
    palmCrown(),
    new MeshLambertMaterial({ color: '#5d8c56', side: DoubleSide }),
    palms.map((p) => ({
      x: p.x,
      y: 1.3 * p.s,
      z: p.z,
      w: 0.82 * p.s,
      h: 0.8 * p.s,
      d: 0.82 * p.s,
      color: '#ffffff',
    })),
  );

  const sail = new Shape().moveTo(0, 0).lineTo(0, 9).quadraticCurveTo(3.9, 5.5, 3.6, 0);
  const landmarks = [
    new Mesh(new CylinderGeometry(1.3, 2.1, 1.6, 24).translate(0, 0.8, 0), paint('#83ad70')),
    new Mesh(
      new TorusGeometry(1.45, 0.6, 16, 48).scale(1.2, 1, 0.9).translate(0, 3.5, 0),
      written(night),
    ),
    new Mesh(new ExtrudeGeometry(sail, { depth: 1.2, bevelEnabled: false }), floors()),
  ] as const;
  for (const ring of landmarks.slice(0, 2)) ring.position.set(1.5 * BLOCK, 0, -0.5 * BLOCK);
  landmarks[2].position.set(-5, 0, back - 9);
  for (const mesh of landmarks) {
    mesh.castShadow = true;
    scene.add(mesh);
  }

  const details = addDetails(scene, HIGHWAY);
  const districts = addDistricts(scene, grounds, { block: BLOCK, far: FAR, back, south });
  const sign = addSign(scene);

  // ---- What moves ----
  // On the highway, along the streets, and across them. `at` is how far along its street each one is.
  const street = (i: number) => {
    const north = i % 5 < 2;
    return north
      ? { z: -Math.ceil(random() * (ROWS - 1)) * BLOCK, from: back, to: 0 }
      : { z: south[0] + Math.floor(random() * SOUTH) * BLOCK, from: south[0], to: south[1] };
  };
  const onTheRoad = (length: number, onHighway: number) =>
    Array.from({ length }, (_, i) => {
      const way = i % 2 ? 1 : -1;
      if (i < onHighway)
        return {
          ...{ way, across: false, from: -100, to: 100, at: (random() - 0.5) * 200 },
          side: HIGHWAY + way * (0.55 + (i % 4 > 1 ? 0.7 : 0)),
          speed: mix(2.8, 4.6, random()),
        };
      const { z, from, to } = street(i);
      const across = i % 3 === 0;
      const speed = mix(0.9, 1.5, random());
      if (across) {
        const x = (Math.floor(random() * FAR * 2) - FAR) * BLOCK;
        return { way, across, from, to, at: mix(from, to, random()), side: x - way * 0.2, speed };
      }
      const end = FAR * BLOCK;
      return {
        way,
        across,
        from: -end,
        to: end,
        at: mix(-end, end, random()),
        side: z + way * 0.2,
        speed,
      };
    });
  const cars = onTheRoad(230, 60);
  /** Vans that are on their way all day. The ones that someone sends out come on top. */
  const rounds = onTheRoad(56, 14);
  const lane = new MeshLambertMaterial({ vertexColors: true });
  const carShape = vehicle([
    [0, 0.06, 0.86, 0.2, 0.4, '#ffffff'],
    [-0.04, 0.26, 0.46, 0.16, 0.36, '#3a4650'],
  ]);
  const vanShape = vehicle([
    [-0.2, 0.08, 0.95, 0.68, 0.56, '#ffffff'],
    [0.48, 0.08, 0.4, 0.46, 0.54, '#f6d94a'],
    [0.53, 0.32, 0.32, 0.18, 0.56, '#3a4650'],
    [-0.2, 0.34, 0.96, 0.16, 0.57, '#1c4fa8'],
  ]);
  const moving = (geometry: BufferGeometry, material: MeshLambertMaterial, count: number) => {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const traffic = moving(carShape, lane, cars.length);
  cars.forEach((_, i) => {
    traffic.setColorAt(i, new Color(PAPER[i % PAPER.length]));
  });
  const VANS = 12;
  const fleet = moving(vanShape, lane, VANS + rounds.length);
  for (let i = 0; i < VANS + rounds.length; i++) fleet.setColorAt(i, new Color('#ffffff'));
  const beamShape = new Shape()
    .moveTo(0.4, -0.12)
    .lineTo(2.1, -0.42)
    .lineTo(2.1, 0.42)
    .lineTo(0.4, 0.12);
  const glow = new MeshBasicMaterial({ color: '#ffe39a', transparent: true, depthWrite: false });
  const beams = new InstancedMesh(
    new ExtrudeGeometry(beamShape, { depth: 0.01, bevelEnabled: false }).rotateX(-Math.PI / 2),
    glow,
    cars.length + VANS + rounds.length,
  );
  beams.frustumCulled = false;
  scene.add(beams);
  const train = moving(box, paint('#ffffff'), 5);
  for (let i = 0; i < 5; i++) train.setColorAt(i, new Color(i ? '#e9eef2' : MOVING));

  const vans: Van[] = [];
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const VAN_SPEED = 5.5;

  function tint(block: Block, color: string | null) {
    for (const i of block.boxes) buildings.setColorAt(i, new Color(color ?? boxes[i]?.color));
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  }

  /** A van leaves the depot, takes the streets, and the building turns from yellow to green. */
  function send(block: Block) {
    if (block.state === 'busy' || vans.length >= VANS) return;
    block.state = 'busy';
    if (still) {
      tint(block, DELIVERED);
      return void setTimeout(() => finish(block), 4000);
    }
    tint(block, ASSIGNED);
    const street = Math.ceil(block.z / BLOCK) * BLOCK; // the street in front of it
    const side = DEPOT.x + 0.25;
    vans.push({
      block,
      gone: 0,
      path: [
        new Vector2(side, DEPOT.z),
        new Vector2(side, street + 0.25),
        new Vector2(block.x, street + 0.25),
      ],
    });
  }
  function finish(block: Block) {
    block.state = 'idle';
    tint(block, block === hovered ? ASSIGNED : null);
    wake();
  }

  function drive(van: Van, i: number, dt: number) {
    van.gone += dt * VAN_SPEED;
    let left = van.gone;
    for (let leg = 1; leg < van.path.length; leg++) {
      const [a, b] = [van.path[leg - 1] as Vector2, van.path[leg] as Vector2];
      const length = a.distanceTo(b);
      if (left < length) {
        dummy.position.set(mix(a.x, b.x, left / length), 0, mix(a.y, b.y, left / length));
        dummy.rotation.set(0, Math.atan2(a.y - b.y, b.x - a.x), 0);
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        fleet.setMatrixAt(i, dummy.matrix);
        beams.setMatrixAt(cars.length + i, dummy.matrix);
        return true;
      }
      left -= length;
    }
    tint(van.block, DELIVERED);
    setTimeout(() => finish(van.block), 5000);
    return false;
  }

  // ---- The mouse ----
  const pointer = new Vector2(9, 9);
  const ray = new Raycaster();
  let hovered: Block | null = null;
  let toy: (() => void) | null = null;
  let looked = false;
  let turn = 0;
  let turnTo = 0;
  let held: { x: number; turn: number; moved: boolean } | null = null;

  function look() {
    looked = false;
    ray.setFromCamera(pointer, camera);
    const hit = held?.moved ? undefined : ray.intersectObject(buildings)[0]?.instanceId;
    const block = (hit !== undefined && blockOf.get(hit)) || null;
    toy = block || held?.moved ? null : details.toy(ray);
    canvas.style.cursor = block || toy ? 'pointer' : 'grab';
    if (block === hovered) return;
    if (hovered?.state === 'idle') tint(hovered, null);
    hovered = block;
    if (hovered?.state === 'idle') tint(hovered, ASSIGNED);
  }
  const off = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    name: K,
    run: (e: HTMLElementEventMap[K]) => void,
  ) => canvas.addEventListener(name, run, { signal: off.signal });
  on('pointermove', (e) => {
    pointer.set(
      (e.offsetX / canvas.clientWidth) * 2 - 1,
      1 - (e.offsetY / canvas.clientHeight) * 2,
    );
    looked = true;
    if (held) {
      const by = e.clientX - held.x;
      if (Math.abs(by) > 4) held.moved = true;
      if (held.moved) turnTo = held.turn - by * 0.0026;
    }
    wake();
  });
  on('pointerleave', () => {
    pointer.set(9, 9);
    looked = true;
    wake();
  });
  on('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    held = { x: e.clientX, turn: turnTo, moved: false };
  });
  on('pointerup', (e) => {
    pointer.set(
      (e.offsetX / canvas.clientWidth) * 2 - 1,
      1 - (e.offsetY / canvas.clientHeight) * 2,
    );
    const moved = held?.moved;
    held = null;
    look();
    if (!moved && hovered) send(hovered);
    else if (!moved) toy?.();
    wake();
  });
  on('pointercancel', () => {
    held = null;
  });
  // Scrolling goes around the city, too.
  on('wheel', (e) => {
    turnTo += (e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0012;
    wake();
  });
  on('dblclick', () => {
    // Back to the front, the short way.
    turnTo = Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    wake();
  });

  // ---- Light ----
  const warm = new Color('#ff9a52');
  const white = new Color('#fff6e6');
  const dusky = new Color('#c3aede');
  const moonlight = new Color('#8fb0ea');
  let shadowAt = -1;
  function setTime(t: number) {
    // In a straight line, as the sky behind it fades, or the sea would not meet the sky.
    const low = Math.min(1, Math.max(0, (t - 0.1) / 0.35));
    const dark = Math.min(1, Math.max(0, (t - 0.45) / 0.4));
    const [day, dusk, late] = HORIZON;
    const [r, g, b] = day.map((v, i) =>
      mix(mix(v, dusk[i] as number, low), late[i] as number, dark),
    ) as Rgb;
    fog.color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
    // The sun goes down on the right; the moon comes up more to the left and in front.
    const sunUp = 1 - Math.min(1, t / 0.5);
    const moonUp = Math.max(0, (t - 0.5) / 0.5);
    if (t < 0.5) sun.position.set(mix(62, 34, sunUp), mix(4, 52, sunUp), mix(-6, 26, sunUp));
    else sun.position.set(-30, mix(6, 46, moonUp), 24);
    sun.color.copy(t < 0.5 ? white : moonlight);
    if (t < 0.5) sun.color.lerp(warm, low);
    sun.intensity = t < 0.5 ? mix(2.6, 0, ramp(0.36, 0.5, t)) : mix(0, 0.9, moonUp);
    sky.color
      .set('#dfeaf5')
      .lerp(dusky, low * (1 - dark))
      .lerp(moonlight, dark * 0.8);
    sky.intensity = mix(1.55, 0.42, ramp(0.35, 0.8, t));
    night.value = ramp(0.38, 0.7, t);
    glow.opacity = night.value * 0.5;
    beams.visible = glow.opacity > 0;
    sign.setTime(t);
    details.setNight(
      night.value,
      sun.color,
      t < 0.5 ? mix(2, 8, sunUp) : mix(-14, -5, moonUp),
      t < 0.5 ? low * 0.75 * (1 - ramp(0.4, 0.5, t)) + 0.12 : moonUp * 0.4,
    );
    // Shadows cost the most, and move too slowly for anyone to see every step.
    if (Math.abs(t - shadowAt) > 0.015 || t === 0 || t === 1) {
      shadowAt = t;
      renderer.shadowMap.needsUpdate = true;
    }
    wake();
  }

  // ---- Drawing ----
  let clock = 0;
  let before = 0;
  let frame = 0;
  let next = 3;
  let slow = 0;
  let calm = still;
  let builtAt = still ? 1 : 0;

  function build(share: number) {
    boxes.forEach((b, i) => {
      const late = Math.hypot(b.x - DEPOT.x, b.z - DEPOT.z) / 75;
      const up = ramp(late * 0.6, late * 0.6 + 0.4, share);
      place(buildings, i, { ...b, y: b.y * up, h: Math.max(b.h * up, 0.001) });
    });
    buildings.instanceMatrix.needsUpdate = true;
    buildings.computeBoundingSphere();
    for (const mesh of landmarks) mesh.scale.y = Math.max(share, 0.001);
    renderer.shadowMap.needsUpdate = true;
  }

  function move(dt: number) {
    const roll = (c: (typeof cars)[number], size: number) => {
      c.at += c.way * c.speed * dt;
      if (c.at > c.to) c.at = c.from;
      else if (c.at < c.from) c.at = c.to;
      dummy.position.set(c.across ? c.side : c.at, 0, c.across ? c.at : c.side);
      dummy.rotation.set(0, (c.way > 0 ? 0 : Math.PI) - (c.across ? Math.PI / 2 : 0), 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
    };
    cars.forEach((c, i) => {
      roll(c, i < 60 ? 1.2 : 0.8);
      traffic.setMatrixAt(i, dummy.matrix);
      beams.setMatrixAt(i, dummy.matrix);
    });
    rounds.forEach((c, i) => {
      roll(c, i < 14 ? 1.2 : 0.8);
      fleet.setMatrixAt(VANS + i, dummy.matrix);
      beams.setMatrixAt(cars.length + VANS + i, dummy.matrix);
    });
    for (let i = 0; i < 5; i++)
      place(train, i, {
        x: 80 - ((clock * 5.5) % 190) + i * 2.35,
        y: 2.14,
        z: 2.5,
        w: 2.25,
        h: 0.72,
        d: 0.7,
      });
    for (let i = vans.length - 1; i >= 0; i--) if (!drive(vans[i] as Van, i, dt)) vans.splice(i, 1);
    for (let i = vans.length; i < VANS; i++) {
      fleet.setMatrixAt(i, hidden);
      beams.setMatrixAt(cars.length + i, hidden);
    }
    for (const mesh of [traffic, beams, train, fleet]) mesh.instanceMatrix.needsUpdate = true;
    details.move(clock, dt);
    districts.move(clock);
  }

  function face(to: number) {
    camera.position.set(Math.sin(to) * CIRCLE.r, 11.5, CIRCLE.z + Math.cos(to) * CIRCLE.r);
    camera.lookAt(CIRCLE.x, 8.3, CIRCLE.z);
    camera.updateMatrixWorld();
  }

  function draw(now: number) {
    frame = 0;
    const took = before ? now - before : 16;
    before = now;
    const dt = Math.min(took / 1000, calm ? 0.3 : 0.05);
    clock += dt;
    if (builtAt < 1) {
      builtAt = Math.min(1, builtAt + dt / 1.8);
      build(builtAt);
    }
    if (!still) move(dt);
    // Now and then a delivery goes out by itself.
    if (!calm && clock > next) {
      next = clock + 3.5;
      const block = blocks[Math.floor(Math.random() * IN_FRONT)];
      if (block) send(block);
    }
    if (looked) look();

    const sway = still || Math.abs(pointer.x) > 1 ? 0 : pointer.x * 0.05;
    const to = turnTo + sway;
    turn = still ? to : mix(turn, to, 1 - Math.exp(-dt * 6));
    face(turn);
    renderer.render(scene, camera);

    // A computer that cannot keep up gets fewer pixels first, then a city that only moves when it
    // must, four times a second, so that signing in stays quick.
    slow = took > 45 ? slow + took : Math.max(0, slow - took);
    if (slow > 600) {
      slow = 0;
      if (renderer.getPixelRatio() > 1) renderer.setPixelRatio(1);
      else {
        calm = true;
        builtAt = 1;
        build(1);
        wake();
      }
    }
    if (!calm || builtAt < 1 || vans.length || Math.abs(turn - to) > 0.001) wake();
    else before = 0;
  }
  function wake() {
    if (frame) return;
    if (calm && !still) frame = window.setTimeout(() => (frame = requestAnimationFrame(draw)), 250);
    else frame = requestAnimationFrame(draw);
  }

  const size = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The sign stands on the left, so the city moves to the right of it. On a phone it stands below:
    // there the camera sees more to both sides, and the city moves up.
    const phone = w <= 600;
    camera.fov = phone ? 42 : 26;
    camera.setViewOffset(w, h, w > 900 ? -w * 0.16 : 0, phone ? h * 0.2 : 0, w, h);
    face(0);
    sign.fit(camera, w, h);
    wake();
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  size.observe(canvas);
  build(builtAt);
  move(0);
  setTime(first);

  return {
    setTime,
    write(lines, rtl) {
      sign.paint(lines, rtl);
      face(0);
      sign.fit(camera, canvas.clientWidth, canvas.clientHeight);
      wake();
    },
    stop() {
      sign.stop();
      cancelAnimationFrame(frame);
      clearTimeout(frame);
      frame = -1;
      size.disconnect();
      off.abort();
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        o.material.dispose();
        if (o instanceof InstancedMesh) o.dispose();
      });
      sun.dispose();
      renderer.dispose();
    },
  };
}
