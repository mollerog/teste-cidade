import { CLASS_INFO, TOWNS, type Road, type Sim } from "./engine";
import {
  RIVER_HALF,
  WORLD,
  inRiver,
  len,
  pointAlong,
  polyLen,
  riverCenterX,
  type Pt,
} from "./geom";

const FIELD = ["#9aaf62", "#b7c56e", "#c6b96a", "#8ea356", "#d3c98a"];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let terrain: HTMLCanvasElement | null = null;

function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.fillStyle = "rgba(40, 30, 18, 0.35)";
  g.fillRect(x - 1, y + 2, 2, 5);
  g.fillStyle = s > 0.55 ? "#3e6a34" : "#2f552c";
  g.beginPath();
  g.arc(x, y, 5 + s * 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(170, 196, 110, 0.45)";
  g.beginPath();
  g.arc(x - 2, y - 2, 2.2, 0, Math.PI * 2);
  g.fill();
}

export function terrainCanvas() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext("2d");
  if (!g) return c;
  const rnd = mulberry(11);
  g.fillStyle = "#a9bc68";
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = FIELD[Math.floor(rnd() * FIELD.length)];
    g.globalAlpha = 0.55;
    g.fillRect(rnd() * WORLD.w, rnd() * WORLD.h, 70 + rnd() * 190, 50 + rnd() * 130);
  }
  g.globalAlpha = 1;
  g.strokeStyle = "rgba(60, 78, 36, 0.13)";
  g.lineWidth = 1;
  for (let x = 0; x <= WORLD.w; x += 40) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, WORLD.h);
    g.stroke();
  }
  for (let y = 0; y <= WORLD.h; y += 40) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(WORLD.w, y);
    g.stroke();
  }
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 6) {
    const x = riverCenterX(y) - RIVER_HALF;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let y = WORLD.h; y >= 0; y -= 6) g.lineTo(riverCenterX(y) + RIVER_HALF, y);
  g.closePath();
  const river = g.createLinearGradient(0, 0, 0, WORLD.h);
  river.addColorStop(0, "#6eb0cc");
  river.addColorStop(1, "#2f6d96");
  g.fillStyle = river;
  g.fill();
  g.strokeStyle = "rgba(226, 214, 170, 0.45)";
  g.lineWidth = 3;
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 6) {
    const x = riverCenterX(y) - RIVER_HALF - 2;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 240; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inRiver(x, y)) continue;
    if (TOWNS.some((t) => Math.hypot(t.x - x, t.y - y) < 78)) continue;
    drawTree(g, x, y, rnd());
  }
  terrain = c;
  return c;
}

function trace(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

function strokePts(ctx: CanvasRenderingContext2D, pts: Pt[], width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  trace(ctx, pts);
  ctx.stroke();
}

function dashes(ctx: CanvasRenderingContext2D, pts: Pt[], offset: number, color: string, dash: number[]) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash(dash);
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / L) * offset;
    const ny = ((b.x - a.x) / L) * offset;
    if (i === 1) ctx.moveTo(a.x + nx, a.y + ny);
    ctx.lineTo(b.x + nx, b.y + ny);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPiers(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  const total = polyLen(pts);
  for (let d = 28; d < total - 20; d += 54) {
    const p = pointAlong(pts, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.fillStyle = "#8d928c";
    ctx.fillRect(-3, 8, 6, 16);
    ctx.fillRect(-3, -24, 6, 16);
    ctx.restore();
  }
}

function drawPortals(ctx: CanvasRenderingContext2D, pts: Pt[], width: number) {
  for (const end of [0, polyLen(pts)]) {
    const p = pointAlong(pts, end);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (end === 0 ? Math.PI : 0));
    ctx.fillStyle = "#1a1f27";
    ctx.beginPath();
    ctx.moveTo(-2, -width * 0.55);
    ctx.lineTo(10, -width * 0.7);
    ctx.lineTo(10, width * 0.7);
    ctx.lineTo(-2, width * 0.55);
    ctx.fill();
    ctx.restore();
  }
}

function drawRoad(ctx: CanvasRenderingContext2D, road: Road, ghost = false) {
  const pts = road.pts;
  if (pts.length < 2) return;
  const info = CLASS_INFO[road.cls];
  ctx.save();
  ctx.globalAlpha = ghost ? 0.55 : 1;
  if (road.elev > 0) {
    ctx.save();
    ctx.translate(5, 8);
    strokePts(ctx, pts, info.width + 2, "rgba(20, 24, 20, 0.28)");
    ctx.restore();
    drawPiers(ctx, pts);
  }
  if (road.cls === "street") strokePts(ctx, pts, info.width + 8, "#e4dcc8");
  else if (road.cls === "highway") strokePts(ctx, pts, info.width + 6, "#4e493f");
  const asphalt = road.elev < 0 ? "#1c222c" : info.width > 30 ? "#262d38" : "#323a48";
  strokePts(ctx, pts, info.width, asphalt);
  if (road.cls !== "street") {
    dashes(ctx, pts, info.width * 0.42, "rgba(255,255,255,0.8)", []);
    dashes(ctx, pts, -info.width * 0.42, "rgba(255,255,255,0.8)", []);
  }
  if (road.cls === "highway") {
    strokePts(ctx, pts, 3.2, "#d5cfc2");
    dashes(ctx, pts, info.width * 0.22, "rgba(255,255,255,0.75)", [10, 12]);
    dashes(ctx, pts, -info.width * 0.22, "rgba(255,255,255,0.75)", [10, 12]);
  } else if (road.cls === "avenue") {
    dashes(ctx, pts, 0, "rgba(255,255,255,0.85)", [12, 14]);
  } else {
    dashes(ctx, pts, 0, "#e6c85a", [8, 12]);
  }
  if (road.elev < 0) drawPortals(ctx, pts, info.width);
  if (road.elev !== 0 && !ghost) {
    const mid = pointAlong(pts, polyLen(pts) / 2);
    ctx.fillStyle = road.elev > 0 ? "#f4efe4" : "#d5dde6";
    ctx.font = "700 11px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(road.elev > 0 ? `+${road.elev}` : `${road.elev}`, mid.x, mid.y - info.width * 0.7);
  }
  ctx.restore();
}

