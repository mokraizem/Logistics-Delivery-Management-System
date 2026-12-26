/** Everything the skyline is drawn with. Each part is one path for the whole city, so that the
 * many small details cost the browser about ten shapes. */
export type Parts = Record<
  | 'tone0'
  | 'tone1'
  | 'tone2'
  | 'shade'
  | 'edge'
  | 'glass'
  | 'lit'
  | 'roof'
  | 'line'
  | 'green'
  | 'beacon',
  string
>;

const GROUND = 72;
const LENGTH = 2700; // wider than any screen the bar on top is made for

const box = (x: number, y: number, w: number, h: number) => {
  const r = (n: number) => Math.round(n * 10) / 10;
  return `M${r(x)} ${r(y)}h${r(w)}v${r(h)}h${r(-w)}z`;
};

/** The same city every time. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function skyline(): Parts {
  const p: Parts = {
    ...{ tone0: '', tone1: '', tone2: '', shade: '', edge: '', glass: '', lit: '' },
    ...{ roof: '', line: '', green: '', beacon: '' },
  };
  const random = dice(48216);
  const pick = (n: number) => Math.floor(random() * n);
  const pane = (x: number, y: number, w: number, h: number) => {
    p[random() < 0.42 ? 'lit' : 'glass'] += box(x, y, w, h);
  };

  /** One front with its windows: single ones, bands, tall fins, or flats with balconies. */
  function front(x: number, top: number, w: number, h: number, style = pick(4)) {
    p[`tone${pick(3) as 0 | 1 | 2}`] += box(x, top, w, h);
    p.edge += box(x, top, 0.8, h);
    p.shade += box(x + w - 3, top, 3, h);
    const wide = w - 5; // the shaded side has no windows
    const last = GROUND - 7; // the street floor is drawn on its own
    if (style === 2) {
      for (let at = x + 2; at + 1.4 <= x + 2 + wide; at += 3)
        for (let y = top + 3; y + 6 < last; y += 7) pane(at, y, 1.4, 6);
      return;
    }
    for (let y = top + 3; y + 2.4 < last; y += style === 3 ? 5.4 : 4.4) {
      if (style === 1) {
        // A band over the whole floor, lit room by room.
        for (let at = 0; at < wide; at += wide / 3) pane(x + 2 + at, y, wide / 3, 1.8);
        continue;
      }
      for (let at = x + 2; at + 2 <= x + 2 + wide; at += 3.4) pane(at, y, 2, 2.6);
      if (style === 3) p.line += `M${x - 0.8} ${y + 3.6}h${w - 2}`;
    }
  }
  /** Shop windows under an awning, and a door. */
  function street(x: number, w: number) {
    p.lit += box(x + 2, GROUND - 4.4, w * 0.36, 3);
    p.glass += box(x + w * 0.62, GROUND - 5, 2.6, 5);
    p.roof += box(x + 1, GROUND - 6, w * 0.5, 1.2);
  }
  function roof(x: number, top: number, w: number, kind: number) {
    p.roof += box(x - 0.6, top - 1, w + 1.2, 1.4); // the ledge around every flat roof
    if (kind === 0) {
      // Cooling units and a pipe between them.
      p.roof += box(x + 2, top - 3.4, 3, 2.4) + box(x + 6.4, top - 2.8, 2.4, 1.8);
      p.line += `M${x + 4} ${top - 2}h4`;
    } else if (kind === 1) {
      // A water tank on legs.
      p.roof += box(x + w - 7, top - 6, 4.6, 3.2);
      p.line += `M${x + w - 6.4} ${top - 3}v3M${x + w - 3} ${top - 3}v3`;
    } else if (kind === 2) {
      p.roof += box(x + w * 0.25, top - 4, w * 0.5, 3.4);
      p.line += `M${x + w / 2} ${top - 4}v-8`;
      p.beacon += box(x + w / 2 - 0.7, top - 12.6, 1.4, 1.4);
    } else if (kind === 3) {
      // A dish and a stair head.
      p.roof += box(x + 2, top - 3.6, 4, 2.8);
      p.line += `M${x + w - 5} ${top - 1}v-2.600m-2.200-1.600q.4 3 3.600 2.800`;
    }
  }
  /** The old town: a wind tower, an arched door and small windows high up. */
  function old(x: number, w: number) {
    const top = GROUND - 9 - pick(3);
    p.tone1 += box(x, top, w, GROUND - top) + box(x + 2, top - 9, 5.4, 9);
    p.shade += box(x + w - 2, top, 2, GROUND - top) + box(x + 5.8, top - 9, 1.6, 9);
    p.glass += box(x + 2.8, top - 7.6, 0.9, 4.6) + box(x + 4.4, top - 7.6, 0.9, 4.6);
    p.line += `M${x + 1} ${top - 1.6}h7.400M${x + 1} ${top - 4}h7.400`;
    p.lit += box(x + 10, top + 2, 1.8, 2);
    p.glass += `M${x + 4} ${GROUND}v-4q1.500-2.400 3 0v4z`;
    for (let at = x + 8; at < x + w - 1; at += 2.6) p.roof += box(at, top - 1, 1.3, 1);
  }
  /** A mosque: the dome, two half domes and a minaret with its balcony. */
  function mosque(x: number) {
    p.tone2 += box(x + 5, 60, 24, 12);
    p.tone2 += `M${x + 9} 60q-1-9 8-13 9 4 8 13zM${x + 5} 60q0-4 3-4t3 4zM${x + 23} 60q0-4 3-4t3 4z`;
    p.tone2 += `${box(x, 38, 3.4, 34)}M${x} 34l1.700-7 1.700 7z`;
    p.shade += `${box(x + 2.4, 34, 1, 38)}M${x + 19} 48.500q7 3.500 6 11.500h-4q1-7-2-11.500z`;
    p.roof += box(x - 1, 42, 5.4, 1.4) + box(x - 0.6, 34, 4.6, 1.2) + box(x + 4, 59.4, 26, 1.2);
    p.line += `M${x + 17} 47v-4M${x + 1.7} 27v-3`;
    for (let at = x + 7.4; at < x + 27; at += 4.2) p.lit += `M${at} 69v-4q1.200-2 2.400 0v4z`;
    p.beacon += box(x + 1, 23, 1.4, 1.4);
  }
  function crane(x: number) {
    // A tower that is still being built, floor by floor.
    p.line += [0, 5, 10, 15, 20].map((y) => `M${x} ${GROUND - y - 4}h15`).join('');
    p.line += `M${x + 0.5} 48v24M${x + 5} 48v24M${x + 10} 48v24M${x + 14.5} 48v24`;
    p.tone0 += box(x, 60, 15, 12);
    p.line += `M${x + 19} 72V26M${x + 21} 72V26M${x + 8} 30h34M${x + 20} 22L${x + 9} 30M${x + 20} 22l20 8M${x + 36} 30v9`;
    p.line += [30, 36, 42, 48, 54, 60].map((y) => `M${x + 19} ${y}l2 6`).join('');
    p.roof += box(x + 8, 30, 4, 3) + box(x + 34.4, 39, 3.2, 2);
    p.beacon += box(x + 19.3, 20.6, 1.4, 1.4);
  }
  const palm = (x: number, h: number) => {
    const y = GROUND - h;
    p.line += `M${x} ${GROUND}Q${x - 0.8} ${y + 3} ${x} ${y}`;
    p.green += `M${x} ${y}q-3-3-5.400.8 3-1.400 5.400-.8-3 .6-3.600 3.600 2-2.600 3.600-3.600.8 1.400 0 4 1.600-2 1-4 2.400.4 3.400 3-.2-3-3.400-3 2.600-1.200 4.800.6-2-3.400-5.800-.6z`;
  };

  let x = 0;
  for (let i = 0; x < LENGTH; i++) {
    const spot = x % 900;
    if (i % 23 === 11) {
      mosque(x);
      x += 34;
    } else if (i % 31 === 17) {
      crane(x);
      x += 44;
    } else if (i % 7 === 3) {
      const w = 15 + pick(8);
      old(x, w);
      x += w + 1;
    } else {
      // High in the middle of every 900 pixels, low towards the sides.
      const near = Math.max(0, 1 - Math.abs(spot - 560) / 260);
      const h = 14 + random() * 13 + near * (12 + random() * 18);
      const w = 14 + pick(9);
      const top = GROUND - h;
      const kind = pick(5);
      if (h > 30 && kind === 4) {
        // Two setbacks towards the top, and a needle.
        front(x, top + 9, w, h - 9, pick(3));
        front(x + 2.5, top + 3, w - 5, 6, 0);
        roof(x, top + 9, w, 9);
        roof(x + 2.5, top + 3, w - 5, 2);
      } else {
        front(x, top, w, h);
        roof(x, top, w, kind % 4);
      }
      street(x, w);
      x += w + (random() < 0.3 ? 4 : 0.6);
    }
    if (random() < 0.4) palm(x - 1, 7 + random() * 4);
  }
  return p;
}
