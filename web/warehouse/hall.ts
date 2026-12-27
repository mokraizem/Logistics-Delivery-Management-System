// A warehouse without its roof. It draws what the page says and reports what the mouse does.
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BAYS,
  LEVELS,
  type Parcel,
  type Place,
  type Step,
  shelvesOf,
} from '../../shared/warehouse.ts';
import { hours } from '../scene/hours.ts';

export type Shown = {
  racks: number;
  now: number;
  signs: { in: string; out: string };
  parcels: { parcel: Parcel; place: Place }[];
  open: number | null;
  lit: number | null;
};
/** Where a package is held: a place in this hall, or the tab of another warehouse. */
export type Aim = { step: Step; shelf: string | null } | { warehouse: string };
type Hands = {
  onOpen(id: number | null): void;
  onHover(id: number | null): void;
  onAim(aim: Aim | null): void;
  onMove(id: number, to: Aim): void;
  onNext(id: number): void;
};
export type Hall = {
  show(next: Shown): void;
  setTime(t: number): void;
  reset(): void;
  stop(): void;
};

type Thing = { id: number; group: Group; body: Mesh; path: Vector3[]; at: number; long: number };

// All in meters. Racks stand in two columns, one row behind the other; docks to the left and right.
const BAY = 1.55;
const RACK = BAY * BAYS;
const GAP = 1.7;
const ROW = 3.7;
const DOCK = 4.6;
const FRONT = 2.7;
const LEVEL = 1.42;
const BED = 4.8;
const LANES = 3.3;
const HOME = { az: 0.13, el: 0.64, zoom: 1.06, x: 0, z: 0 };
const YELLOW = '#f0c23a';
const BLUE = '#1c4fa8';
/** Cardboard, pallets wrapped in film, and plastic crates. */
const WRAPS = ['#c89a62', '#b98a54', '#dfe2e0', '#d3ab78', '#c08f58', '#5f8fbf', '#cfa36c'];

