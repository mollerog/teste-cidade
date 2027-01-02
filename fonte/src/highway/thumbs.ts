/** Miniaturas dos botões: pedacinhos do mapa em 3D, fotografados uma vez quando o jogo abre. */
import {
  ACESFilmicToneMapping, Box3, DirectionalLight, DoubleSide, HemisphereLight, Mesh, OrthographicCamera, PCFShadowMap, Plane, Scene, Vector3,
  WebGLRenderer, type BufferGeometry,
} from "three";
import { rng, type V } from "./geo";
import type { Cls, Height } from "./levels";
import { textured } from "./look";
import { Mesher, type P3 } from "./mesher";
import { isFast, rampOf, RISE, SPEC } from "./net";
import { treeGeometry, vehicleGeometry } from "./town";
import type { Brush } from "./sandbox";

const ASPHALT = "#474a50", FAST = "#3b3e43", WALK = "#b3ad9f", KERB = "#d6cfc0", WHITE = "#eeebe0", YELLOW = "#e0ac2c";
const GRASS = "#6f8a45", SOIL = "#9a6c48", DEEP = "#765038", CONCRETE = "#cfc8ba", WATER = "#3f6f6a";

type Part = { geometry: BufferGeometry; at?: [number, number, number]; turn?: number; scale?: number };
/** `edge`: meia largura do quadrado; o que passar dele é cortado. */
type Model = { mesh: Mesher; extra?: Part[]; edge?: number };

/** Bloco de terreno com a grama em cima e a terra cortada dos lados. */
function ground(m: Mesher, x: number, z: number, depth = 1.2, top = GRASS) {
  m.box(0, -depth, 0, x * 2, depth * 0.45, z * 2, DEEP);
  m.box(0, -depth * 0.55, 0, x * 2, depth * 0.55, z * 2, SOIL, top);
}

const car = (x: number, z: number, turn = 0, kind: "hatch" | "sedan" | "picape" = "sedan", y = 0.25): Part =>
  ({ geometry: vehicleGeometry(kind), at: [x, y, z], turn });
const tree = (x: number, z: number, scale = 0.7, kind: "mangueira" | "ipe" | "palmeira" | "mata" = "mata", y = 0): Part =>
  ({ geometry: treeGeometry(kind), at: [x, y, z], scale });

/** Pista reta ao longo de x, com calçada e pintura; devolve onde passam os carros. */
function strip(m: Mesher, cls: Cls, half: number, y = 0, zc = 0) {
  const { lanes: [go, back], median } = SPEC[cls];
  const lane = 2.7;
  const mid = median ? 1.6 : 0;
  const w = (go + back) * lane + mid;
  const z0 = zc - w / 2;
  const line = (z: number, color: string, dash = false) => {
    if (!dash) return m.box(0, y + 0.2, z, half * 2, 0.04, 0.17, color);
    for (let x = -half + 0.6; x < half - 1.4; x += 3.2) m.box(x + 0.9, y + 0.2, z, 1.8, 0.04, 0.17, color);
  };
  m.box(0, y, zc, half * 2, 0.16, w + 1.7, WALK);
  for (const s of [-1, 1]) m.box(0, y + 0.1, zc + s * (w / 2 + 0.13), half * 2, 0.16, 0.26, KERB);
  m.box(0, y + 0.06, zc, half * 2, 0.14, w, isFast(cls) ? FAST : ASPHALT);
  const lanes: { z: number; dir: number }[] = [];
  for (let i = 0; i < go + back; i++) {
    const a = z0 + i * lane + (back && i >= back ? mid : 0);
    lanes.push({ z: a + lane / 2, dir: i < back ? -1 : 1 });
    if (i && !(i === back && mid)) line(a, i === back ? YELLOW : WHITE, i !== back);
  }
  line(z0 + 0.25, back ? WHITE : YELLOW);
  line(z0 + w - 0.25, WHITE);
  if (mid) {
    const z = z0 + back * lane + mid / 2;
    if (isFast(cls)) m.box(0, y + 0.2, z, half * 2, 0.7, 0.4, "#e2dccf");
    else {
      m.box(0, y + 0.2, z, half * 2, 0.22, mid - 0.25, KERB, GRASS);
      const r = rng(3);
      for (let x = -half + 1.2; x < half; x += 2.4) m.blob(x, y + 0.85, z, 0.65, 0.8, "#2c4a1e", "#5f8838", r);
    }
  }
  // Seta de sentido na mão única.
  if (!back) for (const l of lanes) {
    m.box(-0.8, y + 0.2, l.z, 2, 0.04, 0.22, WHITE);
    m.tri([1.3, y + 0.25, l.z], [0.1, y + 0.25, l.z - 0.6], [0.1, y + 0.25, l.z + 0.6], WHITE);
  }
  return { lanes, width: w };
}

