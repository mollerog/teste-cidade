import { Mesher } from "./mesher";
import {
  AVE_HALF, BOARD, CORNER, Crossing, LANE, Path, SIDE_HALF, STOP_GAP, sideCentre, smoothStub,
  type ArmId, type Side, type V,
} from "./sim";

const C = {
  walk: "#c9bda6",
  kerb: "#e6dcc8",
  road: "#474a50",
  roadSide: "#505257",
  white: "#f2eee2",
  yellow: "#f0b62e",
};
const WALK = 2.3;
const Y = { walk: 0.14, kerb: 0.17, road: 0.2, mark: 0.235 };

/** Ruas de bairro que já existem e encostam na avenida. Não geram trânsito. */
export const LOCALS: { x: number; side: Side }[] = [
  { x: -84, side: "sul" },
  { x: -72, side: "norte" },
  { x: 76, side: "norte" },
  { x: 86, side: "sul" },
];

export const sgn = (s: Side) => (s === "norte" ? -1 : 1);

function layers(m: Mesher, line: V[], half: number, tone: string) {
  m.ribbon(line, -half - WALK, half + WALK, Y.walk, C.walk);
  m.ribbon(line, -half - 0.28, half + 0.28, Y.kerb, C.kerb);
  m.ribbon(line, -half, half, Y.road, tone);
}

/** Esquinas arredondadas: o asfalto das duas vias vira uma peça só. */
function corners(m: Mesher, x: number, side: Side) {
  const sz = sgn(side);
  for (const sx of [-1, 1]) {
    for (const [grow, y, tone] of [[WALK, Y.walk, C.walk], [0.28, Y.kerb, C.kerb], [0, Y.road, C.road]] as const) {
      const r = CORNER - grow;
      const pts: V[] = [{ x: x + sx * (SIDE_HALF + grow - 0.05), z: sz * (AVE_HALF + grow - 0.05) }];
      for (let i = 0; i <= 12; i++) {
        const t = (i / 12) * (Math.PI / 2);
        pts.push({
          x: x + sx * (SIDE_HALF + CORNER - Math.cos(t) * r),
          z: sz * (AVE_HALF + CORNER - Math.sin(t) * r),
        });
      }
      m.poly(pts, y, tone);
    }
  }
}

/** Retângulo no chão, medido a partir do cruzamento (d) e do eixo (lat, positivo à direita de quem sai). */
function patch(m: Mesher, out: Path, d0: number, d1: number, l0: number, l1: number, color: string) {
  const a = out.at(d0);
  const b = out.at(d1);
  const k = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const t = { x: (b.x - a.x) / k, z: (b.z - a.z) / k };
  const at = (p: V, l: number): V => ({ x: p.x - t.z * l, z: p.z + t.x * l });
  m.poly([at(a, l0), at(a, l1), at(b, l1), at(b, l0)], Y.mark, color);
}

function arrow(m: Mesher, out: Path, d: number, lat: number, turns: ("reto" | "direita" | "esquerda")[]) {
  const o = out.at(d);
  const e = out.at(d + 1);
  const k = Math.hypot(e.x - o.x, e.z - o.z) || 1;
  // f aponta para o cruzamento; r é a direita do motorista.
  const f = { x: (o.x - e.x) / k, z: (o.z - e.z) / k };
  const r = { x: -f.z, z: f.x };
  const at = (fw: number, rt: number): V => ({
    x: o.x + r.x * lat + f.x * fw + r.x * rt,
    z: o.z + r.z * lat + f.z * fw + r.z * rt,
  });
  const draw = (...pts: [number, number][]) => m.poly(pts.map(([a, b]) => at(a, b)), Y.mark, C.white);
  draw([-2.6, -0.14], [-2.6, 0.14], [0.6, 0.14], [0.6, -0.14]);
  if (turns.includes("reto")) {
    draw([0.6, -0.14], [0.6, 0.14], [1.8, 0.14], [1.8, -0.14]);
    draw([1.7, -0.5], [1.7, 0.5], [3, 0]);
  }
  for (const [name, s] of [["direita", 1], ["esquerda", -1]] as const) {
    if (!turns.includes(name)) continue;
    draw([-1.1, 0], [-0.75, 0], [0.5, s * 0.7], [0.15, s * 0.7]);
    draw([-0.25, s * 0.6], [0.95, s * 0.6], [0.35, s * 1.4]);
  }
}

/** Linha que sai do cruzamento pelo braço dado. */
export function armOut(g: Crossing, arm: ArmId): Path {
  const jx = g.jx ?? 0;
  if (arm === "norte" || arm === "sul") return new Path(sideCentre(arm, jx).reverse());
  return new Path([{ x: jx, z: 0 }, { x: arm === "oeste" ? -BOARD.x : BOARD.x, z: 0 }]);
}

