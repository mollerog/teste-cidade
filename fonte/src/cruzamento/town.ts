import { Mesher, rng } from "./mesher";
import { LOCALS, sgn } from "./roads";
import { AVE_HALF, BOARD, Path, SIDE_HALF, smoothStub, type Side, type V } from "./sim";

const WALLS = ["#f3e6cf", "#e9b58f", "#a9c9cf", "#f0cf7c", "#d98f7a", "#cfdcb9", "#f6f1e7", "#c7b3d1"];
const TILES = ["#b9573a", "#a84b33", "#c4683f", "#9c4a38"];
const RED_EARTH = "#a9623f";

type Spot = { x: number; z: number; r: number };

function window_(m: Mesher, x: number, y: number, z: number, w = 1.1, h = 1.1) {
  m.box(x, y - 0.12, z, w + 0.3, h + 0.24, 0.1, "#fbf6ea");
  m.box(x, y, z + 0.04, w, h, 0.1, "#3f5a66");
}

/** Casa de frente para +z, dentro de um lote murado. */
function house(m: Mesher, x: number, z: number, rot: number, r: () => number) {
  m.place(x, z, rot);
  const w = 8 + r() * 1.6;
  const d = 7 + r() * 1.6;
  const wall = WALLS[Math.floor(r() * WALLS.length)];
  const tile = TILES[Math.floor(r() * TILES.length)];
  m.box(0, 0, 0.4, 12, 0.16, 15, r() < 0.5 ? "#8fae5d" : "#b9ab8c");
  const two = r() < 0.28;
  const h = two ? 5.6 : 3.1;
  m.box(0, 0, -0.6, w, h, d, wall);
  m.box(0, 0, -0.6, w + 0.1, 0.5, d + 0.1, "#8b7a68");
  const front = -0.6 + d / 2;
  window_(m, -w * 0.28, 1.2, front);
  m.box(w * 0.1, 0, front, 1.1, 2.2, 0.16, "#6d4330");
  window_(m, w * 0.34, 1.2, front);
  if (two) for (const k of [-0.28, 0.05, 0.34]) window_(m, w * k, 3.9, front);
  if (r() < 0.68) {
    m.roof(0, h, -0.6, w + 1.2, 1.9, d + 1.2, r() < 0.5 ? 2.4 : 0, tile, wall);
  } else {
    // Laje com caixa d'água.
    m.box(0, h, -0.6, w + 0.3, 0.5, d + 0.3, "#d9d0bf", "#bdb4a4");
    m.rod(w * 0.25, h + 0.5, -1.8, 0.9, 1.1, 1.3, "#3f86b8", 9);
    m.box(-w * 0.2, h + 0.5, -1.6, 2.6, 1.9, 2.4, wall, "#c9c0b0");
  }
  m.place(x, z, rot + Math.PI);
  for (let f = 0; f < (two ? 2 : 1); f++) for (const k of [-0.28, 0.25]) window_(m, w * k, 1.2 + f * 2.7, d / 2 + 0.6);
  m.place(x, z, rot);
  const muro = ["#e6dcc8", "#d9b79a", "#c9cfc4"][Math.floor(r() * 3)];
  m.box(-3.6, 0, 7.7, 4.8, 1.3, 0.25, muro);
  m.box(4.6, 0, 7.7, 2.8, 1.3, 0.25, muro);
  m.box(1, 0, 7.7, 4, 1.2, 0.12, "#3c4b4a");
  m.box(-6, 0, 0.3, 0.22, 1.3, 15, muro);
  m.box(6, 0, 0.3, 0.22, 1.3, 15, muro);
}