function roadModel(cls: Cls, half = 9): Model {
  const m = new Mesher();
  const { lanes: [go, back], median } = SPEC[cls];
  ground(m, half, Math.max(8, ((go + back) * 2.7 + (median ? 1.6 : 0)) / 2 + 1.7), 1.4);
  const { lanes } = strip(m, cls, half);
  const pick = [lanes[0], lanes[lanes.length - 1]];
  const extra = [car(3.5, pick[1].z, pick[1].dir > 0 ? 0 : Math.PI), ...(lanes.length > 1 ? [car(-4, pick[0].z, pick[0].dir > 0 ? 0 : Math.PI, "hatch")] : [])];
  if (half > 9) extra.push(car(half - 5, pick[0].z, pick[0].dir > 0 ? 0 : Math.PI, "picape"), car(5 - half, pick[1].z, pick[1].dir > 0 ? 0 : Math.PI));
  return { mesh: m, extra };
}

/** Corte do terreno: ponte sobre pilares, via no chão ou túnel dentro do bloco. */
function heightModel(h: Height): Model {
  const m = new Mesher();
  const [x, z] = [6.5, 5];
  if (h >= 0) {
    ground(m, x, z, 3);
    const y = h * 3.6;
    strip(m, "rua", x, y);
    if (h) {
      m.box(0, y - 0.7, 0, x * 2, 0.7, 6.4, CONCRETE);
      for (const px of [-3.6, 3.6]) {
        m.rod(px, 0, 0, 1, 0.75, y - 1.2, "#b9b2a4", 10);
        m.box(px, y - 1.3, 0, 2, 0.6, 5.6, CONCRETE);
      }
      for (const s of [-1, 1]) m.box(0, y + 0.2, s * 3.5, x * 2, 0.7, 0.18, "#c3c9cc");
    }
    return { mesh: m, extra: [car(0.5, 1.35, 0, "sedan", y + 0.25)] };
  }
  const deep = -h * 3.4;
  const floor = -deep - 3.6;
  // Bloco cortado, com a galeria aberta na face da frente.
  m.box(0, -0.5, 0, x * 2, 0.5, z * 2, SOIL, GRASS);
  const back = (y0: number, y1: number, color: string) => { if (y1 > y0) m.box(0, y0, -z / 2, x * 2, y1 - y0, z, color); };
  back(floor - 1.2, -0.5, SOIL);
  const front = (cx: number, w: number, y0: number, y1: number, color: string) => { if (y1 > y0 && w > 0) m.box(cx, y0, z / 2, w, y1 - y0, z, color); };
  front(0, x * 2, floor - 1.2, floor, DEEP);
  front(0, x * 2, floor + 4, -0.5, SOIL);
  for (const s of [-1, 1]) {
    front(s * (x + 3.4) / 2, x - 3.4, floor, floor + 4, SOIL);
    m.box(s * 3.5, floor, z - 0.05, 0.7, 4, 0.5, CONCRETE);
  }
  m.box(0, floor + 3.6, z - 0.05, 7.7, 0.6, 0.5, CONCRETE, KERB);
  m.box(0, floor, z / 2, 6.8, 0.2, z, ASPHALT);
  for (let k = 0.8; k < z; k += 1.8) m.box(0, floor + 0.21, k, 0.18, 0.03, 0.9, YELLOW);
  m.box(0, floor, 0.1, 6.8, 4, 0.1, "#0c0e10");
  return { mesh: m, extra: [car(1.6, z - 1.4, -Math.PI / 2, "hatch", floor + 0.2), tree(-3.5, 1, 0.5)] };
}

