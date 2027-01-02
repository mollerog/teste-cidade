import { RAIL } from "./rails";
import { Color, Vector3, type BufferGeometry } from "three";
import { add, dist, Path, right, rng, type V } from "./geo";
import { beach, downtown, port, ridges, sea, themed, wetlands } from "./landmarks";
import { BUILD, grow, PUSH, WORLD, type Level } from "./levels";
import { Mesher, type P3 } from "./mesher";
import { bezierLine, halfOf, type Net } from "./net";

const WALLS = ["#d9cdb6", "#cc9f80", "#93adb2", "#d3b572", "#bd8070", "#b3bd9f", "#ddd8cc", "#ab9bb3"];
const TILES = ["#9d5039", "#8c4432", "#a85d3d", "#7f4436"];
const RED_EARTH = "#a9623f";

type Spot = { x: number; z: number; r: number };

function window_(m: Mesher, x: number, y: number, z: number, w = 1.1, h = 1.1) {
  m.box(x, y - 0.12, z, w + 0.3, h + 0.24, 0.1, "#fbf6ea");
  m.box(x, y, z + 0.04, w, h, 0.1, "#3f5a66");
  // Caixilho em cruz, peitoril e verga.
  m.box(x, y, z + 0.08, 0.08, h, 0.06, "#e8e2d4");
  m.box(x, y + h * 0.58, z + 0.08, w, 0.07, 0.06, "#e8e2d4");
  m.box(x, y - 0.24, z + 0.1, w + 0.46, 0.12, 0.28, "#bdb4a4", "#d9d2c4");
  m.box(x, y + h + 0.1, z + 0.08, w + 0.4, 0.14, 0.2, "#c9c0b0");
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
  // Batente, degrau, marquise e maçaneta da porta.
  m.box(w * 0.1, 2.2, front + 0.04, 1.4, 0.14, 0.14, "#fbf6ea");
  m.box(w * 0.1, 0, front + 0.35, 1.7, 0.18, 0.7, "#a59d8e", "#b9b1a2");
  m.box(w * 0.1, 2.5, front + 0.45, 2, 0.12, 0.95, "#8c4432");
  m.box(w * 0.1 + 0.32, 1.05, front + 0.12, 0.1, 0.1, 0.06, "#d9b45a");
  if (two) m.box(0, 3.05, -0.6, w + 0.24, 0.2, d + 0.24, "#e8e0d0");
  // Arbustos no jardim e, de um lado, o ar-condicionado.
  for (const k of [-4.9, -4, -2.9]) m.blob(k, 0.45, front + 1.6, 0.42 + r() * 0.2, 0.8, "#2f4a20", "#5f8236", r);
  m.box(w / 2 + 0.2, 1.7, -1.4, 0.4, 0.6, 0.9, "#d8d8d2");
  if (r() < 0.68) {
    const hip = r() < 0.5 ? 2.4 : 0;
    m.roof(0, h, -0.6, w + 1.2, 1.9, d + 1.2, hip, tile, wall);
    // Beiral, cumeeira e, às vezes, chaminé.
    m.box(0, h - 0.16, -0.6, w + 1.24, 0.16, d + 1.24, "#e6dccb", "#6a4a3a");
    m.box(0, h + 1.84, -0.6, w + 1.2 - hip * 2, 0.16, 0.34, "#6f3629");
    if (r() < 0.35) {
      m.box(-w * 0.26, h + 0.6, -2, 0.7, 1.7, 0.7, "#b08068");
      m.box(-w * 0.26, h + 2.3, -2, 0.9, 0.16, 0.9, "#6d655a");
    }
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
  // Vitrine dividida, porta, letreiro, cornijas e calha.
  for (let k = -w / 2 + 1.9; k < w / 2 - 1; k += 1.45) m.box(k, 0.3, 5.58, 0.1, 2.7, 0.08, "#d9d4c8");
  m.box(0, 0.3, 5.6, 1.3, 2.4, 0.08, "#4a3a30");
  m.box(0, 3.65, 5.55, w - 1.6, 0.6, 0.14, "#2c3336");
  for (let i = 0; i < 9; i++) m.box(-2.6 + i * 0.65, 3.8, 5.64, 0.34, 0.3, 0.04, "#e9e2cf");
  for (let f = 1; f <= floors; f++) m.box(0, 1 + f * 3.1 - 0.22, 0, w + 0.24, 0.2, 11.24, "#d6cdbb");
  for (const k of [-w / 2 - 0.08, w / 2 + 0.08]) m.box(k, 0, 5.4, 0.16, h, 0.16, "#6f7478");
  for (let f = 1; f < floors; f++) if (r() < 0.6) m.box(r() < 0.5 ? -2.4 : 2.4, 0.9 + f * 3.1, 5.7, 0.9, 0.55, 0.4, "#d8d8d2");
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
  // Vitrais e contrafortes dos lados, portal e degraus na frente.
  for (const s of [-1, 1]) for (let k = -8; k <= 2; k += 3.3) {
    m.box(s * 4.54, 2, k, 0.1, 2.6, 1.1, "#fbf6ea");
    m.box(s * 4.6, 2.2, k, 0.1, 2.2, 0.7, "#2f4450");
    m.box(s * 4.75, 0, k + 1.65, 0.55, 5.6, 0.5, "#e6dfcf", "#b9573a");
  }
  m.box(0, 3, 9.38, 2.4, 0.35, 0.2, "#e6dfcf");
  for (const k of [-1.1, 1.1]) m.box(k, 0, 9.38, 0.3, 3, 0.2, "#e6dfcf");
  m.box(0, 0, 10, 3.4, 0.35, 1.4, "#b9b1a2", "#cfc8b8");
  m.box(0, 5.4, 9.33, 1.5, 1.5, 0.1, "#fbf6ea");
  m.box(0, 5.65, 9.4, 1, 1, 0.08, "#2f4450");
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

/** Prédio de apartamentos ou escritórios, com faixas de janela. */
function tower(m: Mesher, x: number, z: number, rot: number, floors: number, r: () => number) {
  m.place(x, z, rot);
  const [w, d] = [9 + r() * 3.5, 9 + r() * 3];
  const wall = ["#efe7d8", "#dcd3c4", "#c9b8a0", "#e4c9b0", "#b9c4c6", "#d8dcd6"][Math.floor(r() * 6)];
  const glass = r() < 0.5 ? "#4d6a78" : "#3e5560";
  m.box(0, 0, 0, 14.5, 0.16, 14.5, "#bdb4a2");
  m.box(0, 0, 0, w + 1, 3.4, d + 1, "#8f877a", "#b3aa9a");
  const h = 3.4 + floors * 3;
  m.box(0, 3.4, 0, w, h - 3.4, d, wall, "#b8ae9e");
  const stripes = r() < 0.35;
  const balcony = !stripes && r() < 0.45;
  // Portaria com marquise.
  m.box(0, 0, d / 2 + 0.55, 2.6, 2.6, 0.1, "#35505c");
  m.box(0, 0, d / 2 + 0.62, 0.12, 2.6, 0.06, "#cfc8ba");
  m.box(0, 2.75, d / 2 + 1.1, 4, 0.2, 1.4, "#5c554b", "#8f877a");
  for (const s of [-1, 1]) for (const k of [-w / 2, w / 2]) m.box(k, 3.4, s * (d / 2), 0.45, h - 3.4, 0.45, "#cfc6b6");
  for (let f = 0; f < floors; f++) {
    const [y0, y1] = [4.3 + f * 3, 5.9 + f * 3];
    // Laje aparente a cada andar, caixilhos e, em alguns, sacadas.
    m.box(0, y0 - 0.9, 0, w + 0.22, 0.18, d + 0.22, "#d9d2c3");
    for (const s of [-1, 1]) {
      for (const k of stripes ? [-0.3, -0.15, 0, 0.15, 0.3] : [-0.36, 0, 0.36]) m.box(k * w, y0, s * (d / 2 + 0.09), 0.09, y1 - y0, 0.06, "#e6e0d2");
      if (!stripes) for (const k of [-0.36, 0, 0.36]) m.box(k * w, y0 - 0.14, s * (d / 2 + 0.12), 2.4, 0.12, 0.24, "#c9c0b0");
      if (balcony) {
        m.box(0, y0 - 0.5, s * (d / 2 + 0.55), 2.8, 0.14, 1.1, "#d9d2c3");
        m.box(0, y0 - 0.36, s * (d / 2 + 1.07), 2.8, 0.8, 0.08, "#5d6b70");
        for (const k of [-1.38, 1.38]) m.box(k, y0 - 0.36, s * (d / 2 + 0.55), 0.08, 0.8, 1.05, "#5d6b70");
      }
    }
    for (const s of [-1, 1]) {
      const face = (ax: number, bx: number) => {
        const q: P3[] = [[ax, y0, s * (d / 2 + 0.05)], [bx, y0, s * (d / 2 + 0.05)], [bx, y1, s * (d / 2 + 0.05)], [ax, y1, s * (d / 2 + 0.05)]];
        if (s > 0) m.quad(q[0], q[1], q[2], q[3], glass);
        else m.quad(q[1], q[0], q[3], q[2], glass);
      };
      if (stripes) face(-w / 2 + 0.5, w / 2 - 0.5);
      else for (const k of [-0.36, 0, 0.36]) face(k * w - 1.1, k * w + 1.1);
      const e = s * (w / 2 + 0.05);
      const q: P3[] = [[e, y0, d * 0.3], [e, y0, -d * 0.3], [e, y1, -d * 0.3], [e, y1, d * 0.3]];
      if (s > 0) m.quad(q[0], q[1], q[2], q[3], glass);
      else m.quad(q[1], q[0], q[3], q[2], glass);
    }
  }
  m.box(0, h, 0, w * 0.45, 2.4, d * 0.45, "#a79d8d");
  // Platibanda e máquinas de ar na cobertura.
  for (const s of [-1, 1]) {
    m.box(0, h, s * (d / 2 - 0.1), w, 0.6, 0.2, wall, "#e6dfd0");
    m.box(s * (w / 2 - 0.1), h, 0, 0.2, 0.6, d, wall, "#e6dfd0");
  }
  for (let i = 0; i < 3; i++) {
    const [ax, az] = [-w * 0.32 + i * 1.5, d * 0.34];
    m.box(ax, h, az, 1.1, 0.7, 1, "#b9bdbc", "#d3d6d4");
    m.rod(ax, h + 0.7, az, 0.35, 0.35, 0.12, "#4d5254", 8);
  }
  m.rod(-w * 0.15, h + 2.4, -d * 0.1, 0.07, 0.05, 2.6, "#6f7478", 4);
  if (r() < 0.5) m.rod(w * 0.28, h, -d * 0.2, 1, 1.2, 1.6, "#3f86b8", 9);
  if (floors > 11) m.rod(0, h + 2.4, 0, 0.16, 0.06, 8, "#b83227", 5);
}

/** Museu suspenso por dois pórticos vermelhos. */
function museum(m: Mesher, x: number, z: number) {
  m.place(x, z);
  m.box(0, 0, 0, 30, 0.18, 24, "#cfc6b6");
  m.box(0, 5, 0, 25, 6.4, 13, "#33464f", "#bdb7aa");
  for (const y of [5, 8, 11]) m.box(0, y, 0, 25.4, 0.35, 13.3, "#e9e4da");
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) m.box(k * 13.6, 0, s * 4.4, 1.5, 13.6, 1.7, "#c5281c");
    m.box(0, 12.1, s * 4.4, 28.7, 1.5, 1.7, "#c5281c");
  }
}

