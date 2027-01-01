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

export function riverCenterX(y: number) {
  return 690 + Math.sin(y * 0.011) * 42 + Math.sin(y * 0.0035) * 18;
}

export const RIVER_HALF = 34;

export function inRiver(x: number, y: number) {
  return Math.abs(x - riverCenterX(y)) < RIVER_HALF;
}

export function crossesRiver(pts: Pt[]) {
  for (let i = 1; i < pts.length; i++) {
    const n = 8;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      if (inRiver(x, y)) return true;
    }
  }
  return false;
}

export function quadPoints(a: Pt, bend: Pt, c: Pt, n = 12): Pt[] {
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