export const setbackOf = (arm: ArmId) => (arm === "oeste" || arm === "leste" ? SIDE_HALF : AVE_HALF) + CORNER;

export function roadGeometry(g: Crossing) {
  const m = new Mesher();
  const ave: V[] = [{ x: -BOARD.x, z: 0 }, { x: BOARD.x, z: 0 }];
  layers(m, ave, AVE_HALF, C.road);
  for (const { x, side } of LOCALS) {
    const s = sgn(side);
    const line = [{ x, z: 0 }, { x, z: s * BOARD.z }];
    m.ribbon([{ x, z: s * AVE_HALF }, line[1]], -SIDE_HALF - WALK, SIDE_HALF + WALK, Y.walk, C.walk);
    m.ribbon([{ x, z: s * AVE_HALF }, line[1]], -SIDE_HALF - 0.28, SIDE_HALF + 0.28, Y.kerb, C.kerb);
    m.ribbon([{ x, z: s * (AVE_HALF - 0.4) }, line[1]], -SIDE_HALF, SIDE_HALF, Y.road, C.road);
    corners(m, x, side);
    const out = new Path(line);
    for (let l = -SIDE_HALF + 0.35; l < SIDE_HALF - 0.4; l += 1.05) patch(m, out, 14.6, 17.2, l, l + 0.55, C.white);
    m.dashes(line, 0, 0.16, 2.4, 2.4, Y.mark, C.yellow, 20);
  }

  const gaps: [number, number][] = [];
  const sides = (["norte", "sul"] as Side[]).filter((s) => g.links[s]);
  for (const side of ["norte", "sul"] as Side[]) {
    if (!g.links[side]) {
      const stub = smoothStub(side);
      layers(m, stub, SIDE_HALF, C.road);
      m.dashes(stub, 0, 0.16, 2.4, 2.4, Y.mark, C.yellow);
      continue;
    }
    const line = sideCentre(side, g.jx!);
    const s = sgn(side);
    const flush = [...line.slice(0, -1), { x: g.jx!, z: s * (AVE_HALF - 0.4) }];
    layers(m, flush, SIDE_HALF, C.road);
    corners(m, g.jx!, side);
  }
  if (sides.length) {
    const jx = g.jx!;
    const half = SIDE_HALF + CORNER + STOP_GAP;
    gaps.push([jx - half, jx + half]);
    for (const arm of ["oeste", "leste", ...sides] as ArmId[]) {
      const out = armOut(g, arm);
      const back = setbackOf(arm);
      const isAve = arm === "oeste" || arm === "leste";
      const w = isAve ? AVE_HALF : SIDE_HALF;
      for (let l = -w + 0.35; l < w - 0.4; l += 1.05) patch(m, out, back + 0.9, back + 3.7, l, l + 0.55, C.white);
      // Quem chega anda à esquerda de quem sai.
      patch(m, out, back + STOP_GAP, back + STOP_GAP + 0.45, -w + 0.15, -0.3, C.white);
      const d = back + STOP_GAP + 6;
      if (isAve) {
        const both = sides.length === 2;
        const right: Side = arm === "oeste" ? "sul" : "norte";
        const hasR = sides.includes(right);
        arrow(m, out, d, LANE / 2, both || !hasR ? ["reto", "esquerda"] : ["reto"]);
        arrow(m, out, d, LANE * 1.5, hasR ? ["reto", "direita"] : ["reto"]);
      } else {
        arrow(m, out, d, LANE / 2, sides.length === 2 ? ["reto", "direita", "esquerda"] : ["direita", "esquerda"]);
        m.dashes(out.pts, 0, 0.16, 2.4, 2.4, Y.mark, C.yellow, back + STOP_GAP);
      }
    }
  }
  // Linhas da avenida, interrompidas no cruzamento.
  const [g0, g1] = gaps[0] ?? [0, 0];
  for (const [a, b] of [[-BOARD.x, g0], [g1, BOARD.x]]) {
    const line = [{ x: a, z: 0 }, { x: b, z: 0 }];
    m.ribbon(line, -0.28, -0.12, Y.mark, C.yellow);
    m.ribbon(line, 0.12, 0.28, Y.mark, C.yellow);
    for (const l of [-LANE, LANE]) m.dashes(line, l, 0.15, 3, 4.5, Y.mark, C.white);
  }
  return m.build();
}

export function ghostGeometry(line: V[], color: string) {
  const m = new Mesher();
  m.ribbon(line, -SIDE_HALF, SIDE_HALF, 0.5, color);
  m.ribbon(line, -SIDE_HALF - 0.5, -SIDE_HALF, 0.52, "#fff6dd");
  m.ribbon(line, SIDE_HALF, SIDE_HALF + 0.5, 0.52, "#fff6dd");
  return m.build();
}
