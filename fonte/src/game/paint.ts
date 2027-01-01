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

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number) {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

let terrain: HTMLCanvasElement | null = null;

function nearPlace(x: number, y: number, pad: number) {
  return LEVEL.places.some((p) => Math.hypot(p.x - x, p.y - y) < pad + 18);
}

function nearStub(x: number, y: number, pad = 26) {
  for (const stub of LEVEL.stubs) {
    for (let i = 1; i < stub.pts.length; i++) {
      const a = stub.pts[i - 1];
      const b = stub.pts[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
      if (Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) < pad) return true;
    }
  }
  return false;
}

function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s: number, autumn: boolean) {
  g.fillStyle = "rgba(24, 28, 14, 0.3)";
  g.beginPath();
  g.ellipse(x + 5 * s, y + 6 * s, 11 * s, 6.2 * s, 0.3, 0, Math.PI * 2);
  g.fill();
  const dark = autumn ? "#6a431c" : "#1f3416";
  const mid = autumn ? "#b56a24" : "#345226";
  const lite = autumn ? "#d4923a" : "#5a7a36";
  const lobes = [
    [0, 0.4, 8.4, 7.2],
    [-3.4, -1.2, 5.6, 4.8],
    [3.2, -0.6, 5.2, 4.6],
    [-0.6, -3.4, 4.6, 4.0],
  ];
  g.fillStyle = dark;
  for (const [dx, dy, rx, ry] of lobes) {
    g.beginPath();
    g.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0.2, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = mid;
  g.beginPath();
  g.ellipse(x - 1.4 * s, y - 1.6 * s, 5.4 * s, 4.4 * s, -0.25, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = lite;
  g.beginPath();
  g.ellipse(x - 2.4 * s, y - 2.8 * s, 2.8 * s, 2.1 * s, 0.15, 0, Math.PI * 2);
  g.fill();
}

function creekPath(g: CanvasRenderingContext2D, half: number) {
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 3) {
    const wobble = Math.sin(y * 0.07) * 1.6;
    const x = creekCenterX(y) - half + wobble;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let y = WORLD.h; y >= 0; y -= 3) {
    const wobble = Math.sin(y * 0.07) * 1.6;
    g.lineTo(creekCenterX(y) + half + wobble, y);
  }
  g.closePath();
}

function paintGround(g: CanvasRenderingContext2D) {
  const img = g.createImageData(WORLD.w, WORLD.h);
  const data = img.data;
  for (let y = 0; y < WORLD.h; y++) {
    for (let x = 0; x < WORLD.w; x++) {
      const n = fbm(x * 0.012, y * 0.012);
      const m = fbm(x * 0.035 + 20, y * 0.035);
      const meadow = fbm(x * 0.006 + 8, y * 0.006);
      let r = mix(92, 138, n);
      let gg = mix(108, 142, n);
      let b = mix(52, 68, m);
      if (meadow > 0.58) {
        r = mix(r, 168, 0.35);
        gg = mix(gg, 150, 0.28);
        b = mix(b, 72, 0.3);
      }
      if (meadow < 0.38) {
        r = mix(r, 78, 0.4);
        gg = mix(gg, 96, 0.35);
        b = mix(b, 46, 0.3);
      }
      const i = (y * WORLD.w + x) * 4;
      data[i] = r;
      data[i + 1] = gg;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

export function terrainCanvas() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext("2d");
  if (!g) return c;
  const rnd = mulberry(77);

  paintGround(g);

  g.globalAlpha = 0.22;
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inCreek(x, y)) continue;
    g.fillStyle = rnd() > 0.5 ? "#5d7838" : "#8aa056";
    g.fillRect(x, y, 1.4, 1.4);
  }
  g.globalAlpha = 1;

  creekPath(g, CREEK_HALF + 16);
  g.fillStyle = "#b7a56e";
  g.fill();
  creekPath(g, CREEK_HALF + 8);
  g.fillStyle = "#8d9a58";
  g.fill();
  creekPath(g, CREEK_HALF + 2);
  const water = g.createLinearGradient(creekCenterX(380) - 36, 0, creekCenterX(380) + 36, 0);
  water.addColorStop(0, "#4a9aa0");
  water.addColorStop(0.5, "#2d6f7c");
  water.addColorStop(1, "#1d5360");
  g.fillStyle = water;
  g.fill();

  g.strokeStyle = "rgba(220, 240, 236, 0.22)";
  g.lineWidth = 1.3;
  for (let y = 16; y < WORLD.h; y += 28) {
    const x = creekCenterX(y);
    g.beginPath();
    g.moveTo(x - 9, y);
    g.quadraticCurveTo(x + 1, y + 5, x + 10, y + 1);
    g.stroke();
  }

  g.fillStyle = "#4a6834";
  for (let y = 6; y < WORLD.h; y += 9) {
    for (const side of [-1, 1]) {
      if (rnd() > 0.62) continue;
      const x = creekCenterX(y) + side * (CREEK_HALF + 8 + rnd() * 5);
      g.beginPath();
      g.ellipse(x, y, 2.1, 4.6, side * 0.35, 0, Math.PI * 2);
      g.fill();
    }
  }

  const groves = [
    { x: 70, y: 80, n: 16 },
    { x: 520, y: 70, n: 14 },
    { x: 980, y: 90, n: 18 },
    { x: 80, y: 680, n: 15 },
    { x: 540, y: 690, n: 13 },
    { x: 1100, y: 640, n: 17 },
    { x: 300, y: 380, n: 12 },
    { x: 760, y: 200, n: 14 },
    { x: 900, y: 520, n: 16 },
    { x: 200, y: 300, n: 10 },
  ];
  for (const grove of groves) {
    for (let i = 0; i < grove.n; i++) {
      const x = grove.x + (rnd() - 0.5) * 90;
      const y = grove.y + (rnd() - 0.5) * 70;
      if (inCreek(x, y) || nearPlace(x, y, 78) || nearStub(x, y, 30)) continue;
      drawTree(g, x, y, 1.45 + rnd() * 1.05, rnd() > 0.72);
    }
  }

  for (let i = 0; i < 90; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inCreek(x, y) || nearPlace(x, y, 74) || nearStub(x, y, 28)) continue;
    if (Math.abs(x - creekCenterX(y)) < CREEK_HALF + 18) continue;
    drawTree(g, x, y, 1.2 + rnd() * 0.85, rnd() > 0.78);
  }

  const shade = g.createRadialGradient(WORLD.w * 0.48, WORLD.h * 0.4, 160, WORLD.w * 0.5, WORLD.h * 0.52, 760);
  shade.addColorStop(0, "rgba(255, 244, 210, 0.07)");
  shade.addColorStop(1, "rgba(22, 28, 12, 0.2)");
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
  for (let d = 22; d < total - 14; d += 40) {
    const p = pointAlong(pts, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.fillStyle = "#6f685c";
    ctx.fillRect(-3.2, 9, 6.4, 16);
    ctx.fillRect(-3.2, -25, 6.4, 16);
    ctx.fillStyle = "#9a9184";
    ctx.fillRect(-5, 7, 10, 3);
    ctx.fillRect(-5, -10, 10, 3);
    ctx.restore();
  }
}

function drawPortals(ctx: CanvasRenderingContext2D, pts: Pt[], width: number) {
  for (const end of [0, polyLen(pts)]) {
    const p = pointAlong(pts, end);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (end === 0 ? Math.PI : 0));
    ctx.fillStyle = "#1a1612";
    ctx.beginPath();
    ctx.moveTo(-3, -width * 0.58);
    ctx.lineTo(12, -width * 0.74);
    ctx.lineTo(12, width * 0.74);
    ctx.lineTo(-3, width * 0.58);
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

  if (road.elev < 0) {
    ctx.setLineDash([10, 8]);
    strokePts(ctx, pts, info.width + 5, "rgba(42, 36, 28, 0.5)");
    ctx.setLineDash([]);
    strokePts(ctx, pts, info.width - 1, "rgba(46, 42, 36, 0.78)");
    dashes(ctx, pts, 0, "rgba(226, 210, 160, 0.55)", [8, 10], 1.3);
    drawPortals(ctx, pts, info.width);
    ctx.restore();
    return;
  }

  if (road.elev > 0) {
    ctx.save();
    ctx.translate(6, 9);
    strokePts(ctx, pts, info.width + 8, "rgba(24, 18, 10, 0.32)");
    ctx.restore();
    drawPiers(ctx, pts);
  }

  strokePts(ctx, pts, info.width + 10, "#cbb892");
  strokePts(ctx, pts, info.width + 4, "#8d8474");
  strokePts(ctx, pts, info.width, road.elev > 0 ? "#3a3630" : "#32302c");
  strokePts(ctx, pts, Math.max(2, info.width - 4), "rgba(255,255,255,0.035)");

  dashes(ctx, pts, info.width * 0.43, "rgba(244, 240, 226, 0.88)", [], 1.35);
  dashes(ctx, pts, -info.width * 0.43, "rgba(244, 240, 226, 0.88)", [], 1.35);

  if (road.cls === "avenue") {
    dashes(ctx, pts, 0, "#e6d07a", [13, 11], 1.8);
    dashes(ctx, pts, info.width * 0.2, "rgba(244,240,226,0.5)", [9, 13], 1.15);
    dashes(ctx, pts, -info.width * 0.2, "rgba(244,240,226,0.5)", [9, 13], 1.15);
  } else {
    dashes(ctx, pts, 0, "#e0c46a", [8, 10], 1.5);
  }

  if (road.elev > 0) {
    dashes(ctx, pts, info.width * 0.54, "#ddd6c8", [], 2.2);
    dashes(ctx, pts, -info.width * 0.54, "#ddd6c8", [], 2.2);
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
  d: number,
  roof: string,
  wall: string,
) {
  const hw = w * 0.52;
  const hd = d * 0.42;
  const rise = 16;
  const cx = x + w * 0.5;
  const cy = y + d * 0.55;

  ctx.fillStyle = "rgba(18, 14, 8, 0.32)";
  ctx.beginPath();
  ctx.ellipse(cx + 6, cy + hd + 8, hw * 1.05, 7, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#cbb892";
  ctx.beginPath();
  ctx.moveTo(cx, cy + hd + 2);
  ctx.lineTo(cx + 10, cy + hd + 10);
  ctx.lineTo(cx + 2, cy + hd + 14);
  ctx.lineTo(cx - 8, cy + hd + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy);
  ctx.lineTo(cx, cy + hd);
  ctx.lineTo(cx, cy + hd + 12);
  ctx.lineTo(cx - hw, cy + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shade(wall, 0.82);
  ctx.beginPath();
  ctx.moveTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hd);
  ctx.lineTo(cx, cy + hd + 12);
  ctx.lineTo(cx + hw, cy + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(cx, cy - hd - rise);
  ctx.lineTo(cx + hw + 3, cy - rise * 0.15);
  ctx.lineTo(cx, cy + hd - rise * 0.2);
  ctx.lineTo(cx - hw - 3, cy - rise * 0.15);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shade(roof, 1.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy - hd - rise);
  ctx.lineTo(cx + hw + 3, cy - rise * 0.15);
  ctx.lineTo(cx, cy + hd - rise * 0.2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#4a3828";
  ctx.fillRect(cx + hw * 0.28, cy - hd - rise + 4, 3.2, 7);

  ctx.fillStyle = "#6f93a6";
  ctx.fillRect(cx - hw * 0.42, cy + 3, 4, 4);
  ctx.fillRect(cx + hw * 0.22, cy + 4, 4, 4);
}

function shade(hex: string, mul: number) {
  const n = hex.replace("#", "");
  const r = Math.max(0, Math.min(255, parseInt(n.slice(0, 2), 16) * mul));
  const g = Math.max(0, Math.min(255, parseInt(n.slice(2, 4), 16) * mul));
  const b = Math.max(0, Math.min(255, parseInt(n.slice(4, 6), 16) * mul));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawYard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = "#8ea056";
  roundRect(ctx, x, y, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(70, 58, 32, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

const SETTLEMENTS: Record<
  string,
  { houses: { x: number; y: number; w: number; d: number }[]; yards: { x: number; y: number; w: number; h: number }[] }
> = {
  ipe: {
    yards: [
      { x: -62, y: -40, w: 38, h: 30 },
      { x: -18, y: -48, w: 42, h: 32 },
      { x: 28, y: -36, w: 36, h: 28 },
      { x: -54, y: 4, w: 36, h: 28 },
      { x: -10, y: 8, w: 40, h: 30 },
      { x: 34, y: 10, w: 34, h: 26 },
    ],
    houses: [
      { x: -58, y: -38, w: 34, d: 24 },
      { x: -12, y: -46, w: 36, d: 26 },
      { x: 34, y: -34, w: 32, d: 22 },
      { x: -50, y: 8, w: 32, d: 22 },
      { x: -6, y: 12, w: 35, d: 24 },
      { x: 38, y: 14, w: 30, d: 21 },
    ],
  },
  olaria: {
    yards: [
      { x: -60, y: -38, w: 38, h: 30 },
      { x: -14, y: -46, w: 42, h: 32 },
      { x: 30, y: -32, w: 34, h: 28 },
      { x: -50, y: 6, w: 36, h: 28 },
      { x: -6, y: 10, w: 40, h: 28 },
    ],
    houses: [
      { x: -56, y: -36, w: 34, d: 24 },
      { x: -8, y: -44, w: 36, d: 26 },
      { x: 36, y: -30, w: 30, d: 21 },
      { x: -46, y: 10, w: 32, d: 22 },
      { x: 0, y: 14, w: 34, d: 23 },
    ],
  },
  enseada: {
    yards: [
      { x: -58, y: -40, w: 38, h: 30 },
      { x: -12, y: -46, w: 42, h: 32 },
      { x: 32, y: -34, w: 34, h: 28 },
      { x: -48, y: 6, w: 36, h: 28 },
      { x: 0, y: 10, w: 40, h: 28 },
    ],
    houses: [
      { x: -54, y: -38, w: 34, d: 24 },
      { x: -6, y: -44, w: 36, d: 26 },
      { x: 38, y: -32, w: 30, d: 21 },
      { x: -44, y: 10, w: 32, d: 22 },
      { x: 4, y: 14, w: 34, d: 23 },
    ],
  },
};

function drawSettlement(ctx: CanvasRenderingContext2D, index: number) {
  const place = LEVEL.places[index];
  const layout = SETTLEMENTS[place.id];
  ctx.save();
  ctx.translate(place.x, place.y);

  ctx.strokeStyle = "#b7a56e";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-20, 8);
  ctx.lineTo(28, 4);
  ctx.stroke();

  for (const yard of layout.yards) drawYard(ctx, yard.x, yard.y, yard.w, yard.h);
  layout.houses.forEach((house, i) => {
    drawHouse(
      ctx,
      house.x,
      house.y,
      house.w,
      house.d,
      i % 2 ? place.roof : place.tint,
      i % 3 ? "#efe6d2" : "#e2d3b4",
    );
  });
  ctx.restore();
}

function drawPlaceHud(ctx: CanvasRenderingContext2D, index: number, sim: Sim) {
  const place = LEVEL.places[index];
  const hud = sim.hud().places[index];
  ctx.save();
  ctx.translate(place.x, place.y);

  const showMeter = sim.phase !== "build" && sim.phase !== "brief";
  if (showMeter) {
    const band = bandOf(hud.load);
    ctx.fillStyle = "#f4efe4";
    ctx.strokeStyle = "#2c2822";
    ctx.lineWidth = 1.4;
    roundRect(ctx, 68, -58, 16, 66, 5);
    ctx.fill();
    ctx.stroke();
    const fillH = Math.max(4, 58 * Math.min(1, hud.load));
    ctx.fillStyle = meterColor(band);
    ctx.fillRect(71, 2 - fillH, 10, fillH);
  }

  ctx.fillStyle = place.tint;
  roundRect(ctx, -42, 52, 96, 22, 11);
  ctx.fill();
  ctx.fillStyle = "#f7f3ea";
  ctx.font = "700 13px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(place.name, 6, 63);
  ctx.restore();
}

function drawLinks(ctx: CanvasRenderingContext2D, sim: Sim) {
  if (sim.phase === "brief") return;
  const origin = sim.draft[0];
  for (const n of sim.linkNodes()) {
    const hot = sim.hover?.kind === "node" && len(sim.hover, n) < 1.5;
    const armed = !!origin && len(origin, n) < 1.5;
    const r = (n.open ? 6.5 : 4.5) + (hot ? 2 : 0);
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
  const length = kind === 2 ? 28 : kind === 1 ? 24 : 26;
  const width = kind === 2 ? 13 : 11.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = "rgba(16, 12, 8, 0.34)";
  ctx.beginPath();
  ctx.ellipse(1.6, 2.4, length * 0.52, width * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  roundRect(ctx, -length / 2, -width / 2, length, width, 2.4);
  ctx.fill();

  ctx.fillStyle = "#d5e2ea";
  if (kind === 2) ctx.fillRect(-length * 0.16, -width * 0.34, length * 0.4, width * 0.68);
  else ctx.fillRect(-length * 0.06, -width * 0.32, length * 0.32, width * 0.64);

  ctx.fillStyle = "#f4e7a8";
  ctx.fillRect(length / 2 - 2.1, -width * 0.38, 1.7, 1.7);
  ctx.fillRect(length / 2 - 2.1, width * 0.16, 1.7, 1.7);
  ctx.fillStyle = "#c4453a";
  ctx.fillRect(-length / 2 + 0.4, -width * 0.36, 1.4, 1.5);
  ctx.fillRect(-length / 2 + 0.4, width * 0.16, 1.4, 1.5);
  ctx.restore();
}

export function paint(ctx: CanvasRenderingContext2D, sim: Sim) {
  ctx.drawImage(terrainCanvas(), 0, 0);
  for (let i = 0; i < LEVEL.places.length; i++) drawSettlement(ctx, i);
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
  for (const car of sim.cars) {
    const road = sim.roads.find((r) => r.id === car.roadId);
    if (!road) continue;
    const L = polyLen(road.pts);
    const along = car.dir === 1 ? car.s : L - car.s;
    const p = pointAlong(road.pts, along);
    const heading = p.ang + (car.dir === -1 ? Math.PI : 0);
    const lane = CLASS_INFO[road.cls].lanes === 2 ? 6.2 : 3.6;
    const ox = Math.cos(heading + Math.PI / 2) * lane;
    const oy = Math.sin(heading + Math.PI / 2) * lane;
    const elevLift = road.elev > 0 ? -2 : 0;
    drawCar(ctx, p.x + ox, p.y + oy + elevLift, heading, car.color, car.id % 3);
  }
  for (let i = 0; i < LEVEL.places.length; i++) drawPlaceHud(ctx, i, sim);
  drawLinks(ctx, sim);
}