// ---- Perfil do pop-up: a rampa inteira, em corte ----
const LIFT = 2.8, DECK_HALF = 2.7, BLOCK = 22, FLAT = 5;
const rampLength = (h: number) => 7 + 3 * Math.abs(h);
const ease = (t: number) => t * t * (3 - 2 * t);

/** Altura da pista no perfil: chão nas pontas, rampa, e o nível no meio. */
const profileY = (h: Height, x: number) => h * LIFT * ease(Math.max(0, Math.min(1, (FLAT + rampLength(h) - Math.abs(x)) / rampLength(h))));

function profileModel(h: Height): Model {
  const m = new Mesher();
  const extra: Part[] = [];
  const step = 0.5;
  const xs = Array.from({ length: (BLOCK * 2) / step + 1 }, (_, i) => -BLOCK + i * step);
  const y = (x: number) => profileY(h, x);
  type Edge = number | ((x: number) => number);
  const at = (e: Edge, x: number) => (typeof e === "number" ? e : e(x));
  /** Faixa deitada sobre a pista, acompanhando a rampa. */
  const flat = (z0: number, z1: number, up: number, color: string, from = -BLOCK, to = BLOCK) => {
    for (const x of xs) if (x >= from && x < to) m.quad([x, y(x) + up, z1], [x + step, y(x + step) + up, z1], [x + step, y(x + step) + up, z0], [x, y(x) + up, z0], color);
  };
  /** Parede em pé, virada para a frente, entre duas alturas. */
  const wall = (z: number, low: Edge, high: Edge, color: string) => {
    for (const x of xs.slice(0, -1)) {
      const a = at(low, x), b = at(low, x + step), c = Math.max(b, at(high, x + step)), d = Math.max(a, at(high, x));
      if (c - b > 0.001 || d - a > 0.001) m.quad([x, a, z], [x + step, b, z], [x + step, c, z], [x, d, z], color);
    }
  };
  /** Pista que cruza a outra, no chão. */
  const cross = (x: number, z0: number, z1: number) => {
    m.box(x, -0.1, (z0 + z1) / 2, 4.6, 0.16, z1 - z0, WALK);
    m.box(x, -0.05, (z0 + z1) / 2, 3.4, 0.17, z1 - z0, ASPHALT);
    for (let z = z0 + 0.5; z < z1 - 1; z += 2.2) m.box(x, 0.12, z + 0.6, 0.16, 0.03, 1.2, YELLOW);
  };
  const road = (up: number) => {
    flat(-DECK_HALF - 0.8, DECK_HALF + 0.8, up, WALK);
    flat(-DECK_HALF, DECK_HALF, up + 0.04, ASPHALT);
    for (const z of [-DECK_HALF + 0.3, DECK_HALF - 0.3]) flat(z - 0.08, z + 0.08, up + 0.07, WHITE);
    for (let x = -BLOCK + 0.5; x < BLOCK - 1; x += 3) flat(-0.11, 0.11, up + 0.08, YELLOW, x, x + 1.5);
  };
  const trees = (z: number, spots: number[]) => spots.forEach((x, i) => extra.push(tree(x, z, 0.5 + (i % 3) * 0.08, i % 3 === 1 ? "ipe" : "mata")));

  if (h >= 0) {
    ground(m, BLOCK, 6, 3.4);
    road(0.08);
    trees(-5, [-19, -15, 13, 18]);
    if (!h) {
      cross(-2, -6, 6);
      // Faixa de pedestre nos quatro lados do cruzamento.
      for (const s of [-1, 1]) for (let z = -2.2; z <= 2.2; z += 0.9) m.box(-2 + s * 3.4, 0.16, z, 1.2, 0.03, 0.45, WHITE);
      extra.push(car(-12, 1.35), car(9, -1.35, Math.PI, "hatch"), car(-2.9, -4.6, -Math.PI / 2, "picape"));
    } else {
      cross(-2, -6, 6);
      extra.push(car(-2.9, 4.6, -Math.PI / 2, "hatch"));
      const under = (x: number) => Math.max(0, y(x) - 0.75);
      // Aterro no começo da rampa; depois, laje solta sobre pilares.
      const base = (x: number) => (y(x) < 1.5 ? 0 : under(x));
      for (const s of [-1, 1]) wall(s * DECK_HALF, base, y, CONCRETE);
      flat(-DECK_HALF, DECK_HALF, -0.75, "#a9a396");
      for (const x of [-11, -6.5, 2.5, 7, 11.5]) {
        const top = under(x);
        if (top < 0.9) continue;
        m.rod(x, 0, 0, 0.8, 0.65, top - 0.4, "#b9b2a4", 10);
        m.box(x, top - 0.5, 0, 1.6, 0.5, DECK_HALF * 2 - 0.4, CONCRETE);
      }
      for (const s of [-1, 1]) for (const x of xs.slice(0, -1)) {
        if (y(x) < 0.3) continue;
        const z = s * (DECK_HALF + 0.05);
        m.quad([x, y(x) + 0.55, z], [x + step, y(x + step) + 0.55, z], [x + step, y(x + step) + 0.8, z], [x, y(x) + 0.8, z], "#d5dadd");
      }
      extra.push(car(3, 1.35, 0, "sedan", h * LIFT + 0.15));
    }
    return { mesh: m, extra };
  }

  const deep = -h * LIFT;
  const floor = -deep - 3.4;
  const tall = Math.min(2.4, deep - 0.5);
  /** Onde a terra volta a fechar por cima da pista. */
  const mouth = xs.find((x) => x < 0 && -y(x) >= tall + 0.5)!;
  const covered = (x: number) => x >= mouth && x < -mouth;
  // Metade de trás, maciça, com a grama em cima.
  m.box(0, floor, -4.75, BLOCK * 2, -0.5 - floor, 2.5, SOIL);
  m.box(0, -0.5, -4.75, BLOCK * 2, 0.5, 2.5, SOIL, GRASS);
  // Corte da frente: a terra debaixo da pista e, no trecho fechado, a de cima.
  const front = 3.5;
  wall(front, floor, floor + 1.1, DEEP);
  wall(front, floor + 1.1, (x) => y(x) - 0.05, SOIL);
  for (const s of [-1, 1]) {
    m.quad([s * BLOCK, floor, s * front], [s * BLOCK, floor, -s * front], [s * BLOCK, y(BLOCK), -s * front], [s * BLOCK, y(BLOCK), s * front], SOIL);
  }
  road(0.05);
  // Muro de arrimo na rampa aberta e o fundo escuro da galeria.
  for (const x of xs.slice(0, -1)) {
    const a = y(x) + 0.05, b = y(x + step) + 0.05, z = -front + 0.02;
    if (covered(x)) m.quad([x, a, z], [x + step, b, z], [x + step, b + tall, z], [x, a + tall, z], "#20262a");
    else m.quad([x, a, z], [x + step, b, z], [x + step, 0.25, z], [x, 0.25, z], "#b7b0a1");
  }
  for (let x = mouth; x < -mouth; x += step) {
    const a = y(x) + tall, b = y(x + step) + tall;
    // Teto de concreto, terra por cima e grama.
    m.quad([x, a, front], [x + step, b, front], [x + step, b + 0.4, front], [x, a + 0.4, front], CONCRETE);
    m.quad([x, a + 0.4, front], [x + step, b + 0.4, front], [x + step, -0.35, front], [x, -0.35, front], SOIL);
    m.quad([x, -0.35, front], [x + step, -0.35, front], [x + step, 0, front], [x, 0, front], GRASS);
    m.quad([x, a, -front], [x + step, b, -front], [x + step, b, front], [x, a, front], "#8d877b");
    m.quad([x, 0, front], [x + step, 0, front], [x + step, 0, -front], [x, 0, -front], GRASS);
  }
  // Bocas do túnel e as luzes lá dentro.
  for (const s of [-1, 1]) {
    const x = s * -mouth;
    const base = y(x);
    m.box(x, base, -front + 0.25, 0.6, tall, 0.5, CONCRETE);
    m.box(x, base + tall, 0, 0.6, -base - tall + 0.35, front * 2 + 0.1, CONCRETE, KERB);
  }
  for (let x = mouth + 2; x < -mouth - 1; x += 3) m.box(x, y(x) + tall - 0.4, -front + 0.15, 0.9, 0.22, 0.2, "#ffd98a");
  cross(-3, -6, front);
  extra.push(car(-2.9, -4.2, -Math.PI / 2, "picape", 0.25), car(4, 1.35, 0, "hatch", -deep + 0.15), car(-18, -1.35, Math.PI));
  trees(-5, [-19, -13, 6, 12, 18]);
  return { mesh: m, extra };
}

