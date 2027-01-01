import { CLASS_INFO, LEVEL, bandOf, type Road, type Sim } from "./engine";
import {
  CREEK_HALF,
  WORLD,
  creekCenterX,
  inCreek,
  len,
  pointAlong,
  polyLen,
  type Pt,
} from "./geom";

const FIELD = ["#c4b07a", "#d2be86", "#b7a56c", "#cbb57e", "#d8c48e"];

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

function drawShrub(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.fillStyle = s > 0.5 ? "#6d7a3e" : "#5a6834";
  g.beginPath();
  g.ellipse(x, y, 4 + s * 3, 3 + s * 2, 0.4, 0, Math.PI * 2);
  g.fill();
}

export function terrainCanvas() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext("2d");
  if (!g) return c;
  const rnd = mulberry(27);
  g.fillStyle = "#cbb57e";
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 64; i++) {
    g.fillStyle = FIELD[Math.floor(rnd() * FIELD.length)];
    g.globalAlpha = 0.5;
    g.beginPath();
    g.ellipse(rnd() * WORLD.w, rnd() * WORLD.h, 50 + rnd() * 140, 36 + rnd() * 90, rnd(), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = "rgba(92, 74, 42, 0.1)";
  g.lineWidth = 1;
  for (let x = 0; x <= WORLD.w; x += 48) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, WORLD.h);
    g.stroke();
  }
  for (let y = 0; y <= WORLD.h; y += 48) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(WORLD.w, y);
    g.stroke();
  }
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 5) {
    const x = creekCenterX(y) - CREEK_HALF;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let y = WORLD.h; y >= 0; y -= 5) g.lineTo(creekCenterX(y) + CREEK_HALF, y);
  g.closePath();
  const water = g.createLinearGradient(0, 0, WORLD.w, 0);
  water.addColorStop(0, "#4f8f86");
  water.addColorStop(1, "#2f6468");
  g.fillStyle = water;
  g.fill();
  g.strokeStyle = "rgba(232, 214, 168, 0.7)";
  g.lineWidth = 4;
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 5) {
    const x = creekCenterX(y) - CREEK_HALF - 1;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 5) {
    const x = creekCenterX(y) + CREEK_HALF + 1;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 180; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inCreek(x, y)) continue;
    if (LEVEL.places.some((p) => Math.hypot(p.x - x, p.y - y) < 72)) continue;
    drawShrub(g, x, y, rnd());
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
  ctx.lineWidth = 1.4;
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
  for (let d = 24; d < total - 16; d += 46) {
    const p = pointAlong(pts, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.fillStyle = "#8a8172";
    ctx.fillRect(-2.5, 7, 5, 14);
    ctx.fillRect(-2.5, -21, 5, 14);
    ctx.restore();
  }
}

function drawPortals(ctx: CanvasRenderingContext2D, pts: Pt[], width: number) {
  for (const end of [0, polyLen(pts)]) {
    const p = pointAlong(pts, end);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (end === 0 ? Math.PI : 0));
    ctx.fillStyle = "#2a241c";
    ctx.beginPath();
    ctx.moveTo(-2, -width * 0.55);
    ctx.lineTo(9, -width * 0.68);
    ctx.lineTo(9, width * 0.68);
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
    ctx.translate(4, 7);
    strokePts(ctx, pts, info.width + 2, "rgba(40, 30, 18, 0.28)");
    ctx.restore();
    drawPiers(ctx, pts);
  }
  if (road.cls === "street") strokePts(ctx, pts, info.width + 7, "#efe4cc");
  const asphalt = road.elev < 0 ? "#2a2622" : "#3a342c";
  strokePts(ctx, pts, info.width, asphalt);
  if (road.cls === "avenue") {
    dashes(ctx, pts, info.width * 0.4, "rgba(255,248,230,0.75)", []);
    dashes(ctx, pts, -info.width * 0.4, "rgba(255,248,230,0.75)", []);
    dashes(ctx, pts, 0, "rgba(255,248,230,0.85)", [11, 13]);
  } else {
    dashes(ctx, pts, 0, "#e2c56a", [7, 11]);
  }
  if (road.elev < 0) drawPortals(ctx, pts, info.width);
  ctx.restore();
}

function meterColor(band: string) {
  if (band === "green") return "#2f7a4a";
  if (band === "yellow") return "#c4922a";
  return "#b03a32";
}

function drawPlace(ctx: CanvasRenderingContext2D, index: number, sim: Sim) {
  const place = LEVEL.places[index];
  const hud = sim.hud().places[index];
  const rnd = mulberry(40 + index * 13);
  ctx.save();
  ctx.translate(place.x, place.y);
  ctx.fillStyle = "rgba(90, 70, 40, 0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 10, 50, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const w = 11 + rnd() * 12;
    const h = 9 + rnd() * 12;
    const x = -32 + (i % 4) * 16 + rnd() * 3;
    const y = -22 + Math.floor(i / 4) * 16 + rnd() * 2;
    ctx.fillStyle = "rgba(40, 28, 16, 0.22)";
    ctx.fillRect(x + 2, y + 2, w, h);
    ctx.fillStyle = i % 2 ? place.tint : place.roof;
    ctx.fillRect(x, y, w, h);
  }
  const showMeter = sim.phase !== "build";
  if (showMeter) {
    const band = bandOf(hud.load);
    ctx.fillStyle = "#f6efe0";
    ctx.strokeStyle = "#3a3024";
    ctx.lineWidth = 1.4;
    roundRect(ctx, 38, -42, 18, 64, 5);
    ctx.fill();
    ctx.stroke();
    const fillH = Math.max(4, 56 * Math.min(1, hud.load));
    ctx.fillStyle = meterColor(band);
    ctx.fillRect(42, 16 - fillH, 10, fillH);
  }
  ctx.fillStyle = "#f6efe0";
  ctx.strokeStyle = "#3a3024";
  ctx.lineWidth = 1.2;
  roundRect(ctx, -34, 32, 86, 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#2c2418";
  ctx.font = "600 13px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(place.name, 9, 42);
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
    ctx.fillStyle = hot || armed ? "rgba(47,107,69,0.28)" : "rgba(255,255,255,0.4)";
    ctx.arc(n.x, n.y, r + (n.open ? 10 : 7), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#f7f1e4";
    ctx.strokeStyle = armed || hot ? "#8a4b2a" : "#3a3024";
    ctx.lineWidth = n.open || hot || armed ? 2.6 : 1.6;
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (sim.hover?.kind === "branch") {
    ctx.beginPath();
    ctx.fillStyle = "rgba(247,241,228,0.92)";
    ctx.strokeStyle = "#8a4b2a";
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
      const hit = preview.some(
        (p, i) => i > 0 && inCreek((p.x + preview[i - 1].x) / 2, (p.y + preview[i - 1].y) / 2),
      );
      if (hit) elev = 1;
    }
    drawRoad(ctx, { id: -1, cls: sim.cls, elev, pts: preview, cost: 0 }, true);
  }
  for (let i = 0; i < LEVEL.places.length; i++) drawPlace(ctx, i, sim);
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
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.fillRect(-2, -2.2, 5, 4.4);
    ctx.restore();
  }
  drawLinks(ctx, sim);
}
