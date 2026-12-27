// A vehicle at the loading dock. It draws what the page says and reports what the mouse does.
import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  ExtrudeGeometry,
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
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Hold } from '../../shared/load.ts';
import { hours } from '../scene/hours.ts';
import { across, along, colorOf, drop, nearest, type Piece, type Placed, snap } from './pack.ts';

export type Shown = {
  hold: Hold;
  truck: boolean;
  /** Every piece, the one that is carried in next first. */
  queue: Piece[];
  placed: Placed[];
  picked: string | null;
  lit: number | null;
};
type Hands = {
  onPick(key: string | null): void;
  onMove(to: Placed): void;
  onOut(key: string): void;
  onTurn(key: string): void;
  onHover(piece: Piece | null): void;
};
export type Dock = {
  show(next: Shown): void;
  setTime(t: number): void;
  front(): void;
  stop(): void;
};

type Thing = { piece: Placed; mesh: Mesh; from: Vector3; to: Vector3; at: number; inside: boolean };

const DEPTH = 6.4; // of the dock, in meters
const YELLOW = '#f0c23a';
const BLUE = '#1c4fa8';
const HOME = { az: 0.5, el: 0.4, zoom: 1 };

export function startDock(canvas: HTMLCanvasElement, still: boolean, start: number, hands: Hands) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 120);
  const tint = hours(start);
  const sun = new DirectionalLight();
  tint.light(sun, '#fff4dc/#b9ccf5', 2.4, 1.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 40 });
  sun.shadow.normalBias = 0.02;
  const lamp = new PointLight('#ffd9a0', 0, 14, 1.6);
  tint.light(lamp, '#ffd9a0', 0, 14);
  const air = new HemisphereLight();
  tint.light(air, '#f3f8ff/#8ea6d8', 1.9, 1.5);
  tint.color(air.groundColor, '#a89f8c/#2b3040');
  scene.add(air, sun, sun.target, lamp);

  // ---- Paint and cardboard, made once and shared ----

  const paints = new Map<string, Material>();
  function paint(color: string, more: Partial<MeshLambertMaterial> = {}) {
    const key = color + JSON.stringify(more);
    let it = paints.get(key);
    if (!it) {
      it = tint.paint(color, more);
      paints.set(key, it);
    }
    return it;
  }
  const labels = new Map<number, CanvasTexture>();
  function label(stop: number) {
    let it = labels.get(stop);
    if (it) return it;
    const paper = document.createElement('canvas');
    paper.width = paper.height = 128;
    const pen = paper.getContext('2d') as CanvasRenderingContext2D;
    pen.fillStyle = colorOf(stop);
    pen.fillRect(0, 0, 128, 128);
    pen.fillStyle = '#1c1d1f';
    pen.font = `700 ${stop > 9 ? 68 : 84}px "Overpass Variable", sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(String(stop), 64, 70);
    it = new CanvasTexture(paper);
    it.colorSpace = SRGBColorSpace;
    it.anisotropy = 8;
    labels.set(stop, it);
    return it;
  }
  const kinds = new Map<string, Material>();
  function cardboard(stop: number, kind: 'plain' | 'lit' | 'pale' | 'bad') {
    const key = `${stop} ${kind}`;
    let it = kinds.get(key);
    if (!it) {
      it = new MeshLambertMaterial({
        map: label(stop),
        ...(kind === 'lit' && { emissive: '#ffffff', emissiveIntensity: 0.16 }),
        ...(kind === 'pale' && { transparent: true, opacity: 0.3 }),
        ...(kind === 'bad' && { color: '#ff6a5c', transparent: true, opacity: 0.75 }),
      });
      kinds.set(key, it);
    }
    return it;
  }
  const line = new LineBasicMaterial({ color: '#1c1d1f', transparent: true, opacity: 0.45 });

  const shapes = new Map<string, { box: BufferGeometry; edges: BufferGeometry }>();
  function shapeOf(p: Piece) {
    const key = `${p.length} ${p.width} ${p.height}`;
    let it = shapes.get(key);
    if (it) return it;
    const [l, h, w] = [p.length / 100, p.height / 100, p.width / 100];
    // A hair smaller, so that neighbors do not melt together.
    const box = new BoxGeometry(l - 0.012, h - 0.006, w - 0.012);
    // The number keeps its shape on every side, whatever the size of the piece.
    const uv = box.getAttribute('uv');
    [w, w, l, l, l, l].forEach((wide, side) => {
      const high = side === 2 || side === 3 ? w : h;
      const print = Math.min(wide, high, 0.6);
      for (let i = side * 4; i < side * 4 + 4; i++)
        uv.setXY(
          i,
          ((uv.getX(i) - 0.5) * wide) / print + 0.5,
          ((uv.getY(i) - 0.5) * high) / print + 0.5,
        );
    });
    it = { box, edges: new EdgesGeometry(box) };
    shapes.set(key, it);
    return it;
  }

  // ---- The place: vehicle, dock and yard, built again when another vehicle drives up ----

  let place = new Group();
  scene.add(place);
  let built = '';
  function box(
    [x1, x2]: [number, number],
    [y1, y2]: [number, number],
    [z1, z2]: [number, number],
    color: string,
    more: Partial<MeshLambertMaterial> = {},
  ) {
    const it = new Mesh(new BoxGeometry(x2 - x1, y2 - y1, z2 - z1), paint(color, more));
    it.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    it.receiveShadow = true;
    place.add(it);
    return it;
  }
  function solid(...it: Parameters<typeof box>) {
    box(...it).castShadow = true;
  }

  function build({ hold, truck }: Shown) {
    const [L, H, W] = [hold.length / 100, hold.height / 100, hold.width / 100];
    const key = `${L} ${H} ${W} ${truck}`;
    if (key === built) return;
    built = key;
    place.traverse((o) => 'geometry' in o && (o as Mesh).geometry.dispose());
    scene.remove(place);
    place = new Group();
    scene.add(place);

    const radius = truck ? 0.48 : 0.35;
    const ground = -0.32 - radius;
    const white = '#f4f6f7/#8d9bb8';

    // The room: only its far sides are drawn, so everyone can look in.
    box([-0.05, L + 0.05], [-0.05, H + 0.05], [-0.05, W + 0.05], white, { side: BackSide });
    const edge = new LineBasicMaterial();
    tint.color(edge.color, '#3b4a63/#dfe8ff');
    const frame = new LineSegments(
      new EdgesGeometry(new BoxGeometry(L + 0.1, H + 0.1, W + 0.1)),
      edge,
    );
    frame.position.set(L / 2, H / 2, W / 2);
    place.add(frame);
    box([0, L], [-0.045, -0.004], [0, W], '#b9935f');
    for (let z = 0.3; z < W; z += 0.3) box([0, L], [-0.004, -0.001], [z, z + 0.012], '#8f6e42');
    solid([-0.05, L], [-0.24, -0.06], [0.12, W - 0.12], '#4a4f57');

    // The cab, seen from the side.
    const [long, top] = truck ? [2, Math.min(H, 2.15)] : [1.75, H - 0.1];
    const side = new Shape();
    side.moveTo(-0.08, ground + 0.3);
    side.lineTo(-long, ground + 0.3);
    side.lineTo(-long, truck ? 0.75 : 0.42);
    side.lineTo(truck ? -long + 0.22 : -0.95, top);
    side.lineTo(-0.08, top);
    const cab = new Mesh(
      new ExtrudeGeometry(side, {
        depth: W + 0.02,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      }),
      paint(YELLOW),
    );
    cab.position.z = -0.01;
    cab.castShadow = true;
    place.add(cab);
    const pane = new Shape();
    pane.moveTo(-0.35, 0.72);
    pane.lineTo(truck ? -long + 0.24 : -1.42, 0.72);
    pane.lineTo(truck ? -long + 0.36 : -0.92, top - 0.2);
    pane.lineTo(-0.35, top - 0.2);
    const glass = new Mesh(
      new ExtrudeGeometry(pane, { depth: W + 0.13, bevelEnabled: false }),
      paint('#27333f/#ffd48a*'),
    );
    glass.position.z = -0.065;
    place.add(glass);

    const tire = new CylinderGeometry(radius, radius, 0.26, 28).rotateX(Math.PI / 2);
    const rim = new CylinderGeometry(radius * 0.55, radius * 0.55, 0.28, 20).rotateX(Math.PI / 2);
    const back = truck ? [L * 0.72, L * 0.72 + 1.1] : [L * 0.72];
    for (const x of [-long * 0.58, ...back])
      for (const z of [0.1, W - 0.1])
        for (const [form, color] of [
          [tire, '#24262a'],
          [rim, '#c9ced4'],
        ] as const) {
          const wheel = new Mesh(form, paint(color));
          wheel.position.set(x, ground + radius, z);
          wheel.castShadow = true;
          place.add(wheel);
        }

    // The dock: a platform as high as the floor of the vehicle, and the depot behind it.
    const [from, to] = [L + 0.12, L + DEPTH];
    const [far, near] = [-1.5, W + 1.5];
    box([from, to], [ground, -0.02], [far, near], '#c6c4bd/#6a7180');
    for (let i = 0; i < 12; i++) {
      const wide = (near - far) / 12;
      const color = i % 2 ? '#24262a' : YELLOW;
      box(
        [from - 0.01, from + 0.16],
        [ground, -0.012],
        [far + i * wide, far + (i + 1) * wide],
        color,
      );
    }
    box([L - 0.05, L + 0.5], [-0.012, -0.003], [0.08, W - 0.08], '#8f979f');
    const wall = '#e6eaec/#4a5876';
    box([from, to], [-0.02, 3.3], [far - 0.12, far], wall);
    box([from, to], [2.5, 3], [far, far + 0.03], BLUE);
    box([to, to + 0.12], [-0.02, 3.3], [far, near], wall, { side: BackSide });
    // Two shutters in the wall.
    for (const x of [from + 0.9, from + 3.5]) {
      box([x, x + 1.8], [0, 2.2], [far, far + 0.02], '#b9c2c9/#e7b96a');
      for (let y = 0.2; y < 2.2; y += 0.22)
        box([x, x + 1.8], [y, y + 0.02], [far + 0.02, far + 0.03], '#8d98a1/#a87f3f');
    }

    // The yard. Its color is the page's own; only the shadow and the lines are drawn.
    const yard = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ opacity: 0.32 }));
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(L / 2, ground, 0);
    yard.receiveShadow = true;
    place.add(yard);
    for (const z of [-0.9, W + 0.8])
      box([-6, from], [ground, ground + 0.006], [z, z + 0.1], '#f3f3ee');

    // A forklift, stacked pallets and cones on the dock.
    const [fx, fz] = [to - 1.5, near - 1.6];
    solid([fx, fx + 1.2], [0.14, 0.75], [fz, fz + 0.8], '#e8694a');
    solid([fx + 0.95, fx + 1.35], [0.2, 0.95], [fz + 0.05, fz + 0.75], '#33404d');
    for (const x of [fx + 0.1, fx + 0.95])
      for (const z of [fz + 0.05, fz + 0.75])
        solid([x, x + 0.05], [0.7, 1.9], [z - 0.03, z + 0.03], '#33404d');
    solid([fx, fx + 1.05], [1.88, 1.95], [fz, fz + 0.8], '#e8694a');
    for (const z of [fz + 0.18, fz + 0.58]) {
      solid([fx - 0.12, fx - 0.04], [0, 1.7], [z - 0.05, z + 0.05], '#8f979f');
      solid([fx - 1, fx - 0.08], [0.04, 0.09], [z - 0.06, z + 0.06], '#8f979f');
    }
    const roll = new CylinderGeometry(0.2, 0.2, 0.16, 18).rotateX(Math.PI / 2);
    for (const x of [fx + 0.25, fx + 1])
      for (const z of [fz, fz + 0.8]) {
        const wheel = new Mesh(roll, paint('#24262a'));
        wheel.position.set(x, 0.2, z);
        place.add(wheel);
      }
    for (let i = 0; i < 5; i++)
      solid(
        [to - 1.4, to - 0.2],
        [i * 0.15, i * 0.15 + 0.11],
        [far + 0.2, far + 1],
        i % 2 ? '#a98253' : '#b9935f',
      );
    // The next bays, with a van of the company in one.
    for (const z of [-4.2, -7.5, W + 4.1])
      box([-6, from], [ground, ground + 0.006], [z, z + 0.1], '#f3f3ee');
    const [vx, vz] = [L * 0.2, -3.6];
    solid([vx, vx + 3.4], [ground + 0.35, 1.5], [vz, vz + 1.9], '#ffffff/#a9b6cf');
    box([vx, vx + 3.41], [0.35, 0.75], [vz - 0.01, vz + 1.91], BLUE);
    solid([vx - 1.35, vx - 0.02], [ground + 0.35, 1.05], [vz + 0.02, vz + 1.88], YELLOW);
    box([vx - 1.1, vx - 0.4], [0.4, 0.95], [vz, vz + 1.9], '#27333f');
    for (const x of [vx - 0.7, vx + 2.6])
      for (const z of [vz + 0.1, vz + 1.8]) {
        const wheel = new Mesh(tire, paint('#24262a'));
        wheel.position.set(x, ground + radius, z);
        place.add(wheel);
      }
    for (const [x, z] of [
      [-3.4, W + 1.6],
      [L * 0.5, W + 1.6],
      [from - 0.7, W + 1.2],
    ] as const) {
      const cone = new Mesh(new CylinderGeometry(0.03, 0.17, 0.5, 16), paint('#e8694a'));
      cone.position.set(x, ground + 0.27, z);
      cone.castShadow = true;
      place.add(cone);
      box([x - 0.2, x + 0.2], [ground, ground + 0.03], [z - 0.2, z + 0.2], '#e8694a');
    }

    sun.position.set(L / 2 - 3, 10, W + 6);
    sun.target.position.set(L / 2 + 1, 0, W / 2);
    lamp.position.set(L * 0.7, H + 0.6, W + 0.4);
    aim.set(L / 2 + 1.35, H * 0.32, W / 2);
    span = L + 5.6;
    tall = H + 2.6;
  }

  // ---- The pieces ----

  const things = new Map<string, Thing>();
  let now: Shown | null = null;

  /** Where pieces wait on the dock: rows across it, small ones up to three high. */
  function waiting(queue: Piece[], hold: Hold) {
    const spots = new Map<string, Placed>();
    let [x, z, deep] = [hold.length + 90, -110, 0];
    let pile: { p: Piece; high: number; z: number } | null = null;
    for (const p of queue) {
      const same = pile && pile.p.order === p.order && pile.high < 3 && p.height <= 60;
      if (!same) {
        if (pile) z = pile.z + pile.p.width + 14;
        if (z + p.width > hold.width + 120) {
          x += deep + 14;
          [z, deep] = [-110, 0];
        }
        pile = { p, high: 0, z };
        deep = Math.max(deep, p.length);
      }
      if (!pile) continue;
      spots.set(p.key, { ...p, x, y: pile.high * p.height, z: pile.z, turned: false });
      pile.high += 1;
    }
    return spots;
  }
  const middle = (p: Placed) =>
    new Vector3(
      (p.x + along(p) / 2) / 100,
      (p.y + p.height / 2) / 100,
      (p.z + across(p) / 2) / 100,
    );

  const glow = new MeshBasicMaterial({ side: BackSide });
  tint.color(glow.color, '#1c4fa8/#8db4f5');
  const halo = new Mesh(new BoxGeometry(1, 1, 1), glow);
  halo.visible = false;
  scene.add(halo);

  function show(next: Shown) {
    const first = !now;
    now = next;
    build(next);
    const inside = new Map(next.placed.map((p) => [p.key, p]));
    const outside = waiting(next.queue, next.hold);
    for (const [key, thing] of things)
      if (!next.queue.some((p) => p.key === key && p.stop === thing.piece.stop)) {
        scene.remove(thing.mesh);
        things.delete(key);
      }
    for (const { key } of next.queue) {
      const piece = inside.get(key) ?? outside.get(key);
      if (!piece) continue;
      const to = middle(piece);
      const { box: form, edges } = shapeOf(piece);
      let it = things.get(key);
      if (!it) {
        const mesh = new Mesh(form, cardboard(piece.stop, 'plain'));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.key = key;
        mesh.add(new LineSegments(edges, line));
        scene.add(mesh);
        it = { piece, mesh, from: to, to, at: 1, inside: inside.has(key) };
        mesh.position.copy(to);
        things.set(key, it);
      } else if (it.mesh.geometry !== form) {
        it.mesh.geometry = form;
        (it.mesh.children[0] as LineSegments).geometry = edges;
      }
      it.piece = piece;
      it.inside = inside.has(key);
      if (!it.to.equals(to) || !it.mesh.position.equals(to)) {
        it.from = it.mesh.position.clone();
        it.to = to;
        it.at = still || first ? 1 : 0;
        if (it.at) it.mesh.position.copy(to);
      }
      it.mesh.rotation.y = piece.turned ? Math.PI / 2 : 0;
      it.mesh.material = cardboard(
        piece.stop,
        next.lit === null ? 'plain' : next.lit === piece.stop ? 'lit' : 'pale',
      );
    }
    wake();
  }

  // ---- The mouse ----

  const ray = new Raycaster();
  const pointer = new Vector2();
  const view = { ...HOME };
  let goal = { ...HOME };
  const aim = new Vector3();
  let [span, tall] = [9, 4];
  let grabbed: {
    thing: Thing;
    plane: Plane;
    offset: Vector3;
    to: Placed | 'out' | null;
    moved: boolean;
    x: number;
    y: number;
  } | null = null;
  let turning: { x: number; y: number; az: number; el: number; moved: boolean } | null = null;
  let over: string | null = null;

  function look(e: MouseEvent) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2);
    ray.setFromCamera(pointer, camera);
  }
  function under(e: MouseEvent) {
    look(e);
    const [hit] = ray.intersectObjects(
      [...things.values()].map((t) => t.mesh),
      false,
    );
    return hit && { hit, thing: things.get(hit.object.userData.key) as Thing };
  }

  function onDown(e: PointerEvent) {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    const it = under(e);
    if (it)
      grabbed = {
        ...{ thing: it.thing, to: null, moved: false, x: e.clientX, y: e.clientY },
        plane: new Plane(new Vector3(0, 1, 0), -it.hit.point.y),
        offset: it.thing.mesh.position.clone().sub(it.hit.point),
      };
    else turning = { x: e.clientX, y: e.clientY, az: goal.az, el: goal.el, moved: false };
  }
  function onPointerMove(e: PointerEvent) {
    if (turning) {
      const [dx, dy] = [e.clientX - turning.x, e.clientY - turning.y];
      turning.moved ||= Math.hypot(dx, dy) > 4;
      goal.az = Math.min(1.35, Math.max(-1.1, turning.az - dx * 0.006));
      goal.el = Math.min(1.35, Math.max(0.29, turning.el + dy * 0.006));
      return wake();
    }
    if (!grabbed) {
      const key = under(e)?.thing.piece.key ?? null;
      if (key === over) return;
      over = key;
      canvas.style.cursor = key ? 'grab' : '';
      hands.onHover(key ? (things.get(key)?.piece ?? null) : null);
      return;
    }
    if (!grabbed.moved && Math.hypot(e.clientX - grabbed.x, e.clientY - grabbed.y) < 5) return;
    grabbed.moved = true;
    canvas.style.cursor = 'grabbing';
    look(e);
    const at = ray.ray.intersectPlane(grabbed.plane, new Vector3());
    if (at && now) carry(at.add(grabbed.offset), now);
  }

  /** Shows a piece where it would stand if it were let go now. */
  function carry(at: Vector3, { hold, placed }: Shown) {
    if (!grabbed) return;
    const { piece, mesh } = grabbed.thing;
    const others = placed.filter((o) => o.key !== piece.key);
    if (at.x * 100 > hold.length + 25) {
      grabbed.to = 'out';
      mesh.position.set(at.x, piece.height / 200, at.z);
      mesh.material = cardboard(piece.stop, 'lit');
    } else {
      const free = {
        ...piece,
        x: at.x * 100 - along(piece) / 2,
        z: at.z * 100 - across(piece) / 2,
      };
      const close = drop(snap(free, others, hold), others, hold) ?? nearest(free, others, hold);
      // Not onto a half-empty edge, but a little to the side is what people mean.
      const to = close && Math.hypot(close.x - free.x, close.z - free.z) < 70 ? close : null;
      grabbed.to = to;
      mesh.position.copy(to ? middle(to) : at.setY(hold.height / 100));
      mesh.material = cardboard(piece.stop, to ? 'lit' : 'bad');
    }
    grabbed.thing.at = 1;
    wake();
  }

  function onUp(e: PointerEvent) {
    const [was, turned] = [grabbed, turning];
    grabbed = turning = null;
    canvas.style.cursor = '';
    if (turned && !turned.moved) hands.onPick(null);
    if (!was) return;
    const { key } = was.thing.piece;
    hands.onPick(key);
    if (!was.moved || !now) return;
    if (e.type !== 'pointercancel') {
      if (was.to === 'out' && was.thing.inside) return hands.onOut(key);
      if (was.to && was.to !== 'out') return hands.onMove(was.to);
    }
    show(now); // back to where it was
  }
  function onDouble(e: MouseEvent) {
    const it = under(e);
    if (it) hands.onTurn(it.thing.piece.key);
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    goal.zoom = Math.min(1.5, Math.max(0.45, goal.zoom * Math.exp(e.deltaY * 0.0012)));
    wake();
  }
  function onLeave() {
    if (!over || grabbed) return;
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
  function draw(time: number) {
    frame = 0;
    const dt = before ? Math.min(0.05, (time - before) / 1000) : 0.016;
    let busy = false;
    for (const it of things.values()) {
      if (it.at >= 1) continue;
      busy = true;
      it.at = Math.min(1, it.at + dt / 0.55);
      const t = it.at * it.at * (3 - 2 * it.at);
      it.mesh.position.lerpVectors(it.from, it.to, t);
      // Carried, not pushed: a little higher on the way.
      it.mesh.position.y += Math.sin(Math.PI * t) * 0.3;
    }
    const share = still ? 1 : 1 - Math.exp(-dt * 12);
    for (const k of ['az', 'el', 'zoom'] as const) {
      view[k] += (goal[k] - view[k]) * share;
      if (Math.abs(goal[k] - view[k]) > 0.0005) busy = true;
      else view[k] = goal[k];
    }
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const away = Math.max(span / 2 / (half * camera.aspect), tall / 2 / half) * view.zoom * 1.1;
    camera.position.set(
      aim.x + Math.sin(view.az) * Math.cos(view.el) * away,
      aim.y + Math.sin(view.el) * away,
      aim.z + Math.cos(view.az) * Math.cos(view.el) * away,
    );
    camera.lookAt(aim);
    const chosen = things.get(now?.picked ?? '');
    halo.visible = !!chosen;
    if (chosen) {
      const { piece: p, mesh } = chosen;
      halo.position.copy(mesh.position);
      halo.rotation.copy(mesh.rotation);
      halo.scale.set(p.length / 100 + 0.05, p.height / 100 + 0.05, p.width / 100 + 0.05);
    }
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
    front() {
      const isFront = goal.az > 1.2;
      goal = isFront ? { ...HOME } : { az: 1.3, el: 0.34, zoom: 0.8 };
      wake();
    },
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
      for (const it of [...paints.values(), ...kinds.values(), ...labels.values()]) it.dispose();
      renderer.dispose();
    },
  } satisfies Dock;
}