/** Pista que segue uma linha, para os botões de traçado. */
function path(m: Mesher, line: V[]) {
  m.ribbon(line, -2.7, 2.7, 0.14, WALK);
  m.ribbon(line, -2, 2, 0.2, ASPHALT);
  for (let i = 1; i < line.length; i += 2) m.ribbon(line.slice(i - 1, i + 1), -0.14, 0.14, 0.24, YELLOW);
}
const curve = (f: (t: number) => V) => Array.from({ length: 33 }, (_, i) => f(i / 32));

export type Shape = "reta" | "curva" | "arco" | "rotatoria";
function shapeModel(shape: Shape): Model {
  const m = new Mesher();
  ground(m, 9, 9);
  // Reta e arco passam do quadrado de propósito, para saírem cortados rente à borda.
  if (shape === "reta") path(m, curve((t) => ({ x: -13 + 26 * t, z: 13 - 26 * t })));
  // Um S bem marcado, para não se confundir com a reta.
  if (shape === "curva") path(m, curve((t) => {
    const u = 1 - t;
    return { x: -9 * u * u * u + 9 * u * u * t - 9 * u * t * t + 9 * t * t * t, z: 5 * (u * u * (u + 3 * t) - t * t * (t + 3 * u)) };
  }));
  if (shape === "arco") path(m, curve((t) => {
    const a = (t * 1.4 - 0.2) * (Math.PI / 2);
    return { x: -9 + 12 * Math.sin(a), z: -9 + 12 * Math.cos(a) };
  }));
  if (shape === "rotatoria") {
    for (const a of [0, 1, 2, 3]) {
      const [c, s] = [Math.cos((a * Math.PI) / 2), Math.sin((a * Math.PI) / 2)];
      path(m, curve((t) => ({ x: c * (5 + 4 * t), z: s * (5 + 4 * t) })));
    }
    path(m, curve((t) => ({ x: 5 * Math.cos(t * Math.PI * 2), z: 5 * Math.sin(t * Math.PI * 2) })));
    return { mesh: m, edge: 9 };
  }
  return { mesh: m, extra: [tree(-5.5, -5.5, 0.7), tree(6, 5.5, 0.6)], edge: 9 };
}

