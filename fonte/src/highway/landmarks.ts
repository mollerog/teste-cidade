import { dist, Path, rng, type V } from "./geo";
import { PUSH, WORLD, type Level } from "./levels";
import { bezierLine } from "./net";
import type { Mesher, P3 } from "./mesher";
import { CELL, Relief } from "./relief";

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

/** Duas torres gêmeas, a cúpula e a cuia do Congresso. */
function congress(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 0, 70, 0.4, 34, "#d8d4c8");
  m.box(0, 0.4, 0, 62, 2.4, 24, "#f4f2ea");
  for (const a of [-3.2, 3.2]) {
    m.box(a, 2.8, 0, 4.6, 30, 9, "#f4f2ea");
    for (let y = 5; y < 31; y += 3) m.box(a, y, 4.55, 4.2, 1.2, 0.1, "#3f5a66");
  }
  for (let i = 0; i < 6; i++) m.rod(-20, 2.8 + i * 0.9, 0, 9 - i * 1.4, 9 - (i + 1) * 1.4 + 0.2, 0.9, "#fbfaf5", 16);
  for (let i = 0; i < 6; i++) m.rod(20, 2.8 + i * 0.9, 0, 3 + i * 1.4, 3 + (i + 1) * 1.4, 0.9, "#fbfaf5", 16);
  m.place();
  for (const a of [-24, 0, 24]) keep(x + a, z, 20);
}

/** Catedral: colunas curvas que se abrem em coroa. */
function cathedral(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.rod(0, 0, 0, 17, 17, 0.4, "#d8d4c8", 20);
  m.rod(0, 0.4, 0, 10, 4, 12, "#6f9fbc", 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const at = (r: number) => ({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r });
    for (const [r, y, h] of [[10.5, 0.4, 5], [8, 5, 4], [5.5, 8.6, 3.6], [5, 12, 3], [6.5, 14.6, 3]]) {
      const p = at(r);
      m.place(p.x, p.z);
      m.rod(0, y, 0, 0.55, 0.5, h, "#fbfaf5", 5);
    }
  }
  m.place();
  keep(x, z, 20);
}

/** Fazenda pantaneira com curral e gado. */
function ranch(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 0, 56, 0.12, 36, "#b9a06c");
  m.box(-16, 0.1, -6, 14, 5, 9, "#f1e3c4");
  m.roof(-16, 5.1, -6, 17, 3.4, 12, 3, "#b5502f", "#f1e3c4");
  for (const a of [2, 26]) for (let b = -14; b <= 14; b += 4) m.box(a, 0, b, 0.35, 1.8, 0.35, "#6d4a2d");
  for (const b of [-14, 14]) for (let a = 2; a <= 26; a += 4) m.box(a, 0, b, 0.35, 1.8, 0.35, "#6d4a2d");
  for (const y of [0.8, 1.5]) for (const b of [-14, 14]) m.box(14, y, b, 24, 0.2, 0.2, "#6d4a2d");
  const r = rng(12);
  for (let i = 0; i < 9; i++) cow(m, x + 5 + r() * 19, z - 11 + r() * 22, r() * 6, r() < 0.5 ? "#fbfaf5" : "#8a5a3c");
  m.place();
  for (const a of [-16, 14]) keep(x + a, z, 18);
}

function cow(m: Mesher, x: number, z: number, rot: number, tint: string) {
  m.place(x, z, rot);
  m.box(0, 0.8, 0, 2.6, 1.4, 1.2, tint);
  m.box(1.6, 1.5, 0, 0.9, 0.9, 0.8, tint);
  for (const a of [-0.9, 0.9]) for (const b of [-0.4, 0.4]) m.box(a, 0, b, 0.3, 0.8, 0.3, "#3a3330");
}