/** Torre branca em degraus, com mastro. */
function landmark(m: Mesher, x: number, z: number) {
  m.place(x, z);
  m.box(0, 0, 0, 20, 0.18, 20, "#cfc6b6");
  let y = 0;
  for (const [w, h] of [[16, 9], [12.5, 20], [9, 9], [6, 5], [3.4, 4]]) {
    m.box(0, y, 0, w, h, w, "#f4efe3", "#ddd5c6");
    for (let f = 1.2; f + 1.5 < h; f += 2.8) for (const t of [0, 1, 2, 3]) {
      m.place(x, z, (t * Math.PI) / 2);
      for (const k of [-0.3, 0, 0.3]) m.box(k * w, y + f, w / 2, w * 0.16, 1.5, 0.08, "#5b6f78");
    }
    m.place(x, z);
    y += h;
  }
  m.rod(0, y, 0, 0.3, 0.08, 10, "#8c8f8c", 6);
}

function plane(m: Mesher, x: number, z: number, rot: number, tint: string) {
  m.place(x, z, rot);
  m.box(0, 1.6, 0, 19, 2.3, 2.3, "#fbfaf5");
  m.box(0, 2.6, 0, 17, 0.35, 2.36, "#3e5560");
  m.box(10, 1.9, 0, 1.6, 1.6, 1.6, "#fbfaf5");
  const wing = (s: number) => {
    const q: P3[] = [[3.2, 2.1, s], [-1, 2.1, s], [-5.4, 2.5, s * 11], [-3.2, 2.5, s * 11]];
    m.quad(q[0], q[1], q[2], q[3], "#d5d9d8");
    m.quad(q[3], q[2], q[1], q[0], "#d5d9d8");
    m.rod(0.4, 0.6, s * 4, 0.7, 0.7, 1.3, "#8a9094", 8);
    const t: P3[] = [[-7.4, 3.4, s * 0.8], [-9, 3.4, s * 0.8], [-10, 3.6, s * 4.4], [-9, 3.6, s * 4.4]];
    m.quad(t[0], t[1], t[2], t[3], "#d5d9d8");
    m.quad(t[3], t[2], t[1], t[0], "#d5d9d8");
  };
  wing(1);
  wing(-1);
  m.quad([-6.8, 3.8, 0.15], [-9.6, 3.8, 0.15], [-10.4, 8, 0.15], [-9, 8, 0.15], tint);
  m.quad([-9, 8, -0.15], [-10.4, 8, -0.15], [-9.6, 3.8, -0.15], [-6.8, 3.8, -0.15], tint);
  for (const [a, b] of [[7, 0], [-1, 2], [-1, -2]]) m.rod(a, 0.1, b, 0.35, 0.35, 1.6, "#33383a", 6);
}