export type Action = "via" | "trocar" | "faixa" | "copiar" | "demolir" | "cena";

function house(m: Mesher, x: number, z: number, wall: string) {
  m.place(x, z);
  m.box(0, 0, 0, 5, 3.2, 4.4, wall);
  m.roof(0, 3.2, 0, 5.6, 2, 5, 1.2, "#a8503a", wall);
  m.box(-1.1, 0, 2.22, 1.1, 2, 0.1, "#5a3a2a");
  m.box(1.2, 1, 2.22, 1.5, 1.2, 0.1, "#2f4450");
  m.place();
}

function actionModel(a: Action): Model {
  const m = new Mesher();
  const extra: Part[] = [];
  ground(m, 8, 7);
  const cone = (x: number, z: number) => {
    m.box(x, 0.2, z, 1.3, 0.2, 1.3, "#2b2d30");
    m.rod(x, 0.4, z, 0.5, 0.08, 1.7, "#e8641c", 10);
    m.rod(x, 1.05, z, 0.31, 0.23, 0.35, "#f6f3ea", 10);
  };
  if (a === "via") {
    strip(m, "rua", 8);
    cone(4.5, 2.2);
    cone(6, -0.4);
    m.box(-4, 0.2, 2.4, 0.25, 1.4, 0.25, "#d9d4c8");
    m.box(-4, 1.3, 1, 0.2, 0.6, 3, "#f0a92a");
  } else if (a === "trocar") {
    strip(m, "rua-unica", 8, 0, 3.4);
    strip(m, "avenida-unica", 8, 0, -3);
    extra.push(car(-2, 4.7, 0, "hatch"), car(2.5, -4.4, Math.PI));
    m.box(0, 1.9, 0.6, 0.5, 0.5, 3.6, "#f0a92a");
    for (const s of [-1, 1]) m.tri([-1, 2.4, 0.6 + s * 1.6], [0, 2.4, 0.6 + s * 3.4], [1, 2.4, 0.6 + s * 1.6], "#f0a92a");
  } else if (a === "faixa") {
    strip(m, "rua-unica", 8, 0, -1.4);
    m.box(0, 0.08, 3.4, 16, 0.18, 2.6, "#2f9e68");
    for (let x = -7; x < 7; x += 3.2) m.box(x + 0.9, 0.27, 2.1, 1.8, 0.04, 0.2, WHITE);
    extra.push(car(-1, -2.7));
  } else if (a === "copiar") {
    for (const [x, z] of [[-3, -2.6], [3, 2.6]]) {
      m.box(x, 0.05, z, 8.4, 0.3, 7.4, "#e8e4d8");
      m.box(x, 0.35, z, 7.6, 0.15, 3.8, ASPHALT);
      m.box(x, 0.5, z, 7.6, 0.04, 0.22, YELLOW);
      house(m, x - 1, z - 3, "#d8c9a8");
    }
  } else if (a === "demolir") {
    m.box(0, 0.05, 0, 14, 0.15, 9, ASPHALT);
    // Trator de esteira amarelo, com a lâmina.
    for (const s of [-1, 1]) m.box(-0.5, 0.2, s * 2.2, 7, 1.4, 1.2, "#2b2d30", "#3d4044");
    m.box(-0.5, 1, 0, 6, 1.6, 3.4, "#f0b01c", "#ffc83c");
    m.box(-2, 2.6, 0, 2.6, 2.4, 2.8, "#2f4450", "#f0b01c");
    m.box(-2, 5, 0, 3, 0.35, 3.2, "#f0b01c");
    m.box(1.6, 2.6, 0.8, 0.4, 1.8, 0.4, "#3a3d40");
    m.box(4.6, 0.2, 0, 0.7, 2.6, 6.6, "#f0b01c", "#ffc83c");
    m.box(3.4, 0.9, 0, 2, 0.4, 2.4, "#3a3d40");
    const r = rng(8);
    for (let i = 0; i < 7; i++) m.box(6 + r() * 1.5, 0.2, -3 + r() * 6, 0.5 + r(), 0.4 + r() * 0.7, 0.5 + r(), "#9b948a");
  } else {
    house(m, -2.5, -1, "#e6d3ac");
    extra.push(tree(3.5, -2, 0.95, "mangueira"), tree(4.5, 3, 0.7, "ipe"), tree(-5, 4, 0.6));
  }
  return { mesh: m, extra };
}