/** Lagoas do Pantanal, com brejo em volta, juncos, vitórias-régias e jacarés. */
export function wetlands(m: Mesher, level: Level, keep: Keep) {
  const r = rng(level.seed + 3);
  for (const a of level.reserves ?? []) {
    m.place();
    const disc = (rad: number, y: number, color: string) => {
      const ring = Array.from({ length: 28 }, (_, i) => {
        const t = (i / 28) * Math.PI * 2;
        const k = rad * (0.93 + 0.07 * Math.sin(t * 5 + a.x) * Math.sin(t * 3 + a.z));
        return { x: a.x + Math.cos(t) * k, z: a.z + Math.sin(t) * k };
      });
      m.poly(ring, y, color);
    };
    disc(a.r + 4, 0.05, "#7c9447");
    disc(a.r, 0.07, "#5f9b8c");
    disc(a.r * 0.66, 0.09, "#4c8c85");
    const spot = (from: number, to: number) => {
      const [t, d] = [r() * Math.PI * 2, a.r * (from + r() * (to - from))];
      return { x: a.x + Math.cos(t) * d, z: a.z + Math.sin(t) * d };
    };
    for (let i = 0; i < a.r; i++) {
      const p = spot(0.82, 1.02);
      m.place(p.x, p.z);
      for (const k of [-0.5, 0, 0.5]) m.rod(k, 0, k * 0.6, 0.12, 0.03, 1.4 + r(), "#8faa4a", 4);
    }
    for (let i = 0; i < a.r / 2; i++) {
      const p = spot(0.1, 0.75);
      m.place(p.x, p.z);
      m.rod(0, 0.09, 0, 1.1, 1.1, 0.08, "#4f8a3a", 9);
    }
    for (let i = 0; i < 3; i++) {
      const p = spot(0.2, 0.7);
      m.place(p.x, p.z, r() * 6);
      m.box(0, 0.08, 0, 4, 0.5, 0.9, "#3d4a2c");
      m.box(2.6, 0.08, 0, 1.4, 0.35, 0.55, "#47552f");
      m.box(-2.8, 0.08, 0, 1.8, 0.25, 0.35, "#3d4a2c");
    }
    keep(a.x, a.z, a.r + 3);
  }
  m.place();
}

/** Teatro Amazonas: o casarão rosado e a cúpula nas cores da bandeira. */
function opera(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 0, 44, 0.4, 34, "#c9b79c");
  m.box(0, 0.4, 0, 30, 10, 22, "#d98b7c");
  m.roof(0, 10.4, 0, 31, 4, 23, 14, "#8a4a3a", "#d98b7c");
  for (let a = -10; a <= 10; a += 5) m.rod(a, 0.4, 13, 0.6, 0.6, 7, "#fbfaf5", 8);
  m.box(0, 7.4, 12.6, 24, 1.4, 2.2, "#fbfaf5");
  m.rod(0, 13, -2, 7, 7, 3, "#f4f2ea", 16);
  const tints = ["#2f8f4e", "#e9b02c", "#2f6aa8"];
  for (let i = 0; i < 6; i++) m.rod(0, 16 + i * 1.2, -2, 7 * Math.cos(i * 0.26), 7 * Math.cos((i + 1) * 0.26), 1.2, tints[i % 3], 16);
  m.rod(0, 23, -2, 0.5, 0.1, 3.5, "#e9b02c", 6);
  m.place();
  keep(x, z, 24);
}

/** Igreja barroca: nave branca, duas torres e o adro de pedra. */
function chapel(m: Mesher, x: number, z: number, keep: Keep) {
  m.place(x, z);
  m.box(0, 0, 2, 26, 0.5, 30, "#b7aa94");
  m.box(0, 0.5, -3, 11, 8, 18, "#f8f3e6");
  m.roof(0, 8.5, -3, 12, 4, 19, 0, "#a4462e", "#f8f3e6");
  for (const s of [-1, 1]) {
    m.box(s * 6.4, 0.5, 5, 4.6, 13, 4.6, "#f8f3e6");
    m.box(s * 6.4, 9.6, 7.35, 1.4, 2.4, 0.1, "#3a4142");
    m.rod(s * 6.4, 13.5, 5, 3.4, 0.2, 4.4, "#a4462e", 4);
    m.box(s * 6.4, 13.4, 5, 5.2, 0.5, 5.2, "#e9b02c");
  }
  m.box(0, 0.5, 6.1, 3, 4.4, 0.2, "#2f5d8a");
  m.place();
  keep(x, z + 2, 19);
}

/** Pão de Açúcar, com o Morro da Urca ao lado e o bondinho entre os dois. */
function sugarloaf(m: Mesher, x: number, z: number) {
  const hill = (cx: number, cz: number, rad: number, height: number) => {
    m.place(cx, cz);
    const N = 8;
    for (let i = 0; i < N; i++) {
      const at = (k: number) => rad * Math.sqrt(1 - (k / N) ** 2.4) + 0.4;
      m.rod(0, (i * height) / N, 0, at(i), at(i + 1), height / N, i < 2 ? "#4a6231" : i % 2 ? "#8d8578" : "#968d7e", 12);
    }
  };
  hill(x + 4, z + 6, 11, 34);
  hill(x - 12, z - 2, 9, 17);
  m.place();
  for (let i = 0; i <= 12; i++) m.box(x - 12 + (16 * i) / 12, 17.4 + (16.4 * i) / 12, z - 2 + (8 * i) / 12, 0.35, 0.35, 0.35, "#3d3a37");
  m.box(x - 4, 26.5, z + 2, 2.6, 1.8, 1.8, "#d9482f");
}

