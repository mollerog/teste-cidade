/** Geometria do mapa. Metro; x cresce para leste, z para sul. Mão direita. */
export type V = { x: number; z: number };

export class Path {
  readonly cum: number[] = [0];
  constructor(readonly pts: V[]) {
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + dist(pts[i - 1], pts[i]));
  }
  get length() {
    return this.cum[this.cum.length - 1];
  }
  private seg(s: number) {
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  at(s: number): V {
    const { cum, pts } = this;
    if (s <= 0) return pts[0];
    if (s >= this.length) return pts[pts.length - 1];
    const i = this.seg(s);
    return lerp(pts[i], pts[i + 1], (s - cum[i]) / (cum[i + 1] - cum[i] || 1));
  }
  dir(s: number): V {
    return unit(this.at(Math.max(0, s - 0.6)), this.at(Math.min(this.length, s + 0.6)));
  }
  nearest(p: V) {
    let best = { s: 0, d: Infinity };
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1e-9;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / l2));
      const d = dist(p, lerp(a, b, t));
      if (d < best.d) best = { s: this.cum[i - 1] + Math.sqrt(l2) * t, d };
    }
    return best;
  }
  /** Pedaço da linha, com as pontas exatas. */
  cut(from: number, to: number): V[] {
    const out = [this.at(from)];
    for (let i = 0; i < this.pts.length; i++) if (this.cum[i] > from + 0.05 && this.cum[i] < to - 0.05) out.push(this.pts[i]);
    out.push(this.at(to));
    return out;
  }
}

export const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a: V, b: V, t: number): V => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const add = (a: V, d: V, k: number): V => ({ x: a.x + d.x * k, z: a.z + d.z * k });
export const cross = (a: V, b: V) => a.x * b.z - a.z * b.x;
export const dot = (a: V, b: V) => a.x * b.x + a.z * b.z;
export const neg = (a: V): V => ({ x: -a.x, z: -a.z });
/** Direita de quem anda na direção dada. */
export const right = (d: V): V => ({ x: -d.z, z: d.x });
export function unit(a: V, b: V): V {
  const l = dist(a, b) || 1;
  return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
}

/** Desloca a linha para a direita de quem anda nela. */
export function offset(pts: V[], d: number): V[] {
  return pts.map((p, i) => add(p, right(unit(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)])), d));
}

export function bezier(a: V, b: V, c: V, d: V, n = 24): V[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return {
      x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x,
      z: w[0] * a.z + w[1] * b.z + w[2] * c.z + w[3] * d.z,
    };
  });
}

/** Arco redondo que sai de `a` no rumo `da` e chega a `b` no rumo `db`. */
export function arc(a: V, da: V, b: V, db: V, n = 24): V[] {
  const d = dist(a, b);
  const turn = Math.acos(Math.max(-1, Math.min(1, dot(da, db))));
  const k = turn < 0.05 || turn > 3 ? d / 3 : ((2 / 3) * Math.tan(turn / 4) * d) / Math.sin(turn / 2);
  return bezier(a, add(a, da, k), add(b, db, -k), b, n);
}

export function minRadius(pts: V[]) {
  let best = Infinity;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = unit(pts[i - 1], pts[i]);
    const b = unit(pts[i], pts[i + 1]);
    const turn = Math.abs(Math.atan2(cross(a, b), dot(a, b)));
    if (turn > 1e-5) best = Math.min(best, (dist(pts[i - 1], pts[i]) + dist(pts[i], pts[i + 1])) / 2 / turn);
  }
  return best;
}

/** Cruzamentos entre duas linhas, com a posição em cada uma. */
export function crossings(a: Path, b: Path) {
  const out: { p: V; sa: number; sb: number }[] = [];
  for (let i = 1; i < a.pts.length; i++) {
    const p = a.pts[i - 1];
    const r = { x: a.pts[i].x - p.x, z: a.pts[i].z - p.z };
    for (let j = 1; j < b.pts.length; j++) {
      const q = b.pts[j - 1];
      const s = { x: b.pts[j].x - q.x, z: b.pts[j].z - q.z };
      const den = cross(r, s);
      if (Math.abs(den) < 1e-9) continue;
      const qp = { x: q.x - p.x, z: q.z - p.z };
      const t = cross(qp, s) / den;
      const u = cross(qp, r) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const hit = { p: add(p, r, t), sa: a.cum[i - 1] + Math.hypot(r.x, r.z) * t, sb: b.cum[j - 1] + Math.hypot(s.x, s.z) * u };
      if (!out.some((o) => dist(o.p, hit.p) < 0.5)) out.push(hit);
    }
  }
  return out;
}

export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