function airport(m: Mesher, x: number, z: number) {
  m.place(x, z);
  m.box(0, 0, -11, 214, 0.1, 15, "#53565b");
  m.box(0, 0, 10, 130, 0.08, 20, "#8d9090");
  for (let k = -98; k <= 98; k += 9) m.box(k, 0.1, -11, 5, 0.03, 0.5, "#f2eee2");
  for (const s of [-1, 1]) for (let k = -5.5; k <= 5.5; k += 1.6) m.box(s * 103, 0.1, -11 + k, 6, 0.03, 0.8, "#f2eee2");
  m.box(-8, 0, 24, 74, 6.5, 9, "#e7e2d6", "#c9ccc8");
  m.box(-8, 1.2, 19.6, 70, 3.6, 0.3, "#47626e");
  m.rod(42, 0, 24, 1.8, 1.4, 15, "#e7e2d6", 9);
  m.rod(42, 15, 24, 3, 3.6, 3, "#47626e", 9);
  plane(m, x - 36, z + 9, Math.PI / 2 - Math.PI, "#1d5fa8");
  plane(m, x - 6, z + 9, -Math.PI / 2, "#c5281c");
  plane(m, x + 24, z + 9, -Math.PI / 2, "#e0892b");
  plane(m, x + 62, z - 11, 0, "#1f7a4d");
}

/** Bairro do mapa livre em volta do começo da avenida; a mesma semente dá sempre o mesmo bairro. */
export function district(m: Mesher, line: V[], seed: number) {
  const c = line[0];
  const road = new Path(line);
  const r = rng(seed + 7);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const q = { x: c.x + i * 17, z: c.z + j * 17 };
    const d = dist(c, q);
    if (d > 40 || road.nearest(q).d < halfOf("avenida") + 11) continue;
    if (d < 30) tower(m, q.x, q.z, 0, 5 + Math.floor(r() * 9), r);
    else if (r() < 0.5) shop(m, q.x, q.z, j < 0 ? Math.PI : 0, r);
    else house(m, q.x, q.z, j < 0 ? Math.PI : 0, r);
  }
  m.place();
}