function brushModel(b: Brush): Model {
  const m = new Mesher();
  const extra: Part[] = [];
  ground(m, 8, 8);
  if (b === "cidade") {
    house(m, -3.5, 3, "#d9b79a");
    for (const [x, z, h, wall] of [[-2, -3, 11, "#dcd3c4"], [4, -1, 8, "#b9c4c6"], [3, 5, 4.5, "#e4c9b0"]] as const) {
      m.box(x, 0, z, 4, h, 4, wall, "#b8ae9e");
      for (let y = 1; y < h - 1; y += 2) m.box(x, y, z, 4.1, 1, 4.1, "#3e5560");
    }
  } else if (b === "rodovia") {
    strip(m, "rodovia", 8);
    for (const z of [-6.6, 6.6]) m.rod(-3, 0, z, 0.25, 0.2, 7, "#8c8f8c", 8);
    m.box(-3, 6.6, 0, 0.35, 0.35, 13.4, "#8c8f8c");
    m.box(-3, 4.6, 2.8, 0.25, 2.6, 5.4, "#0f6b43");
    m.box(-2.86, 5.6, 2.8, 0.05, 0.35, 3.8, WHITE);
    extra.push(car(2, 3.4), car(4, -2, Math.PI, "hatch"));
  } else if (b === "rio") {
    const line = curve((t) => ({ x: -8 + 16 * t, z: Math.sin(t * Math.PI * 2) * 2.6 }));
    m.ribbon(line, -3.8, 3.8, 0.04, "#b5a07a");
    m.ribbon(line, -2.9, 2.9, 0.08, WATER);
    m.ribbon(line.slice(6, 14), -0.6, -0.3, 0.12, "#9cc4be");
    m.ribbon(line.slice(20, 28), 0.5, 0.8, 0.12, "#9cc4be");
    extra.push(tree(-4, -5.5, 0.7), tree(4, 5.5, 0.6, "palmeira"));
  } else if (b === "arvores") {
    extra.push(tree(-4, -2, 1, "mata"), tree(3, -3.5, 0.9, "mangueira"), tree(0, 3, 1.1, "ipe"), tree(5, 3, 0.7, "palmeira"), tree(-5, 4.5, 0.6));
  } else {
    extra.push(tree(-3.5, -3, 0.8), tree(3.5, 3.5, 0.7, "mangueira"));
    // Xis vermelho por cima.
    for (const s of [-1, 1]) {
      const [a, b1, c, d]: P3[] = [[-6, 4, s * -5], [-5, 4, s * -6.2], [6, 4, s * 5], [5, 4, s * 6.2]];
      m.quad(a, b1, c, d, "#d0332a");
      m.quad(d, c, b1, a, "#d0332a");
    }
  }
  return { mesh: m, extra };
}

