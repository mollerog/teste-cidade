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

const PASTURE = ["#6f8a45", "#7d9850", "#648240", "#86a056", "#5c783c"];
const CROP = ["#c4b05a", "#d2be68", "#b8a24c", "#cbb45e", "#a89444"];
const PLOW = ["#8a6a3c", "#9a7846", "#7a5c34"];
const CANOPY = ["#2f4a24", "#3a5a2a", "#27401e", "#456832"];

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

function nearPlace(x: number, y: number, pad: number) {
  return LEVEL.places.some((p) => Math.hypot(p.x - x, p.y - y) < pad);
}

function nearStub(x: number, y: number) {
  for (const stub of LEVEL.stubs) {
    for (const p of stub.pts) {
      if (Math.hypot(p.x - x, p.y - y) < 28) return true;
    }
  }
  return false;
}

function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s: number, rnd: () => number) {
  g.fillStyle = "rgba(28, 36, 16, 0.28)";
  g.beginPath();
  g.ellipse(x + 3.2 * s, y + 4.2 * s, 8.4 * s, 5.2 * s, 0.2, 0, Math.PI * 2);
  g.fill();
  const canopy = CANOPY[Math.floor(rnd() * CANOPY.length)];
  g.fillStyle = canopy;
  g.beginPath();
  g.ellipse(x, y, 7.2 * s, 6.1 * s, rnd() * 0.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rnd() > 0.5 ? "#5d7e3a" : "#6b8c42";
  g.beginPath();
  g.ellipse(x - 1.8 * s, y - 1.6 * s, 3.6 * s, 2.8 * s, 0.3, 0, Math.PI * 2);
  g.fill();
}

function drawHedge(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.strokeStyle = "rgba(46, 68, 30, 0.55)";
  g.lineWidth = 3.2;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
  g.strokeStyle = "rgba(92, 118, 52, 0.45)";
  g.lineWidth = 1.4;
  g.stroke();
}

function creekPath(g: CanvasRenderingContext2D, half: number) {
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 4) {
    const x = creekCenterX(y) - half;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let y = WORLD.h; y >= 0; y -= 4) g.lineTo(creekCenterX(y) + half, y);
  g.closePath();
}