/** Onde cada prédio, casa e marco fica, e o que precisa ficar sem árvore. */
export function townGeometry(level: Level, net: Net) {
  const m = new Mesher();
  const r = rng(level.seed + 30);
  const taken: Spot[] = [];
  const keep = (x: number, z: number, rad: number) => taken.push({ x, z, r: rad });
  const clear = (x: number, z: number, rad: number) =>
    Math.abs(x) < WORLD.x - rad && Math.abs(z) < WORLD.z - rad &&
    !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + rad) &&
    !net.inWater({ x, z }, rad + 4) &&
    ![...net.edges.values()].some((e) => net.path(e).nearest({ x, z }).d < halfOf(e.cls) + 2.4 + rad);

  if (level.free) {
    for (const p of level.places) if (!p.gate) district(m, p.line, Number(p.id.slice(1)));
    ground(m, level);
    return { geometry: m.build(), taken };
  }
  // A faixa do trem fica livre de casas.
  for (const rail of net.rails) for (let s = 0; s <= rail.length; s += 6) {
    const p = rail.at(s);
    keep(p.x, p.z, 6);
  }
  if (level.theme) themed(m, level, keep);
  else {
    const mark = (build: (m: Mesher, x: number, z: number, turn: number) => void, x: number, z: number, rad: number) => {
      const p = grow({ x, z });
      build(m, p.x, p.z, 0);
      if (rad) keep(p.x, p.z, rad);
    };
    mark(museum, 30, 190, 15);
    mark(landmark, -90, 153, 11);
    mark(church, 203, -133, 15);
    mark(airport, 225, -228, 0);
    const runway = grow({ x: 225, z: -228 });
    for (let x = -100; x <= 105; x += 14) for (const k of [-12, 4, 20]) keep(runway.x + x, runway.z + k, 11);
  }

  for (const b of level.blocks) {
    keep(b.x, b.z, b.r - 1);
    if (b.look === "campo") {
      pitch(m, b.x, b.z - 2, 0);
      continue;
    }
    if (b.look === "porto") {
      port(m, b.x, b.z, r);
      continue;
    }
    for (const [dx, dz, rot] of [[-6.6, -8.4, Math.PI], [6.6, -8.4, Math.PI], [-6.6, 8.4, 0], [6.6, 8.4, 0]]) house(m, b.x + dx, b.z + dz, rot, r);
  }

  // Lotes dos dois lados de cada rua de bairro.
  for (const e of net.edges.values()) {
    if (e.cls !== "rua") continue;
    const path = net.path(e);
    for (const lat of [-1, 1]) for (let s = 13; s < path.length - 11; s += 13.5) {
      const p = add(path.at(s), right(path.dir(s)), lat * (halfOf("rua") + 2.4 + 8.2));
      if (!clear(p.x, p.z, 7)) continue;
      const face = path.at(s);
      const rot = Math.atan2(face.x - p.x, face.z - p.z);
      keep(p.x, p.z, 7);
      const centre = level.theme ? downtown(level, p) : p.z > 0 ? 1 - Math.hypot((p.x + 30) / (210 + PUSH.x), (p.z - 205 - PUSH.z) / 110) : 0;
      const k = r();
      if ((level.theme || p.z > 0) && k < 0.35 + centre * 0.6) tower(m, p.x, p.z, rot, 4 + Math.floor(r() * 4 + centre * 11), r);
      else if (k < 0.6) shop(m, p.x, p.z, rot, r);
      else house(m, p.x, p.z, rot, r);
    }
  }
  if (!level.theme) {
    // O mercado fica colado na rua de baixo de Guarulhos.
    const corner = grow({ x: 222, z: -112 });
    market(m, corner.x + 4, corner.z + 18, r);
    keep(corner.x + 12, corner.z + 22, 13);
  }

  ridges(m, net.relief);
  wetlands(m, level, keep);
  ground(m, level);
  return { geometry: m.build(), taken };
}

