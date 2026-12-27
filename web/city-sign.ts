import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  type Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Z = -31; // behind the first rows of towers, in front of the big wheel
const EM = 220; // pixels of the letters on their sheet
const EDGE = 40;
const DEEP = 1.1;
const LAYERS = 12;

/** Day and night paint of each line: the face, the rim, and the bulbs in it. */
const DAY = [
  { face: '#1c4fa8', rim: '#ffffff', bulb: '#a9c6f5' },
  { face: '#f2be35', rim: '#ffffff', bulb: '#fff6d2' },
];
const NIGHT = [
  { face: '#c3d6ff', rim: '#ffffff', bulb: '#ffffff' },
  { face: '#ffb63f', rim: '#ffe3a3', bulb: '#fffbe6' },
];

type Sheet = { width: number; height: number; line: number; rtl: boolean };

/** Points along the middle of every stroke, evenly apart: there the bulbs go. */
function middles({ data, width, height }: ImageData) {
  // How far every pixel is from the edge of its letter, in two passes.
  const far = new Float32Array(width * height);
  const at = (i: number) => far[i] ?? 0;
  for (let i = width + 1; i < far.length; i++)
    if ((data[i * 4 + 3] ?? 0) > 128)
      far[i] = Math.min(
        ...[at(i - 1) + 1, at(i - width) + 1, at(i - width - 1) + 1.4, at(i - width + 1) + 1.4],
      );
  for (let i = far.length - width - 2; i > 0; i--)
    far[i] = Math.min(
      ...[
        at(i),
        at(i + 1) + 1,
        at(i + width) + 1,
        at(i + width + 1) + 1.4,
        at(i + width - 1) + 1.4,
      ],
    );
  const found: [number, number][] = [];
  for (let y = 2; y < height - 2; y++)
    for (let x = 2; x < width - 2; x++) {
      const i = y * width + x;
      const d = at(i);
      if (d < 9 || d < at(i - 1) || d < at(i + 1) || d < at(i - width) || d < at(i + width))
        continue;
      if (!found.some(([a, b]) => Math.hypot(a - x, b - y) < 23)) found.push([x, y]);
    }
  return found;
}

