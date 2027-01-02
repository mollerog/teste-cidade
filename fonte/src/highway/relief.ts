import { Path, type V } from "./geo";
import { WORLD, type Level } from "./levels";

/** Lado de cada quadrado do relevo, em metros. */
export const CELL = 6;

/** As serras que cortam a área de obra: onde elas estão e a altura de cada ponto. */
export class Relief {
  private lines: { path: Path; half: number; height: number }[];
  private known = new Map<number, number>();
  constructor(level: Level) {
    this.lines = (level.ridges ?? []).map((r) => ({ path: new Path(r.line), half: r.width / 2, height: r.height }));
  }
  get flat() {
    return !this.lines.length;
  }

  /** O ponto cai na serra, ou a menos de `pad` metros dela? */
  blocks(p: V, pad = 0) {
    return this.lines.some((r) => r.path.nearest(p).d < r.half + pad);
  }

  /** Altura num canto da malha do relevo. */
  corner(i: number, j: number) {
    const key = i * 4096 + j;
    let h = this.known.get(key);
    if (h === undefined) {
      const p = { x: i * CELL - WORLD.x, z: j * CELL - WORLD.z };
      h = 0;
      for (const r of this.lines) {
        const { s, d } = r.path.nearest(p);
        if (d >= r.half) continue;
        // Cristas e vales ao longo da serra, para ela não parecer um muro.
        const crest = 0.82 + 0.12 * Math.sin(s * 0.055) + 0.08 * Math.sin(s * 0.17 + 1.3);
        h = Math.max(h, r.height * crest * Math.sin((1 - d / r.half) * (Math.PI / 2)) ** 1.15 * (0.93 + 0.07 * Math.sin(p.x * 0.31 + p.z * 0.27)));
      }
      this.known.set(key, h);
    }
    return h;
  }

  /** Altura do chão no ponto; 0 fora da serra. */
  at(p: V) {
    if (this.flat) return 0;
    const [x, z] = [(p.x + WORLD.x) / CELL, (p.z + WORLD.z) / CELL];
    const [i, j] = [Math.floor(x), Math.floor(z)];
    const [u, v] = [x - i, z - j];
    return (this.corner(i, j) * (1 - u) + this.corner(i + 1, j) * u) * (1 - v) + (this.corner(i, j + 1) * (1 - u) + this.corner(i + 1, j + 1) * u) * v;
  }
}