/** Rio, divisa da obra e a base da maquete. */
function ground(m: Mesher, level: Level) {
  m.place();
  const { x: bx, z: bz } = WORLD;
  const full = bezierLine(level.river.line);
  const path = new Path(full);
  // Só a parte do rio que cabe na maquete.
  let [a, b] = level.river.width ? [0, path.length] : [0, 0];
  const beyond = (p: V) => Math.abs(p.x) > bx || Math.abs(p.z) > bz;
  if (!level.free && level.river.width) {
    while (beyond(path.at(a))) a += 0.25;
    while (beyond(path.at(b))) b -= 0.25;
  }
  const line = path.cut(a, b);
  const w = level.river.width / 2;
  if (level.sea !== undefined) beach(m, level.sea);
  if (level.river.width) {
    m.ribbon(line, -w - 3.4, w + 3.4, 0.05, "#72774a");
    m.ribbon(line, -w - 1.5, w + 1.5, 0.065, "#9d8b69");
    m.ribbon(line, -w, w, 0.08, "#47695f");
    m.ribbon(line, -w * 0.68, w * 0.68, 0.095, "#34544f");
    const r = rng(9);
    for (let s = a + 10; s < b - 14; s += 9 + r() * 9) {
      const lat = (r() - 0.5) * w * 1.3;
      const bit = path.cut(s, s + 4 + r() * 6);
      m.ribbon(bit, lat - 0.16, lat + 0.16, 0.11, "#6f918a");
    }
  }

  if (level.sea !== undefined) sea(m, level.sea);
  for (const rail of level.rails ?? []) tracks(m, new Path(rail.line));

  // Divisa da área de obra, tracejada.
  const c = { x: BUILD.x, z: BUILD.z };
  const ring: V[] = [{ x: -c.x, z: -c.z }, { x: c.x, z: -c.z }, { x: c.x, z: c.z }, { x: -c.x, z: c.z }, { x: -c.x, z: -c.z }];
  for (let i = 1; i < ring.length; i++) {
    const side = new Path([ring[i - 1], ring[i]]);
    for (let s = 2; s + 5 < side.length; s += 9) m.ribbon(side.cut(s, s + 5), -0.55, 0.55, 0.13, "#fff6dd");
    const p = ring[i];
    m.place(p.x, p.z);
    m.rod(0, 0, 0, 0.9, 0.9, 0.2, "#e85d1a", 8);
    m.rod(0, 0.2, 0, 0.6, 0.12, 2, "#e85d1a", 8);
    m.rod(0, 0.9, 0, 0.47, 0.36, 0.45, "#fffaf0", 8);
    m.place();
  }

  for (const [y0, y1, tone] of [[-3, -0.02, "#66753f"], [-10, -3, RED_EARTH], [-15, -10, "#7f4630"]] as const) {
    m.quad([-bx, y0, bz], [bx, y0, bz], [bx, y1, bz], [-bx, y1, bz], tone);
    m.quad([bx, y0, -bz], [-bx, y0, -bz], [-bx, y1, -bz], [bx, y1, -bz], tone);
    m.quad([bx, y0, bz], [bx, y0, -bz], [bx, y1, -bz], [bx, y1, bz], tone);
    m.quad([-bx, y0, -bz], [-bx, y0, bz], [-bx, y1, bz], [-bx, y1, -bz], tone);
  }
  if (level.free) return;
  // O rio cortado na beira da maquete.
  if (level.river.width) for (const s of [-1, 1]) {
    const p = s < 0 ? line[0] : line[line.length - 1];
    if (Math.abs(p.x) < bx - 1) {
      // Rio que corre de norte a sul; no sul, o mar já fecha a beira.
      if (p.z < 0) m.quad([p.x + w, -2.4, -bz - 0.06], [p.x - w, -2.4, -bz - 0.06], [p.x - w, 0.08, -bz - 0.06], [p.x + w, 0.08, -bz - 0.06], "#34544f");
      continue;
    }
    const q: P3[] = [[s * (bx + 0.06), -2.4, p.z - w * s * -1], [s * (bx + 0.06), -2.4, p.z - w * s], [s * (bx + 0.06), 0.08, p.z - w * s], [s * (bx + 0.06), 0.08, p.z + w * s]];
    m.quad(q[0], q[1], q[2], q[3], "#34544f");
  }
  if (!level.theme || level.theme === "litoral" || level.theme === "ouro") hills(m, level);
}

/** Leito de brita, dormentes e os dois trilhos, de uma beira à outra da maquete. */
function tracks(m: Mesher, full: Path) {
  const inside = (s: number) => Math.abs(full.at(s).x) <= WORLD.x && Math.abs(full.at(s).z) <= WORLD.z;
  let [a, b] = [0, full.length];
  while (a < b && !inside(a)) a += 0.5;
  while (b > a && !inside(b)) b -= 0.5;
  const line = full.cut(a, b);
  m.ribbon(line, -RAIL.half, RAIL.half, 0.085, "#8d8478");
  const path = new Path(line);
  for (let s = 1; s < path.length - 1; s += 2.2) m.ribbon(path.cut(s, s + 0.9), -1.9, 1.9, 0.12, "#5d4734");
  // Os trilhos ficam um fio acima do asfalto, para aparecerem nas travessias.
  for (const k of [-0.9, 0.9]) {
    m.ribbon(line, k - 0.17, k + 0.17, 0.27, "#4d5254");
    m.ribbon(line, k - 0.07, k + 0.07, 0.29, "#c9cfd1");
  }
}

/** Serra ao norte, atrás de Osasco e Guarulhos. */
function hills(m: Mesher, level: Level) {
  const r = rng(3);
  const peaks = [[-285, -222, 46, 30], [-215, -236, 52, 38], [-140, -226, 44, 27], [-70, -240, 50, 34], [5, -232, 40, 22], [62, -242, 36, 17]].map(([x, z, rad, top]) => [x - PUSH.x, z - PUSH.z, rad, top]);
  // A serra continua até o aeroporto, que nos mapas maiores fica mais longe.
  for (let i = 1; i * 68 <= PUSH.x * 2; i++) peaks.push([62 - PUSH.x + i * 68, -236 - PUSH.z - (i % 2) * 6, 42 + (i % 3) * 5, 20 + ((i * 7) % 15)]);
  const end = 110 + PUSH.x;
  // A serra abre um vale onde passa estrada ou há rua.
  const valley = [...(level.rails ?? []).map((r) => new Path(r.line)), ...level.places.map((p) => new Path(p.line)), ...level.streets.map((s) => new Path([s.from, s.to])), new Path(level.river.line)];
  const h = (x: number, z: number) => {
    let y = 0;
    for (const [px, pz, rad, top] of peaks) {
      const d = Math.hypot((x - px) / rad, (z - pz) / (rad * 0.8));
      if (d < 1) y = Math.max(y, top * (1 - d) ** 1.25 * (0.86 + 0.14 * Math.sin(x * 0.3 + z * 0.2)));
    }
    if (y) y *= Math.max(0, Math.min(1, (Math.min(...valley.map((v) => v.nearest({ x, z }).d)) - 20) / 26));
    return y;
  };
  const step = 7;
  const tones = ["#4a6231", "#4e6633", "#465e2e", "#526935"];
  for (let x = -WORLD.x; x < end; x += step) for (let z = -WORLD.z; z < -165 - PUSH.z; z += step) {
    const x1 = Math.min(end, x + step);
    const z1 = z + step;
    const [a, b, c, d]: P3[] = [[x, h(x, z), z], [x, h(x, z1), z1], [x1, h(x1, z1), z1], [x1, h(x1, z), z]];
    if (a[1] + b[1] + c[1] + d[1] < 0.05) continue;
    const tone = tones[Math.floor(r() * 4)];
    m.tri(a, b, c, tone);
    m.tri(a, c, d, tone);
  }
}