/** The big sentence: letters of sheet metal full of bulbs, on a steel frame between the towers. */
export function addSign(scene: Scene) {
  const group = new Group();
  group.visible = false;
  scene.add(group);
  /** How far the light has come through the letters, from 0 to 1. */
  const reach = { value: 0 };
  let sheet: Sheet | null = null;
  let trash: { dispose(): void }[] = [];

  function clear() {
    group.clear();
    for (const it of trash) it.dispose();
    trash = [];
  }

  function paint(lines: readonly string[], rtl: boolean) {
    const font = `${rtl ? 700 : 800} ${EM}px "Overpass Variable", "Readex Pro Variable", sans-serif`;
    const line = EM * (rtl ? 1.3 : 1.06);
    const canvas = () => {
      const it = document.createElement('canvas');
      const pen = it.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      return [it, pen] as const;
    };
    const [, ruler] = canvas();
    ruler.font = font;
    const width = Math.ceil(Math.max(...lines.map((l) => ruler.measureText(l).width))) + EDGE * 2;
    const height = Math.ceil(line * lines.length + EDGE * 2);
    sheet = { width, height, line, rtl };
    const texture = (draw: (pen: CanvasRenderingContext2D) => void) => {
      const [it, pen] = canvas();
      [it.width, it.height] = [width, height];
      Object.assign(pen, { font, lineJoin: 'round', textBaseline: 'middle', textAlign: 'left' });
      pen.direction = rtl ? 'rtl' : 'ltr';
      draw(pen);
      const map = new CanvasTexture(it);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      trash.push(map);
      return map;
    };
    const write = (pen: CanvasRenderingContext2D, color: (i: number) => string, rim: number) => {
      lines.forEach((text, i) => {
        const y = EDGE + line * (i + 0.5);
        pen.fillStyle = pen.strokeStyle = color(i);
        pen.lineWidth = rim;
        if (rim) pen.strokeText(text, EDGE, y);
        pen.fillText(text, EDGE, y);
      });
    };
    let bulbs: [number, number, number][] | null = null;
    const face = (paints: typeof DAY) =>
      texture((pen) => {
        write(pen, () => '#000', 0);
        if (!bulbs) {
          bulbs = middles(pen.getImageData(0, 0, width, height)).map(([x, y]) => [
            x,
            y,
            Math.min(lines.length - 1, Math.floor((y - EDGE) / line)),
          ]);
        }
        pen.clearRect(0, 0, width, height);
        write(pen, (i) => paints[i]?.rim ?? '', 13);
        write(pen, (i) => paints[i]?.face ?? '', 0);
        for (const [x, y, i] of bulbs) {
          pen.fillStyle = paints[i]?.bulb ?? '';
          pen.beginPath();
          pen.arc(x, y, 4.5, 0, 7);
          pen.fill();
        }
      });
    const side = (color: string) => texture((pen) => write(pen, () => color, 13));
    const glow = texture((pen) => {
      pen.filter = 'blur(20px)';
      write(pen, (i) => (i ? '#ffb23e' : '#8fb4ff'), 10);
    });
    build(face(DAY), face(NIGHT), side('#143a7d'), side('#2b2c38'), glow, rtl);
  }

  function build(
    day: CanvasTexture,
    late: CanvasTexture,
    side: CanvasTexture,
    lateSide: CanvasTexture,
    glow: CanvasTexture,
    rtl: boolean,
  ) {
    if (!sheet) return;
    /** Two sheets in one; the light runs through the letters in the direction they are read. */
    const both = (from: CanvasTexture, to: CanvasTexture | null) => {
      const it = new MeshBasicMaterial({ map: from, transparent: true, depthWrite: false });
      it.fog = false;
      it.toneMapped = false;
      if (!to) it.blending = AdditiveBlending;
      it.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { reach, late: { value: to ?? from } });
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float reach; uniform sampler2D late;',
          )
          .replace(
            '#include <map_fragment>',
            `float along = ${rtl ? '1.0 - vMapUv.x' : 'vMapUv.x'};
            float on = smoothstep(-0.03, 0.03, reach * 1.1 - 0.05 - along);
            ${
              to
                ? 'diffuseColor = mix(texture2D(map, vMapUv), texture2D(late, vMapUv), on);'
                : 'diffuseColor = texture2D(map, vMapUv); diffuseColor.a *= on * 0.8;'
            }`,
          );
      };
      it.customProgramCacheKey = () => `sign ${!!to} ${rtl}`;
      trash.push(it);
      return it;
    };
    const plane = new PlaneGeometry(sheet.width, sheet.height).translate(
      sheet.width / 2,
      -sheet.height / 2,
      0,
    );
    trash.push(plane);
    const layer = (material: MeshBasicMaterial, z: number, order: number) => {
      const mesh = new Mesh(plane, material);
      mesh.position.z = z;
      mesh.renderOrder = order;
      group.add(mesh);
      return mesh;
    };
    layer(both(glow, null), 0.02, 1);
    const flank = both(side, lateSide);
    for (let i = 0; i < LAYERS; i++) layer(flank, (i / LAYERS) * DEEP, 2 + i);
    layer(both(day, late), DEEP, 2 + LAYERS);
  }

  /** Steel behind the letters and down to the street. Made for the size on this screen. */
  function frame(scale: number, top: number) {
    if (!sheet) return;
    const wide = sheet.width * scale;
    const parts: BufferGeometry[] = [];
    const bar = (x: number, y: number, w: number, h: number, z = -0.2, turn = 0) =>
      parts.push(new BoxGeometry(w, h, 0.1).rotateZ(turn).translate(x, y, z));
    const low = -(EDGE + sheet.line * 1.92) * scale;
    const posts = Math.max(3, Math.round(wide / 7));
    const step = (wide - 1.4) / (posts - 1);
    for (let i = 0; i < posts; i++) {
      const x = 0.7 + i * step;
      // As high as the lower line; the upper one stands on a shorter ladder behind the letters.
      const head = -(EDGE + sheet.line * 0.75) * scale;
      bar(x, (head - top) / 2, 0.16, top + head);
      if (i === posts - 1) continue;
      const high = (top + low) / 3;
      for (let k = 0; k < 3; k++)
        bar(
          x + step / 2,
          low - high * (k + 0.5),
          Math.hypot(step, high),
          0.07,
          -0.3,
          ((i + k) % 2 ? -1 : 1) * Math.atan2(high, step),
        );
    }
    // Each line stands on a rail.
    bar(wide / 2, -(EDGE + sheet.line * 0.9) * scale, wide - 1, 0.12);
    // The walkway of whoever changes the bulbs.
    parts.push(new BoxGeometry(wide - 1, 0.14, 1.3).translate(wide / 2, low, 0.4));
    const shape = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const steel = new MeshLambertMaterial({ color: '#9fb0bd' });
    trash.push(shape, steel);
    const mesh = new Mesh(shape, steel);
    mesh.name = 'frame';
    return mesh;
  }

  const at = new Vector3();
  /** Where a point of the screen lies on the plane of the sign. */
  function under(camera: PerspectiveCamera, x: number, y: number) {
    at.set(x * 2 - 1, 1 - y * 2, 0.5)
      .unproject(camera)
      .sub(camera.position);
    const far = (Z - camera.position.z) / at.z;
    return { x: camera.position.x + at.x * far, y: camera.position.y + at.y * far };
  }

  return {
    paint(lines: readonly string[], rtl: boolean) {
      clear();
      sheet = null;
      if (lines.length) paint(lines, rtl);
    },
    /** Over the blue sign, as large as the sky there allows. The camera looks straight ahead for this. */
    fit(camera: PerspectiveCamera, w: number, h: number) {
      if (!sheet) return;
      const phone = w <= 600;
      const left = phone ? w * 0.07 : Math.min(180, Math.max(24, w * 0.11));
      const room = h - (phone ? 390 : 554); // the blue sign takes the rest
      group.visible = room > (phone ? 90 : 110);
      const top = (phone ? 58 : 60) / h;
      const high = phone ? room * 0.6 : Math.min(room - 72, 270);
      const wide = Math.min((high * sheet.width) / sheet.height, w - left * (phone ? 2 : 1) - 24);
      const a = under(camera, left / w, top);
      const b = under(camera, (left + wide) / w, top);
      const scale = (b.x - a.x) / (sheet.width - EDGE);
      for (const it of group.children)
        if (it.name === 'frame') {
          (it as Mesh).geometry.dispose();
          group.remove(it);
        } else it.scale.set(scale, scale, 1);
      group.position.set(a.x - EDGE * scale, a.y + EDGE * scale, Z);
      const steel = frame(scale, group.position.y);
      if (steel) group.add(steel);
    },
    setTime(t: number) {
      reach.value = Math.min(1, Math.max(0, (t - 0.2) / 0.6));
    },
    stop: clear,
  };
}
