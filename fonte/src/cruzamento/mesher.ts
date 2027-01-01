import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { offset, Path, type V } from "./sim";

export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type P3 = [number, number, number];

/** Junta muitas peças coloridas numa geometria só, para o mapa custar poucas chamadas de desenho. */
export class Mesher {
  private pos: number[] = [];
  private col: number[] = [];
  private c = new Color();
  private ox = 0;
  private oz = 0;
  private cos = 1;
  private sin = 0;

  /** Próximas peças ficam relativas a este ponto, giradas em torno de y. */
  place(x = 0, z = 0, rot = 0) {
    this.ox = x;
    this.oz = z;
    this.cos = Math.cos(rot);
    this.sin = Math.sin(rot);
    return this;
  }

  tri(a: P3, b: P3, c: P3, color: string) {
    this.c.set(color);
    for (const [x, y, z] of [a, b, c]) {
      this.pos.push(this.ox + x * this.cos + z * this.sin, y, this.oz - x * this.sin + z * this.cos);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: P3, b: P3, c: P3, d: P3, color: string) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, top = color) {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
  }

  /** Telhado: `hip` é quanto a cumeeira recua nas pontas (0 = duas águas). */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, hip: number, color: string, wall: string) {
    const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    const a: P3 = [x0 + hip, y + h, z];
    const b: P3 = [x1 - hip, y + h, z];
    this.quad([x0, y, z1], [x1, y, z1], b, a, color);
    this.quad([x1, y, z0], [x0, y, z0], a, b, color);
    const end = hip ? color : wall;
    this.tri([x1, y, z1], [x1, y, z0], b, end);
    this.tri([x0, y, z0], [x0, y, z1], a, end);
  }

  rod(x: number, y: number, z: number, r0: number, r1: number, h: number, color: string, n = 7) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const p = (t: number, r: number, yy: number): P3 => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r];
      this.quad(p(b, r0, y), p(a, r0, y), p(a, r1, y + h), p(b, r1, y + h), color);
      this.tri(p(b, r1, y + h), p(a, r1, y + h), [x, y + h, z], color);
    }
  }

  /** Copa de árvore: esfera facetada e irregular, mais clara em cima. */
  blob(x: number, y: number, z: number, r: number, squash: number, low: string, high: string, rnd: () => number) {
    const rings = 5;
    const n = 8;
    const pts: P3[][] = [];
    for (let i = 0; i <= rings; i++) {
      const f = (i / rings) * Math.PI;
      const row: P3[] = [];
      for (let j = 0; j < n; j++) {
        const t = ((j + (i % 2) / 2) / n) * Math.PI * 2;
        const k = r * (i === 0 || i === rings ? 1 : 0.86 + rnd() * 0.28);
        row.push([x + Math.sin(f) * Math.cos(t) * k, y - Math.cos(f) * k * squash, z + Math.sin(f) * Math.sin(t) * k]);
      }
      pts.push(row);
    }
    const lo = new Color(low);
    const hi = new Color(high);
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        const tone = `#${lo.clone().lerp(hi, Math.min(1, (i + rnd() * 0.9) / rings)).getHexString()}`;
        this.quad(pts[i][k], pts[i][j], pts[i + 1][j], pts[i + 1][k], tone);
      }
    }
  }

  /** Faixa no chão entre dois deslocamentos laterais da linha. */
  ribbon(line: V[], left: number, right: number, y: number, color: string) {
    const a = offset(line, left);
    const b = offset(line, right);
    for (let i = 1; i < line.length; i++) {
      this.quad([a[i - 1].x, y, a[i - 1].z], [b[i - 1].x, y, b[i - 1].z], [b[i].x, y, b[i].z], [a[i].x, y, a[i].z], color);
    }
  }

  dashes(line: V[], lat: number, width: number, on: number, off: number, y: number, color: string, from = 0, to = Infinity) {
    const path = new Path(offset(line, lat));
    const end = Math.min(to, path.length);
    for (let d = from; d + on * 0.4 < end; d += on + off) {
      const pts: V[] = [];
      const stop = Math.min(end, d + on);
      const n = Math.max(1, Math.ceil((stop - d) / 3));
      for (let i = 0; i <= n; i++) pts.push(path.at(d + ((stop - d) * i) / n));
      this.ribbon(pts, -width / 2, width / 2, y, color);
    }
  }

  poly(pts: V[], y: number, color: string) {
    for (let i = 2; i < pts.length; i++) {
      const [a, b, c] = [pts[0], pts[i - 1], pts[i]];
      const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
      const t: P3[] = [a, b, c].map((p) => [p.x, y, p.z]);
      if (up) this.tri(t[0], t[1], t[2], color);
      else this.tri(t[0], t[2], t[1], color);
    }
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}