/** Nas serras não se planta árvore solta. */
const onHill = (x: number, z: number) => x < 105 + PUSH.x && z < -182 - PUSH.z;

export type TreeKind = "mangueira" | "ipe" | "palmeira" | "mata";

/** Copa cheia: uma bola amassada de sombreado liso e folhas soltas que quebram o contorno. */
function crown(m: Mesher, x: number, y: number, z: number, rad: number, low: string, high: string, r: () => number, leaves: number) {
  m.blob(x, y, z, rad * 0.9, 0.85, low, high, r);
  const lo = new Color(low);
  const hi = new Color(high);
  for (let i = 0; i < leaves; i++) {
    const up = r() * 1.7 - 0.7;
    const a = r() * Math.PI * 2;
    const flat = Math.sqrt(1 - up * up);
    const k = rad * (0.88 + r() * 0.3);
    const [cx, cy, cz] = [x + Math.cos(a) * flat * k, y + up * k * 0.85, z + Math.sin(a) * flat * k];
    const s = rad * (0.2 + r() * 0.16);
    const tone = `#${lo.clone().lerp(hi, Math.min(1, Math.max(0, up * 0.6 + 0.45 + r() * 0.25))).getHexString()}`;
    const turn = r() * Math.PI * 2;
    const p = (j: number, lift: number): P3 => [cx + Math.cos(turn + j * 2.1) * s, cy + lift, cz + Math.sin(turn + j * 2.1) * s];
    const tri = [p(0, s * 0.35), p(1, -s * 0.2), p(2, 0)];
    m.tri(tri[0], tri[2], tri[1], tone);
  }
}

export function treeGeometry(kind: TreeKind) {
  const m = new Mesher();
  const r = rng(kind.length * 77);
  if (kind === "palmeira") {
    m.rod(0, 0, 0, 0.32, 0.2, 7, "#7d6c56", 6);
    for (let i = 0; i < 11; i++) {
      m.place(0, 0, (i / 11) * Math.PI * 2);
      for (const side of [-0.55, 0.55]) {
        m.tri([0, 7, 0], [1.9, 7.6, side], [1.9, 7.9, 0], "#4d7233");
        m.tri([1.9, 7.9, 0], [1.9, 7.6, side], [3.7, 6.1, 0], "#3d602a");
        m.tri([0, 7, 0], [1.9, 7.9, 0], [1.9, 7.6, side], "#4d7233");
        m.tri([1.9, 7.9, 0], [3.7, 6.1, 0], [1.9, 7.6, side], "#3d602a");
      }
    }
    return m.build();
  }
  if (kind === "mata") {
    m.rod(0, 0, 0, 0.35, 0.25, 2.4, "#55402e", 4);
    crown(m, 0, 4, 0, 2.5, "#243c1a", "#587a33", r, 30);
    crown(m, 1.1, 3.2, -0.8, 1.6, "#243c1a", "#4d6e2d", r, 10);
    return smooth(m.build(), 4.2);
  }
  const ipe = kind === "ipe";
  const [lo, hi] = ipe ? ["#a8780f", "#e3b93a"] : ["#2a4620", "#6a8c3a"];
  m.rod(0, 0, 0, 0.4, 0.26, ipe ? 3.6 : 2.6, "#55402e", 6);
  const y = ipe ? 5 : 4.2;
  crown(m, 0, y, 0, 2.3, lo, hi, r, 34);
  crown(m, 1.5, y - 0.5, 0.7, 1.6, lo, hi, r, 14);
  crown(m, -1.2, y - 0.3, 1, 1.7, lo, hi, r, 14);
  crown(m, -0.3, y - 0.2, -1.5, 1.6, lo, hi, r, 14);
  return smooth(m.build(), y);
}

/** Troca as facetas por normais que saem do miolo da copa: a luz passa macia, sem blocos. */
function smooth(g: BufferGeometry, y: number) {
  const pos = g.getAttribute("position");
  const normal = g.getAttribute("normal");
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.y -= y - 0.6;
    v.normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export type Tree = { x: number; z: number; size: number; turn: number; kind: TreeKind };

export function plantTrees(taken: Spot[], net: Net): Tree[] {
  if (net.level.trees) return net.level.trees;
  const r = rng(1234);
  const out: Tree[] = [];
  const roads = [...net.edges.values()].map((e) => ({ path: net.path(e), pad: halfOf(e.cls) + 5 }));
  // A mesma densidade em qualquer tamanho de mapa.
  const more = ((WORLD.x * WORLD.z) / (340 * 260)) * (net.relief.flat ? 1 : 1.5);
  for (let n = 0; n < 9000 * more && out.length < 1050 * more; n++) {
    const x = (r() * 2 - 1) * (WORLD.x - 5);
    const z = (r() * 2 - 1) * (WORLD.z - 5);
    const inside = Math.abs(x) < BUILD.x + 8 && Math.abs(z) < BUILD.z + 8;
    // Manchas de mata; o terreno da obra fica mais aberto, para a rua nova aparecer.
    const wild = net.relief.at({ x, z }) > 1;
    const grove = Math.sin(x * 0.05 + 2) + Math.cos(z * 0.07 - x * 0.02);
    if (!wild && grove < (inside ? 0.9 : 0.25) && r() > (inside ? 0.1 : 0.3)) continue;
    if (((!net.level.theme || net.level.theme === "litoral" || net.level.theme === "ouro") && onHill(x, z)) || net.rails.some((r) => r.nearest({ x, z }).d < 6) || net.level.reserves?.some((a) => dist(a, { x, z }) < a.r + 2) || net.inWater({ x, z }, 5)) continue;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.5)) continue;
    if (out.some((t) => dist(t, { x, z }) < 3.8)) continue;
    if (roads.some((e) => e.path.nearest({ x, z }).d < e.pad)) continue;
    const k = r();
    const far = Math.abs(x) > BUILD.x + 45 || Math.abs(z) > BUILD.z + 45;
    out.push({ x, z, size: 0.75 + r() * 0.55, turn: r() * 7, kind: wild ? "mata" : k > 0.9 ? "palmeira" : k > 0.76 ? "ipe" : far ? "mata" : "mangueira" });
  }
  return out;
}