export function terrainCanvas() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext("2d");
  if (!g) return c;
  const rnd = mulberry(41);

  g.fillStyle = "#6d8844";
  g.fillRect(0, 0, WORLD.w, WORLD.h);

  for (let i = 0; i < 90; i++) {
    g.fillStyle = PASTURE[Math.floor(rnd() * PASTURE.length)];
    g.globalAlpha = 0.45;
    g.beginPath();
    g.ellipse(rnd() * WORLD.w, rnd() * WORLD.h, 40 + rnd() * 120, 28 + rnd() * 80, rnd() * 1.2, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const fields: { x: number; y: number; w: number; h: number; kind: number; rot: number }[] = [];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 9; col++) {
      const x = 18 + col * 132 + rnd() * 18;
      const y = 16 + row * 106 + rnd() * 14;
      const w = 88 + rnd() * 48;
      const h = 62 + rnd() * 36;
      const cx = x + w / 2;
      const cy = y + h / 2;
      if (inCreek(cx, cy) || nearPlace(cx, cy, 78)) continue;
      fields.push({ x, y, w, h, kind: Math.floor(rnd() * 3), rot: (rnd() - 0.5) * 0.18 });
    }
  }

  for (const field of fields) {
    g.save();
    g.translate(field.x + field.w / 2, field.y + field.h / 2);
    g.rotate(field.rot);
    const palette = field.kind === 0 ? CROP : field.kind === 1 ? PASTURE : PLOW;
    g.fillStyle = palette[Math.floor(rnd() * palette.length)];
    g.fillRect(-field.w / 2, -field.h / 2, field.w, field.h);
    g.strokeStyle = "rgba(70, 58, 28, 0.18)";
    g.lineWidth = 1;
    if (field.kind !== 1) {
      const step = field.kind === 2 ? 7 : 9;
      g.strokeStyle = field.kind === 2 ? "rgba(60, 42, 20, 0.22)" : "rgba(90, 78, 28, 0.2)";
      for (let yy = -field.h / 2 + 4; yy < field.h / 2; yy += step) {
        g.beginPath();
        g.moveTo(-field.w / 2 + 3, yy);
        g.lineTo(field.w / 2 - 3, yy);
        g.stroke();
      }
    }
    g.restore();
    drawHedge(g, field.x, field.y, field.x + field.w, field.y + 2);
    drawHedge(g, field.x, field.y + field.h, field.x + field.w, field.y + field.h);
  }

  creekPath(g, CREEK_HALF + 11);
  g.fillStyle = "#c2b07a";
  g.fill();
  creekPath(g, CREEK_HALF + 5);
  g.fillStyle = "#8a9a62";
  g.fill();
  creekPath(g, CREEK_HALF);
  const water = g.createLinearGradient(creekCenterX(WORLD.h / 2) - 40, 0, creekCenterX(WORLD.h / 2) + 40, 0);
  water.addColorStop(0, "#3d8a86");
  water.addColorStop(0.45, "#2a6a72");
  water.addColorStop(1, "#1f5560");
  g.fillStyle = water;
  g.fill();

  g.strokeStyle = "rgba(210, 236, 230, 0.28)";
  g.lineWidth = 1.4;
  for (let i = 0; i < 18; i++) {
    const y = 20 + i * 42;
    const x = creekCenterX(y);
    g.beginPath();
    g.moveTo(x - 8, y);
    g.quadraticCurveTo(x, y + 6, x + 9, y + 1);
    g.stroke();
  }

  g.fillStyle = "#4d6a38";
  for (let y = 8; y < WORLD.h; y += 11) {
    for (const side of [-1, 1]) {
      if (rnd() > 0.55) continue;
      const x = creekCenterX(y) + side * (CREEK_HALF + 7 + rnd() * 4);
      g.beginPath();
      g.ellipse(x, y, 2.2, 4.4, side * 0.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  for (let i = 0; i < 210; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inCreek(x, y) || nearPlace(x, y, 70) || nearStub(x, y)) continue;
    if (Math.abs(x - creekCenterX(y)) < CREEK_HALF + 16) continue;
    drawTree(g, x, y, 0.72 + rnd() * 0.7, rnd);
  }

  for (const place of LEVEL.places) {
    for (let i = 0; i < 7; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 46 + rnd() * 22;
      const x = place.x + Math.cos(ang) * dist;
      const y = place.y + Math.sin(ang) * dist * 0.72;
      if (inCreek(x, y)) continue;
      drawTree(g, x, y, 0.8 + rnd() * 0.4, rnd);
    }
  }

  const shade = g.createRadialGradient(WORLD.w * 0.5, WORLD.h * 0.42, 180, WORLD.w * 0.5, WORLD.h * 0.5, 720);
  shade.addColorStop(0, "rgba(255, 244, 210, 0.08)");
  shade.addColorStop(1, "rgba(28, 36, 16, 0.18)");
  g.fillStyle = shade;
  g.fillRect(0, 0, WORLD.w, WORLD.h);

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

function dashes(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  offset: number,
  color: string,
  dash: number[],
  width = 1.5,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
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
  for (let d = 22; d < total - 14; d += 42) {
    const p = pointAlong(pts, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.fillStyle = "#7a7264";
    ctx.fillRect(-3, 8, 6, 16);
    ctx.fillRect(-3, -24, 6, 16);
    ctx.fillStyle = "#9a9182";
    ctx.fillRect(-4.5, 6, 9, 3);
    ctx.fillRect(-4.5, -9, 9, 3);
    ctx.restore();
  }
}

function drawPortals(ctx: CanvasRenderingContext2D, pts: Pt[], width: number) {
  for (const end of [0, polyLen(pts)]) {
    const p = pointAlong(pts, end);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (end === 0 ? Math.PI : 0));
    ctx.fillStyle = "#1c1814";
    ctx.beginPath();
    ctx.moveTo(-3, -width * 0.58);
    ctx.lineTo(11, -width * 0.72);
    ctx.lineTo(11, width * 0.72);
    ctx.lineTo(-3, width * 0.58);
    ctx.fill();
    ctx.fillStyle = "#3a342c";
    ctx.fillRect(8, -width * 0.5, 4, width);
    ctx.restore();
  }
}

function drawRoad(ctx: CanvasRenderingContext2D, road: Road, ghost = false) {
  const pts = road.pts;
  if (pts.length < 2) return;
  const info = CLASS_INFO[road.cls];
  ctx.save();
  ctx.globalAlpha = ghost ? 0.55 : 1;

  if (road.elev < 0) {
    ctx.setLineDash([10, 8]);
    strokePts(ctx, pts, info.width + 4, "rgba(42, 36, 28, 0.55)");
    ctx.setLineDash([]);
    strokePts(ctx, pts, info.width - 2, "rgba(48, 44, 38, 0.72)");
    dashes(ctx, pts, 0, "rgba(226, 210, 160, 0.55)", [8, 10], 1.3);
    drawPortals(ctx, pts, info.width);
    ctx.restore();
    return;
  }

  if (road.elev > 0) {
    ctx.save();
    ctx.translate(5, 8);
    strokePts(ctx, pts, info.width + 6, "rgba(30, 24, 14, 0.3)");
    ctx.restore();
    drawPiers(ctx, pts);
  }

  strokePts(ctx, pts, info.width + 8, road.cls === "street" ? "#d8c9a4" : "#cfc3a4");
  const asphalt = road.elev > 0 ? "#3d3830" : "#35312b";
  strokePts(ctx, pts, info.width, asphalt);
  strokePts(ctx, pts, Math.max(2, info.width - 3.4), "rgba(255,255,255,0.04)");

  dashes(ctx, pts, info.width * 0.42, "rgba(244, 238, 220, 0.82)", [], 1.3);
  dashes(ctx, pts, -info.width * 0.42, "rgba(244, 238, 220, 0.82)", [], 1.3);

  if (road.cls === "avenue") {
    dashes(ctx, pts, 0, "#e8d48a", [12, 12], 1.7);
    dashes(ctx, pts, info.width * 0.2, "rgba(244,238,220,0.55)", [8, 14], 1.15);
    dashes(ctx, pts, -info.width * 0.2, "rgba(244,238,220,0.55)", [8, 14], 1.15);
  } else {
    dashes(ctx, pts, 0, "#e2c56a", [8, 11], 1.45);
  }

  if (road.elev > 0) {
    dashes(ctx, pts, info.width * 0.52, "#d8d0c0", [], 2.1);
    dashes(ctx, pts, -info.width * 0.52, "#d8d0c0", [], 2.1);
  }
  ctx.restore();
}

function meterColor(band: string) {
  if (band === "green") return "#2f7a4a";
  if (band === "yellow") return "#c4922a";
  return "#b03a32";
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

function drawHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  roof: string,
  wall: string,
) {
  ctx.fillStyle = "rgba(28, 22, 12, 0.28)";
  ctx.fillRect(x + 2.4, y + 3.2, w, h);
  ctx.fillStyle = wall;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 1.2, y + h * 0.48);
  ctx.lineTo(x + w / 2, y - 1.4);
  ctx.lineTo(x + w + 1.2, y + h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - 1.4);
  ctx.lineTo(x + w + 1.2, y + h * 0.48);
  ctx.lineTo(x + w / 2, y + h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(40, 28, 16, 0.35)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - 1.2);
  ctx.lineTo(x + w / 2, y + h * 0.48);
  ctx.stroke();
}

function drawPlace(ctx: CanvasRenderingContext2D, index: number, sim: Sim) {
  const place = LEVEL.places[index];
  const hud = sim.hud().places[index];
  const rnd = mulberry(90 + index * 17);
  ctx.save();
  ctx.translate(place.x, place.y);

  ctx.fillStyle = "rgba(92, 78, 42, 0.28)";
  ctx.beginPath();
  ctx.ellipse(2, 12, 58, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b7a56a";
  ctx.beginPath();
  ctx.ellipse(0, 8, 50, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8ea056";
  ctx.beginPath();
  ctx.ellipse(-18, 10, 14, 9, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(20, 14, 12, 8, -0.3, 0, Math.PI * 2);
  ctx.fill();

  const houses = [
    { x: -34, y: -20, w: 18, h: 14 },
    { x: -12, y: -24, w: 20, h: 15 },
    { x: 12, y: -18, w: 17, h: 13 },
    { x: -28, y: -2, w: 16, h: 13 },
    { x: -6, y: 0, w: 19, h: 14 },
    { x: 16, y: 2, w: 16, h: 12 },
    { x: -16, y: 16, w: 15, h: 12 },
    { x: 6, y: 16, w: 17, h: 12 },
  ];
  houses.forEach((house, i) => {
    const jitterX = (rnd() - 0.5) * 2;
    const jitterY = (rnd() - 0.5) * 2;
    drawHouse(
      ctx,
      house.x + jitterX,
      house.y + jitterY,
      house.w,
      house.h,
      i % 2 ? place.roof : place.tint,
      i % 3 ? "#efe4cc" : "#e4d3b0",
    );
  });

  const showMeter = sim.phase !== "build" && sim.phase !== "brief";
  if (showMeter) {
    const band = bandOf(hud.load);
    ctx.fillStyle = "#f6efe0";
    ctx.strokeStyle = "#3a3024";
    ctx.lineWidth = 1.4;
    roundRect(ctx, 42, -46, 18, 68, 5);
    ctx.fill();
    ctx.stroke();
    const fillH = Math.max(4, 60 * Math.min(1, hud.load));
    ctx.fillStyle = meterColor(band);
    ctx.fillRect(46, 16 - fillH, 10, fillH);
  }

  ctx.fillStyle = place.tint;
  roundRect(ctx, -40, 34, 10, 22, 3);
  ctx.fill();
  ctx.fillStyle = "#f7f1e4";
  ctx.strokeStyle = "#3a3024";
  ctx.lineWidth = 1.2;
  roundRect(ctx, -32, 34, 90, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#2c2418";
  ctx.font = "700 13px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(place.name, 13, 45);
  ctx.restore();
}

function drawLinks(ctx: CanvasRenderingContext2D, sim: Sim) {
  if (sim.phase === "brief") return;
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

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, color: string, kind: number) {
  const length = kind === 2 ? 22 : kind === 1 ? 19 : 20.5;
  const width = kind === 2 ? 10 : 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = "rgba(20, 16, 10, 0.32)";
  ctx.beginPath();
  ctx.ellipse(1.4, 2.2, length * 0.52, width * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  roundRect(ctx, -length / 2, -width / 2, length, width, 2.2);
  ctx.fill();
  ctx.fillStyle = "rgba(20,16,10,0.18)";
  ctx.fillRect(-length / 2 + 1, width / 2 - 1.4, length - 2, 1.2);

  ctx.fillStyle = "#d9e4ea";
  if (kind === 2) {
    ctx.fillRect(-length * 0.18, -width * 0.34, length * 0.42, width * 0.68);
  } else {
    ctx.fillRect(-length * 0.08, -width * 0.32, length * 0.34, width * 0.64);
  }
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(length * 0.08, -width * 0.28, length * 0.12, width * 0.22);

  ctx.fillStyle = "#f4e7a8";
  ctx.fillRect(length / 2 - 2.1, -width * 0.38, 1.7, 1.7);
  ctx.fillRect(length / 2 - 2.1, width * 0.16, 1.7, 1.7);
  ctx.fillStyle = "#c4453a";
  ctx.fillRect(-length / 2 + 0.4, -width * 0.36, 1.4, 1.5);
  ctx.fillRect(-length / 2 + 0.4, width * 0.16, 1.4, 1.5);

  ctx.fillStyle = "#1c1814";
  ctx.fillRect(-length * 0.28, -width / 2 - 0.7, 2.4, 1.1);
  ctx.fillRect(length * 0.16, -width / 2 - 0.7, 2.4, 1.1);
  ctx.fillRect(-length * 0.28, width / 2 - 0.4, 2.4, 1.1);
  ctx.fillRect(length * 0.16, width / 2 - 0.4, 2.4, 1.1);
  ctx.restore();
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
    const heading = p.ang + (car.dir === -1 ? Math.PI : 0);
    const lane = CLASS_INFO[road.cls].lanes === 2 ? 4.4 : 2.6;
    const ox = Math.cos(heading + Math.PI / 2) * lane;
    const oy = Math.sin(heading + Math.PI / 2) * lane;
    const elevLift = road.elev > 0 ? -2 : 0;
    drawCar(ctx, p.x + ox, p.y + oy + elevLift, heading, car.color, car.id % 3);
  }
  drawLinks(ctx, sim);
}