/** Sobrado com loja embaixo, de frente para +z. */
function shop(m: Mesher, x: number, z: number, rot: number, r: () => number) {
  m.place(x, z, rot);
  const w = 11;
  const floors = 2 + Math.floor(r() * 3);
  const wall = WALLS[Math.floor(r() * WALLS.length)];
  const h = 1 + floors * 3.1;
  m.box(0, 0, 0, w, h, 11, wall, "#b8ae9e");
  m.box(0, h, 5.35, w, 0.9, 0.3, wall);
  m.box(0, h, -5.35, w, 0.9, 0.3, wall);
  m.box(w / 2 - 0.15, h, 0, 0.3, 0.9, 11, wall);
  m.box(-w / 2 + 0.15, h, 0, 0.3, 0.9, 11, wall);
  m.rod(2.6, h, -2, 1, 1.25, 1.6, "#3f86b8", 9);
  m.box(-2.6, h, -1.6, 2.6, 1.3, 2.2, "#9aa0a0");
  m.box(0, 0.3, 5.5, w - 1.4, 2.7, 0.12, "#35505c");
  const tint = ["#c8442f", "#1f7a6c", "#e0a021", "#2d5f9a"][Math.floor(r() * 4)];
  for (let i = 0; i < 8; i++) {
    const a = -w / 2 + 0.6 + (i * (w - 1.2)) / 8;
    const b = a + (w - 1.2) / 8;
    m.quad([a, 2.9, 7.1], [b, 2.9, 7.1], [b, 3.6, 5.5], [a, 3.6, 5.5], i % 2 ? "#f7f0df" : tint);
  }
  for (let f = 1; f < floors; f++) for (const k of [-3.6, -1.2, 1.2, 3.6]) window_(m, k, 1.6 + f * 3.1, 5.5, 1.2, 1.4);
  // Fundos e laterais também têm janelas.
  for (const turn of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    m.place(x, z, rot + turn);
    for (let f = 0; f < floors; f++) for (const k of [-3, 0, 3]) window_(m, k, 1.6 + f * 3.1, 5.5, 1.1, 1.3);
  }
}

function church(m: Mesher, x: number, z: number, rot: number) {
  m.place(x, z, rot);
  m.box(0, 0, 0, 22, 0.2, 26, "#d8cbb0");
  m.box(0, 0, -2, 9, 6.5, 16, "#f8f3e6");
  m.roof(0, 6.5, -2, 0.01, 0, 0.01, 0, "#b9573a", "#f8f3e6");
  m.quad([-5, 6.3, 6.2], [0, 9.8, 6.2], [0, 9.8, -10.2], [-5, 6.3, -10.2], "#b9573a");
  m.quad([5, 6.3, -10.2], [0, 9.8, -10.2], [0, 9.8, 6.2], [5, 6.3, 6.2], "#b9573a");
  m.tri([-4.5, 6.5, 6.02], [4.5, 6.5, 6.02], [0, 9.6, 6.02], "#f8f3e6");
  m.box(0, 0, 7.2, 4.2, 12, 4.2, "#fffaf0");
  for (const y of [4.2, 8.2, 11.6]) m.box(0, y, 7.2, 4.5, 0.4, 4.5, "#3f74a8");
  m.box(0, 0, 9.35, 1.7, 3, 0.1, "#3f74a8");
  m.box(0, 9, 9.35, 1.2, 1.9, 0.1, "#2f4450");
  m.roof(0, 12, 7.2, 4.6, 3.4, 4.6, 2.3, "#b9573a", "#b9573a");
  m.box(0, 15.2, 7.2, 0.25, 2, 0.25, "#3a3a38");
  m.box(0, 16.2, 7.2, 1.1, 0.25, 0.25, "#3a3a38");
}

/** Campinho de terra com as duas traves. */
function pitch(m: Mesher, x: number, z: number, rot: number) {
  m.place(x, z, rot);
  m.box(0, 0, 0, 34, 0.1, 21, "#c98d5a");
  const line = (px: number, pz: number, w: number, d: number) => m.box(px, 0.1, pz, w, 0.03, d, "#f4ead6");
  line(0, 9.6, 31, 0.25);
  line(0, -9.6, 31, 0.25);
  line(15.5, 0, 0.25, 19.2);
  line(-15.5, 0, 0.25, 19.2);
  line(0, 0, 0.25, 19.2);
  for (const s of [-1, 1]) {
    for (const g of [-2.4, 2.4]) m.box(s * 15.5, 0, g, 0.22, 2.3, 0.22, "#ffffff");
    m.box(s * 15.5, 2.3, 0, 0.22, 0.22, 5, "#ffffff");
  }
}