export function startHall(canvas: HTMLCanvasElement, still: boolean, start: number, hands: Hands) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 200);
  const tint = hours(start);
  const sun = new DirectionalLight();
  tint.light(sun, '#fff2d8/#a9c0f0', 2.3, 0.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, far: 70 });
  sun.shadow.normalBias = 0.04;
  const air = new HemisphereLight();
  tint.light(air, '#f3f8ff/#7f97cc', 1.9, 1.5);
  tint.color(air.groundColor, '#a89f8c/#2b3040');
  scene.add(air, sun, sun.target);

  // They burn at night only, but are always there: another number of lamps would stop the picture for a moment.
  const lamps = [0, 1, 2, 3].map(() => {
    const it = new PointLight('#ffd9a0', 0, 15, 1.7);
    tint.light(it, '#ffd9a0', 0, 34);
    scene.add(it);
    return it;
  });

  // ---- Paint, made once and shared ----

  const paints = new Map<string, Material>();
  function paint(color: string, bright = false) {
    const key = `${color} ${bright}`;
    let it = paints.get(key);
    if (!it) {
      it = bright ? tint.bright(color) : tint.paint(color);
      paints.set(key, it);
    }
    return it;
  }
  const signs = new Map<string, Material>();
  /** Letters on a board; without a ground they are painted on the floor. */
  function sign(words: string, ink: string, ground?: string) {
    const key = `${words} ${ink} ${ground}`;
    let it = signs.get(key);
    if (it) return it;
    const paper = document.createElement('canvas');
    [paper.width, paper.height] = [256, 128];
    const pen = paper.getContext('2d') as CanvasRenderingContext2D;
    if (ground) {
      pen.fillStyle = ground;
      pen.fillRect(0, 0, 256, 128);
    }
    pen.fillStyle = ground ? ink : '#ffffff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = '700 88px "Overpass Variable", "Readex Pro Variable", sans-serif';
    pen.fillText(words, 128, 70, 240);
    const map = new CanvasTexture(paper);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    // Boards are lit from inside, so their letters can be read at night.
    it = ground ? new MeshBasicMaterial({ map }) : tint.paint(ink, { map, transparent: true });
    signs.set(key, it);
    return it;
  }

  // ---- The building, built again when it gets another size ----

  let place = new Group();
  scene.add(place);
  let built = '';
  let [right, back] = [RACK, -5]; // where the racks end, and the back wall
  let parts = new Map<string, BufferGeometry[]>();
  type Range = readonly [number, number];
  function box([x1, x2]: Range, [y1, y2]: Range, [z1, z2]: Range, color: string) {
    const it = new BoxGeometry(x2 - x1, y2 - y1, z2 - z1);
    it.translate((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    add(it, color);
  }
  function add(it: BufferGeometry, color: string) {
    const same = parts.get(color);
    if (same) same.push(it);
    else parts.set(color, [it]);
  }
  /** Everything of one color becomes one thing to draw. */
  function bake(into: Group) {
    for (const [color, all] of parts) {
      const mesh = new Mesh(
        mergeGeometries(all),
        paint(color.replace('**', ''), color.endsWith('**')),
      );
      for (const it of all) it.dispose();
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
    }
    parts = new Map();
  }
  function board(words: string, [w, h]: Range, at: Vector3, ink: string, ground?: string) {
    const it = new Mesh(new PlaneGeometry(w, h), sign(words, ink, ground));
    it.position.copy(at);
    if (!ground) it.rotation.x = -Math.PI / 2;
    it.receiveShadow = true;
    place.add(it);
  }

  const rackAt = (r: number) => ({ x: (r % 2) * (RACK + GAP), z: -Math.floor(r / 2) * ROW });

  function build({ racks, signs: words }: Shown) {
    const key = `${racks} ${words.in}`;
    if (key === built) return;
    built = key;
    place.traverse((o) => 'geometry' in o && (o as Mesh).geometry.dispose());
    scene.remove(place);
    place = new Group();
    scene.add(place);
    right = racks > 1 ? RACK * 2 + GAP : RACK;
    back = -Math.max(1, Math.ceil(racks / 2) - 1) * ROW - 1.7;
    const [west, east] = [-DOCK, right + DOCK];

    // Floor, the yard outside, and the lines people follow.
    box([west, east], [-0.4, 0], [back, FRONT], '#d3d1c9/#5c6474');
    const yellow = '#f0c23a/#c9a13a';
    for (const x of [-0.75, right + 0.65])
      box([x, x + 0.1], [0, 0.012], [back + 0.2, FRONT - 0.2], yellow);
    for (let r = 0; r < racks; r += 2)
      box([-0.65, right + 0.65], [0, 0.012], [rackAt(r).z + 0.85, rackAt(r).z + 0.93], yellow);
    const chalk = '#ffffff/#aab4c8';
    board(words.in, [3, 1.5], new Vector3(-DOCK / 2 - 0.4, 0.02, FRONT - 0.75), chalk);
    board(words.out, [3, 1.5], new Vector3(right + DOCK / 2 + 0.4, 0.02, FRONT - 0.75), chalk);

    // The back wall: ribbed steel, a blue band, high windows, an office and a clock.
    const wall = '#dfe4e6/#3f4c69';
    box([west, east], [0, 5.4], [back - 0.2, back], wall);
    for (let x = west + 0.4; x < east; x += 0.8)
      box([x, x + 0.06], [0, 5.4], [back, back + 0.03], '#cfd6d9/#36425c');
    box([west, east], [4.95, 5.4], [back, back + 0.06], BLUE);
    for (let x = west + 1; x < east - 2; x += 3)
      box([x, x + 1.9], [4.05, 4.7], [back, back + 0.05], '#a9d3ec/#152240**');
    const office = right / 2 - 1.8;
    box([office, office + 3.6], [2.5, 2.62], [back, back + 1.1], '#4a5560');
    box([office, office + 3.6], [2.62, 3.95], [back, back + 0.9], '#f4f5f3/#55658a');
    for (const x of [0.2, 1.35, 2.5])
      box(
        ...([
          [office + x, office + x + 0.9],
          [2.95, 3.7],
          [back + 0.88, back + 0.93],
        ] as const),
        '#7fb3cf/#ffd48a*',
      );
    for (let i = 0; i < 9; i++)
      box(
        ...([
          [office + 3.6 + i * 0.27, office + 3.9 + i * 0.27],
          [2.48 - i * 0.28, 2.53 - i * 0.28],
          [back + 0.05, back + 0.95],
        ] as const),
        '#4a5560',
      );

    // Low side walls, so everyone can look over them, with a gate for each vehicle.
    for (const [x, out] of [
      [west, -1],
      [east, 1],
    ] as const) {
      const gates = [lane(1) + 1.45, lane(1) - 1.45, lane(0) + 1.45, lane(0) - 1.45].sort(
        (a, b) => a - b,
      );
      for (const [from, to] of [
        [back, gates[0]],
        [gates[1], gates[2]],
        [gates[3], FRONT],
      ] as [number, number][])
        if (to - from > 0.1) box([x - 0.1, x + 0.1], [0, 1], [from, to], wall);
      for (const z of gates) box([x - 0.14, x + 0.14], [0, 3.1], [z - 0.1, z + 0.1], yellow);
      for (const n of [0, 1]) {
        const z: Range = [lane(n) - 1.45, lane(n) + 1.45];
        box([x - 0.2, x + 0.2], [3.1, 3.5], z, '#33404d');
        for (let i = 0; i < 6; i++)
          box(
            ...([
              [x + out * 0.02 - 0.18, x + out * 0.02 + 0.18],
              [0, 0.02],
              [z[0] + (i * 2.9) / 6, z[0] + ((i + 1) * 2.9) / 6],
            ] as const),
            i % 2 ? '#24262a' : YELLOW,
          );
      }
      // Bollards, and a palm that Dubai puts beside every gate.
      for (const z of [lane(0) + 1.9, lane(0) - 1.65]) {
        const post = new CylinderGeometry(0.1, 0.1, 1.1, 12);
        add(post.translate(x + out * 0.7, 0.15, z), YELLOW);
      }
      const chalkLine = '#f3f3ee/#8c96aa';
      for (const n of [-1, 0, 1]) {
        const z = lane(n) - LANES / 2;
        const far = x + out * (BED + 3);
        box([Math.min(x, far), Math.max(x, far)], [-0.4, -0.39], [z - 0.05, z + 0.05], chalkLine);
      }
      palm(x + out * 3.2, back - 0.6);
      palm(x + out * 6.4, FRONT + 1.7);
    }

    for (let r = 0; r < racks; r++) rack(r);

    // Pallets for later, a bin, a ladder.
    for (let i = 0; i < 6; i++)
      box([west + 0.3, west + 1.5], [i * 0.15, i * 0.15 + 0.11], [back + 0.3, back + 1.3], WOOD);
    box([east - 1.2, east - 0.3], [0.1, 1], [back + 0.3, back + 1.3], '#3c7a4e');
    box([east - 1.25, east - 0.25], [1, 1.08], [back + 0.25, back + 1.35], '#2d5c3b');
    person(-1.35, -2.2, '#e8694a');
    person(right + 1.1, back + 1.5, '#e8b93a');
    bake(place);

    const yard = new Mesh(new PlaneGeometry(120, 60), new ShadowMaterial({ opacity: 0.28 }));
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(right / 2, -0.4, 0);
    yard.receiveShadow = true;
    place.add(yard);

    // Lamps along the wall; at night they are what lights the hall.
    for (let i = 0; i < lamps.length; i++) {
      const x = west + 2 + (i * (east - west - 4)) / 3;
      const shade = new Mesh(new CylinderGeometry(0.12, 0.42, 0.3, 20, 1, true), paint('#33404d'));
      shade.position.set(x, 4.9, back + 1.3);
      const bulb = new Mesh(new SphereGeometry(0.16, 12, 8), paint('#ffe6b0', true));
      bulb.position.set(x, 4.78, back + 1.3);
      place.add(shade, bulb);
      const light = lamps[i] as PointLight;
      light.position.set(x, 4.4, back + 2.6);
    }
    face.position.set(right / 2, 4.5, back + 0.08);
    sun.position.set(right / 2 - 9, 22, FRONT + 14);
    sun.target.position.set(right / 2, 0, back / 2);
    lift.position.set(right + 1.1, 0, FRONT - 1.6);
    parked = lift.position.clone();
  }

  const WOOD = '#a98253';
  const lane = (n: number) => 0.6 - n * LANES;

  function rack(r: number) {
    const { x, z } = rackAt(r);
    const [post, beam] = ['#2b5fc0/#3c62b0', '#e8823a/#d9823a'];
    const top = LEVELS * LEVEL - 0.1;
    for (let b = 0; b <= BAYS; b++)
      for (const side of [-0.5, 0.5])
        box(
          [x + b * BAY - 0.05, x + b * BAY + 0.05],
          [0, top],
          [z + side - 0.05, z + side + 0.05],
          post,
        );
    for (let b = 0; b <= BAYS; b++)
      for (let y = 0.4; y < top; y += 0.9)
        box([x + b * BAY - 0.02, x + b * BAY + 0.02], [y, y + 0.05], [z - 0.5, z + 0.5], post);
    for (let l = 1; l < LEVELS; l++) {
      for (const side of [-0.5, 0.5])
        box([x, x + RACK], [l * LEVEL - 0.13, l * LEVEL], [z + side - 0.04, z + side + 0.04], beam);
      for (let i = 0; i < BAYS * 3; i++)
        box(
          [x + 0.2 + i * (BAY / 3), x + 0.32 + i * (BAY / 3)],
          [l * LEVEL - 0.04, l * LEVEL],
          [z - 0.5, z + 0.5],
          '#aeb4ba',
        );
    }
    const letter = 'ABCDEF'[r] ?? '';
    board(letter, [1.1, 0.55], new Vector3(x + RACK / 2, top + 0.32, z + 0.5), '#ffffff', BLUE);
    box([x + RACK / 2 - 0.57, x + RACK / 2 + 0.57], [top, top + 0.62], [z + 0.42, z + 0.49], BLUE);
  }

  function palm(x: number, z: number) {
    const trunk = new CylinderGeometry(0.1, 0.17, 3.2, 8);
    add(trunk.translate(x, 1.2, z), '#8a6b48');
    for (let i = 0; i < 9; i++) {
      const leaf = new BoxGeometry(1.7, 0.05, 0.28);
      leaf.translate(0.85, 0, 0);
      leaf.rotateZ(-0.35 - (i % 2) * 0.3);
      leaf.rotateY((i / 9) * Math.PI * 2);
      add(leaf.translate(x, 2.85, z), '#4f8a5b/#2f5a48');
    }
  }
  /** Someone in a safety vest. */
  function person(x: number, z: number, vest: string) {
    box([x - 0.13, x + 0.13], [0, 0.75], [z - 0.1, z + 0.1], '#33404d');
    const body = new CapsuleGeometry(0.19, 0.4, 4, 10);
    add(body.translate(x, 1.05, z), vest);
    add(new SphereGeometry(0.13, 12, 8).translate(x, 1.52, z), '#b98a64');
    add(
      new SphereGeometry(0.155, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 1.55, z),
      '#ffffff',
    );
  }

  /** The clock on the wall shows the time of the page. */
  const face = new Group();
  function hand(wide: number, long: number) {
    const form = new BoxGeometry(wide, long, 0.02).translate(0, long / 2, 0);
    const it = new Mesh(form, paint('#1c1d1f'));
    it.position.z = 0.06;
    return it;
  }
  const [hour, minute] = [hand(0.05, 0.26), hand(0.035, 0.38)];
  const dial = new Mesh(
    new CylinderGeometry(0.5, 0.5, 0.06, 32).rotateX(Math.PI / 2),
    paint('#ffffff', true),
  );
  const rim = new Mesh(
    new CylinderGeometry(0.56, 0.56, 0.04, 32).rotateX(Math.PI / 2),
    paint('#33404d'),
  );
  face.add(rim, dial, hour, minute);
  scene.add(face);

  // ---- Vehicles at the gates: yellow brings, the white one with the blue band takes ----

  function truck(color: string, band?: string) {
    const it = new Group();
    box([-BED, 0], [-0.12, 0], [-1.15, 1.15], '#7d6a4f');
    for (const z of [-1.15, 1.05]) box([-BED, 0], [0, 0.22], [z, z + 0.1], band ?? '#4a5560');
    box([-BED - 0.1, -BED], [0, 1.7], [-1.15, 1.15], '#4a5560');
    box([-BED - 1.6, -BED - 0.15], [-0.1, 1.75], [-1.1, 1.1], color);
    box([-BED - 1.63, -BED - 0.9], [0.8, 1.5], [-1.12, 1.12], '#27333f/#ffd48a*');
    if (band) box([-BED - 1.62, -BED - 0.14], [0.25, 0.5], [-1.12, 1.12], band);
    for (const x of [-BED - 0.9, -1.7, -0.7])
      for (const z of [-0.95, 0.95])
        add(
          new CylinderGeometry(0.36, 0.36, 0.3, 20).rotateX(Math.PI / 2).translate(x, -0.1, z),
          '#24262a',
        );
    bake(it);
    scene.add(it);
    return it;
  }
  const bringing = [truck(YELLOW), truck('#e2ddd0')];
  const taking = [truck('#ffffff', BLUE), truck('#ffffff', BLUE)];

  // ---- The forklift, which carries whatever moves ----

  const lift = new Group();
  let parked = new Vector3();
  box([-0.75, 0.45], [0.14, 0.75], [-0.4, 0.4], '#e8694a');
  box([-0.85, -0.45], [0.2, 0.95], [-0.36, 0.36], '#33404d');
  for (const x of [-0.7, 0.35])
    for (const z of [-0.36, 0.36]) box([x, x + 0.05], [0.7, 1.9], [z - 0.03, z + 0.03], '#33404d');
  box([-0.75, 0.45], [1.88, 1.95], [-0.42, 0.42], '#e8694a');
  for (const z of [-0.22, 0.22]) box([0.5, 0.58], [0, 2.1], [z - 0.05, z + 0.05], '#8f979f');
  add(new CapsuleGeometry(0.17, 0.35, 4, 10).translate(-0.15, 1.05, 0), '#3c7a4e');
  add(new SphereGeometry(0.13, 12, 8).translate(-0.15, 1.5, 0), '#b98a64');
  for (const x of [-0.5, 0.25])
    for (const z of [-0.38, 0.38])
      add(
        new CylinderGeometry(0.2, 0.2, 0.14, 16).rotateX(Math.PI / 2).translate(x, 0.2, z),
        '#24262a',
      );
  bake(lift);
  const forks = new Group();
  for (const z of [-0.25, 0.25]) box([0.6, 1.6], [0.02, 0.07], [z - 0.06, z + 0.06], '#8f979f');
  bake(forks);
  lift.add(forks);
  scene.add(lift);

  // ---- Packages: as many cartons as there are pieces, up to twelve ----

  const loads = new Map<number, BufferGeometry>();
  function cartons(count: number) {
    const n = Math.min(12, Math.max(1, count));
    let it = loads.get(n);
    if (it) return it;
    const layers = n > 8 ? 3 : n > 4 ? 2 : 1;
    const [across, deep] = [n > 1 ? 2 : 1, n > 2 ? 2 : 1];
    const high = [0.72, 0.42, 0.32][layers - 1] ?? 0.4;
    const all = Array.from({ length: n }, (_, i) => {
      const [w, d] = [1.14 / across, 0.92 / deep];
      const form = new BoxGeometry(w - 0.03, high - 0.015, d - 0.03);
      return form.translate(
        ((i % across) - (across - 1) / 2) * w,
        0.14 + high * (Math.floor(i / (across * deep)) + 0.5),
        ((Math.floor(i / across) % deep) - (deep - 1) / 2) * d,
      );
    });
    it = mergeGeometries(all) as BufferGeometry;
    for (const a of all) a.dispose();
    loads.set(n, it);
    return it;
  }
  const slats = mergeGeometries([
    ...[-0.4, -0.2, 0, 0.2, 0.4].map((z) =>
      new BoxGeometry(1.2, 0.03, 0.14).translate(0, 0.125, z),
    ),
    ...[-0.4, 0, 0.4].map((z) => new BoxGeometry(1.2, 0.1, 0.09).translate(0, 0.05, z)),
  ]) as BufferGeometry;
  const label = new PlaneGeometry(0.62, 0.31);
  const tones = new Map<string, Material>();
  function tone(id: number, kind: 'plain' | 'lit' | 'pale' | 'held') {
    const key = `${id % WRAPS.length} ${kind}`;
    let it = tones.get(key);
    if (!it) {
      it = new MeshLambertMaterial({
        color: WRAPS[id % WRAPS.length],
        ...(kind === 'lit' && { emissive: '#ffd48a', emissiveIntensity: 0.4 }),
        ...(kind === 'held' && { emissive: '#ffffff', emissiveIntensity: 0.15 }),
        ...(kind === 'pale' && { transparent: true, opacity: 0.35 }),
      });
      tones.set(key, it);
    }
    return it;
  }

  const things = new Map<number, Thing>();
  let now: Shown | null = null;

  function shelfAt(code: string) {
    const { x, z } = rackAt(code.charCodeAt(0) - 65);
    const n = Number(code.slice(1)) - 1;
    return new Vector3(x + ((n % BAYS) + 0.5) * BAY, Math.floor(n / BAYS) * LEVEL, z);
  }
  /** The nth place on a dock: two beside each other, five deep, and then on top. */
  function dockAt(side: 'in' | 'out', n: number) {
    const x = 1.6 + (n % 2) * 1.45;
    const deep = Math.floor((FRONT - 1.6 - back) / 1.25);
    return new Vector3(
      side === 'in' ? -x : right + x,
      Math.floor(n / (2 * deep)) * 1.15,
      FRONT - 2.1 - (Math.floor(n / 2) % deep) * 1.25,
    );
  }
  function bedAt(side: 'in' | 'out', n: number) {
    const x = 0.95 + (Math.floor(n / 2) % 3) * 1.4;
    const gate = DOCK + 0.35;
    return new Vector3(
      side === 'in' ? -gate - x : right + gate + x,
      0.02 + Math.floor(n / 12) * 1.15,
      lane(Math.floor(n / 6) % 2) + (n % 2 ? -0.52 : 0.52),
    );
  }

  /** Where every package stands, counted in the order in which they came. */
  function stand({ parcels }: Shown) {
    const seen = { coming: 0, back: 0, arrived: 0, ready: 0, loaded: 0, shelf: 0, gone: 0 };
    const spots = new Map<number, Vector3>();
    for (const { parcel, place } of parcels) {
      const on = place === 'back' ? 'coming' : place;
      const n = seen[on]++;
      if (on === 'gone') continue;
      spots.set(
        parcel.id,
        on === 'shelf'
          ? shelfAt(parcel.shelf ?? 'A1')
          : on === 'coming'
            ? bedAt('in', n)
            : on === 'loaded'
              ? bedAt('out', n)
              : dockAt(on === 'arrived' ? 'in' : 'out', n),
      );
    }
    return { spots, seen };
  }

  /** Along the aisles, never through a rack. */
  function wayTo(from: Vector3, to: Vector3) {
    const aisle = (p: Vector3) =>
      p.x < -0.8 || p.x > right + 0.8 ? p.z : Math.min(FRONT - 0.7, p.z + 1.75);
    const lanes = [-0.9, RACK + GAP / 2, right + 0.9].filter((x) => x < right + 1);
    const middle = (from.x + to.x) / 2;
    const cross = lanes.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
    const low = (x: number, z: number) => new Vector3(x, 0.05, z);
    const [a, b] = [aisle(from), aisle(to)];
    const line = [from, new Vector3(from.x, from.y, a), low(from.x, a)];
    if (Math.abs(a - b) > 0.1) line.push(low(cross, a), low(cross, b));
    line.push(low(to.x, b), new Vector3(to.x, to.y, b), to);
    return line.filter((p, i) => i === 0 || p.distanceTo(line[i - 1] as Vector3) > 0.02);
  }
  const lengthOf = (line: Vector3[]) =>
    line.reduce((sum, p, i) => sum + (i ? p.distanceTo(line[i - 1] as Vector3) : 0), 0);

  let carrying: Thing | null = null;
  function show(next: Shown) {
    const first = !now;
    const other = `${next.racks} ${next.signs.in}` !== built;
    now = next;
    if (grabbed?.moved) return; // redrawn when it is let go
    build(next);
    const { spots, seen } = stand(next);
    minute.rotation.z = (-next.now / 60) * Math.PI * 2;
    hour.rotation.z = (-next.now / 720) * Math.PI * 2;
    for (const [i, it] of bringing.entries()) {
      it.position.set(-DOCK - 0.35, 0, lane(i));
      it.visible = i === 0 || seen.coming > 6;
    }
    for (const [i, it] of taking.entries()) {
      it.position.set(right + DOCK + 0.35, 0, lane(i));
      it.rotation.y = Math.PI;
      it.visible = i === 0 || seen.loaded > 6;
    }

    for (const [id, thing] of things)
      if (!spots.has(id)) {
        scene.remove(thing.group);
        things.delete(id);
      }
    for (const { parcel, place } of next.parcels) {
      const to = spots.get(parcel.id);
      if (!to) continue;
      let it = things.get(parcel.id);
      if (!it) {
        const group = new Group();
        const body = new Mesh(cartons(parcel.count), tone(parcel.id, 'plain'));
        body.userData.id = parcel.id;
        const under = new Mesh(slats, paint(WOOD));
        for (const mesh of [body, under]) mesh.castShadow = mesh.receiveShadow = true;
        group.add(body, under);
        if (parcel.order) {
          const tag = new Mesh(label, sign(String(parcel.order), '#1c1d1f', '#fbe27a'));
          tag.position.set(0, 0.4, 0.462);
          group.add(tag);
        }
        group.position.copy(to);
        scene.add(group);
        it = { id: parcel.id, group, body, path: [to], at: 1, long: 0 };
        things.set(parcel.id, it);
      }
      it.body.geometry = cartons(parcel.count);
      const end = it.path.at(-1) as Vector3;
      if (!end.equals(to) || (it.at >= 1 && !it.group.position.equals(to))) {
        const near = it.group.position.distanceTo(to) < 0.6;
        it.path = near ? [it.group.position.clone(), to] : wayTo(it.group.position.clone(), to);
        it.long = lengthOf(it.path);
        it.at = still || first || other ? 1 : 0;
        if (it.at) it.group.position.copy(to);
        else if (!near) carrying = it;
      }
      const lit = next.lit === parcel.id;
      it.body.material = tone(parcel.id, lit ? 'lit' : place === 'coming' ? 'pale' : 'plain');
    }
    if (other) carrying = null;
    wake();
  }

  // ---- The mouse ----

  const ray = new Raycaster();
  const pointer = new Vector2();
  const view = { ...HOME };
  let goal = { ...HOME };
  let grabbed: {
    thing: Thing;
    plane: Plane;
    offset: Vector3;
    aim: Aim | null;
    moved: boolean;
    x: number;
    y: number;
  } | null = null;
  let turning: { x: number; y: number; az: number; el: number; moved: boolean } | null = null;
  let over: number | null = null;
  const edge = new LineBasicMaterial();
  tint.color(edge.color, '#1c4fa8/#8db4f5');
  const halo = new LineSegments(
    new EdgesGeometry(new BoxGeometry(1.3, 1.15, 1.08).translate(0, 0.56, 0)),
    edge,
  );
  scene.add(halo);
  /** Green ground under every place that is free, while a package is in the air. */
  const pads = new Group();
  const pad = new PlaneGeometry(1.25, 1).rotateX(-Math.PI / 2);
  const green = new MeshBasicMaterial({ color: '#4fae6a', transparent: true, opacity: 0.55 });
  scene.add(pads);

  function look(e: MouseEvent) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2);
    ray.setFromCamera(pointer, camera);
  }
  function under(e: MouseEvent) {
    look(e);
    const [hit] = ray.intersectObjects(
      [...things.values()].map((t) => t.body),
      false,
    );
    return hit && { hit, thing: things.get(hit.object.userData.id) as Thing };
  }

  type Target = { aim: Aim; at: Vector3 };
  let targets: Target[] = [];
  function findTargets(id: number, shown: Shown) {
    const used = new Set(shown.parcels.flatMap(({ parcel: p }) => (p.id !== id && p.shelf) || []));
    const { seen } = stand(shown);
    const free = (step: Step, at: Vector3): Target => ({ aim: { step, shelf: null }, at });
    targets = [
      ...shelvesOf(shown.racks)
        .filter((s) => !used.has(s))
        .map((shelf): Target => ({ aim: { step: 'shelf', shelf }, at: shelfAt(shelf) })),
      free('coming', bedAt('in', seen.coming)),
      free('arrived', dockAt('in', seen.arrived)),
      free('ready', dockAt('out', seen.ready)),
      free('sent', bedAt('out', seen.loaded)),
    ];
    pads.clear();
    for (const { at } of targets) {
      const it = new Mesh(pad, green);
      it.position.copy(at).setY(at.y + 0.03);
      pads.add(it);
    }
  }
  /** The place people point at: the nearest one on the screen, or the dock or vehicle they are over. */
  function target(e: PointerEvent): Target | null {
    const { width, height } = canvas.getBoundingClientRect();
    let best: Target | null = null;
    let least = 46;
    for (const t of targets) {
      const at = t.at.clone().setY(t.at.y + 0.5);
      at.project(camera);
      const far = Math.hypot(((at.x - pointer.x) * width) / 2, ((at.y - pointer.y) * height) / 2);
      if (far < least) [best, least] = [t, far];
    }
    if (best) return best;
    look(e);
    const floor = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!floor || floor.z > FRONT + 0.5 || floor.z < back - 1) return null;
    const { x } = floor;
    const step =
      x < -DOCK - BED - 2.5 || x > right + DOCK + BED + 2.5
        ? null
        : x < -DOCK
          ? 'coming'
          : x < -0.7
            ? 'arrived'
            : x > right + DOCK
              ? 'sent'
              : x > right + 0.7
                ? 'ready'
                : null;
    return targets.find((t) => 'step' in t.aim && t.aim.step === step) ?? null;
  }

  function onDown(e: PointerEvent) {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    const it = under(e);
    if (it)
      grabbed = {
        ...{ thing: it.thing, aim: null, moved: false, x: e.clientX, y: e.clientY },
        plane: new Plane().setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(new Vector3()),
          it.hit.point,
        ),
        offset: it.thing.group.position.clone().sub(it.hit.point),
      };
    else turning = { x: e.clientX, y: e.clientY, az: goal.az, el: goal.el, moved: false };
  }
  function onPointerMove(e: PointerEvent) {
    if (turning) {
      const [dx, dy] = [e.clientX - turning.x, e.clientY - turning.y];
      turning.moved ||= Math.hypot(dx, dy) > 4;
      goal.az = Math.min(1.1, Math.max(-1.1, turning.az - dx * 0.005));
      goal.el = Math.min(1.35, Math.max(0.3, turning.el + dy * 0.005));
      return wake();
    }
    if (!grabbed) {
      const id = under(e)?.thing.id ?? null;
      if (id === over) return;
      over = id;
      canvas.style.cursor = id ? 'grab' : '';
      hands.onHover(id);
      return;
    }
    if (!now) return;
    if (!grabbed.moved) {
      if (Math.hypot(e.clientX - grabbed.x, e.clientY - grabbed.y) < 5) return;
      grabbed.moved = true;
      grabbed.thing.at = 1;
      if (carrying === grabbed.thing) carrying = null;
      findTargets(grabbed.thing.id, now);
      canvas.style.cursor = 'grabbing';
    }
    look(e);
    const { group, body, id } = grabbed.thing;
    const tab = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>('[data-warehouse]')?.dataset.warehouse;
    const to = tab ? null : target(e);
    const aim = tab ? { warehouse: tab } : (to?.aim ?? null);
    if (JSON.stringify(aim) !== JSON.stringify(grabbed.aim)) hands.onAim(aim);
    grabbed.aim = aim;
    const free = ray.ray.intersectPlane(grabbed.plane, new Vector3());
    if (to) group.position.copy(to.at);
    else if (free) group.position.copy(free.add(grabbed.offset));
    group.position.y = Math.max(0, group.position.y);
    body.material = tone(id, 'held');
    wake();
  }
  function onUp(e: PointerEvent) {
    const [was, turned] = [grabbed, turning];
    grabbed = turning = null;
    canvas.style.cursor = '';
    pads.clear();
    if (turned && !turned.moved) hands.onOpen(null);
    if (!was) return;
    if (!was.moved) return hands.onOpen(was.thing.id);
    hands.onAim(null);
    if (now) show(now); // back to where it was, unless the page says otherwise
    if (was.aim && e.type !== 'pointercancel') hands.onMove(was.thing.id, was.aim);
  }
  function reset() {
    goal = { ...HOME };
    wake();
  }
  function onDouble(e: MouseEvent) {
    const it = under(e);
    if (it) hands.onNext(it.thing.id);
    else reset();
  }
  /** Closer to what is under the mouse. */
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    look(e);
    const at = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -1), new Vector3());
    const was = goal.zoom;
    goal.zoom = Math.min(1.15, Math.max(0.28, was * Math.exp(e.deltaY * 0.0012)));
    const share = 1 - goal.zoom / was;
    if (at && share > 0) {
      goal.x += (Math.min(right + 9, Math.max(-9, at.x)) - right / 2 - goal.x) * share;
      goal.z += (Math.min(FRONT, Math.max(back, at.z)) - back / 2 - goal.z) * share;
    } else if (share < 0) {
      goal.x *= Math.max(0, 1 + share * 1.5);
      goal.z *= Math.max(0, 1 + share * 1.5);
    }
    wake();
  }
  function onLeave() {
    if (over === null || grabbed) return;
    over = null;
    hands.onHover(null);
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('dblclick', onDouble);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // ---- Drawing: only while something moves ----

  let frame = 0;
  let before = 0;
  const wake = () => {
    frame ||= requestAnimationFrame(draw);
  };
  /** The point after so many meters on a line, and the way it goes there. */
  function on(line: Vector3[], far: number) {
    let rest = far;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]] as [Vector3, Vector3];
      const long = a.distanceTo(b);
      if (rest <= long || i === line.length - 1)
        return {
          at: a.clone().lerp(b, long ? Math.min(1, rest / long) : 1),
          way: b.clone().sub(a),
        };
      rest -= long;
    }
    return { at: (line[0] as Vector3).clone(), way: new Vector3() };
  }
  function draw(time: number) {
    frame = 0;
    const dt = before ? Math.min(0.05, (time - before) / 1000) : 0.016;
    let busy = false;
    for (const it of things.values()) {
      if (it.at >= 1) continue;
      busy = true;
      it.at = Math.min(1, it.at + dt / Math.min(2.6, 0.35 + it.long / 9));
      const t = it.at * it.at * (3 - 2 * it.at);
      const { at, way } = on(it.path, t * it.long);
      it.group.position.copy(at);
      if (it !== carrying) continue;
      if (Math.hypot(way.x, way.z) > 0.1) {
        lift.rotation.y = Math.atan2(-way.z, way.x);
      }
      const [s, c] = [Math.sin(lift.rotation.y), Math.cos(lift.rotation.y)];
      lift.position.set(at.x - c * 1.15, 0, at.z + s * 1.15);
      forks.position.y = at.y;
      if (it.at === 1) carrying = null;
    }
    if (!carrying && lift.position.distanceTo(parked) > 0.05) {
      // Empty again, it rolls back to where it is out of the way.
      busy = true;
      forks.position.y *= 0.9;
      const way = parked.clone().sub(lift.position);
      const step = Math.min(way.length(), dt * 7);
      lift.rotation.y = Math.atan2(-way.z, way.x);
      lift.position.add(way.setLength(step));
    }
    const share = still ? 1 : 1 - Math.exp(-dt * 12);
    for (const k of ['az', 'el', 'zoom', 'x', 'z'] as const) {
      view[k] += (goal[k] - view[k]) * share;
      if (Math.abs(goal[k] - view[k]) > 0.0005) busy = true;
      else view[k] = goal[k];
    }
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const span = right + (DOCK + BED + 2.4) * 2;
    const tall = (FRONT - back) * Math.sin(view.el) + 6 * Math.cos(view.el);
    const away =
      Math.max(span / 2 / (half * camera.aspect), tall / 2 / half) * view.zoom +
      ((FRONT - back) / 2) * Math.cos(view.el) * view.zoom;
    const aim = new Vector3(right / 2 + view.x, 1.3, back / 2 + 0.8 + view.z);
    camera.position.set(
      aim.x + Math.sin(view.az) * Math.cos(view.el) * away,
      aim.y + Math.sin(view.el) * away,
      aim.z + Math.cos(view.az) * Math.cos(view.el) * away,
    );
    camera.lookAt(aim);
    const chosen = things.get(now?.open ?? -1);
    halo.visible = !!chosen;
    if (chosen) halo.position.copy(chosen.group.position);
    renderer.render(scene, camera);
    before = busy ? time : 0;
    if (busy) wake();
  }

  const size = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  });
  size.observe(canvas);

  return {
    show,
    setTime(t) {
      tint.set(t);
      wake();
    },
    reset,
    stop() {
      cancelAnimationFrame(frame);
      size.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('dblclick', onDouble);
      canvas.removeEventListener('wheel', onWheel);
      scene.traverse((o) => 'geometry' in o && (o as Mesh).geometry.dispose());
      for (const it of loads.values()) it.dispose();
      for (const it of [...paints.values(), ...tones.values()]) it.dispose();
      for (const it of signs.values()) {
        (it as MeshBasicMaterial).map?.dispose();
        it.dispose();
      }
      renderer.dispose();
    },
  } satisfies Hall;
}