const ART_W = 312, ART_H = 140;

/** Cotas por cima do corte: quanto sobe ou desce, e o comprimento de uma rampa. */
function measures(h: Height, on: (p: P3) => [number, number]) {
  const ramp = rampLength(h);
  const tag = (x: number, y: number, text: string) => {
    const w = text.length * 6 + 12;
    const cx = Math.max(w / 2 + 4, Math.min(ART_W - w / 2 - 4, x));
    return `<rect x="${cx - w / 2}" y="${y - 8}" width="${w}" height="16" rx="8" fill="#fffbf3" stroke="#0003"/><text x="${cx}" y="${y + 3.8}" text-anchor="middle">${text}</text>`;
  };
  const line = (d: string) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#d24d10" stroke-width="1.8" stroke-linecap="round"/>`;
  // A altura fica na frente da pista; o comprimento, na terra logo abaixo da rampa.
  const front = h > 0 ? DECK_HALF : 3.5;
  const [x, top] = on([8, Math.max(0, h * LIFT), front]);
  const [, bottom] = on([8, Math.min(0, h * LIFT), front]);
  const base = h > 0 ? -1.7 : h * LIFT - 1.5;
  const face = h > 0 ? 6 : 3.5;
  const [a, ay] = on([-FLAT - ramp, base, face]);
  const [b, by] = on([-FLAT, base, face]);
  return line(`M${x} ${top}V${bottom}M${x - 4} ${top}h8M${x - 4} ${bottom}h8`)
    + line(`M${a} ${ay - 4}v8M${a} ${ay}L${b} ${by}M${b} ${by - 4}v8`)
    + tag(x + 27, (top + bottom) / 2, `${Math.abs(h) * RISE} m`)
    // Rampa curta não comporta o número em cima da cota: ele vai para o lado.
    + tag(b - a < 90 ? b + 44 : (a + b) / 2, b - a < 90 ? by : (ay + by) / 2, `rampa ${rampOf(h)} m`);
}

