export type Pt = { x: number; y: number };

export const WORLD = { w: 1200, h: 760 };

export function len(a: Pt, b: Pt) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polyLen(pts: Pt[]) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += len(pts[i - 1], pts[i]);
  return total;
}

export function pointAlong(pts: Pt[], dist: number) {
  let left = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const L = len(a, b) || 0.0001;
    if (left <= L || i === pts.length - 1) {
      const t = Math.min(1, left / L);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        ang: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    left -= L;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, ang: 0 };
}

export function slicePoly(pts: Pt[], dist: number): { head: Pt[]; tail: Pt[] } {
  const cut = pointAlong(pts, dist);
  const mid = { x: cut.x, y: cut.y };
  const head: Pt[] = [pts[0]];
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const step = len(pts[i - 1], pts[i]) || 0.0001;
    if (walked + step >= dist) {
      head.push(mid);
      const tail: Pt[] = [mid, pts[i]];
      for (let j = i + 1; j < pts.length; j++) tail.push(pts[j]);
      return { head, tail };
    }
    walked += step;
    head.push(pts[i]);
  }
  return { head: pts.slice(), tail: [pts[pts.length - 1]] };
}

export function closestOnPoly(pts: Pt[], p: Pt) {
  let best = { dist: Infinity, along: 0, point: pts[0] };
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 0.0001;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = len(p, q);
    if (d < best.dist) best = { dist: d, along: walked + Math.sqrt(L2) * t, point: q };
    walked += Math.sqrt(L2);
  }
  return best;
}

export function creekCenterX(y: number) {
  return 628 + Math.sin(y * 0.013) * 26 + Math.sin(y * 0.0042) * 14;
}

export const CREEK_HALF = 20;

export function inCreek(x: number, y: number) {
  return Math.abs(x - creekCenterX(y)) < CREEK_HALF;
}

export function splitLandAndWater(pts: Pt[]): { pts: Pt[]; water: boolean }[] {
  if (pts.length < 2) return [{ pts, water: false }];
  const pieces: { pts: Pt[]; water: boolean }[] = [];
  const push = (chunk: Pt[], water: boolean) => {
    if (chunk.length < 2) return;
    const last = pieces[pieces.length - 1];
    if (last && last.water === water) last.pts.push(...chunk.slice(1));
    else pieces.push({ pts: chunk.map((p) => ({ ...p })), water });
  };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const steps = Math.max(2, Math.ceil(len(a, b) / 8));
    let run: Pt[] = [{ ...a }];
    let wet = inCreek(a.x, a.y);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const nextWet = inCreek(p.x, p.y);
      if (nextWet !== wet) {
        run.push(p);
        push(run, wet);
        run = [p];
        wet = nextWet;
      } else run.push(p);
    }
    push(run, wet);
  }
  return pieces.length ? pieces : [{ pts, water: false }];
}

export function crossesCreek(pts: Pt[]) {
  for (let i = 1; i < pts.length; i++) {
    const n = 10;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      if (inCreek(x, y)) return true;
    }
  }
  return false;
}

export function quadPoints(a: Pt, bend: Pt, c: Pt, n = 14): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      x: u * u * a.x + 2 * u * t * bend.x + t * t * c.x,
      y: u * u * a.y + 2 * u * t * bend.y + t * t * c.y,
    });
  }
  return pts;
}

export function keyOf(p: Pt) {
  return `${Math.round(p.x)}:${Math.round(p.y)}`;
}

function orient(a: Pt, b: Pt, c: Pt) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export function segmentHit(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 === 0 && o2 === 0 && o3 === 0 && o4 === 0) return null;
  if (o1 * o2 > 0 || o3 * o4 > 0) return null;
  const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  if (Math.abs(den) < 1e-8) return null;
  const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
  if (t < 0.02 || t > 0.98) return null;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function polyCrossings(a: Pt[], b: Pt[]) {
  const hits: { point: Pt; alongA: number; alongB: number }[] = [];
  let walkedA = 0;
  for (let i = 1; i < a.length; i++) {
    let walkedB = 0;
    for (let j = 1; j < b.length; j++) {
      const hit = segmentHit(a[i - 1], a[i], b[j - 1], b[j]);
      if (hit) {
        hits.push({
          point: hit,
          alongA: walkedA + len(a[i - 1], hit),
          alongB: walkedB + len(b[j - 1], hit),
        });
      }
      walkedB += len(b[j - 1], b[j]);
    }
    walkedA += len(a[i - 1], a[i]);
  }
  return hits;
}
