import { dist, rng, type V } from "./geo";
import { PUSH, WORLD, type Level } from "./levels";
import type { Mesher, P3 } from "./mesher";
import { CELL, type Relief } from "./relief";

type Keep = (x: number, z: number, rad: number) => void;

/** A serra dentro da obra, com a mesma altura que o jogo usa para as árvores e para o mouse. */
export function ridges(m: Mesher, relief: Relief) {
  if (relief.flat) return;
  m.place();
  const r = rng(17);
  const forest = ["#4f7439", "#587f3f", "#486b34", "#628a45"];
  const { x: bx, z: bz } = WORLD;
  // Onde não há serra, o relevo mergulha no gramado para não brigar com ele.
  const spot = (x: number, z: number): P3 => {
    const h = relief.at({ x, z });
    return [x, h > 0.05 ? h : -0.4, z];
  };
  for (let x = -bx; x < bx; x += CELL) for (let z = -bz; z < bz; z += CELL) {
    const [x1, z1] = [Math.min(bx, x + CELL), Math.min(bz, z + CELL)];
    const [a, b, c, d] = [spot(x, z), spot(x, z1), spot(x1, z1), spot(x1, z)];
    if (Math.max(a[1], b[1], c[1], d[1]) < 0) continue;
    const tone = () => forest[Math.floor(r() * 4)];
    m.tri(a, b, c, tone());
    m.tri(a, c, d, tone());
  }
  // A serra cortada na beira da maquete.
  for (const s of [-1, 1]) for (let z = -bz; z < bz; z += CELL) {
    const [p, q] = [spot(s * bx, z), spot(s * bx, Math.min(bz, z + CELL))];
    if (Math.max(p[1], q[1]) < 0) continue;
    const [lo, hi]: P3[][] = [[[p[0], -0.1, p[2]], [q[0], -0.1, q[2]]], [[p[0], Math.max(0, p[1]), p[2]], [q[0], Math.max(0, q[1]), q[2]]]];
    if (s > 0) m.quad(lo[1], lo[0], hi[0], hi[1], "#8a5a3c");
    else m.quad(lo[0], lo[1], hi[1], hi[0], "#8a5a3c");
  }
}

/** Praia e mar ao sul, com a beira cortada como o resto da maquete. */
export function sea(m: Mesher, shore: number) {
  m.place();
  const { x: bx, z: bz } = WORLD;
  const flat = (z0: number, z1: number, y: number, color: string) => m.quad([-bx, y, z1], [bx, y, z1], [bx, y, z0], [-bx, y, z0], color);
  flat(shore, bz, 0.13, "#58aeb0");
  flat(shore + 14, bz, 0.15, "#3f97a3");
  flat(shore + 36, bz, 0.17, "#2f7f93");
  const r = rng(41);
  // Espuma na areia e cristas mar adentro.
  for (let x = -bx; x < bx; x += 9) {
    const wave = (k: number) => shore + 1 + Math.sin(k * 0.06) * 1.2;
    const end = Math.min(bx, x + 9);
    m.ribbon([{ x, z: wave(x) }, { x: end, z: wave(end) }], -0.7, 0.7, 0.19, "#eef8f4");
  }
  for (let i = 0; i < bx / 3; i++) {
    const [x, z, l] = [(r() * 2 - 1) * (bx - 12), shore + 8 + r() * (bz - shore - 12), 4 + r() * 7];
    m.ribbon([{ x, z }, { x: x + l, z }], -0.2, 0.2, 0.2, "#9fd6d3");
  }
  const face = "#2f7f93";
  m.quad([-bx, -3, bz + 0.06], [bx, -3, bz + 0.06], [bx, 0.13, bz + 0.06], [-bx, 0.13, bz + 0.06], face);
  m.quad([bx + 0.06, -3, bz], [bx + 0.06, -3, shore], [bx + 0.06, 0.13, shore], [bx + 0.06, 0.13, bz], face);
  m.quad([-bx - 0.06, -3, shore], [-bx - 0.06, -3, bz], [-bx - 0.06, 0.13, bz], [-bx - 0.06, 0.13, shore], face);
}

export function beach(m: Mesher, shore: number) {
  m.place();
  const { x: bx } = WORLD;
  m.quad([-bx, 0.04, shore + 1], [bx, 0.04, shore + 1], [bx, 0.04, shore - 9], [-bx, 0.04, shore - 9], "#e6d3a0");
}