export type Thumbs = {
  road(cls: Cls): string;
  height(h: Height): string;
  shape(s: Shape): string;
  action(a: Action): string;
  brush(b: Brush): string;
  /** Ilustrações grandes dos pop-ups. */
  profile(h: Height): string;
  wide(cls: Cls): string;
};

/** Devolve quem tira as fotos, ou null se o navegador não der um segundo 3D; `done` solta a placa de vídeo. */
export function studio(): (Thumbs & { done(): void }) | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const sun = new DirectionalLight("#fff0d6", 3);
  sun.position.set(-18, 34, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(512);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.1;
  scene.add(sun, new HemisphereLight("#d6e8fa", "#837a5c", 1.9));
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const paint = textured("obra", { vertexColors: true, roughness: 0.9, side: DoubleSide, shadowSide: DoubleSide });

  /** `over` recebe onde um ponto do modelo caiu na foto, para desenhar as medidas por cima. */
  const shoot = ({ mesh, extra = [], edge }: Model, w: number, h: number, dir: [number, number, number], over?: (on: (p: P3) => [number, number]) => string) => {
    const meshes = [{ geometry: mesh.build() } as Part, ...extra].map((p) => {
      const o = new Mesh(p.geometry, paint);
      if (p.at) o.position.set(...p.at);
      o.rotation.y = p.turn ?? 0;
      o.scale.setScalar(p.scale ?? 1);
      o.castShadow = o.receiveShadow = true;
      o.updateMatrixWorld();
      scene.add(o);
      return o;
    });
    // Enquadra o modelo inteiro, com uma folga pequena.
    const box = new Box3();
    for (const o of meshes) box.expandByObject(o);
    renderer.clippingPlanes = [];
    if (edge) {
      box.min.set(-edge, box.min.y, -edge);
      box.max.set(edge, box.max.y, edge);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) renderer.clippingPlanes.push(new Plane(new Vector3(x, 0, z), edge + 0.001));
    }
    const mid = box.getCenter(new Vector3());
    camera.position.copy(mid).addScaledVector(new Vector3(...dir).normalize(), 100);
    camera.lookAt(mid);
    camera.updateMatrixWorld();
    const seen = new Box3();
    for (let i = 0; i < 8; i++) seen.expandByPoint(new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse));
    const [cx, cy] = [(seen.min.x + seen.max.x) / 2, (seen.min.y + seen.max.y) / 2];
    const half = Math.max((seen.max.x - seen.min.x) / 2, ((seen.max.y - seen.min.y) / 2) * (w / h)) * 1.02;
    Object.assign(camera, { left: cx - half, right: cx + half, top: cy + (half * h) / w, bottom: cy - (half * h) / w });
    camera.updateProjectionMatrix();
    renderer.setSize(w * 3, h * 3, false);
    renderer.render(scene, camera);
    const notes = over?.((p) => {
      const v = new Vector3(...p).project(camera);
      return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    });
    const url = renderer.domElement.toDataURL();
    for (const o of meshes) {
      scene.remove(o);
      o.geometry.dispose();
    }
    const img = `<img src="${url}" width="${w}" height="${h}" alt="">`;
    return notes ? `${img}<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${notes}</svg>` : img;
  };

  return {
    road: (cls) => shoot(roadModel(cls), 66, 44, [-0.75, 0.85, 1]),
    height: (h) => shoot(heightModel(h), 34, 44, [-0.35, 0.3, 1]),
    shape: (s) => shoot(shapeModel(s), 44, 30, [-0.25, 1.1, 0.8]),
    action: (a) => shoot(actionModel(a), 36, 28, [-0.6, 0.8, 1]),
    brush: (b) => shoot(brushModel(b), 40, 30, [-0.5, 0.9, 1]),
    profile: (h) => shoot(profileModel(h), ART_W, ART_H, [-0.1, 0.36, 1], h ? (on) => measures(h, on) : undefined),
    wide: (cls) => shoot(roadModel(cls, 17), ART_W, ART_H, [-0.35, 0.8, 1]),
    done() {
      paint.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
