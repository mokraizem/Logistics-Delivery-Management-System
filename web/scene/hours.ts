import { Color, type Light, MeshBasicMaterial, MeshLambertMaterial } from 'three';

/**
 * The colors and lamps of a 3D room, which go from day to night together.
 * A color is written as '#day/#night'; a `*` behind the second one means that it glows after dark.
 */
export function hours(start: number) {
  const all: ((t: number) => void)[] = [];
  let now = start;
  const follow = (turn: (t: number) => void) => {
    all.push(turn);
    turn(now);
  };
  function color(it: Color, both: string) {
    const [day, night] = both.split('/').map((c) => new Color(c)) as [Color, Color?];
    if (night) follow((t) => it.lerpColors(day, night, t));
    else it.copy(day);
  }
  return {
    color,
    paint(both: string, more: Partial<MeshLambertMaterial> = {}) {
      const it = new MeshLambertMaterial(more);
      if (both.endsWith('*')) {
        const [day = '', glow = ''] = both.slice(0, -1).split('/');
        color(it.color, `${day}/#000`);
        color(it.emissive, `#000/${glow}`);
      } else color(it.color, both);
      return it;
    },
    bright(both: string) {
      const it = new MeshBasicMaterial();
      color(it.color, both);
      return it;
    },
    light(it: Light, both: string, day: number, night: number) {
      color(it.color, both);
      follow((t) => {
        it.intensity = day + (night - day) * t;
      });
      return it;
    },
    set(t: number) {
      now = t;
      for (const turn of all) turn(t);
    },
  };
}