function ship(m: Mesher, x: number, z: number, rot: number, hull: string, l = 46) {
  m.place(x, z, rot);
  const w = l * 0.16;
  m.box(-l * 0.04, 0.1, 0, l * 0.84, 4, w, hull, "#a99f8e");
  m.quad([l * 0.38, 0.1, w / 2], [l / 2, 0.6, 0], [l / 2, 4.6, 0], [l * 0.38, 4.1, w / 2], hull);
  m.quad([l / 2, 0.6, 0], [l * 0.38, 0.1, -w / 2], [l * 0.38, 4.1, -w / 2], [l / 2, 4.6, 0], hull);
  m.tri([l * 0.38, 4.1, w / 2], [l / 2, 4.6, 0], [l * 0.38, 4.1, -w / 2], "#a99f8e");
  m.box(-l * 0.37, 4, 0, l * 0.12, 7, w * 0.86, "#f6f1e7");
  m.box(-l * 0.37, 9.2, 0, l * 0.125, 1, w * 0.88, "#3f5a66");
  m.rod(-l * 0.39, 11, 0, 1, 0.9, 2.6, hull, 8);
  const r = rng(Math.round(l + x + 999));
  const tints = ["#c8442f", "#2d5f9a", "#e0a021", "#1f7a6c", "#e9e4da"];
  for (let a = -l * 0.25; a < l * 0.34; a += 6.4) for (const b of [-0.27, 0.27]) for (let y = 0; y < 1 + Math.floor(r() * 3); y++) m.box(a, 4 + y * 2.3, b * w, 6, 2.2, w * 0.46, tints[Math.floor(r() * 5)]);
}

function sail(m: Mesher, x: number, z: number, rot: number) {
  m.place(x, z, rot);
  m.box(0, 0.1, 0, 6, 1, 1.9, "#fbfaf5", "#c79a63");
  m.rod(0.4, 1, 0, 0.12, 0.08, 8, "#8c8f8c", 5);
  for (const k of [1, -1]) {
    const q: P3[] = [[0.2, 1.8, 0], [-2.8, 1.8, 0], [0.2, 8.6, 0]];
    if (k > 0) m.tri(q[0], q[2], q[1], "#fffaf0");
    else m.tri(q[0], q[1], q[2], "#fffaf0");
  }
}

function lighthouse(m: Mesher, x: number, z: number) {
  m.place(x, z);
  m.rod(0, 0, 0, 8, 6.5, 1.6, "#8f877a", 9);
  for (let i = 0; i < 5; i++) m.rod(0, 1.6 + i * 3.4, 0, 2.7 - i * 0.24, 2.46 - i * 0.24, 3.4, i % 2 ? "#c8442f" : "#fbfaf5", 10);
  m.rod(0, 18.6, 0, 2.3, 2.3, 0.5, "#3a3d40", 10);
  m.rod(0, 19.1, 0, 1.1, 1.1, 2, "#ffe08a", 8);
  m.rod(0, 21.1, 0, 1.6, 0.1, 1.5, "#c8442f", 8);
}

/** Pátio do porto: pilhas de contêineres e um guindaste de pórtico. */
export function port(m: Mesher, x: number, z: number, r: () => number) {
  m.place(x, z);
  m.box(0, 0, 0, 33, 0.12, 31, "#a9a79f");
  const tints = ["#c8442f", "#2d5f9a", "#e0a021", "#1f7a6c", "#8a4fa3", "#e9e4da"];
  for (const a of [-11.5, -4.4, 2.7]) for (let b = -12.5; b <= 12.5; b += 2.8) {
    const n = Math.floor(r() * 4);
    for (let y = 0; y < n; y++) m.box(a, 0.12 + y * 2.4, b, 6.1, 2.3, 2.4, tints[Math.floor(r() * 6)]);
  }
  for (const b of [-7, 7]) {
    for (const [a, c] of [[9, -3], [14.5, -3], [9, 3], [14.5, 3]]) m.box(a, 0, b + c, 0.6, 15, 0.6, "#e07b2b");
    m.box(11.7, 14.4, b, 6.4, 0.9, 6.6, "#e07b2b");
    m.box(13.5, 15.2, b, 17, 0.9, 1.1, "#e07b2b");
    m.box(9, 15.9, b, 2.4, 2, 2.4, "#fbfaf5");
  }
  m.place();
}

