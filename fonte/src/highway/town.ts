import { Color, Vector3, type BufferGeometry } from "three";
import { add, dist, Path, right, rng, type V } from "./geo";
import { beach, downtown, port, ridges, sea, themed } from "./landmarks";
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
  for (let f = 0; f < floors; f++) {
    const [y0, y1] = [4.3 + f * 3, 5.9 + f * 3];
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
  if (level.theme !== "serra") hills(m, level);
}

/** Serra ao norte, atrás de Osasco e Guarulhos. */
function hills(m: Mesher, level: Level) {
  const r = rng(3);
  const peaks = [[-285, -222, 46, 30], [-215, -236, 52, 38], [-140, -226, 44, 27], [-70, -240, 50, 34], [5, -232, 40, 22], [62, -242, 36, 17]].map(([x, z, rad, top]) => [x - PUSH.x, z - PUSH.z, rad, top]);
  // A serra continua até o aeroporto, que nos mapas maiores fica mais longe.
  for (let i = 1; i * 68 <= PUSH.x * 2; i++) peaks.push([62 - PUSH.x + i * 68, -236 - PUSH.z - (i % 2) * 6, 42 + (i % 3) * 5, 20 + ((i * 7) % 15)]);
  const end = 110 + PUSH.x;
  // A serra abre um vale onde passa estrada ou há rua.
  const valley = [...level.places.map((p) => new Path(p.line)), ...level.streets.map((s) => new Path([s.from, s.to])), new Path(level.river.line)];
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
    if ((net.level.theme !== "serra" && onHill(x, z)) || net.inWater({ x, z }, 5)) continue;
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
  /** Carroceria com as quinas de cima e as pontas chanfradas, para o carro não parecer um bloco. */
  const hull = (y0: number, y1: number, x: number, z: number, cut: number) => {
    const mid = y1 - cut;
    m.box(0, y0, 0, x * 2, mid - y0, z * 2, paint);
    const [a, b]: [P3[], P3[]] = [
      [[-x, mid, z], [x, mid, z], [x, mid, -z], [-x, mid, -z]],
      [[-x + cut * 1.6, y1, z - cut], [x - cut * 1.6, y1, z - cut], [x - cut * 1.6, y1, -z + cut], [-x + cut * 1.6, y1, -z + cut]],
    ];
    for (let i = 0; i < 4; i++) m.quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], paint);
    m.quad(b[0], b[1], b[2], b[3], paint);
  };
  if (kind === "onibus") {
    m.box(0, 0.4, 0, 9.9, 2.6, 2.5, paint);
    m.box(0, 0.4, 0, 9.94, 0.5, 2.54, "#2c6f8f");
    m.box(0, 1.65, 0, 9.3, 0.85, 2.56, glass);
    m.box(4.95, 1.3, 0, 0.08, 1.3, 2.2, glass);
    m.box(-1.5, 3, 0, 2.4, 0.3, 1.5, "#c8ccc8");
    wheels([-3.1, 3.2], 1.14, 0.48);
    lamps(4.98, 0.85, 0.75);
  } else if (kind === "caminhao") {
    m.box(-1, 0.75, 0, 6.6, 2.7, 2.5, "#e9e4da", "#f4f1ea");
    m.box(-1, 1.6, 0, 6.64, 0.6, 2.54, paint);
    m.box(0, 0.4, 0, 8.8, 0.4, 1.6, "#3a3d40");
    m.box(3.6, 0.5, 0, 1.8, 2, 2.4, paint);
    m.box(3.75, 1.45, 0, 1.62, 0.8, 2.44, glass);
    wheels([-3.2, -1.9, 3.3], 1.1, 0.46);
    lamps(4.5, 0.85, 0.7);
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
    hull(0.3, 0.88, 2.1, w, 0.18);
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