function market(m: Mesher, x: number, z: number, r: () => number) {
  for (let i = 0; i < 8; i++) {
    m.place(x + (i % 4) * 5.4, z + Math.floor(i / 4) * 7, 0);
    const tint = ["#d9482f", "#2f8f6b", "#e9b02c", "#2f6aa8"][Math.floor(r() * 4)];
    for (const [a, b] of [[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]]) m.box(a, 0, b, 0.14, 2.1, 0.14, "#8a7f70");
    m.roof(0, 2.1, 0, 4.5, 0.9, 3.6, 1.6, tint, tint);
    m.box(0, 0, 0, 3.4, 0.9, 1.6, "#a87d4f", ["#d9642f", "#8fb84a", "#e9c33c"][Math.floor(r() * 3)]);
  }
}

export const POND = { x: -50, z: 74, rx: 19, rz: 12 };

export function townGeometry() {
  const m = new Mesher();
  const r = rng(41);
  const taken: Spot[] = [];
  const keep = (x: number, z: number, rad: number) => taken.push({ x, z, r: rad });

  for (const { x, side } of LOCALS) {
    const s = sgn(side);
    for (const lat of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const px = x + lat * (SIDE_HALF + 2.5 + 8);
        const pz = s * (25 + i * 15);
        if (Math.abs(px) < 52 || Math.abs(px) > BOARD.x - 8) continue;
        const rot = lat < 0 ? Math.PI / 2 : -Math.PI / 2;
        if (i === 0) shop(m, px, pz, rot, r);
        else house(m, px, pz, rot, r);
        keep(px, pz, 9.5);
      }
    }
  }
  for (const side of ["norte", "sul"] as Side[]) {
    const line = new Path(smoothStub(side));
    for (const lat of [-1, 1]) {
      for (const d of [7, 22]) {
        const a = line.at(d);
        const b = line.at(d + 1);
        const t = { x: b.x - a.x, z: b.z - a.z };
        const px = a.x - t.z * lat * 14.5;
        const pz = a.z + t.x * lat * 14.5;
        const rot = Math.atan2(a.x - px, a.z - pz);
        house(m, px, pz, rot, r);
        keep(px, pz, 9.5);
      }
    }
  }
  church(m, 48, -74, 0);
  keep(48, -74, 17);
  pitch(m, -103, -66, Math.PI / 2);
  keep(-103, -60, 12);
  keep(-103, -74, 12);
  market(m, 104, -66, r);
  keep(112, -62, 13);

  m.place();
  const ring = (k: number): V[] =>
    Array.from({ length: 30 }, (_, i) => {
      const t = (i / 30) * Math.PI * 2;
      const w = 1 + Math.sin(t * 3 + 1) * 0.09 + Math.cos(t * 2) * 0.07;
      return { x: POND.x + Math.cos(t) * POND.rx * w * k, z: POND.z + Math.sin(t) * POND.rz * w * k };
    });
  m.poly([{ x: POND.x, z: POND.z }, ...ring(1.12), ring(1.12)[0]], 0.06, "#d8b98a");
  m.poly([{ x: POND.x, z: POND.z }, ...ring(1), ring(1)[0]], 0.1, "#3d93a0");
  m.poly([{ x: POND.x, z: POND.z }, ...ring(0.72), ring(0.72)[0]], 0.13, "#2f7f92");
  keep(POND.x, POND.z, 20);

  // Postes da avenida.
  for (let x = -116; x <= 116; x += 29) {
    for (const s of [-1, 1]) {
      if (Math.abs(x) < 44) continue;
      m.place(x, s * (AVE_HALF + 1.7), s > 0 ? Math.PI : 0);
      m.rod(0, 0.1, 0, 0.16, 0.1, 7.5, "#8c8f8c", 6);
      m.box(0, 7.4, 1.2, 0.18, 0.15, 2.6, "#8c8f8c");
      m.box(0, 7.25, 2.4, 0.45, 0.18, 0.9, "#fff0b8");
    }
  }
  // Base da maquete.
  m.place();
  const { x: bx, z: bz } = { x: BOARD.x, z: BOARD.z };
  for (const [y0, y1, k, tone] of [[-2, -0.02, 0, "#7f9a4c"], [-7, -2, 0, RED_EARTH], [-10, -7, 0, "#7f4630"]] as const) {
    m.quad([-bx + k, y0, bz], [bx - k, y0, bz], [bx, y1, bz], [-bx, y1, bz], tone);
    m.quad([bx, y0, -bz], [-bx, y0, -bz], [-bx, y1, -bz], [bx, y1, -bz], tone);
    m.quad([bx, y0, bz], [bx, y0, -bz], [bx, y1, -bz], [bx, y1, bz], tone);
    m.quad([-bx, y0, -bz], [-bx, y0, bz], [-bx, y1, bz], [-bx, y1, -bz], tone);
  }
  return { geometry: m.build(), taken };
}