function refinery(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 0, 62, 0.14, 40, "#b0aba0");
  for (const [a, b, h, rad] of [[-22, -9, 7, 6], [-7, -9, 7, 6], [-22, 8, 6, 5.4], [-8, 8, 6, 5.4]]) m.rod(a, 0.1, b, rad, rad, h, "#f1ece0", 14);
  for (const [a, h, tint] of [[10, 22, "#c8442f"], [17, 28, "#d9d0bf"], [24, 19, "#c8442f"]] as const) {
    m.rod(a, 0.1, -9, 1.7, 1.1, h, tint, 9);
    m.rod(a, h * 0.72, -9, 1.5, 1.4, 2, "#fbfaf5", 9);
  }
  m.box(17, 0.1, 8, 22, 6, 9, "#9fb0b4", "#7f8f94");
  for (const y of [2, 3.4]) m.box(0, y, 0, 52, 0.5, 0.5, "#8c8f8c");
  m.place();
  for (const a of [-22, 0, 22]) keep(x + a, z, 20);
}

/** Estação de trem de madeira, com a torre do relógio. */
function station(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 0, 40, 0.3, 17, "#cfc6b6");
  m.box(-3, 0.3, -2, 26, 5.4, 9, "#b5502f");
  m.roof(-3, 5.7, -2, 28.5, 3.4, 11.5, 3, "#5b4a42", "#b5502f");
  for (let a = -13; a <= 7; a += 4) m.box(a, 1.2, 2.55, 1.7, 3, 0.12, "#f8f3e6");
  m.box(14, 0.3, -2, 4.6, 15, 4.6, "#b5502f");
  for (const t of [0, 1, 2, 3]) {
    m.place(x + 14, z - 2, (t * Math.PI) / 2);
    m.box(0, 11, 2.35, 2.6, 2.6, 0.12, "#fffaf0");
    m.box(0, 12.2, 2.43, 0.25, 1.1, 0.1, "#2b2b2b");
  }
  m.place(x, z);
  m.roof(14, 15.3, -2, 5.6, 4, 5.6, 2.8, "#5b4a42", "#5b4a42");
  m.place();
  keep(x - 10, z, 12);
  keep(x + 11, z, 12);
}

/** Marcos de cada missão que não é a Grande São Paulo. */
export function themed(m: Mesher, level: Level, keep: Keep) {
  // O que está ao norte da obra recua com ela nos mapas maiores.
  const out = (x: number, z: number): V => ({ x: x + Math.sign(x) * PUSH.x, z: z + Math.sign(z) * PUSH.z });
  if (level.theme === "serra") {
    const plant = out(-235, 160);
    refinery(m, plant.x, plant.z, keep);
    const stop = out(214, -176);
    station(m, stop.x, stop.z, keep);
    return;
  }
  const shore = level.sea!;
  const r = rng(77);
  ship(m, -150 - PUSH.x / 2, shore + 48, 0.12, "#8c2f2a");
  ship(m, 190 + PUSH.x / 2, shore + 56, Math.PI - 0.1, "#23486b", 54);
  for (let i = 0; i < 9; i++) sail(m, (r() * 2 - 1) * (WORLD.x - 20), shore + 12 + r() * 20, r() * 6);
  lighthouse(m, 50, shore - 12);
  keep(50, shore - 12, 10);
  // Guarda-sóis na areia, fora da boca do canal.
  const tints = ["#d9482f", "#e9b02c", "#2f6aa8", "#2f8f6b"];
  const mouth = level.river.line[level.river.line.length - 1];
  for (let x = -WORLD.x + 8; x < WORLD.x - 8; x += 5 + r() * 9) {
    const p = { x, z: shore - 2 - r() * 5 };
    if (dist(p, { x: mouth.x, z: p.z }) < level.river.width / 2 + 8 || Math.abs(x - 50) < 10) continue;
    m.place(p.x, p.z);
    m.rod(0, 0, 0, 0.1, 0.1, 2.1, "#f4ead6", 4);
    m.rod(0, 1.9, 0, 1.7, 0.1, 0.8, tints[Math.floor(r() * 4)], 8);
  }
  m.place();
}

/** Quanto um ponto está perto do centro de uma cidade: 1 no meio, 0 ou menos longe. */
export function downtown(level: Level, p: V) {
  const spots: [number, number, number][] = level.theme === "serra"
    ? [[-20, -190 - PUSH.z, 0.5], [0, 172 + PUSH.z, 0.35]]
    : [[-120 - PUSH.x / 2, 150 + PUSH.z, 1], [140 + PUSH.x / 2, 150 + PUSH.z, 0.9]];
  return Math.max(...spots.map(([x, z, top]) => top - Math.hypot((p.x - x) / (190 + PUSH.x), (p.z - z) / 110)));
}