export type BodyKind = "hatch" | "sedan" | "picape" | "moto" | "onibus" | "caminhao";

/** Sólido convexo: o perfil de lado (x, y), em sentido anti-horário, esticado na largura; `w` muda com a altura. */
function prism(m: Mesher, pts: [number, number][], w: (y: number) => number, color: string, z = 0) {
  const side = (p: [number, number], s: number): P3 => [p[0], p[1], z + s * w(p[1])];
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    m.quad(side(p, 1), side(p, -1), side(q, -1), side(q, 1), color);
  }
  for (let i = 2; i < pts.length; i++) {
    m.tri(side(pts[0], 1), side(pts[i - 1], 1), side(pts[i], 1), color);
    m.tri(side(pts[0], -1), side(pts[i], -1), side(pts[i - 1], -1), color);
  }
}

/** Veículos de frente para +x, com o centro na origem. Branco vira a cor sorteada. */
export function vehicleGeometry(kind: BodyKind) {
  const m = new Mesher();
  const paint = "#ffffff";
  const glass = "#1c2b35";
  const tyre = "#141416";
  const trim = "#2a2d30";
  const rim = "#a9aeb2";
  /** Roda redonda com calota. */
  const wheel = (x: number, z: number, r: number) => {
    const ring = (rad: number) => Array.from({ length: 10 }, (_, i): [number, number] => [x + Math.cos((i / 5) * Math.PI) * rad, r + 0.02 + Math.sin((i / 5) * Math.PI) * rad]);
    prism(m, ring(r), () => 0.15, tyre, z);
    prism(m, ring(r * 0.56), () => 0.17, rim, z);
  };
  const wheels = (xs: number[], z: number, r: number) => {
    for (const x of xs) for (const s of [-1, 1]) wheel(x, s * z, r);
  };
  const lamps = (front: number, back: number, w: number, y: number) => {
    for (const s of [-1, 1]) {
      m.box(front, y, s * w, 0.08, 0.17, 0.36, "#fff3c0");
      m.box(back, y, s * w, 0.08, 0.17, 0.36, "#d1281e");
    }
    m.box(front, y - 0.22, 0, 0.06, 0.13, 0.5, "#e8e8e4");
    m.box(back, y - 0.18, 0, 0.06, 0.13, 0.5, "#e8e8e4");
  };
  const mirrors = (x: number, y: number, w: number) => {
    for (const s of [-1, 1]) m.box(x, y, s * (w + 0.1), 0.16, 0.16, 0.24, paint);
  };
  /** Cabine: vidro inclinado, colunas e teto da cor do carro. `a`..`d` são as pontas na base e no teto. */
  const cabin = (a: number, b: number, c: number, d: number, y0: number, y1: number, w: number, posts: number[]) => {
    const wide = (y: number) => w - ((y - y0) / (y1 - y0)) * 0.17;
    prism(m, [[a, y0], [d, y0], [c, y1], [b, y1]], wide, glass);
    prism(m, [[b - 0.04, y1], [c + 0.04, y1], [c - 0.06, y1 + 0.09], [b + 0.06, y1 + 0.09]], () => wide(y1) + 0.02, paint);
    for (const x of posts) prism(m, [[x - 0.06, y0], [x + 0.06, y0], [x + 0.04, y1], [x - 0.08, y1]], (y) => wide(y) + 0.015, paint);
    // Quinas da frente e de trás.
    for (const s of [-1, 1]) for (const [lo, hi] of [[d, c], [a, b]]) {
      const q: P3[] = [[lo - 0.07, y0, s * (wide(y0) + 0.012)], [lo + 0.02, y0, s * (wide(y0) + 0.012)], [hi + 0.02, y1, s * (wide(y1) + 0.012)], [hi - 0.07, y1, s * (wide(y1) + 0.012)]];
      if (s > 0) m.quad(q[0], q[1], q[2], q[3], paint);
      else m.quad(q[1], q[0], q[3], q[2], paint);
    }
  };
  if (kind === "onibus") {
    prism(m, [[-4.95, 0.5], [4.85, 0.5], [4.97, 1], [4.9, 2.75], [4.6, 3.05], [-4.8, 3.05], [-4.97, 2.8]], () => 1.25, paint);
    m.box(0, 0.4, 0, 9.96, 0.36, 2.54, trim);
    m.box(0, 0.98, 0, 9.96, 0.16, 2.53, "#2c6f8f");
    m.box(-0.2, 1.6, 0, 8.9, 0.95, 2.53, glass);
    for (let x = -3.9; x <= 3.6; x += 1.25) m.box(x, 1.6, 0, 0.12, 0.95, 2.56, paint);
    // Portas do lado direito e para-brisa.
    for (const x of [-0.6, 4.1]) {
      m.box(x, 0.55, 1.26, 0.95, 2, 0.04, glass);
      m.box(x, 0.55, 1.285, 0.07, 2, 0.02, trim);
    }
    m.box(4.93, 1.35, 0, 0.1, 1.25, 2.2, glass);
    m.box(4.9, 2.68, 0, 0.14, 0.24, 1.5, "#f0a92a");
    m.box(-1.5, 3.05, 0, 2.8, 0.26, 1.6, "#c8ccc8");
    for (const x of [-2.3, -0.8]) m.rod(x, 3.31, 0, 0.42, 0.42, 0.05, "#5b6164", 10);
    m.box(2.4, 3.05, 0, 1.1, 0.1, 1.1, "#dfe2df");
    mirrors(4.75, 2.1, 1.28);
    wheels([-3.1, 3.2], 1.14, 0.48);
    lamps(4.99, -4.99, 0.85, 0.75);
  } else if (kind === "caminhao") {
    // Baú com frisos, chassi e cavalo com para-brisa inclinado.
    m.box(-1, 0.95, 0, 6.6, 2.5, 2.5, "#e9e4da", "#f4f1ea");
    for (let x = -3.9; x <= 2; x += 0.72) m.box(x, 1, 0, 0.07, 2.4, 2.54, "#cdc8bd");
    m.box(-1, 1.5, 0, 6.64, 0.5, 2.56, paint);
    m.box(-4.32, 1, 0, 0.04, 2.35, 0.06, trim);
    m.box(0, 0.6, 0, 8.8, 0.35, 1.5, trim);
    prism(m, [[2.7, 0.65], [4.45, 0.65], [4.52, 1.45], [4.2, 2.55], [3.9, 2.75], [2.7, 2.75]], () => 1.2, paint);
    prism(m, [[3.5, 1.6], [4.505, 1.6], [4.24, 2.42], [3.5, 2.42]], () => 1.215, glass);
    m.box(4.52, 0.55, 0, 0.16, 0.34, 2.4, trim);
    m.box(4.52, 0.98, 0, 0.06, 0.4, 1.2, "#4d5356");
    for (const s of [-1, 1]) {
      m.box(4.15, 1.5, s * 1.42, 0.14, 0.6, 0.18, trim);
      m.box(-3.75, 0.25, s * 1.1, 0.08, 0.5, 0.42, tyre);
      m.box(0.9, 0.5, s * 0.95, 1.3, 0.45, 0.4, "#6d7478");
    }
    wheels([-3.15, -2.1, 3.5], 1.08, 0.48);
    lamps(4.61, -4.32, 0.85, 0.65);
  } else if (kind === "moto") {
    wheel(0.76, 0, 0.32);
    wheel(-0.76, 0, 0.32);
    prism(m, [[-0.75, 0.55], [0.35, 0.45], [0.62, 0.9], [0.15, 0.98], [-0.7, 0.82]], () => 0.17, paint);
    m.box(-0.35, 0.86, 0, 0.7, 0.14, 0.26, trim);
    m.box(0.05, 0.35, 0, 0.6, 0.28, 0.3, "#6d7478");
    for (const s of [-1, 1]) m.box(-0.05, 0.6, s * 0.18, 0.18, 0.5, 0.14, "#2c3a4a");
    prism(m, [[-0.35, 0.98], [0.02, 0.98], [0.28, 1.55], [-0.12, 1.6]], () => 0.24, "#37485c");
    for (const s of [-1, 1]) m.box(0.3, 1.25, s * 0.26, 0.42, 0.1, 0.1, "#37485c");
    m.blob(0.12, 1.8, 0, 0.21, 1, "#c99a14", "#f0cf3a", rng(3));
    m.box(0.55, 1, 0, 0.08, 0.08, 0.8, trim);
    m.box(-0.75, 0.9, 0, 0.5, 0.46, 0.5, "#c33a2a");
    m.box(0.86, 0.72, 0, 0.1, 0.16, 0.18, "#fff3c0");
  } else {
    const w = 0.9;
    // Carroceria: para-choques arredondados e capô que desce.
    const nose = kind === "picape" ? 0.98 : 0.86;
    prism(m, [[-2.02, 0.28], [2.02, 0.28], [2.13, 0.5], [2.06, nose - 0.14], [1.45, nose], [-2, 0.96], [-2.11, 0.72], [-2.11, 0.46]], (y) => (y > 0.8 ? w - 0.07 : y < 0.35 ? w - 0.05 : w), paint);
    m.box(0, 0.24, 0, 4.16, 0.2, w * 2 - 0.06, trim);
    m.box(2.11, 0.48, 0, 0.06, 0.2, 1.1, "#3a3f43");
    for (const x of [-1.32, 1.32]) for (const s of [-1, 1]) m.box(x, 0.28, s * (w - 0.02), 0.86, 0.46, 0.06, trim);
    if (kind === "hatch") cabin(-2, -1.72, 0.25, 1.05, 0.9, 1.48, w - 0.08, [-0.5]);
    if (kind === "sedan") cabin(-1.5, -0.95, 0.3, 1.08, 0.91, 1.44, w - 0.08, [-0.28]);
    if (kind === "picape") {
      cabin(-0.48, -0.32, 0.6, 1.2, 0.94, 1.6, w - 0.08, [0.16]);
      m.box(-1.3, 0.96, 0, 1.4, 0.04, w * 1.55, trim);
      for (const s of [-1, 1]) m.box(-1.3, 0.96, s * (w - 0.12), 1.5, 0.18, 0.1, paint);
      m.box(-2.02, 0.96, 0, 0.1, 0.18, w * 1.7, paint);
    }
    mirrors(0.95, 0.98, w - 0.06);
    wheels([-1.32, 1.32], w - 0.09, 0.34);
    lamps(2.1, -2.12, 0.6, 0.62);
  }
  return m.build();
}