export type TreeKind = "mangueira" | "ipe" | "palmeira";

export function treeGeometry(kind: TreeKind) {
  const m = new Mesher();
  const r = rng(kind.length * 77);
  if (kind === "palmeira") {
    m.rod(0, 0, 0, 0.32, 0.2, 7, "#9a8468", 6);
    for (let i = 0; i < 9; i++) {
      m.place(0, 0, (i / 9) * Math.PI * 2);
      for (const side of [-0.55, 0.55]) {
        m.tri([0, 7, 0], [1.9, 7.6, side], [1.9, 7.9, 0], "#5d9440");
        m.tri([1.9, 7.9, 0], [1.9, 7.6, side], [3.7, 6.1, 0], "#4b8236");
        m.tri([0, 7, 0], [1.9, 7.9, 0], [1.9, 7.6, side], "#5d9440");
        m.tri([1.9, 7.9, 0], [3.7, 6.1, 0], [1.9, 7.6, side], "#4b8236");
      }
    }
    return m.build();
  }
  const ipe = kind === "ipe";
  const [lo, hi] = ipe ? ["#d99a12", "#ffdc4a"] : ["#3c6b2c", "#8dbb4c"];
  m.rod(0, 0, 0, 0.4, 0.26, ipe ? 3.6 : 2.6, "#6f5138", 6);
  const y = ipe ? 5 : 4.2;
  m.blob(0, y, 0, 2.4, 0.82, lo, hi, r);
  m.blob(1.5, y - 0.5, 0.7, 1.6, 0.8, lo, hi, r);
  m.blob(-1.2, y - 0.3, 1, 1.7, 0.8, lo, hi, r);
  m.blob(-0.3, y - 0.2, -1.5, 1.6, 0.8, lo, hi, r);
  return m.build();
}

export type Tree = { x: number; z: number; size: number; turn: number; kind: TreeKind };

export function plantTrees(taken: Spot[]): Tree[] {
  const r = rng(1234);
  const out: Tree[] = [];
  const stubs = (["norte", "sul"] as Side[]).map((s) => smoothStub(s));
  for (let n = 0; n < 2600 && out.length < 330; n++) {
    const x = (r() * 2 - 1) * (BOARD.x - 4);
    const z = (r() * 2 - 1) * (BOARD.z - 4);
    // Manchas de mata em vez de árvores espalhadas por igual.
    // O terreno da obra fica mais aberto, para a rua nova aparecer.
    if (Math.abs(x) < 50 && Math.abs(z) < 58 && r() < 0.55) continue;
    const grove = Math.sin(x * 0.09 + 2) + Math.cos(z * 0.11 - x * 0.03);
    if (grove < 0.5 && r() > 0.16) continue;
    if (Math.abs(z) < AVE_HALF + 6) continue;
    if (LOCALS.some((l) => sgn(l.side) * z > 0 && Math.abs(x - l.x) < SIDE_HALF + 4.5)) continue;
    if (stubs.some((p) => p.some((q, i) => Math.hypot(q.x - x, q.z - z) < (i > 11 ? 13 : 8)))) continue;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.5)) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 3.6)) continue;
    const k = r();
    out.push({ x, z, size: 0.75 + r() * 0.55, turn: r() * 7, kind: k < 0.74 ? "mangueira" : k < 0.9 ? "ipe" : "palmeira" });
  }
  return out;
}