/** Cristo Redentor. */
function christ(m: Mesher, x: number, y: number, z: number) {
  m.place(x, z);
  m.box(0, y, 0, 7.5, 5.5, 7.5, "#b9b1a2");
  m.rod(0, y + 5.5, 0, 2.6, 1.6, 12, "#f4f2ea", 8);
  m.box(0, y + 14.4, 0, 19, 1.8, 1.8, "#f4f2ea");
  m.rod(0, y + 17.5, 0, 1.4, 1.4, 2.8, "#f4f2ea", 8);
  m.place();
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
  if (level.theme === "interior") {
    const stop = out(-215, 158);
    station(m, stop.x, stop.z, keep);
    const mill = out(228, -184);
    refinery(m, mill.x, mill.z, keep);
    return;
  }
  if (level.theme === "ouro") {
    for (const [x, z] of [[-196, 150], [204, -158], [178, 162]]) {
      const p = out(x, z);
      chapel(m, p.x, p.z, keep);
    }
    return;
  }
  if (level.theme === "cerrado") {
    const seat = out(206, -190);
    congress(m, seat.x, seat.z, keep);
    const church_ = out(-70, 180);
    cathedral(m, church_.x, church_.z, keep);
    return;
  }
  if (level.theme === "pantanal") {
    const farm = out(-220, 170);
    ranch(m, farm.x, farm.z, keep);
    return;
  }
  if (level.theme === "amazonia") {
    const house_ = out(-205, 160);
    opera(m, house_.x, house_.z, keep);
    // Barcos no meio do Rio Negro, longe das pontas.
    const water = new Path(bezierLine(level.river.line));
    for (const [i, k] of [0.22, 0.4, 0.63, 0.8].entries()) {
      const s = water.length * k;
      const p = water.at(s), d = water.dir(s);
      sail(m, p.x, p.z + (i % 2 ? 11 : -11), Math.atan2(-d.z, d.x));
    }
    return;
  }
  const shore = level.sea!;
  const r = rng(77);
  ship(m, -150 - PUSH.x / 2, shore + 48, 0.12, "#8c2f2a");
  ship(m, 190 + PUSH.x / 2, shore + 56, Math.PI - 0.1, "#23486b", 54);
  for (let i = 0; i < 9; i++) sail(m, (r() * 2 - 1) * (WORLD.x - 20), shore + 12 + r() * 20, r() * 6);
  if (level.theme === "rio") {
    // O Pão de Açúcar guarda a entrada da baía, e o Cristo olha do alto do maciço.
    const bay = new Path(bezierLine(level.river.line));
    let s = 0;
    while (s < bay.length && bay.at(s).z < shore) s += 2;
    const loaf = { x: bay.at(s).x - level.river.width / 2 - 20, z: shore + 6 };
    sugarloaf(m, loaf.x, loaf.z);
    keep(loaf.x, loaf.z, 22);
    const line = level.ridges![0].line;
    const spine = new Path(line);
    const relief = new Relief(level);
    // O ponto mais alto da crista perto da ponta do maciço, à vista da cidade.
    let top = spine.at(spine.length - 60);
    for (let d = spine.length - 110; d < spine.length - 30; d += 3) if (relief.at(spine.at(d)) > relief.at(top)) top = spine.at(d);
    christ(m, top.x, relief.at(top) - 1, top.z);
    keep(top.x, top.z, 8);
  } else {
    lighthouse(m, 50, shore - 12);
    keep(50, shore - 12, 10);
  }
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
    : level.theme === "interior"
    ? [[-40, -180 - PUSH.z, 0.7], [210 + PUSH.x, 130 + PUSH.z, 0.2]]
    : level.theme === "ouro"
    ? [[0, 0, 0.05]]
    : level.theme === "cerrado"
    ? [[-190 - PUSH.x / 2, 132 + PUSH.z, 0.5], [210 + PUSH.x, 120 + PUSH.z, 0.4]]
    : level.theme === "pantanal"
    ? [[100, 170 + PUSH.z, 0.1]]
    : level.theme === "amazonia"
    ? [[-50, -175 - PUSH.z, 0.7], [140 + PUSH.x / 2, -150 - PUSH.z, 0.2]]
    : [[-120 - PUSH.x / 2, 150 + PUSH.z, 1], [140 + PUSH.x / 2, 150 + PUSH.z, 0.9]];
  return Math.max(...spots.map(([x, z, top]) => top - Math.hypot((p.x - x) / (190 + PUSH.x), (p.z - z) / 110)));
}