function drawTown(ctx: CanvasRenderingContext2D, index: number, meter: number) {
  const town = TOWNS[index];
  const rnd = mulberry(20 + index * 17);
  ctx.save();
  ctx.translate(town.x, town.y);
  ctx.fillStyle = "rgba(90, 110, 50, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 54, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const w = 12 + rnd() * 14;
    const h = 10 + rnd() * 16;
    const x = -36 + (i % 3) * 24 + rnd() * 4;
    const y = -28 + Math.floor(i / 3) * 18 + rnd() * 3;
    ctx.fillStyle = "rgba(30, 24, 18, 0.25)";
    ctx.fillRect(x + 2, y + 3, w, h);
    ctx.fillStyle = i % 2 ? town.tint : "#efe6d6";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x + 2, y + 2, 3, 3);
  }
  const ring = meter >= 1 ? "#2f6b45" : meter >= 0.55 ? "#c48a3a" : "#a33b32";
  ctx.beginPath();
  ctx.strokeStyle = "rgba(28,36,48,0.25)";
  ctx.lineWidth = 5;
  ctx.arc(46, -30, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 4;
  ctx.arc(46, -30, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, meter));
  ctx.stroke();
  ctx.fillStyle = "#f4efe4";
  ctx.strokeStyle = "#1c2430";
  ctx.lineWidth = 1;
  roundRect(ctx, -28, 34, 78, 18, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c2430";
  ctx.font = "600 12px Fraunces, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(town.name, 11, 43);
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLinks(ctx: CanvasRenderingContext2D, sim: Sim) {
  const origin = sim.draft[0];
  for (const n of sim.linkNodes()) {
    const hot = sim.hover?.kind === "node" && len(sim.hover, n) < 1.5;
    const armed = !!origin && len(origin, n) < 1.5;
    const r = (n.open ? 8 : 5.5) + (hot ? 2.5 : 0);
    ctx.beginPath();
    ctx.fillStyle = hot || armed ? "rgba(47,107,69,0.28)" : "rgba(255,255,255,0.45)";
    ctx.arc(n.x, n.y, r + (n.open ? 10 : 7), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#f7f4ec";
    ctx.strokeStyle = armed || hot ? "#2f6b45" : "#1c2430";
    ctx.lineWidth = n.open || hot || armed ? 2.6 : 1.6;
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (sim.hover?.kind === "branch") {
    ctx.beginPath();
    ctx.fillStyle = "rgba(247,244,236,0.9)";
    ctx.strokeStyle = "#2f6b45";
    ctx.lineWidth = 2;
    ctx.arc(sim.hover.x, sim.hover.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (sim.magnet) {
    ctx.beginPath();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.arc(sim.magnet.x, sim.magnet.y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function paint(ctx: CanvasRenderingContext2D, sim: Sim) {
  ctx.drawImage(terrainCanvas(), 0, 0);
  const ordered = [...sim.roads].sort((a, b) => a.elev - b.elev);
  for (const road of ordered) drawRoad(ctx, road);
  const preview = sim.previewPts();
  if (preview && preview.length >= 2) {
    let elev = sim.elev;
    if (elev === 0) {
      const hit = preview.some((p, i) => i > 0 && inRiver((p.x + preview[i - 1].x) / 2, (p.y + preview[i - 1].y) / 2));
      if (hit) elev = 1;
    }
    drawRoad(ctx, { id: -1, cls: sim.cls, elev, pts: preview, cost: 0 }, true);
  }
  for (let i = 0; i < TOWNS.length; i++) drawTown(ctx, i, sim.meter(TOWNS[i].id));
  for (const car of sim.cars) {
    const road = sim.roads.find((r) => r.id === car.roadId);
    if (!road) continue;
    const L = polyLen(road.pts);
    const along = car.dir === 1 ? car.s : L - car.s;
    const p = pointAlong(road.pts, along);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (car.dir === -1 ? Math.PI : 0));
    ctx.fillStyle = car.color;
    ctx.fillRect(-7, -3.2, 14, 6.4);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(-2, -2.2, 5, 4.4);
    if (road.elev < 0) {
      ctx.fillStyle = "#f4e2a0";
      ctx.fillRect(5, -2.4, 2, 1.4);
      ctx.fillRect(5, 1, 2, 1.4);
    }
    ctx.restore();
  }
  drawLinks(ctx, sim);
}