export type BodyKind = "hatch" | "sedan" | "picape" | "moto" | "onibus";

/** Veículos de frente para +x, com o centro na origem. Branco vira a cor sorteada. */
export function vehicleGeometry(kind: BodyKind) {
  const m = new Mesher();
  const paint = "#ffffff";
  const glass = "#24343d";
  const wheel = "#1b1b1d";
  const wheels = (xs: number[], w: number, r: number) => {
    for (const x of xs) for (const s of [-1, 1]) m.box(x, 0.02, s * w, r * 2, r * 2, 0.28, wheel);
  };
  const cabin = (x0: number, x1: number, y: number, h: number, w: number, rake0: number, rake1: number) => {
    const t = w * 0.8;
    const A = (x: number, yy: number, z: number): [number, number, number] => [x, yy, z];
    const [b0, b1, t0, t1, top] = [x0, x1, x0 + rake0, x1 - rake1, y + h];
    m.quad(A(b1, y, w), A(b1, y, -w), A(t1, top, -t), A(t1, top, t), glass);
    m.quad(A(b0, y, -w), A(b0, y, w), A(t0, top, t), A(t0, top, -t), glass);
    m.quad(A(b0, y, w), A(b1, y, w), A(t1, top, t), A(t0, top, t), glass);
    m.quad(A(b1, y, -w), A(b0, y, -w), A(t0, top, -t), A(t1, top, -t), glass);
    m.box((t0 + t1) / 2, top, 0, t1 - t0 + 0.1, 0.07, t * 2 + 0.1, paint);
  };
  const lamps = (x: number, w: number, y: number) => {
    for (const s of [-1, 1]) {
      m.box(x, y, s * w, 0.08, 0.2, 0.38, "#fff3c0");
      m.box(-x, y, s * w, 0.08, 0.2, 0.38, "#d1281e");
    }
  };
  if (kind === "onibus") {
    m.box(0, 0.4, 0, 9.9, 2.6, 2.5, paint);
    m.box(0, 0.4, 0, 9.94, 0.5, 2.54, "#2c6f8f");
    m.box(0, 1.65, 0, 9.3, 0.85, 2.56, glass);
    m.box(4.95, 1.3, 0, 0.08, 1.3, 2.2, glass);
    m.box(-1.5, 3, 0, 2.4, 0.3, 1.5, "#c8ccc8");
    wheels([-3.1, 3.2], 1.14, 0.48);
    lamps(4.98, 0.85, 0.75);
  } else if (kind === "moto") {
    m.box(0, 0.35, 0, 1.5, 0.4, 0.34, paint);
    m.box(0.78, 0, 0, 0.6, 0.6, 0.16, wheel);
    m.box(-0.78, 0, 0, 0.6, 0.6, 0.16, wheel);
    m.box(-0.1, 0.72, 0, 0.42, 0.7, 0.5, "#37485c");
    m.box(-0.02, 1.42, 0, 0.34, 0.34, 0.34, "#e8c22c");
    m.box(0.55, 0.85, 0, 0.1, 0.1, 0.8, "#333333");
    m.box(-0.75, 0.72, 0, 0.5, 0.5, 0.5, "#c33a2a");
  } else {
    const w = 0.9;
    m.box(0, 0.3, 0, 4.2, 0.55, w * 2, paint);
    if (kind === "hatch") cabin(-2, 1.05, 0.85, 0.66, w - 0.06, 0.35, 0.75);
    if (kind === "sedan") cabin(-1.45, 1.05, 0.85, 0.6, w - 0.06, 0.6, 0.75);
    if (kind === "picape") {
      cabin(-0.5, 1.15, 0.95, 0.68, w - 0.06, 0.2, 0.6);
      m.box(0, 0.7, 0, 4.2, 0.25, w * 2, paint);
      m.box(-1.3, 0.96, 0, 1.4, 0.03, w * 1.6, "#2d2d30");
    }
    wheels([-1.3, 1.3], w - 0.08, 0.32);
    lamps(2.1, 0.62, 0.55);
  }
  return m.build();
}
