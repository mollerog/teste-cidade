import { add, bezier, cross, crossings, dist, dot, lerp, minRadius, neg, Path, right, unit, type V } from "./geo";
import { clash, routePath } from "./junction";
import { branchOff, OPEN, type Side, type Strip } from "./tools/branch";
import { RAIL } from "./rails";
import { Relief } from "./relief";
import { BUILD, waysOf, WORLD, type Base, type Cls, type Height, type Level, type Place } from "./levels";

export const LANE = 3.3;
type Spec = {
  name: string;
  group: "Rua" | "Avenida" | "Rodovia";
  /** Faixas no sentido em que a via foi desenhada e no sentido contrário. */
  lanes: [number, number];
  /** Meia largura do canteiro central. */
  median: number;
  speed: number;
  /** Milhares de reais por metro. */
  rate: number;
  /** Menor raio de curva. */
  tight: number;
};
const BASE: Record<Base, Spec> = {
  rua: { name: "Mão dupla", group: "Rua", lanes: [1, 1], median: 0, speed: 10.5, rate: 4, tight: 9 },
  "rua-unica": { name: "Mão única", group: "Rua", lanes: [1, 0], median: 0, speed: 10.5, rate: 2.5, tight: 8 },
  avenida: { name: "2 + 2", group: "Avenida", lanes: [2, 2], median: 0, speed: 14, rate: 8, tight: 15 },
  "avenida-canteiro": { name: "Com canteiro", group: "Avenida", lanes: [2, 2], median: 1.7, speed: 16, rate: 9.5, tight: 17 },
  "avenida-unica": { name: "Única, 2 faixas", group: "Avenida", lanes: [2, 0], median: 0, speed: 14, rate: 4.5, tight: 13 },
  "avenida-tripla": { name: "Única, 3 faixas", group: "Avenida", lanes: [3, 0], median: 0, speed: 14, rate: 6.5, tight: 15 },
  rodovia: { name: "2 + 2", group: "Rodovia", lanes: [2, 2], median: 1, speed: 22, rate: 10, tight: 26 },
  "rodovia-larga": { name: "3 + 3", group: "Rodovia", lanes: [3, 3], median: 1, speed: 22, rate: 14.5, tight: 28 },
  alca: { name: "Alça", group: "Rodovia", lanes: [1, 0], median: 0, speed: 14, rate: 2.5, tight: 12 },
  "rodovia-unica": { name: "Única, 2 faixas", group: "Rodovia", lanes: [2, 0], median: 0, speed: 22, rate: 6, tight: 24 },
  "rodovia-tripla": { name: "Única, 3 faixas", group: "Rodovia", lanes: [3, 0], median: 0, speed: 22, rate: 8.5, tight: 26 },
  "rodovia-quadrupla": { name: "Única, 4 faixas", group: "Rodovia", lanes: [4, 0], median: 0, speed: 22, rate: 11, tight: 28 },
};
export const baseOf = (c: Cls) => c.split("~")[0] as Base;
/** Números depois do til: faixas de ida, de volta e as que saíram pela esquerda. */
const tuned = (c: Cls) => c.split("~")[1]?.split("-").map(Number);
/** Faixas que esta via de mão única já perdeu pela esquerda. */
export const lostLeft = (c: Cls) => tuned(c)?.[2] ?? 0;
const made = new Map<string, Spec>();
/** Os tipos do menu e, sob demanda, as variações com faixa a mais ou a menos. */
export const SPEC = new Proxy(BASE, {
  get(menu, key) {
    const c = String(key);
    if (c in menu) return menu[c as Base];
    if (!made.has(c)) {
      const spec = menu[baseOf(c as Cls)];
      const lanes = tuned(c as Cls)?.slice(0, 2) as [number, number] | undefined;
      if (!spec || !lanes) return undefined;
      made.set(c, { ...spec, lanes, rate: (spec.rate * (lanes[0] + lanes[1])) / (spec.lanes[0] + spec.lanes[1]) });
    }
    return made.get(c);
  },
}) as Record<Cls, Spec>;
/** Quantas faixas cabem em cada sentido: a rodovia de mão única vai até quatro, o resto até três. */
export const maxLanes = (c: Cls) => (SPEC[c].group === "Rodovia" && !BASE[baseOf(c)].lanes[1] && baseOf(c) !== "alca" ? 4 : 3);
/** O mesmo tipo de via com outras faixas. O eixo não sai do lugar: a faixa a mais cresce só para fora, e `lost` conta as que saíram pela esquerda. */
export function withLanes(c: Cls, lanes: [number, number], lost = lostLeft(c)): Cls {
  if (lost) return `${baseOf(c)}~${lanes[0]}-${lanes[1]}-${lost}`;
  return BASE[baseOf(c)].lanes.join() === lanes.join() ? baseOf(c) : `${baseOf(c)}~${lanes[0]}-${lanes[1]}`;
}
/** Via principal de rodovia; a alça é só o acesso. */
export const isHighway = (c: Cls) => SPEC[c].group === "Rodovia" && baseOf(c) !== "alca";
export const isFast = (c: Cls) => SPEC[c].group === "Rodovia";
export const oneWay = (c: Cls) => SPEC[c].lanes[1] === 0;
/** Pista principal de rodovia de mão dupla: a alça não a cruza pela esquerda. */
const mainRoad = (c: Cls) => baseOf(c) === "rodovia" || baseOf(c) === "rodovia-larga";
/** Do eixo até as bordas, à esquerda e à direita do desenho. Na mão dupla o eixo é a divisa; na única, o meio da via original, e a borda esquerda pode até passar dele. */
export function sidesOf(c: Cls): [number, number] {
  const { lanes: [go, back], median } = SPEC[c];
  if (back) return [median + back * LANE, median + go * LANE];
  const was = BASE[baseOf(c)];
  // Mão dupla que perdeu um sentido: o outro continua do seu lado da divisa.
  const left = (was.lanes[1] ? -was.median : (was.lanes[0] * LANE) / 2) - lostLeft(c) * LANE;
  return [left, go * LANE - left];
}
/** Da borda mais distante até o eixo. */
export const halfOf = (c: Cls) => Math.max(...sidesOf(c));
/** Do eixo da via ao meio da faixa, para a direita de quem anda nela; 0 é a faixa da esquerda. */
export const laneAt = (c: Cls, lane: number) => (oneWay(c) ? LANE * (lane + 0.5) - sidesOf(c)[0] : SPEC[c].median + LANE * (lane + 0.5));
/** Numa emenda, quantas faixas a contagem de `b` está atrás da de `a`, porque uma delas perdeu faixa pela esquerda. */
export const laneShift = (a: Cls, b: Cls) => (baseOf(a) === baseOf(b) ? Math.round((laneAt(a, 0) - laneAt(b, 0)) / LANE) : 0);
/** Quanto o metro encarece em cada altura. */
export const TIMES: Record<Height, number> = { [-3]: 7, [-2]: 5, [-1]: 3, 0: 1, 1: 2, 2: 3, 3: 4 } as Record<Height, number>;
export const minCurve = (p: Path) => minRadius(p.pts);
/** Ângulo com que a alça encosta na via. */
const RAMP_ANGLE = 0.92;
/** A rotatória é sempre de mão única, com as faixas de um sentido da via escolhida. */
export const ringOf = (c: Cls): Cls => (["rua-unica", "avenida-unica", "avenida-tripla"] as const)[Math.min(3, SPEC[c].lanes[0]) - 1];
/** Raio com que a rotatória começa; ela abre sozinha quando as entradas pedem mais. */
export const ringMin = (c: Cls) => 4 + 2 * Math.min(3, SPEC[c].lanes[0]);
/** Quantos metros de raio ela pode ganhar para receber uma via. */
const RING_GROW = 16;
const SHORT = "Curta demais.";
const NO_DOOR = "Não cabe outra entrada aqui, nem abrindo mais a rotatória.";
const RING_TIGHT = "Rotatória pequena para tantas entradas. Aumente o raio.";
/** Menor trecho de pista entre duas entradas da rotatória. */
const RING_STRETCH = 3;
export const RING_MAX = 60;
const TIGHT = "Curva fechada demais.";
/** Raio que o carro faz ao sair de uma via para outra, no meio da faixa de fora. */
const TURN_R = 6;
/** Uma via de mão única não sai nem chega mais virada que isto em relação aos carros: dali em diante ninguém faz a curva. */
const TURN_MAX = (110 * Math.PI) / 180;
/** Menor raio que um carro consegue fazer na conversão. */
const CAR_R = 4.5;
const SHARP = "Ângulo fechado demais para o carro virar. Abra mais, ou use a Curva para fazer o retorno.";
const WATER_TIMES = 2.4;
export const STOP_GAP = 4.6;
/** Da boca do cruzamento até a linha de parada; dentro da rotatória não há faixa de pedestre, então a linha fica mais perto. */
export const gapOf = (a: Arm) => a.gap;
/** Onde os carros de um sentido entram no cruzamento, ou saem dele. */
export const cutOf = (a: Arm, arriving = true) => (arriving ? a.clear?.in : a.clear?.out) ?? a.setback;
/** Trecho plano na ponta do elevado, para o cruzamento caber; já conta dentro da rampa. */
export const LEAD = 16;
/** Metros que cada nível sobe ou desce. */
export const RISE = 5;
/** Inclinação máxima de ponte e túnel: quanto sobe por metro andado, no trecho mais forte da rampa. */
export const MAX_GRADE = 0.12;
/** Parte de cada ponta da subida em que a inclinação vai entrando ou saindo, para não ter quina. */
const EASE = 1 / 6;
/** Metros de subida por nível para a ponte não passar da inclinação máxima. */
const CLIMB = Math.round(RISE / (1 - EASE) / MAX_GRADE);
/** Da ponta da via até chegar na altura do nível: o trecho plano e a subida; no túnel, a boca e a descida. */
export const rampOf = (h: number) => (h ? (h > 0 ? LEAD : PORTAL) + CLIMB * Math.abs(h) : 0);
/** Subida ou descida, de 0 a 1: inclinação constante no meio, arredondada nas pontas. */
const incline = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  const edge = (d: number) => (d * d) / (2 * EASE * (1 - EASE));
  if (k < EASE) return edge(k);
  return k > 1 - EASE ? 1 - edge(1 - k) : (k - EASE / 2) / (1 - EASE);
};
/** Menor via que cabe no nível: uma rampa em cada ponta e um respiro no meio. */
export const spanOf = (h: number) => 2 * rampOf(h) + 6;
/** Diferença de altura para uma via passar pela outra: o caminhão mais a laje. */
const CLEAR = 4.4;
/** Distância da ponta até a boca do túnel. */
export const PORTAL = 24;

export type Mode = "livre" | "preferencia" | "pare" | "semaforo";
export type Rule = "segue" | "cede" | "para";
export type Phase = { green: number; open: string[] };
/**
 * Ajustes finos do cruzamento. Chave de braço: id da via + ponta ("12a");
 * chave de faixa: braço + número da faixa ("12a0", a 0 é a de dentro).
 */
export type Custom = {
  /** Braços que existiam quando o ajuste foi feito; se mudam, ele é descartado. */
  arms: string;
  routes: Record<string, string[]>;
  rules: Record<string, Rule>;
  /** Regra só de um movimento da entrada ("12a:direita"); vale mais que a da faixa e que a luz. */
  moves?: Record<string, Rule>;
  phases: Phase[] | null;
};
export const YELLOW = 3;
export const ALL_RED = 1;
export const MAX_PHASES = 4;
export type Node = {
  id: number;
  x: number;
  z: number;
  place?: string;
  fixed?: boolean;
  /** Esquina de rua de bairro, sem controle e sem trânsito próprio. */
  deco?: boolean;
  mode: Mode;
  green: [number, number];
  /** Troca qual via é a principal. */
  flip: boolean;
  /** Saída que usa todas as faixas do sentido: é um cruzamento de verdade, e não uma saída rente. */
  open?: boolean;
  custom?: Custom;
  /** Semáforo ou placa: metros para trás da linha normal e de que lado da pista. */
  stop?: Record<string, { back: number; left: boolean }>;
  /** Segundos de atraso do ciclo, para acertar um cruzamento com o outro. */
  delay?: number;
};
export type Edge = { id: number; a: number; b: number; pts: V[]; cls: Cls; level: Height; fixed?: boolean; deco?: boolean; cost: number; /** Trechos da mesma rotatória têm o mesmo número. */ ring?: number };
export type State = { nodes: Node[]; edges: Edge[]; next: number };
export type Arm = { edge: Edge; atA: boolean; out: Path; dir: V; half: number; /** Do eixo às bordas, à esquerda e à direita de quem sai. */ left: number; right: number; setback: number; /** Numa saída lateral só um dos sentidos recua mais do que o asfalto. */ clear?: { in?: number; out?: number }; /** Recuo que cresceu só para a curva do carro: até quanto pode voltar se faltar via. */ least?: number; /** Da linha de parada até o cruzamento. */ gap: number; angle: number; /** Saída ou entrada lateral: de onde a calçada de cada lado existe, e se ela chega a se separar da via. */ spur?: { outer: number; inner: number; apart: boolean } };
/** Saída ou entrada lateral: quem chega, quem segue ao lado dela e a própria via nova; `f` é o rumo dos carros. */
export type Spur = { kid: Arm; along: Arm; other: Arm; f: V; leaving: boolean };
/** Régua da saída lateral, que acompanha a curva da via principal: x para a frente, no lado da via nova, e y para fora. */
export function spurFrame(net: Net, { along, other, leaving }: Spur) {
  const [next, back] = [net.reach(along), net.reach(other)];
  const way = leaving ? 1 : -1;
  const axis = (x: number) => {
    const [path, k] = x < 0 ? [back, -1] : [next, 1];
    const s = Math.abs(x);
    const t = path.dir(Math.min(s, path.length));
    const d = { x: t.x * k, z: t.z * k };
    return { p: add(path.at(s), t, Math.max(0, s - path.length)), d, r: right({ x: d.x * way, z: d.z * way }) };
  };
  return {
    at: (x: number, y: number): V => { const { p, r } = axis(x); return add(p, r, y); },
    across: (p: V) => {
      const [a, b] = [next.nearest(p), back.nearest(p)];
      let x = a.d <= b.d ? a.s : -b.s;
      const { p: q, d, r } = axis(x);
      const off = { x: p.x - q.x, z: p.z - q.z };
      // Depois do fim da via, a régua segue reta.
      if (x === next.length || x === -back.length) x += dot(off, d);
      return { x, y: dot(off, r) };
    },
  };
}
export type Turn = "reto" | "direita" | "esquerda";
type Move = { from: Arm; to: Arm; turn: Turn; lane: number; outLanes: number[] };
/** Uma faixa de chegada ligada a uma faixa de saída. */
export type Route = { from: Arm; lane: number; to: Arm; outLane: number; turn: Turn; key: string; outKey: string };
export const armKey = (a: Arm) => `${a.edge.id}${a.atA ? "a" : "b"}`;
/** Faixas que chegam ao cruzamento por este braço e faixas que saem por ele. */
export const lanesIn = (a: Arm) => SPEC[a.edge.cls].lanes[a.atA ? 1 : 0];
export const lanesOut = (a: Arm) => SPEC[a.edge.cls].lanes[a.atA ? 0 : 1];
export const signature = (arms: Arm[]) => arms.map((a) => `${armKey(a)}:${a.edge.cls}`).sort().join();
export const moveKey = (a: Arm, turn: Turn) => `${armKey(a)}:${turn}`;
export const laneKey = (a: Arm, lane: number) => `${armKey(a)}${lane}`;

export type Snap =
  | { kind: "node"; id: number; p: V; side?: Side }
  | { kind: "edge"; id: number; s: number; p: V; side?: Side }
  | { kind: "free"; p: V };
/** Começou numa faixa em que os carros vêm da via nova: ela é construída ao contrário do desenho. */
export const tipOf = (s: Snap): V => (s.kind === "edge" && s.side?.at) || s.p;
export const flips = (s: Snap | null) => s?.kind === "node" && s.side?.k === -1;
export type Plan = { pts: V[]; ok: boolean; why: string; cost: number; meters: number; from: Snap; to: Snap; cls: Cls; level: Height; ring?: { c: V; r: number }; /** Rotatória que precisa abrir para esta via caber. */ wider?: Wider; /** Raio e graus de um arco. */ arc?: { r: number; deg: number }; /** Onde está o problema, em metros desde o começo. */ snag?: number; /** Faixas que a via de onde ela sai, ou onde entra, ganha junto. */ strips?: Strip[] };
export type Wider = { ring: number; r: number; rim: V[]; cls: Cls; /** Ela tinha ajustes de cruzamento, que se perdem. */ tuned: boolean };

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export function turnOf(from: Arm, to: Arm, arms: number): Turn {
  // Retorno: sai pela mesma via em que chegou.
  if (from === to) return "esquerda";
  const head = neg(from.dir);
  const a = Math.atan2(cross(head, to.dir), dot(head, to.dir));
  // Quem nasce ao lado do eixo é saída ou entrada, mesmo quase paralela.
  const aside = dist(from.out.at(0), to.out.at(0)) > 0.5;
  return Math.abs(a) < (aside ? 0.03 : 0.62) || arms === 2 ? "reto" : a > 0 ? "direita" : "esquerda";
}

export type Block = { x: number; z: number; r: number };

/** Curva suave que passa por todos os pontos. */
export function bezierLine(p: V[]): V[] {
  const out: V[] = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 2)], p[i - 1], p[i], p[Math.min(p.length - 1, i + 1)]];
    const c1 = { x: b.x + (c.x - a.x) / 6, z: b.z + (c.z - a.z) / 6 };
    const c2 = { x: c.x - (d.x - b.x) / 6, z: c.z - (d.z - b.z) / 6 };
    out.push(...bezier(b, c1, c2, c, 12).slice(1));
  }
  return out;
}

export class Net {
  nodes = new Map<number, Node>();
  edges = new Map<number, Edge>();
  private next = 1;
  private arms = new Map<number, Arm[]>();
  private paths = new Map<number, Path>();
  readonly river: Path;
  readonly relief: Relief;
  readonly rails: Path[];
  /** Construções que não podem ser atravessadas. */
  blocks: Block[] = [];

  /** Com `scenery`, monta só as ruas do cenário, que não recebem obra nem trânsito. */
  constructor(readonly level: Level, readonly scenery = false) {
    this.river = new Path(bezierLine(level.river.line));
    this.relief = new Relief(level);
    this.rails = (level.rails ?? []).map((r) => new Path(r.line));
    if (scenery) this.seedStreets();
    else {
      this.blocks = level.blocks;
      for (const p of level.places) this.addPlace(p);
    }
    this.layout();
  }

  /** Mapa livre: põe as cidades novas numa obra salva e solta as vias das que saíram. */
  syncPlaces() {
    const lines = this.level.places.map((p) => new Path(p.line));
    // Saída que era mais comprida: encurta, e o resto fica como via do jogador, sem soltar nada.
    this.level.places.forEach((p, i) => {
      const root = [...this.nodes.values()].find((n) => n.place === p.id);
      const e = root && [...this.edges.values()].find((x) => x.a === root.id);
      if (!root || !e) return;
      const path = this.path(e);
      const [from, to] = [path.nearest(p.line[0]), path.nearest(p.line[1])];
      if (from.d > 1 || to.d > 1) return;
      if (from.s > 0.5) {
        e.pts = path.cut(from.s, path.length);
        Object.assign(root, { x: p.line[0].x, z: p.line[0].z });
      }
      // Sobra curta demais não vira via.
      if (this.path(e).length - lines[i].length > 12) this.split(e, lines[i].length);
    });
    // Cidade ou rodovia girada conta como nova: a avenida antiga sai.
    const known = (n: Node) => {
      const i = this.level.places.findIndex((p) => p.id === n.place);
      return i >= 0 && [...this.edges.values()].every((e) => (e.a !== n.id && e.b !== n.id) || lines[i].nearest(this.path(e).at(this.path(e).length / 2)).d < 1);
    };
    for (const n of [...this.nodes.values()]) {
      if (!n.place || known(n)) continue;
      for (const e of [...this.edges.values()]) if (e.a === n.id || e.b === n.id) this.edges.delete(e.id);
      this.nodes.delete(n.id);
    }
    const owned = (p: V) => lines.some((l) => l.nearest(p).d < 1);
    for (const e of this.edges.values()) if (e.fixed && !owned(this.path(e).at(this.path(e).length / 2))) delete e.fixed;
    for (const n of [...this.nodes.values()]) {
      if (n.fixed && !owned(n)) delete n.fixed;
      if (!this.degree(n.id)) this.nodes.delete(n.id);
    }
    for (const p of this.level.places) {
      if ([...this.nodes.values()].some((n) => n.place === p.id)) continue;
      this.addPlace(p);
    }
    this.layout();
  }

  /** A via de um lugar, ou as duas pistas dele. A ponta de fora, onde os carros nascem ou somem, leva o nome do lugar. */
  private addPlace(p: Place) {
    waysOf(p).forEach(({ line, cls }, i) => {
      const end = (v: V, outside: boolean) => this.addNode(v, outside ? { place: p.id, fixed: true } : { fixed: true });
      // A pista de volta é desenhada de dentro para fora.
      const a = end(line[0], !i);
      const b = end(line[line.length - 1], !!i);
      this.addEdge(a.id, b.id, line, cls, 0, { fixed: true });
    });
  }

  /** A obra salva ainda começa das vias que os lugares entregam hoje? Se a missão mudou, ela não serve mais. */
  fits(state: State) {
    const nodes = new Map(state.nodes.map((n) => [n.id, n]));
    return this.level.places.every((p) => {
      const ways = waysOf(p);
      const roots = state.nodes.filter((n) => n.place === p.id);
      return roots.length === ways.length && ways.every(({ line, cls }, i) => {
        const at = line[i ? line.length - 1 : 0];
        const root = roots.find((n) => nodes.has(n.id) && dist(n, at) < 1);
        return !!root && state.edges.some((e) => (i ? e.b : e.a) === root.id && baseOf(e.cls) === baseOf(cls));
      });
    });
  }

  private seedStreets() {
    if (this.level.free) return;
    const lines: { a: V; b: V; cls: Cls }[] = [
      ...this.level.streets.map((s) => ({ a: s.from, b: s.to, cls: s.cls ?? ("rua" as Cls) })),
      ...this.level.places.flatMap(waysOf).map(({ line, cls }) => {
        // A pista de volta vem desenhada ao contrário; no cenário, o sentido dela se mantém.
        const out = Math.hypot(line[0].x, line[0].z) < Math.hypot(line[line.length - 1].x, line[line.length - 1].z);
        const [root, end] = out ? [line[line.length - 1], line[0]] : [line[0], line[line.length - 1]];
        const back = unit(end, root);
        // Da divisa da obra até a beira da maquete.
        let d = 0;
        while (Math.abs(end.x + back.x * d) < BUILD.x && Math.abs(end.z + back.z * d) < BUILD.z) d += 0.25;
        let far = d;
        while (Math.abs(end.x + back.x * far) < WORLD.x && Math.abs(end.z + back.z * far) < WORLD.z) far += 0.25;
        const [near, edge] = [add(end, back, d), add(end, back, far)];
        return oneWay(cls) && !out ? { a: edge, b: near, cls } : { a: near, b: edge, cls };
      }),
    ];
    const at = new Map<string, number>();
    const node = (p: V) => {
      const key = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      if (!at.has(key)) at.set(key, this.addNode(p, { deco: true, fixed: true }).id);
      return at.get(key)!;
    };
    for (const l of lines) {
      const len = dist(l.a, l.b);
      const d = unit(l.a, l.b);
      const cuts = [0, len];
      for (const o of lines) {
        if (o === l) continue;
        // Estica um pouco a outra linha, para encostos em T contarem.
        const od = unit(o.a, o.b);
        const hit = crossings(new Path([add(l.a, d, -0.5), add(l.b, d, 0.5)]), new Path([add(o.a, od, -0.5), add(o.b, od, 0.5)]))[0];
        if (hit) cuts.push(Math.max(0, Math.min(len, hit.sa - 0.5)));
      }
      cuts.sort((x, y) => x - y);
      for (let i = 1; i < cuts.length; i++) {
        if (cuts[i] - cuts[i - 1] < 1) continue;
        const [p, q] = [add(l.a, d, cuts[i - 1]), add(l.a, d, cuts[i])];
        this.addEdge(node(p), node(q), [p, q], l.cls, 0, { fixed: true, deco: true });
      }
    }
  }

  /** Número livre, para marcar uma rotatória nova. */
  freshId() {
    return this.next++;
  }

  private addNode(p: V, extra: Partial<Node> = {}): Node {
    const n: Node = { id: this.next++, x: p.x, z: p.z, mode: "livre", green: [16, 12], flip: false, ...extra };
    this.nodes.set(n.id, n);
    return n;
  }

  private addEdge(a: number, b: number, pts: V[], cls: Cls, level: Height, extra: Partial<Edge> = {}) {
    const e: Edge = { id: this.next++, a, b, pts: pts.map((p) => ({ x: p.x, z: p.z })), cls, level, cost: 0, ...extra };
    this.edges.set(e.id, e);
    return e;
  }

  save(): State {
    return JSON.parse(JSON.stringify({ nodes: [...this.nodes.values()], edges: [...this.edges.values()], next: this.next }));
  }

  load(s: State) {
    const c: State = JSON.parse(JSON.stringify(s));
    // Obras salvas antes dos níveis guardavam o nome da altura.
    const old: Record<string, Height> = { solo: 0, ponte: 1, tunel: -1 };
    for (const e of c.edges) e.level = old[e.level] ?? e.level;
    this.nodes = new Map(c.nodes.map((n) => [n.id, n]));
    this.edges = new Map(c.edges.map((e) => [e.id, e]));
    this.next = c.next;
    this.layout();
  }

  get spent() {
    let sum = 0;
    for (const e of this.edges.values()) sum += e.cost;
    return Math.round(sum);
  }

  path(e: Edge) {
    let p = this.paths.get(e.id);
    if (!p || p.pts !== e.pts) {
      p = new Path(e.pts);
      this.paths.set(e.id, p);
    }
    return p;
  }

  degree(id: number) {
    let n = 0;
    for (const e of this.edges.values()) n += +(e.a === id) + +(e.b === id);
    return n;
  }

  armsOf(id: number) {
    return this.arms.get(id) ?? [];
  }

  /** O caminho do braço, seguindo pela mesma via quando ela foi só dividida logo adiante. */
  reach(arm: Arm): Path {
    let path = arm.out;
    for (let i = 0; i < 6 && path.length < 75; i++) {
      const id = arm.atA ? arm.edge.b : arm.edge.a;
      const end = path.at(path.length);
      const ahead = path.dir(path.length);
      const [on] = this.armsOf(id).filter((a) => a.edge !== arm.edge && dist(a.out.at(0), end) < 0.5 && dot(a.dir, ahead) > 0.97).sort((a, b) => dot(b.dir, ahead) - dot(a.dir, ahead));
      if (!on) break;
      path = new Path([...path.pts, ...on.out.pts.slice(1)]);
      arm = on;
    }
    return path;
  }

  /** Cruzamento que o jogador controla. */
  isJunction(n: Node) {
    return !n.deco && this.armsOf(n.id).length > 2;
  }

  /** Recalcula braços e recuos de todos os cruzamentos. */
  layout() {
    this.arms.clear();
    for (const k of this.paths.keys()) if (!this.edges.has(k)) this.paths.delete(k);
    for (const n of this.nodes.values()) this.arms.set(n.id, []);
    for (const e of this.edges.values()) {
      const p = this.path(e);
      for (const atA of [true, false]) {
        const out = atA ? p : new Path([...e.pts].reverse());
        const dir = unit(out.at(0), out.at(Math.min(7, out.length)));
        const [l, r] = sidesOf(e.cls);
        this.arms.get(atA ? e.a : e.b)!.push({ edge: e, atA, out, dir, half: halfOf(e.cls), left: atA ? l : r, right: atA ? r : l, setback: 0, gap: e.ring ? 1 : STOP_GAP, angle: Math.atan2(dir.z, dir.x) });
      }
    }
    for (const [id, arms] of this.arms) {
      const n = this.nodes.get(id)!;
      const now = signature(arms);
      if (n.custom && n.custom.arms !== now) delete n.custom;
      for (const k of Object.keys(n.stop ?? {})) if (!arms.some((a) => armKey(a) === k)) delete n.stop![k];
      const fork = this.forkAt(n);
      // Na ponta repartida os braços saem lado a lado: quem dá a ordem é o lugar, não o rumo.
      if (fork) for (const a of arms) { const q = a.out.at(10); a.angle = Math.atan2(q.z - n.z, q.x - n.x); }
      arms.sort((a, b) => a.angle - b.angle);
      // Sobrou só uma emenda: sem cruzamento não há placa nem semáforo.
      if (arms.length < 3 && !arms.some((a) => a.edge.ring)) n.mode = "livre";
      if (arms.length !== 3) delete n.open;
      if (arms.length < 2) continue;
      if (arms.length === 2) {
        const [a, b] = arms;
        const phi = Math.acos(Math.max(-1, Math.min(1, dot(a.dir, b.dir))));
        if (phi > 2.9) a.setback = b.setback = a.edge.cls === b.edge.cls ? 1.5 : 9;
        else for (const [x, y] of [[a, b], [b, a]]) x.setback = Math.max(3, (y.half + x.half * Math.cos(phi)) / Math.sin(phi) + 9 / Math.tan(phi / 2));
        continue;
      }
      if (fork) {
        for (const a of arms) a.setback = 9;
        continue;
      }
      const spur = this.spurAt(n);
      if (spur) {
        this.settleSpur(n, spur);
        continue;
      }
      arms.forEach((a, i) => {
        const b = arms[(i + 1) % arms.length];
        const phi = (b.angle - a.angle + Math.PI * 2) % (Math.PI * 2);
        if (phi > 2.8) return;
        // Entrada inclinada de mão única encosta logo, sem um bico comprido.
        const sharp = phi < 1.2 && (oneWay(a.edge.cls) || oneWay(b.edge.cls));
        const fillet = (a.edge.ring || b.edge.ring ? 3.5 : sharp ? 2 : 6.5) / Math.tan(phi / 2);
        const reach = (mine: number, its: number) => Math.min(26, (its + mine * Math.cos(phi)) / Math.sin(phi) + Math.min(fillet, sharp ? 6 : 99));
        // Quem nasce na faixa, e não no eixo, já começa perto da borda.
        const from = (x: Arm) => ({ x: x.out.at(0).x - n.x, z: x.out.at(0).z - n.z });
        const [ea, eb] = [a.right - dot(right(a.dir), from(b)), b.left + dot(right(b.dir), from(a))];
        a.setback = Math.max(a.setback, reach(ea, eb));
        b.setback = Math.max(b.setback, reach(eb, ea));
      });
    }
    // Saída e entrada vizinhas: o espaço que passa do outro nó continua na via depois dele.
    for (const e of this.edges.values()) {
      const ends = [true, false].map((atA) => this.armsOf(atA ? e.a : e.b).find((x) => x.edge === e && x.atA === atA)!);
      if (!ends.every((x) => x?.clear)) continue;
      const long = this.path(e).length;
      for (const [x, y] of [ends, [...ends].reverse()]) for (const way of ["in", "out"] as const) {
        const need = x.clear![way];
        const its = cutOf(y, way === "out");
        if (!need || need + its < long - 1.1) continue;
        // Do mesmo lado, as duas repartem o que há.
        if (its > 6.1) {
          const cut = Math.max(0.6, (long - 1.2) / (need + its));
          x.clear![way] = need * cut;
          y.clear![way === "in" ? "out" : "in"] = its * cut;
          continue;
        }
        x.clear![way] = Math.max(2.1, long - 1.1 - its);
        const spur = this.spurAt(this.nodes.get(y.atA ? e.a : e.b)!);
        const next = spur && (spur.along === y ? spur.other : spur.along);
        if (next && need > long) next.clear = { ...next.clear, [way]: Math.max(next.clear?.[way] ?? 2.1, need - long) };
      }
    }
    this.relax();
  }

  /** Onde a via é curta, o recuo da curva do carro cede até o mínimo. */
  private relax() {
    for (const e of this.edges.values()) for (const atA of [true, false]) {
      const x = this.armsOf(atA ? e.a : e.b).find((a) => a.edge === e && a.atA === atA);
      if (x?.least === undefined) continue;
      const way = x.clear ? (x.clear.in !== undefined ? "in" : "out") : lanesIn(x) ? "in" : "out";
      const free = this.path(e).length - this.trim(e, !atA, way === "out") - (way === "in" ? gapOf(x) : 0) - 1.1;
      const fit = (d: number) => Math.min(d, Math.max(x.least!, free));
      if (x.clear) x.clear[way] = fit(x.clear[way]!);
      else x.setback = fit(x.setback);
    }
  }

  /** Saída ou entrada por um lado só: a via principal passa direto e a nova encosta numa faixa. */
  spurAt(n: Node): Spur | null {
    const arms = this.armsOf(n.id);
    if (arms.length !== 3 || n.open || n.deco || arms.some((a) => a.edge.ring) || this.forkAt(n)) return null;
    // Primeiro quem nasce fora do eixo: numa via de mão única, a continuação dela também passaria por saída.
    const off0 = (x: Arm) => +(dist(x.out.at(0), n) > 0.5);
    for (const kid of [...arms].sort((x, y) => off0(y) - off0(x))) {
      const [a, b] = arms.filter((x) => x !== kid);
      if (!oneWay(kid.edge.cls) || dot(a.dir, b.dir) > -0.9) continue;
      const q = kid.out.at(0);
      const off = { x: q.x - n.x, z: q.z - n.z };
      const own = Math.hypot(off.x, off.z) > 0.5;
      if (own && [a, b].some((x) => dist(x.out.at(0), n) > 0.5)) continue;
      const f = dot(right(a.dir), own ? off : kid.dir) > 0 ? a.dir : b.dir;
      const [next, back] = f === a.dir ? [a, b] : [b, a];
      const leaving = lanesOut(kid) > 0;
      if (!lanesIn(back) || !lanesOut(next)) continue;
      if (!own) {
        // Obras de antes nascem no eixo: só vale se ninguém do outro sentido usa a via nova.
        const all = Object.entries(n.custom?.routes ?? {});
        const mine = armKey(kid);
        const uses = all.flatMap(([k, list]) => list.map((o) => [k.slice(0, -1), o.slice(0, -1)])).filter((x) => x.includes(mine));
        const want = leaving ? [armKey(back), mine] : [mine, armKey(next)];
        if (!uses.length || uses.some((x) => x.join() !== want.join()) || this.lanesIn(n).some((l) => !n.custom!.routes[l.key])) continue;
      }
      return { kid, along: leaving ? next : back, other: leaving ? back : next, f, leaving };
    }
    return null;
  }

  /** Quanto o carro vira entre a via principal e a saída ou entrada. */
  bendOf({ kid, f, leaving }: Spur) {
    return Math.acos(Math.max(-1, Math.min(1, dot(f, kid.dir) * (leaving ? 1 : -1))));
  }

  /** Recuos da saída lateral: só até os carros de cada via não se tocarem. */
  private settleSpur(n: Node, { kid, along, other, f, leaving }: Spur) {
    const { across } = spurFrame(this, { kid, along, other, f, leaving });
    const lat = (s: number, side = 0) => across(add(kid.out.at(s), right(kid.out.dir(s)), side)).y;
    const edge = (a: Arm) => (dot(a.dir, f) > 0 ? a.right : a.left);
    const own = dist(kid.out.at(0), n) > 0.5;
    const lane = own ? lat(0) : edge(along) - kid.half;
    const end = Math.min(32, kid.out.length);
    const first = (ok: (s: number) => boolean, to = end) => { let s = 0; while (s < to && !ok(s)) s += 0.25; return s; };
    const away = first((s) => lat(s) >= lane + 2.7);
    // No desenho de quem sai do nó, o lado de fora é o direito na saída e o esquerdo na entrada.
    const k = leaving ? 1 : -1;
    kid.spur = {
      apart: away < end - 0.5,
      outer: first((s) => lat(s, k * (k > 0 ? kid.right : kid.left)) >= edge(other)),
      inner: first((s) => lat(s, -k * (k > 0 ? kid.left : kid.right)) >= edge(along) + 2, Math.min(70, kid.out.length)),
    };
    const q = kid.out.at(away);
    kid.setback = Math.max(2.5, away);
    along.setback = other.setback = 2.1;
    along.clear = { [leaving ? "out" : "in"]: Math.max(2.1, dot(along.dir, { x: q.x - n.x, z: q.z - n.z }) + 1) };
    const base = 2.1 + (own ? 3.5 * Math.abs(cross(f, kid.dir)) : 0);
    // Quanto mais virada, mais cedo o carro começa a curva e mais tarde ele termina.
    const bend = this.bendOf({ kid, along, other, f, leaving });
    const need = own ? (TURN_R + laneAt(kid.edge.cls, SPEC[kid.edge.cls].lanes[0] - 1)) * Math.tan(Math.min(TURN_MAX, bend) / 2) : 0;
    // Bem virada, os dois lados recuam igual, para a curva não apertar num deles.
    const room = own && bend > 0.7 ? Math.max(need, kid.setback) : need;
    other.clear = { [leaving ? "in" : "out"]: Math.max(base, room) };
    other.least = base;
    kid.least = kid.setback;
    kid.setback = Math.max(kid.setback, room);
    along.gap = other.gap = 0;
    kid.gap = 0.5;
  }

  /** Ponta de via repartida por faixa: a via que chega e as de mão única que seguem dela, lado a lado. */
  forkAt(n: Node): { main: Arm; kids: Arm[] } | null {
    const arms = this.armsOf(n.id);
    if (arms.length < 2 || n.deco || !arms.some((a) => dist(a.out.at(0), n) > 0.5)) return null;
    for (const main of arms) {
      const kids = arms.filter((a) => a !== main);
      // A própria via segue adiante: é uma saída lateral, e não uma ponta repartida.
      if (arms.length > 2 && kids.some((a) => dist(a.out.at(0), n) < 0.5 && baseOf(a.edge.cls) === baseOf(main.edge.cls))) continue;
      if (kids.every((a) => oneWay(a.edge.cls) && dot(a.dir, main.dir) < -0.8) && (arms.length > 2 || dist(main.out.at(0), n) < 0.5)) return { main, kids };
    }
    return null;
  }

  /** Lugares, um por faixa, em que uma via de mão única continua a partir de uma ponta. */
  gates(id: number, cls: Cls, leaving?: boolean): { side: Side; p: V; d: V }[] {
    // Ao começar valem os dois sentidos: na contramão, a via nova nasce chegando na ponta.
    if (leaving === undefined) return [...this.gates(id, cls, true), ...this.gates(id, cls, false)];
    const arms = this.armsOf(id);
    const n = this.nodes.get(id)!;
    const main = arms.length === 1 ? arms[0] : this.forkAt(n)?.main;
    if (!main || !oneWay(cls) || n.deco || n.place || main.edge.ring || main.edge.level !== 0) return [];
    const have = leaving ? lanesIn(main) : lanesOut(main);
    const need = SPEC[cls].lanes[0];
    const d = leaving ? neg(main.dir) : main.dir;
    const r = right(d);
    const out: { side: Side; p: V; d: V }[] = [];
    for (let lane = 0; have && lane <= Math.max(0, have - need); lane++) out.push({ side: { k: leaving ? 1 : -1, lane }, p: add(main.out.at(0), r, laneAt(main.edge.cls, lane) + ((need - 1) * LANE) / 2), d });
    // Faixa que já segue para outra via não aparece de novo.
    return out.filter((g) => !arms.some((a) => a !== main && dist(a.out.at(0), g.p) < a.half + halfOf(cls) - 0.6));
  }

  private railNear(p: V) {
    return this.rails.reduce((d, r) => Math.min(d, r.nearest(p).d), Infinity);
  }

  /** O trilho aceita esta via? No chão ela cruza de frente, com cancela; elevado e túnel precisam passar com folga. */
  private refuseRail(path: Path, cls: Cls, level: Height, from: Snap, to: Snap): string {
    const l = path.length;
    const half = halfOf(cls);
    for (const rail of this.rails) {
      const hits = crossings(path, rail);
      for (const hit of hits) {
        this.snag = hit.sa;
        if (level !== 0) {
          if (Math.abs(this.depthAt(path, level, hit.sa)) < CLEAR) return "Aqui a rampa ainda não tem altura para passar o trem. Afaste a ponta da via do trilho.";
          continue;
        }
        if (Math.abs(cross(path.dir(hit.sa), rail.dir(hit.sb))) < 0.64) return "Cruze o trilho mais de frente.";
        if (Math.min(hit.sa, l - hit.sa) < RAIL.clear) return "Deixe mais via entre o trilho e a ponta.";
      }
      for (let s = 0; s <= l; s += 2.5) {
        const near = rail.nearest(path.at(s));
        if (near.d >= half + RAIL.half + 0.5 || Math.abs(this.depthAt(path, level, s)) >= CLEAR) continue;
        this.snag = s;
        // Perto de onde cruza é a própria travessia.
        if (hits.some((h) => Math.abs(h.sa - s) < (half + RAIL.half + 1) * 1.6)) continue;
        return "Perto demais do trilho.";
      }
    }
    for (const [s, i] of [[from, 0], [to, l]] as const) if (s.kind !== "node" && level === 0 && this.railNear(path.at(i)) < RAIL.clear) {
      this.snag = i;
      return `Junto ao trilho não cabe cruzamento nem ponta de via: fique a ${RAIL.clear} m dele.`;
    }
    return "";
  }

  inWater(p: V, pad = 0) {
    return p.z > (this.level.sea ?? Infinity) - pad || this.river.nearest(p).d < this.level.river.width / 2 + pad;
  }

  /** Rampa da via; obra salva quando a rampa era mais curta sobe no espaço que tem. */
  private climb(path: Path, level: Height, s: number, flat: number) {
    const l = path.length;
    const ramp = Math.min(rampOf(level), l / 2 - 3);
    return RISE * level * incline((Math.min(s, l - s) - flat) / Math.max(1, ramp - flat));
  }

  /** Altura da pista que se vê em cada ponto da via. */
  heightAt(path: Path, level: Height, s: number) {
    const l = path.length;
    let h = 0;
    if (level > 0) h = this.climb(path, level, s, LEAD);
    if (level >= 0) {
      const gap = this.river.nearest(path.at(s)).d - this.level.river.width / 2;
      const near = Math.min(s, l - s);
      h = Math.max(h, 1.7 * smooth(1 - gap / 11) * smooth(near / 8));
    }
    return h;
  }

  /** Altura de verdade, com o túnel descendo a partir da boca. */
  private depthAt(path: Path, level: Height, s: number) {
    return level < 0 ? this.climb(path, level, s, PORTAL) : this.heightAt(path, level, s);
  }

  /** Fundo o bastante para outra via passar por cima. */
  private buried(path: Path, level: Height, s: number) {
    return level < 0 && this.depthAt(path, level, s) < -CLEAR;
  }

  /** As duas vias passam uma pela outra com folga, no eixo e na largura toda da pista? */
  private clears(a: Path, la: Height, ca: Cls, sa: number, b: Path, lb: Height, cb: Cls, sb: number) {
    const gap = (da: number, db: number) => this.depthAt(a, la, Math.max(0, Math.min(a.length, sa + da))) - this.depthAt(b, lb, Math.max(0, Math.min(b.length, sb + db)));
    const mid = gap(0, 0);
    if (Math.abs(mid) <= CLEAR) return false;
    const sin = Math.max(0.3, Math.abs(cross(a.dir(sa), b.dir(sb))));
    const [wa, wb] = [halfOf(cb) / sin, halfOf(ca) / sin];
    return [-wa, wa].every((d) => gap(d, 0) * Math.sign(mid) > CLEAR) && [-wb, wb].every((d) => gap(0, d) * Math.sign(mid) > CLEAR);
  }

  hidden(path: Path, level: Height, s: number) {
    return level < 0 && s > PORTAL && s < path.length - PORTAL;
  }

  // ---- Obra -------------------------------------------------------------

  /** Sem `link`, só pega quando o ponto cai exatamente na ponta ou na via. */
  snap(p: V, from?: Snap, link = true): Snap {
    let best: Snap = { kind: "free", p };
    let d = link ? 9 : 1.5;
    for (const n of this.nodes.values()) {
      if (n.place || n.deco) continue;
      if (from?.kind === "node" && from.id === n.id) continue;
      if (this.seam(n)) continue;
      const more = link ? Math.max(0, ...this.armsOf(n.id).map((a) => a.half + 1.5 - 9)) : 0;
      if (dist(n, p) - more < Math.min(d, this.pull(n.id, 9))) {
        d = dist(n, p) - more;
        best = { kind: "node", id: n.id, p: { x: n.x, z: n.z } };
      }
    }
    if (best.kind === "node") return best;
    d = link ? 8 : 1.5;
    for (const e of this.edges.values()) {
      if (e.deco || e.level !== 0) continue;
      const path = this.path(e);
      const hit = path.nearest(p);
      // Via larga: a faixa de fora também encaixa, não só o miolo.
      // Onde a faixa a mais começa a abrir, a mira cai fora do trecho estreito: ali vale a largura do vizinho.
      let half = halfOf(e.cls);
      for (const [id, s] of [[e.a, hit.s], [e.b, path.length - hit.s]] as const) {
        if (!link || s >= 30 || hit.d <= halfOf(e.cls) || !this.seam(this.nodes.get(id)!)) continue;
        const wide = Math.max(...this.armsOf(id).map((a) => a.half));
        if (wide > half) half = Math.max(half, wide);
      }
      const off = hit.d - (link ? Math.max(0, half + 1.5 - 8) : 0);
      if (off > d || Math.abs(path.at(hit.s).x) > BUILD.x - 8 || Math.abs(path.at(hit.s).z) > BUILD.z - 8) continue;
      // Perto de uma ponta, gruda na ponta em vez de criar outro cruzamento ao lado.
      for (const [id, s] of [[e.a, hit.s], [e.b, path.length - hit.s]] as const) {
        const n = this.nodes.get(id)!;
        // Emenda no meio da via vale como a própria via: dali se sai por qualquer faixa livre.
        // Só a até 11 m dela, onde não cabe outra ligação; fora disso fica onde está o mouse.
        if (s < 11 && this.seam(n) && !(from?.kind === "edge" && dist(from.p, n) < 1)) return { kind: "edge", id: e.id, s: id === e.a ? 0 : path.length, p: { x: n.x, z: n.z } };
        if (s < this.pull(id, 13) && !this.seam(n) && !n.place && !n.deco && !(from?.kind === "node" && from.id === id)) {
          return { kind: "node", id, p: { x: n.x, z: n.z } };
        }
      }
      d = off;
      best = { kind: "edge", id: e.id, s: hit.s, p: path.at(hit.s) };
    }
    const on = best.kind === "edge" && link ? this.edges.get(best.id) : undefined;
    return on?.ring ? this.quarter(on.ring, best) : best;
  }

  /** Na rotatória, puxa a entrada nova para um quarto de volta das que já existem; assim quatro cabem na menor. */
  private quarter(ring: number, near: Snap): Snap {
    const parts = [...this.edges.values()].filter((e) => e.ring === ring);
    const mid = this.ringCentre(ring);
    const doors = parts.map((e) => this.nodes.get(e.a)!).filter((n) => !this.passes(n.id));
    let best = near;
    let reach = 5;
    for (const n of doors) for (const [x, z] of [[n.z - mid.z, mid.x - n.x], [mid.x - n.x, mid.z - n.z], [mid.z - n.z, n.x - mid.x]]) {
      const p = { x: mid.x + x, z: mid.z + z };
      if (dist(p, near.p) >= reach || doors.some((o) => dist(o, p) < Math.min(12, dist(o, mid)))) continue;
      for (const e of parts) {
        const path = this.path(e);
        const hit = path.nearest(p);
        if (hit.d > 0.3) continue;
        const end = [[e.a, hit.s], [e.b, path.length - hit.s]].find(([, s]) => s < 2);
        reach = dist(p, near.p);
        best = end ? { kind: "node", id: end[0], p: { x: this.nodes.get(end[0])!.x, z: this.nodes.get(end[0])!.z } } : { kind: "edge", id: e.id, s: hit.s, p: path.at(hit.s) };
        break;
      }
    }
    return best;
  }

  /** Emenda entre dois trechos da mesma via, sem ligação lateral nem ponta repartida. */
  private seam(n: Node) {
    const arms = this.armsOf(n.id);
    return arms.length === 2 && !n.deco && !n.place && arms.every((a) => !a.edge.ring && a.edge.level === 0) && dot(arms[0].dir, arms[1].dir) < -0.9 && !this.forkAt(n);
  }

  /** Onde a última recusa aconteceu. */
  private snag = -1;

  /** De quão longe um nó puxa a ponta da via; na rotatória pequena, menos, para a entrada do lado continuar livre. */
  private pull(id: number, usual: number) {
    const ring = this.armsOf(id).find((a) => a.edge.ring)?.edge.ring;
    if (!ring) return this.spurAt(this.nodes.get(id)!) ? 5.5 : usual;
    return this.passes(id) ? 2 : Math.min(usual, dist(this.ringCentre(ring), this.nodes.get(id)!) * 0.55);
  }

  private ringCentre(ring: number): V {
    const parts = [...this.edges.values()].filter((e) => e.ring === ring);
    const all = parts.flatMap((e) => this.path(e).pts.slice(1));
    // Os pontos são quase uniformes, mas não exatamente: o centro sai de três deles.
    const [a, b, c] = [0, 1, 2].map((i) => all[Math.floor((i * all.length) / 3)]);
    const d = 2 * (a.x * (b.z - c.z) + b.x * (c.z - a.z) + c.x * (a.z - b.z));
    const [qa, qb, qc] = [a, b, c].map((p) => p.x * p.x + p.z * p.z);
    return { x: (qa * (b.z - c.z) + qb * (c.z - a.z) + qc * (a.z - b.z)) / d, z: (qa * (c.x - b.x) + qb * (a.x - c.x) + qc * (b.x - a.x)) / d };
  }

  /** Ponto que só fecha o círculo da rotatória, sem entrada nenhuma. */
  private passes(id: number) {
    const arms = this.armsOf(id);
    return arms.length === 2 && arms.every((a) => a.edge.ring);
  }

  /** Via do jogador perto deste ponto; com `all`, também as da cidade. */
  edgeAt(p: V, all = false, reach = 7): Edge | null {
    let best: Edge | null = null;
    let d = reach;
    for (const e of this.edges.values()) {
      if (e.deco || (e.fixed && !all)) continue;
      const hit = this.path(e).nearest(p);
      if (hit.d < d) {
        d = hit.d;
        best = e;
      }
    }
    return best;
  }

  /** Direção em que uma via nova deve sair deste ponto para encaixar bem. */
  /**
   * Linhas que prolongam as pontas soltas, ou saem delas em ângulo reto, e passam perto de `p`.
   * Devolve o ponto alinhado e de onde vem cada linha; onde duas se cruzam, fica no cruzamento.
   */
  guide(p: V, from?: Snap): { p: V; roots: V[] } | null {
    const near: { root: V; d: V; q: V; gap: number }[] = [];
    for (const n of this.nodes.values()) {
      const arms = this.armsOf(n.id);
      if (n.place || n.deco || arms.length !== 1) continue;
      const own = from?.kind === "node" && from.id === n.id;
      const o = own ? from.p : n;
      const ahead = neg(arms[0].dir);
      for (const d of own ? [ahead] : [ahead, right(ahead)]) {
        const run = dot(d, { x: p.x - o.x, z: p.z - o.z });
        if (Math.abs(run) < 10 || Math.abs(run) > 150 || (d === ahead && run < 0)) continue;
        const q = add(o, d, run);
        const gap = dist(p, q);
        if (gap < 5) near.push({ root: { x: o.x, z: o.z }, d, q, gap });
      }
    }
    near.sort((a, b) => a.gap - b.gap);
    const a = near[0];
    if (!a) return null;
    for (const b of near.slice(1)) {
      const k = cross(a.d, b.d);
      if (Math.abs(k) < 0.35) continue;
      const q = add(a.root, a.d, cross({ x: b.root.x - a.root.x, z: b.root.z - a.root.z }, b.d) / k);
      if (dist(p, q) < 7) return { p: q, roots: [a.root, b.root] };
    }
    return { p: a.q, roots: [a.root] };
  }

  /** O ponto da via em que uma reta vinda de `a` chega em ângulo reto, se ele está perto de `s`. */
  square(a: V, s: Snap & { kind: "edge" }): Snap | null {
    const path = this.path(this.edges.get(s.id)!);
    let best: Snap | null = null;
    let worst = 0.03;
    for (let at = Math.max(14, s.s - 16); at <= Math.min(path.length - 14, s.s + 16); at += 0.25) {
      const off = Math.abs(dot(unit(a, path.at(at)), path.dir(at)));
      if (off < worst) { worst = off; best = { kind: "edge", id: s.id, s: at, p: path.at(at) }; }
    }
    return best;
  }

  leave(s: Snap, toward: V, ramp?: "sai" | "entra"): V | null {
    if (s.kind === "free") return null;
    const aim = unit(tipOf(s), toward);
    if (s.kind === "edge" && s.side?.flow && ramp) {
      // A saída nasce no rumo da faixa; quem abre é a curva.
      const go = ramp === "sai" ? s.side.flow : neg(s.side.flow);
      return go;
    }
    const through = s.kind === "node" && ramp ? this.armsOf(s.id).filter((a) => isHighway(a.edge.cls)) : [];
    if (s.kind === "edge" || through.length === 2) {
      // Uma alça pode entrar no mesmo ponto em que outra sai, do lado oposto da rodovia.
      const t = s.kind === "edge" ? this.path(this.edges.get(s.id)!).dir(s.s) : unit(through[1].dir, through[0].dir);
      const only = oneWay(s.kind === "edge" ? this.edges.get(s.id)!.cls : through[0].edge.cls);
      const r = right(t);
      const side = dot(r, aim) >= 0 ? r : neg(r);
      if (!ramp) return side;
      // A alça encosta de lado, no sentido de quem anda daquele lado da via.
      const flow = dot(r, aim) >= 0 || only ? t : neg(t);
      const k = ramp === "sai" ? 1 : -1;
      return { x: side.x * Math.sin(RAMP_ANGLE) + flow.x * k * Math.cos(RAMP_ANGLE), z: side.z * Math.sin(RAMP_ANGLE) + flow.z * k * Math.cos(RAMP_ANGLE) };
    }
    const arms = this.armsOf(s.id);
    if (!arms.length) return null;
    if (arms.length === 1) return neg(arms[0].dir);
    const fork = s.kind === "node" && s.side && this.forkAt(this.nodes.get(s.id)!);
    if (fork) return neg(fork.main.dir);
    const a = Math.atan2(aim.z, aim.x);
    for (let i = 0; i < arms.length; i++) {
      const gap = (arms[(i + 1) % arms.length].angle - arms[i].angle + Math.PI * 2) % (Math.PI * 2);
      const into = (a - arms[i].angle + Math.PI * 2) % (Math.PI * 2);
      if (into <= gap) return { x: Math.cos(arms[i].angle + gap / 2), z: Math.sin(arms[i].angle + gap / 2) };
    }
    return aim;
  }

  plan(from: Snap, to: Snap, cls: Cls, level: Height, shape: "reta" | "curva" | V = "curva", even = false, wide = false): Plan {
    // Se a via sai para o outro lado, ela atravessa a pista: vira cruzamento completo.
    const turnAt = typeof shape === "object" ? shape : null;
    [from, to] = [this.keepSide(from, turnAt ?? to.p), this.keepSide(to, turnAt ?? from.p)];
    [from, to] = [this.outward(from, turnAt ?? to.p, cls, !flips(from), shape === "curva"), this.outward(to, turnAt ?? from.p, cls, flips(from), shape === "curva")];
    const centred = [from, to];
    [from, to] = [this.lean(from, turnAt ?? to.p, cls, !flips(from)), this.lean(to, turnAt ?? from.p, cls, flips(from))];
    const a = tipOf(from);
    const b = tipOf(to);
    const d = dist(a, b);
    const aside = (s: Snap) => s.kind === "edge" && !!s.side;
    const bend = typeof shape === "object" ? shape : null;
    const flip = flips(from);
    const da = shape === "curva" ? this.leave(from, b, cls === "alca" || aside(from) ? (flip ? "entra" : "sai") : undefined) : null;
    const db = shape === "curva" ? this.leave(to, a, cls === "alca" || aside(to) ? (flip ? "sai" : "entra") : undefined) : null;
    // Curva por igual: chega virada o mesmo tanto que a reta entre as pontas desvia da saída.
    const u = unit(a, b);
    const turn = even && da && !db ? 2 * dot(u, da) : 0;
    const round = turn > 0.2 && da ? { x: da.x - turn * u.x, z: da.z - turn * u.z } : null;
    const k = Math.min(d * (round ? 0.36 : 0.42), aside(from) || aside(to) ? 26 : 1e9);
    let pts: V[];
    let arcInfo: Plan["arc"];
    if (bend) pts = bezier(a, lerp(a, bend, 2 / 3), lerp(b, bend, 2 / 3), b, Math.max(24, Math.round(d / 2.5)));
    else if (shape === "reta" && from !== centred[0] !== (to !== centred[1])) {
      // Do centro e quase paralela: nasce no rumo da faixa e abre aos poucos até seguir reta.
      const [s, p, q] = from !== centred[0] ? [from, a, b] : [to, b, a];
      const flow = s.kind === "edge" ? s.side!.flow! : unit(p, q);
      const go = (s === from) !== flip ? flow : neg(flow);
      const ease = dot(go, unit(p, q)) > 0;
      const c = add(p, go, d * 0.35);
      pts = ease ? bezier(p, c, add(q, unit(c, q), -d * 0.35), q, Math.max(24, Math.round(d / 2.5))) : [p, lerp(p, q, 0.5), q];
      if (s === to) pts.reverse();
    } else if ((aside(from) || aside(to) || (from.kind === "node" && from.side) || (to.kind === "node" && to.side)) && !da !== !db) {
      // Com uma ponta livre, um arco só, tangente à faixa.
      const [p, t, q] = da ? [a, da, b] : [b, db!, a];
      const way = unit(p, q);
      const half = Math.atan2(cross(t, way), dot(t, way));
      const r = d / (2 * Math.sin(Math.abs(half)) || 1e-9);
      if (Math.abs(half) < 0.01) pts = [0, 0.5, 1].map((u) => lerp(a, b, u));
      else {
        arcInfo = { r: Math.round(r), deg: Math.round((Math.abs(half) * 360) / Math.PI) };
        const n = Math.max(12, Math.round((r * 2 * Math.abs(half)) / 2));
        const c = add(p, right(t), Math.sign(half) * r);
        const from = { x: p.x - c.x, z: p.z - c.z };
        pts = Array.from({ length: n + 1 }, (_, i) => { const w = (2 * half * i) / n; return { x: c.x + from.x * Math.cos(w) - from.z * Math.sin(w), z: c.z + from.x * Math.sin(w) + from.z * Math.cos(w) }; });
        if (!da) pts.reverse();
      }
    } else if (!da && !db) pts = bezier(a, add(a, unit(a, b), d / 3), add(b, unit(b, a), d / 3), b, 24);
    else {
      const c1 = da ? add(a, da, k) : null;
      const c2 = db ?? round ? add(b, (db ?? round)!, k) : null;
      const p1 = c1 ?? add(a, unit(a, c2!), k);
      const p2 = c2 ?? add(b, unit(b, c1!), k);
      pts = bezier(a, p1, p2, b, Math.max(24, Math.round(d / 2.5)));
    }
    if (flip) {
      pts.reverse();
      [from, to] = [to, from];
    }
    const path = new Path(pts);
    const extra: { cost: number; strips: Strip[] } = { cost: 0, strips: [] };
    this.snag = -1;
    const why = this.refuse(path, from, to, cls, level, extra);
    if (why === TIGHT) {
      // O ponto mais fechado da curva.
      let worst = 1;
      for (let s = 3; s < path.length - 3; s++) {
        const bend = dot(path.dir(s - 2), path.dir(s + 2));
        if (bend < worst) [worst, this.snag] = [bend, s];
      }
    }
    const plan: Plan = { arc: arcInfo, ...(why && this.snag >= 0 ? { snag: this.snag } : {}), pts, ok: !why, why, cost: Math.round(this.price(path, cls, level) + extra.cost), meters: Math.round(path.length), from, to, cls, level, strips: extra.strips };
    return why === NO_DOOR && !wide ? (this.planWider(plan, shape, even) ?? plan) : plan;
  }

  private keepSide(s: Snap, next: V): Snap {
    if (s.kind !== "edge" || !s.side) return s;
    const t = this.path(this.edges.get(s.id)!).dir(s.s);
    return dot(right(t), unit(s.p, next)) * s.side.k > 0.03 ? s : { kind: "edge", id: s.id, s: s.s, p: s.p };
  }

  /** A de uma faixa que sai rente à via usa sempre a faixa de fora; só a que abre cruzamento começa mais para dentro. */
  private outward(s: Snap, next: V, cls: Cls, leaving: boolean, curve: boolean): Snap {
    if (s.kind !== "edge" || !s.side?.flow || !leaving || SPEC[cls].lanes[0] > 1) return s;
    const e = this.edges.get(s.id)!;
    const { k, lane, flow } = s.side;
    const last = SPEC[e.cls].lanes[k > 0 ? 0 : 1] - 1;
    const way = unit(tipOf(s), next);
    if (lane >= last || (!curve && Math.atan2(cross(flow, way), dot(flow, way)) > OPEN)) return s;
    return { ...s, side: { ...s.side, lane: last, at: add(s.p, right(flow), laneAt(e.cls, last)) } };
  }

  /** Do centro, uma via de mão única quase paralela não cabe num cruzamento: ela usa as faixas do lado para onde vai. */
  private lean(s: Snap, next: V, cls: Cls, leaving: boolean): Snap {
    if (s.kind !== "edge" || s.side || !oneWay(cls)) return s;
    const e = this.edges.get(s.id)!;
    const r = right(this.path(e).dir(s.s));
    const out = dot(r, unit(s.p, next));
    if (e.ring || Math.abs(out) > 0.7 || (oneWay(e.cls) && out < 0)) return s;
    return this.sided(s, add(s.p, r, (out < 0 ? -1 : 1) * laneAt(e.cls, SPEC[cls].lanes[0] > 1 ? 0 : Math.max(0, SPEC[e.cls].lanes[out < 0 ? 1 : 0] - 1))), cls, leaving);
  }

  /** O ponto livre mais perto do mouse em que a via nova não encosta em nenhuma outra. */
  aside(p: V, cls: Cls): V {
    for (let i = 0; i < 4; i++) {
      let worst: { q: V; lack: number } | null = null;
      for (const e of this.edges.values()) {
        if (e.deco || e.level !== 0) continue;
        const path = this.path(e);
        const hit = path.nearest(p);
        const lack = halfOf(e.cls) + halfOf(cls) + 1.6 - hit.d;
        if (lack <= 0.01 || (worst && lack <= worst.lack)) continue;
        const c = path.at(hit.s);
        const r = right(path.dir(hit.s));
        const away = hit.d > 0.3 ? unit(c, p) : r;
        worst = { q: add(p, away, lack), lack };
      }
      if (!worst) return p;
      p = worst.q;
    }
    return p;
  }

  /** Faixas em que uma saída pode começar, da mais de dentro à de fora. Perto do limite de faixas, começa mais para dentro. */
  exits(road: Cls, k: number, cls: Cls, leaving: boolean): [number, number] {
    const lanes = SPEC[road].lanes[k > 0 ? 0 : 1];
    const need = leaving ? SPEC[cls].lanes[0] : 1;
    // Uma faixa só também pode sair de mais para dentro: aí ela abre um cruzamento, para o outro sentido alcançá-la.
    if (leaving && need === 1 && !oneWay(road)) return [0, lanes - 1];
    const first = Math.max(0, lanes - need);
    return [first, Math.max(first, Math.min(lanes - 1, maxLanes(road) - need))];
  }

  /** Escolhe o sentido e a faixa sob o mouse para uma via de mão única; perto do meio, a via inteira. */
  sided(s: Snap, p: V, cls: Cls, leaving = true, start = false): Snap {
    const spur = s.kind === "node" && oneWay(cls) && this.spurAt(this.nodes.get(s.id)!);
    if (spur) {
      // Em cima de outra saída, a nova começa logo ao lado.
      const [a] = [spur.along, spur.other].sort((x, y) => x.out.nearest(p).d - y.out.nearest(p).d || dot(y.dir, unit(s.p, p)) - dot(x.dir, unit(s.p, p)));
      if (a.out.length < 14) return s;
      const q = a.out.at(6);
      return this.sided({ kind: "edge", id: a.edge.id, s: a.atA ? 6 : this.path(a.edge).length - 6, p: q }, p, cls, leaving, start);
    }
    if (s.kind === "node") {
      const list = this.gates(s.id, cls, start ? undefined : leaving);
      const near = list.reduce((a, b) => (a && dist(a.p, p) <= dist(b.p, p) ? a : b), list[0]);
      // Na ponta ainda inteira, o meio continua valendo.
      if (!near || (dist(near.p, s.p) < 0.5 && near.side.k > 0) || (this.degree(s.id) === 1 && !oneWay(this.armsOf(s.id)[0].edge.cls) && dist(near.p, p) > dist(s.p, p))) return s;
      return { ...s, side: near.side, p: near.p };
    }
    if (s.kind !== "edge" || !oneWay(cls) || this.edges.get(s.id)!.ring) return s;
    let e = this.edges.get(s.id)!;
    const lat = dot(right(this.path(e).dir(s.s)), { x: p.x - s.p.x, z: p.z - s.p.z });
    const one = oneWay(e.cls);
    if (!one && Math.abs(lat) < (halfOf(e.cls) > 5 ? 1.6 : 1.1)) return s;
    let k: 1 | -1 = one || lat > 0 ? 1 : -1;
    // Na emenda, quem sai vem do trecho de antes e quem entra vai para o de depois; é ele que diz as faixas.
    const end = s.s < 0.5 ? e.a : s.s > this.path(e).length - 0.5 ? e.b : 0;
    const go = this.path(e).dir(s.s);
    const arm = end && this.armsOf(end).find((a) => dot(a.dir, go) * k * (leaving ? 1 : -1) < 0);
    if (arm && arm.edge !== e) {
      const t = this.path(arm.edge).dir(arm.atA ? 0 : this.path(arm.edge).length);
      k = (dot(t, go) > 0 ? k : -k) as 1 | -1;
      e = arm.edge;
      s = { ...s, id: e.id, s: arm.atA ? 0 : this.path(e).length };
    }
    const over = oneWay(e.cls) ? lat + sidesOf(e.cls)[0] : Math.abs(lat) - SPEC[e.cls].median;
    const [first, last] = this.exits(e.cls, k, cls, leaving);
    const lane = Math.max(first, Math.min(last, Math.floor(over / LANE)));
    const t = this.path(e).dir(s.s);
    const flow = { x: t.x * k, z: t.z * k };
    return { ...s, side: { k, lane, flow, at: add(s.p, right(flow), laneAt(e.cls, lane) + ((SPEC[cls].lanes[0] - 1) * LANE) / 2) } };
  }

  private ringAtSnap(s: Snap) {
    if (s.kind === "edge") return this.edges.get(s.id)?.ring;
    return s.kind === "node" ? this.armsOf(s.id).find((a) => a.edge.ring)?.edge.ring : undefined;
  }

  /** A mesma via, com a rotatória aberta só o bastante para recebê-la. */
  private planWider(old: Plan, shape: "reta" | "curva" | V, even: boolean): Plan | null {
    const { from, to, cls, level } = old;
    const ring = this.ringAtSnap(to) ?? this.ringAtSnap(from);
    if (!ring) return null;
    const mid = this.ringCentre(ring);
    const doors = [...this.edges.values()].filter((e) => e.ring === ring).map((e) => this.nodes.get(e.a)!);
    const r0 = Math.round(dist(mid, doors[0]));
    const tuned = doors.some((n) => !!n.custom || n.mode !== "preferencia" || n.flip);
    const ringCls = [...this.edges.values()].find((e) => e.ring === ring)!.cls;
    const keep = this.save();
    const before = this.spent;
    const ours = [from, to].map((s) => this.ringAtSnap(s) === ring);
    let short = false;
    for (let r = r0 + 1; r <= Math.min(RING_MAX, r0 + RING_GROW); r++) {
      const rim = this.widen(ring, r);
      if (typeof rim === "string") {
        this.load(keep);
        if (rim === RING_TIGHT) continue;
        break;
      }
      const extra = this.spent - before;
      const [a, b] = [from, to].map((s, i) => {
        if (ours[i]) return this.snap(add(mid, unit(mid, s.p), r));
        if (s.kind !== "edge" || this.edges.has(s.id)) return s;
        const near = this.snap(s.p, undefined, false);
        return near.kind === "edge" ? { ...near, side: s.side } : near;
      });
      const plan = this.plan(a, b, cls, level, shape, even, true);
      this.load(keep);
      if (plan.ok) return { ...plan, cost: plan.cost + extra, wider: { ring, r, rim, cls: ringCls, tuned } };
      short ||= plan.why === SHORT;
    }
    if (!short) return null;
    return { ...old, why: "A rotatória precisa abrir, e a via fica curta. Comece mais longe dela." };
  }

  /** Refaz a rotatória com outro raio, no mesmo centro e com as mesmas entradas; devolve a borda nova ou o motivo da recusa. */
  private widen(ring: number, r: number): V[] | string {
    const mid = this.ringCentre(ring);
    const parts = [...this.edges.values()].filter((e) => e.ring === ring);
    const doors = new Set(parts.flatMap((e) => [e.a, e.b]));
    for (const e of parts) this.edges.delete(e.id);
    // As entradas vão até o centro, e o círculo novo corta cada uma no lugar certo.
    const hub = this.addNode(mid).id;
    for (const e of this.edges.values()) for (const atA of [true, false]) {
      if (!doors.has(atA ? e.a : e.b)) continue;
      if (e.fixed || e.level !== 0) return "Esta entrada não se mexe.";
      const tip = atA ? e.pts[0] : e.pts[e.pts.length - 1];
      e.cost += this.price(new Path([tip, mid]), e.cls, 0);
      e.pts = atA ? [{ ...mid }, ...e.pts] : [...e.pts, { ...mid }];
      if (atA) e.a = hub;
      else e.b = hub;
    }
    for (const id of doors) this.nodes.delete(id);
    this.layout();
    const plan = this.ringAt(mid, r, parts[0].cls);
    if (!plan.ok) return plan.why;
    this.insertRing(plan);
    return plan.pts;
  }

  private price(path: Path, cls: Cls, level: Height) {
    let sum = 0;
    const n = Math.max(1, Math.ceil(path.length / 2));
    for (let i = 0; i < n; i++) {
      const wet = level === 0 && this.inWater(path.at(((i + 0.5) / n) * path.length));
      sum += (path.length / n) * SPEC[cls].rate * (wet ? WATER_TIMES : TIMES[level]);
    }
    return sum;
  }

  refuse(path: Path, from: Snap, to: Snap, cls: Cls, level: Height, extra?: { cost: number; strips: Strip[] }): string {
    const l = path.length;
    if (from.kind === "node" && to.kind === "node" && from.id === to.id) return "Escolha outro ponto.";
    if (from.kind === "edge" && to.kind === "edge" && from.id === to.id) return "Ligue a outra via, não à mesma.";
    // Entre duas pontas soltas, um remendo curto religa a via.
    const loose = (s: Snap) => s.kind === "node" && this.degree(s.id) === 1;
    if (l < (loose(from) && loose(to) ? 9 : [from, to].some((s) => s.kind !== "free" && s.side) ? 7 : 12)) return SHORT;
    if (level > 0 && this.level.noViaducts) return "Cidade tombada: viaduto é proibido. Passe pelo chão ou por túnel.";
    if (minRadius(path.pts) < SPEC[cls].tight) return TIGHT;
    if (level && l < spanOf(level)) return `${level > 0 ? "Elevado" : "Túnel"} curto: duas rampas de ${rampOf(level)} m pedem ${spanOf(level)} m de via.`;
    for (const p of path.pts) if (Math.abs(p.x) > BUILD.x - 4 || Math.abs(p.z) > BUILD.z - 4) return "Fora da área de obra.";
    for (const s of [from, to]) {
      if (s.kind === "node" && this.degree(s.id) >= 4) return "Esse cruzamento já tem quatro vias.";
      if (this.inWater(s.p, 13)) return "Afaste a ponta da água.";
    }
    if (oneWay(cls)) for (const [s, leaving] of [[from, true], [to, false]] as const) {
      if (s.kind !== "edge" || this.edges.get(s.id)!.ring) continue;
      // Para onde a via nova se afasta da outra, e o rumo dos carros daquele lado.
      const away = leaving ? unit(path.at(0), path.at(7)) : unit(path.at(l), path.at(l - 7));
      const t = this.path(this.edges.get(s.id)!).dir(s.s);
      const flow = s.side?.flow ?? (oneWay(this.edges.get(s.id)!.cls) || dot(right(t), away) >= 0 ? t : neg(t));
      if (dot(flow, away) * (leaving ? 1 : -1) >= Math.cos(TURN_MAX + 0.03)) continue;
      this.snag = leaving ? 1 : l - 1;
      return SHARP;
    }
    const half = halfOf(cls);
    const shared = new Set<number>();
    for (const s of [from, to]) {
      if (s.kind === "edge") {
        shared.add(s.id);
        const own = this.edges.get(s.id)!;
        const end = s.s < 0.5 ? own.a : s.s > this.path(own).length - 0.5 ? own.b : 0;
        for (const a of this.armsOf(end)) shared.add(a.edge.id);
        // Logo depois de outra saída, ou de onde a via muda de faixas, ela continua sendo a mesma.
        if (s.side) for (const [id, d] of [[own.a, s.s], [own.b, this.path(own).length - s.s]]) if (d < 45 && (this.spurAt(this.nodes.get(id)!) || this.seam(this.nodes.get(id)!))) for (const a of this.armsOf(id)) shared.add(a.edge.id);
        const { ring } = this.edges.get(s.id)!;
        if (ring) for (const e of this.edges.values()) if (e.ring === ring) shared.add(e.id);
      }
      if (s.kind === "node") for (const a of this.armsOf(s.id)) {
        shared.add(a.edge.id);
        if (a.edge.ring) for (const e of this.edges.values()) if (e.ring === a.edge.ring) shared.add(e.id);
      }
    }
    // Vias da mesma rotatória saem perto uma da outra; se não couberem, quem recusa é a borda.
    for (const s of [from, to]) {
      const ring = this.ringAtSnap(s);
      if (!ring) continue;
      const doors = new Set([...this.edges.values()].filter((e) => e.ring === ring).map((e) => e.a));
      for (const e of this.edges.values()) if (doors.has(e.a) || doors.has(e.b)) shared.add(e.id);
    }
    // Vias que saem da mesma ponta podem seguir coladas.
    const kin = new Set([from, to].flatMap((s) => (s.kind === "node" && s.side ? this.armsOf(s.id).map((a) => a.edge.id) : [])));
    const knots: number[] = [];
    for (const e of this.edges.values()) {
      const other = this.path(e);
      for (const hit of crossings(path, other)) {
        if (shared.has(e.id) && (hit.sa < 2 || hit.sa > l - 2)) continue;
        if (this.clears(path, level, cls, hit.sa, other, e.level, e.cls, hit.sb)) continue;
        this.snag = hit.sa;
        const mine = this.depthAt(path, level, hit.sa);
        const its = this.depthAt(other, e.level, hit.sb);
        if (mine < 0 && its < 0 && level === e.level) return "Já passa um túnel nessa profundidade.";
        if (Math.abs(mine) > 0.25 || Math.abs(its) > 0.25) return "Aqui a rampa ainda não tem altura para passar. Afaste a ponta ou mude o nível.";
        if (level !== 0 || e.level !== 0) return "Elevado e túnel não abrem cruzamento no meio.";
        if (e.ring) return "Termine na borda da rotatória, sem atravessar.";
        if (Math.min(hit.sa, l - hit.sa) < 20) return "Cruzamentos perto demais um do outro.";
        if (this.inWater(hit.p, 13)) return "Não dá para cruzar em cima da água.";
        if (Math.abs(cross(path.dir(hit.sa), other.dir(hit.sb))) < 0.64) return "As vias se cruzam num ângulo fechado demais.";
        knots.push(hit.sa);
      }
    }
    const { crossings: most } = this.level;
    if (most !== undefined) {
      const over = (p: Path) => crossings(p, this.river).length;
      const mine = over(path);
      if (mine && mine + [...this.edges.values()].reduce((sum, e) => sum + over(this.path(e)), 0) > most) return most === 1 ? "Só uma travessia é permitida no canal. Alargue a que já existe ou demola ela antes." : `Só ${most} travessias são permitidas na água.`;
    }
    if (this.rails.length) {
      const why = this.refuseRail(path, cls, level, from, to);
      if (why) return why;
      for (const k of knots) if (this.railNear(path.at(k)) < RAIL.clear) {
        this.snag = k;
        return "Cruzamento perto demais do trilho.";
      }
    }
    if (!this.relief.flat) for (let s = 1; s < l; s += 2.5) {
      if (this.hidden(path, level, s) || !this.relief.blocks(path.at(s), half)) continue;
      this.snag = s;
      return level < 0 ? "A boca do túnel cairia dentro da serra. Comece e termine mais longe dela." : "A serra só se atravessa por túnel.";
    }
    for (const a of this.level.reserves ?? []) for (let s = 1; s < l; s += 2.5) {
      if (dist(path.at(s), a) >= a.r + half || (level > 0 && this.heightAt(path, level, s) > 3)) continue;
      this.snag = s;
      return level > 0 ? "A rampa do viaduto cairia na área alagada. Comece e termine mais longe dela." : "A área alagada só se atravessa por viaduto.";
    }
    // Saída rente, nova ou que já existia: ela se afasta da via devagar.
    const rente = [from, to].some((s, i) => s.kind === "edge" ? s.side : s.kind === "node" && !s.side && dist(path.at(i ? l : 0), s.p) > 0.5);
    for (let s = 1; s < l; s += 2.5) {
      if (this.buried(path, level, s)) continue;
      const p = path.at(s);
      const h = this.heightAt(path, level, s);
      this.snag = s;
      for (const b of this.blocks) if (dist(b, p) < b.r + half) return "Há construções no caminho.";
      const fromKnot = Math.min(...knots.map((k) => Math.abs(k - s)), s, l - s);
      for (const e of this.edges.values()) {
        const other = this.path(e);
        const hit = other.nearest(p);
        if (hit.d > half + halfOf(e.cls) + (kin.has(e.id) ? -0.4 : 1.5) || this.buried(other, e.level, hit.s)) continue;
        if (Math.abs(h - this.heightAt(other, e.level, hit.s)) > 4) continue;
        const known = shared.has(e.id) || knots.length > 0;
        if (known && fromKnot < (rente ? 40 : 24)) continue;
        if (h > 0.25 || this.heightAt(other, e.level, hit.s) > 0.25) {
          if (crossings(path, other).length) continue;
        }
        return "Perto demais de outra via.";
      }
    }
    this.snag = -1;
    return this.tryBuild(path, from, to, cls, level, extra);
  }

  /** Monta numa cópia para conferir ângulos e espaço entre cruzamentos. */
  private tryBuild(path: Path, from: Snap, to: Snap, cls: Cls, level: Height, extra?: { cost: number; strips: Strip[] }) {
    const keep = this.save();
    this.insert(path.pts, from, to, cls, level);
    let why = this.unsound();
    if (!why) {
      const was = this.spent;
      const done = branchOff(this, path.pts, from, to);
      why = done.why || this.unsound() || (oneWay(cls) && [from, to].some((s) => this.cramped(s, path)) ? SHARP : "");
      if (extra) Object.assign(extra, { cost: this.spent - was, strips: done.strips });
    }
    this.load(keep);
    return why === RING_TIGHT ? NO_DOOR : why;
  }

  /** A conversão entre a via que já existia e a nova é mais fechada do que um carro consegue? */
  private cramped(s: Snap, path: Path) {
    if (s.kind !== "edge") return false;
    const n = [...this.nodes.values()].find((x) => !x.deco && dist(x, s.p) < 0.5);
    const arms = n ? this.armsOf(n.id) : [];
    if (arms.length !== 3 || arms.some((a) => a.edge.ring)) return false;
    const mine = (a: Arm) => path.nearest(a.out.at(Math.min(12, a.out.length))).d < 1;
    return this.routesAt(n!).some((r) => r.turn === "direita" && mine(r.from) !== mine(r.to) && minRadius(routePath(this, n!, r).pts) < CAR_R);
  }

  /** O que não cabe na malha como ela está agora. */
  unsound() {
    let why = "";
    for (const n of this.nodes.values()) {
      const arms = this.armsOf(n.id);
      if (arms.length > 4) why ||= "Esse cruzamento já tem quatro vias.";
      if (arms.length < 2 || n.deco) continue;
      const fork = arms.length > 2 && this.forkAt(n);
      if (fork) {
        const r = right(fork.main.dir);
        const spans = fork.kids.map((a) => { const o = a.out.at(0); const c = dot(r, { x: o.x - n.x, z: o.z - n.z }); return [c - a.half, c + a.half]; }).sort((a, b) => a[0] - b[0]);
        if (spans.some((x, i) => i && x[0] < spans[i - 1][1] - 0.6)) why ||= "Já tem uma via nesta faixa. Escolha outra, ou demola a que está no meio.";
        continue;
      }
      const spur = this.spurAt(n);
      if (spur) {
        if (!spur.kid.spur!.apart) why ||= "Fica rente demais à via. Abra mais o ângulo ou estique.";
        continue;
      }
      arms.forEach((a, i) => {
        const gap = (arms[(i + 1) % arms.length].angle - a.angle + Math.PI * 2) % (Math.PI * 2);
        const own = [a, arms[(i + 1) % arms.length]].some((x) => dist(x.out.at(0), n) > 0.5);
        if (gap < (arms.length === 2 ? 1.2 : own || n.open ? 0.2 : 0.75)) why ||= "As vias se encontram num ângulo fechado demais.";
      });
    }
    for (const e of this.edges.values()) {
      if (e.deco || why) continue;
      const beside = [e.a, e.b].some((id) => this.spurAt(this.nodes.get(id)!));
      // Ao lado de uma saída, cada sentido tem o próprio espaço.
      const ways = oneWay(e.cls) ? [[false, true]] : [[false, true], [true, false]];
      const used = beside ? Math.max(...ways.map(([x, y]) => this.trim(e, true, x) + this.trim(e, false, y))) : this.trim(e, true) + this.trim(e, false);
      if (this.path(e).length - used < (e.ring ? RING_STRETCH : this.degree(e.a) === 1 || this.degree(e.b) === 1 ? 1 : beside ? 0.9 : [e.a, e.b].some((id) => this.seam(this.nodes.get(id)!)) ? 0.5 : 7)) why = e.ring ? RING_TIGHT : "Pouco espaço entre os cruzamentos.";
    }
    return why;
  }

  // ---- Rotatória -----------------------------------------------------------

  /** Círculo de mão única no sentido anti-horário; as vias que passam por ele param na borda. */
  planRing(c: V, radius: number, road: Cls): Plan {
    const cls = ringOf(road);
    const r = Math.round(Math.max(ringMin(road), Math.min(RING_MAX, radius)));
    const first = this.ringAt(c, r, cls);
    // Entradas largas ou próximas pedem mais raio: mostra o menor que cabe.
    for (let k = r, plan = first; k <= RING_MAX && (plan.ok || plan.why === RING_TIGHT); plan = this.ringAt(c, ++k, cls)) if (plan.ok) return plan;
    return first;
  }

  private ringAt(c: V, r: number, cls: Cls): Plan {
    const pts = Array.from({ length: 73 }, (_, i) => ({ x: c.x + Math.cos((i / 72) * Math.PI * 2) * r, z: c.z - Math.sin((i / 72) * Math.PI * 2) * r }));
    const path = new Path(pts);
    const spot: Snap = { kind: "free", p: c };
    const plan: Plan = { pts, ok: false, why: "", cost: Math.round(this.price(path, cls, 0)), meters: Math.round(path.length), from: spot, to: spot, cls, level: 0, ring: { c, r } };
    plan.why = this.refuseRing(plan, path);
    plan.ok = !plan.why;
    return plan;
  }

  private refuseRing(plan: Plan, path: Path): string {
    const { c, r } = plan.ring!;
    const half = halfOf(plan.cls);
    if (Math.abs(c.x) + r > BUILD.x - 4 || Math.abs(c.z) + r > BUILD.z - 4) return "Fora da área de obra.";
    if (path.pts.some((p) => this.inWater(p, 6)) || this.inWater(c)) return "A rotatória precisa de terra firme.";
    if (this.blocks.some((b) => dist(b, c) < b.r + half + r)) return "Há construções no caminho.";
    if (this.relief.blocks(c, half + r)) return "A rotatória não cabe na serra.";
    if (this.level.reserves?.some((a) => dist(a, c) < a.r + half + r)) return "A rotatória não cabe na área alagada.";
    if (this.railNear(c) < r + half + RAIL.clear - 8) return "A rotatória não cabe tão perto do trilho.";
    for (const n of this.nodes.values()) {
      if (n.deco) continue;
      const d = dist(n, c);
      if (d < r && n.fixed) return "A via da cidade não pode ficar dentro da rotatória.";
      if (d < r ? r - d < 6 : d - r < 13) return "Há uma ponta ou um cruzamento em cima da borda. Mude o raio.";
    }
    for (const e of this.edges.values()) {
      if (e.deco) continue;
      const other = this.path(e);
      const hits = crossings(path, other);
      const inside = [e.a, e.b].some((id) => dist(this.nodes.get(id)!, c) < r);
      if (e.ring && (hits.length || inside)) return "Já existe uma rotatória aqui.";
      if (e.level !== 0) {
        if (inside) return "Um elevado ou túnel termina aqui dentro.";
        if (hits.some((h) => !this.clears(path, 0, plan.cls, h.sa, other, e.level, e.cls, h.sb))) return "Aqui falta altura para passar por baixo.";
      } else if (hits.length) {
        if (e.fixed && hits.length > 1) return "A via da cidade não pode ficar dentro da rotatória.";
      } else if (!inside && path.pts.some((p) => other.nearest(p).d < half + halfOf(e.cls) + 1.5)) return "Perto demais de outra via.";
    }
    const keep = this.save();
    this.insertRing(plan);
    const why = this.unsound();
    this.load(keep);
    return why;
  }

  private insertRing({ ring, pts, cls }: Plan) {
    const { c, r } = ring!;
    const circle = new Path(pts);
    const spots: { a: number; id: number }[] = [];
    const angle = (p: V) => (Math.atan2(c.z - p.z, p.x - c.x) + Math.PI * 2) % (Math.PI * 2);
    for (const e of [...this.edges.values()]) {
      if (e.deco || e.level !== 0) continue;
      for (const h of crossings(circle, this.path(e))) {
        const live = [...this.edges.values()].find((x) => !x.deco && x.level === 0 && this.path(x).nearest(h.p).d < 0.1);
        if (live) spots.push({ a: angle(h.p), id: this.split(live, this.path(live).nearest(h.p).s) });
      }
    }
    // O miolo some: o que passava por dentro agora dá a volta.
    for (const e of [...this.edges.values()]) {
      if (e.deco || e.level !== 0) continue;
      const path = this.path(e);
      if (dist(path.at(path.length / 2), c) < r - 1) this.edges.delete(e.id);
    }
    for (const n of [...this.nodes.values()]) if (!n.deco && !n.fixed && dist(n, c) < r - 2 && !this.degree(n.id)) this.nodes.delete(n.id);
    // Sem vias bastantes, o círculo se fecha com pontos de passagem.
    for (let k = spots.length; k < 2; k++) {
      const a = k ? (spots[0].a + Math.PI) % (Math.PI * 2) : 0;
      spots.push({ a, id: this.addNode({ x: c.x + Math.cos(a) * r, z: c.z - Math.sin(a) * r }).id });
    }
    spots.sort((p, q) => p.a - q.a);
    const ringId = this.next++;
    spots.forEach((s, i) => {
      const t = spots[(i + 1) % spots.length];
      const sweep = (t.a - s.a + Math.PI * 2) % (Math.PI * 2);
      const steps = Math.max(6, Math.ceil((sweep * r) / 2), Math.ceil(sweep / 0.1));
      const line = Array.from({ length: steps + 1 }, (_, j) => {
        const a = s.a + (sweep * j) / steps;
        return { x: c.x + Math.cos(a) * r, z: c.z - Math.sin(a) * r };
      });
      this.nodes.get(s.id)!.mode = "preferencia";
      this.addEdge(s.id, t.id, line, cls, 0, { ring: ringId, cost: this.price(new Path(line), cls, 0) });
    });
    this.layout();
  }

  /** Quanto a pista recua antes do cruzamento; quem chega para mais atrás, na linha. */
  /** Até onde vai o asfalto do cruzamento. */
  edgeOf(e: Edge, atA: boolean) {
    return this.armsOf(atA ? e.a : e.b).find((x) => x.edge === e && x.atA === atA)!.setback;
  }

  trim(e: Edge, atA: boolean, arriving = true) {
    const id = atA ? e.a : e.b;
    const arm = this.armsOf(id).find((a) => a.edge === e && a.atA === atA)!;
    return cutOf(arm, arriving) + (arriving && this.isJunction(this.nodes.get(id)!) ? gapOf(arm) + this.stopOf(id, arm).back : 0);
  }

  insert(pts: V[], from: Snap, to: Snap, cls: Cls, level: Height) {
    // A segunda ponta pode cair num pedaço da via que a primeira acabou de dividir.
    const resolve = (s: Snap): number => {
      if (s.kind === "node") return s.id;
      if (s.kind === "free") return this.addNode(s.p).id;
      for (const e of this.edges.values()) {
        if (e.deco || e.level !== 0) continue;
        const hit = this.path(e).nearest(s.p);
        if (hit.d >= 0.1) continue;
        if (hit.s < 0.5) return e.a;
        return hit.s > this.path(e).length - 0.5 ? e.b : this.split(e, hit.s);
      }
      return this.addNode(s.p).id;
    };
    const a = resolve(from);
    const b = resolve(to);
    const path = new Path(pts);
    const cuts: { s: number; id: number }[] = [];
    if (level === 0) {
      for (const e of [...this.edges.values()]) {
        if (e.level !== 0 || e.deco) continue;
        const hits = crossings(path, this.path(e)).filter((h) => h.sa > 3 && h.sa < path.length - 3);
        for (const h of hits) {
          const live = [...this.edges.values()].find((x) => !x.deco && x.level === 0 && this.path(x).nearest(h.p).d < 0.1);
          if (live) cuts.push({ s: h.sa, id: this.split(live, this.path(live).nearest(h.p).s) });
        }
      }
    }
    cuts.sort((x, y) => x.s - y.s);
    const stops = [{ s: 0, id: a }, ...cuts, { s: path.length, id: b }];
    // Encaixada numa faixa da ponta, a via começa no meio da faixa, e não no eixo.
    const tip = (s: Snap, n: V) => (s.kind !== "free" && s.side ? tipOf(s) : { x: n.x, z: n.z });
    for (let i = 1; i < stops.length; i++) {
      const part = path.cut(stops[i - 1].s, stops[i].s);
      const [na, nb] = [this.nodes.get(stops[i - 1].id)!, this.nodes.get(stops[i].id)!];
      part[0] = i === 1 ? tip(from, na) : { x: na.x, z: na.z };
      part[part.length - 1] = i === stops.length - 1 ? tip(to, nb) : { x: nb.x, z: nb.z };
      this.addEdge(na.id, nb.id, part, cls, level, { cost: this.price(new Path(part), cls, level) });
    }
    this.layout();
    // Com duas entradas de verdade, os pontos que só fechavam o círculo saem.
    const idle = [...this.nodes.keys()].filter((id) => this.passes(id));
    for (const id of idle) this.dissolve(id);
    if (idle.length) this.layout();
  }

  split(e: Edge, s: number) {
    const path = this.path(e);
    const n = this.addNode(path.at(s));
    const k = s / path.length;
    const extra = { fixed: e.fixed, ring: e.ring };
    // Quem chega à rotatória espera quem já está nela.
    if (e.ring) n.mode = "preferencia";
    this.edges.delete(e.id);
    const first = this.addEdge(e.a, n.id, path.cut(0, s), e.cls, e.level, { ...extra, cost: e.cost * k });
    const second = this.addEdge(n.id, e.b, path.cut(s, path.length), e.cls, e.level, { ...extra, cost: e.cost * (1 - k) });
    this.rekey(e.a, `${e.id}a`, `${first.id}a`);
    this.rekey(e.b, `${e.id}b`, `${second.id}b`);
    return n.id;
  }

  /** Redesenha a via ao contrário, sem mudar nada no chão nem nos ajustes dos cruzamentos. */
  reverse(e: Edge): Edge {
    const { id, a, b, pts, cls, level, cost } = e;
    this.edges.delete(id);
    const back = this.addEdge(b, a, [...pts].reverse(), cls, level, { cost });
    this.rekey(a, `${id}a`, `${back.id}b`);
    this.rekey(b, `${id}b`, `${back.id}a`);
    return back;
  }

  /** A via mudou de número, mas os ajustes do cruzamento continuam valendo. */
  private rekey(node: number, was: string, is: string) {
    const n = this.nodes.get(node)!;
    const swap = <T>(x: T): T => JSON.parse(JSON.stringify(x).replace(new RegExp(`(?<![0-9])${was}(?=[0-2]?[",:])`, "g"), is));
    if (n.stop) n.stop = swap(n.stop);
    if (!n.custom) return;
    n.custom = swap(n.custom);
    n.custom.arms = n.custom.arms.split(",").sort().join();
  }

  build(p: Plan) {
    if (!p.ok) return false;
    if (p.ring) {
      this.insertRing(p);
      return true;
    }
    if (p.wider) this.widen(p.wider.ring, p.wider.r);
    this.insert(p.pts, p.from, p.to, p.cls, p.level);
    branchOff(this, p.pts, p.from, p.to);
    // Religar uma via reta não deixa emenda.
    for (const s of [p.from, p.to]) if (s.kind === "node" && !this.nodes.get(s.id)?.custom) this.dissolve(s.id);
    this.layout();
    return true;
  }

  /**
   * Como ficaria a via com outro tipo. Se a curva é fechada demais para ele,
   * procura um traçado mais aberto entre as mesmas pontas.
   */
  planSwap(id: number, cls: Cls): Plan {
    const e = this.edges.get(id)!;
    const end = (n: number): Snap => ({ kind: "node", id: n, p: { x: this.nodes.get(n)!.x, z: this.nodes.get(n)!.z } });
    const [from, to] = [end(e.a), end(e.b)];
    const make = (pts: V[], why: string): Plan => {
      const path = new Path(pts);
      return { pts, ok: !why, why, cost: Math.round(this.price(path, cls, e.level) - e.cost), meters: Math.round(path.length), from, to, cls, level: e.level };
    };
    if (e.fixed) return make(e.pts, "Esta via é da cidade e não muda. Dá para trocar as que você construiu.");
    if (e.ring) return make(e.pts, "Para mudar as faixas da rotatória, demola e desenhe de novo.");
    if (e.cls === cls) return oneWay(cls) ? make([...e.pts].reverse(), "") : make(e.pts, `Já é ${SPEC[cls].group.toLowerCase()} ${SPEC[cls].name.toLowerCase()}. Escolha outro tipo no menu.`);
    const keep = this.save();
    this.edges.delete(id);
    this.layout();
    let pts = e.pts;
    let why = this.refuse(new Path(pts), from, to, cls, e.level);
    if (why === TIGHT) for (const shape of ["curva", "reta"] as const) {
      const p = this.plan(from, to, cls, e.level, shape);
      if (!p.ok) continue;
      [pts, why] = [p.pts, ""];
      break;
    }
    if (why === TIGHT) why = `Curva fechada demais para ${SPEC[cls].group.toLowerCase()}. Demola e refaça mais aberta.`;
    this.load(keep);
    return make(pts, why);
  }

  /** Troca o tipo de uma via pronta; no mesmo tipo de mão única, inverte o sentido. */
  swap(id: number, cls: Cls): string {
    const p = this.planSwap(id, cls);
    if (!p.ok) return p.why;
    const now = this.edges.get(id)!;
    if (now.cls === cls) [now.a, now.b] = [now.b, now.a];
    now.pts = p.pts.map((v) => ({ x: v.x, z: v.z }));
    now.cls = cls;
    now.cost = this.price(new Path(now.pts), cls, now.level);
    this.layout();
    return "";
  }

  erase(id: number) {
    const e = this.edges.get(id);
    if (!e || e.fixed) return false;
    // A rotatória sai inteira.
    const gone = e.ring ? [...this.edges.values()].filter((x) => x.ring === e.ring) : [e];
    for (const x of gone) this.edges.delete(x.id);
    for (const n of new Set(gone.flatMap((x) => [x.a, x.b]))) this.dissolve(n);
    this.layout();
    return true;
  }

  /** Demole os primeiros `d` metros de um braço; o resto fica com uma ponta solta. */
  cutBack(arm: Arm, d: number) {
    const e = arm.edge;
    const node = this.nodes.get(arm.atA ? e.a : e.b)!;
    if (e.fixed || e.level !== 0) return false;
    const l = this.path(e).length;
    if (d < l - 8) {
      const cut = this.split(e, arm.atA ? d : l - d);
      this.layout();
      const inner = this.armsOf(node.id).find((a) => a.edge.a === cut || a.edge.b === cut);
      if (!inner) return false;
      this.edges.delete(inner.edge.id);
    } else this.edges.delete(e.id);
    this.dissolve(node.id);
    this.layout();
    return true;
  }

  /** Tira um nó que sobrou no meio de uma via contínua. */
  dissolve(id: number) {
    const node = this.nodes.get(id);
    if (!node || node.place || node.deco) return;
    const mine = [...this.edges.values()].filter((e) => e.a === id || e.b === id);
    if (!mine.length) {
      if (!node.fixed) this.nodes.delete(id);
      return;
    }
    if (mine.length !== 2) return;
    const [x, y] = mine;
    // Com sentidos diferentes, só emenda se as duas foram desenhadas para o mesmo lado.
    const directed = SPEC[x.cls].lanes[0] !== SPEC[x.cls].lanes[1];
    if (directed && (x.b === id) === (y.b === id)) return;
    // Só dois trechos de rotatória: juntar fecharia a via nela mesma.
    if (x.ring !== y.ring || (x.a === y.b && x.b === y.a)) return;
    if (x.cls !== y.cls || x.level !== 0 || y.level !== 0 || !!x.fixed !== !!y.fixed || (node.fixed && !x.fixed)) return;
    if (directed && x.a === id) mine.reverse();
    const [u, w] = mine;
    const head = u.b === id ? u.pts : [...u.pts].reverse();
    const tail = w.a === id ? w.pts : [...w.pts].reverse();
    if (dot(unit(head[head.length - 2], head[head.length - 1]), unit(tail[0], tail[1])) < 0.985) return;
    this.edges.delete(x.id);
    this.edges.delete(y.id);
    this.nodes.delete(id);
    const whole = this.addEdge(u.b === id ? u.a : u.b, w.a === id ? w.b : w.a, [...head, ...tail.slice(1)], x.cls, 0, { fixed: x.fixed, ring: x.ring, cost: x.cost + y.cost });
    this.rekey(whole.a, `${u.id}${u.b === id ? "a" : "b"}`, `${whole.id}a`);
    this.rekey(whole.b, `${w.id}${w.a === id ? "b" : "a"}`, `${whole.id}b`);
  }

  // ---- Regras de circulação ----------------------------------------------

  /** As duas vias que formam a principal do cruzamento. */
  mainArms(n: Node): Arm[] {
    const arms = this.armsOf(n.id).filter((a) => !a.edge.deco);
    const ring = arms.filter((a) => a.edge.ring);
    if (ring.length === 2) return ring;
    const pairs: { pair: Arm[]; score: number }[] = [];
    for (let i = 0; i < arms.length; i++) {
      for (let j = i + 1; j < arms.length; j++) {
        pairs.push({ pair: [arms[i], arms[j]], score: (arms[i].half + arms[j].half) * 0.3 - dot(arms[i].dir, arms[j].dir) * 3 });
      }
    }
    pairs.sort((a, b) => b.score - a.score);
    if (!pairs.length) return arms;
    if (!n.flip) return pairs[0].pair;
    const rest = pairs.slice(1);
    return (rest.find((p) => !p.pair.some((a) => pairs[0].pair.includes(a))) ?? rest[0] ?? pairs[0]).pair;
  }

  // ---- Ajuste fino do cruzamento ------------------------------------------

  /** Cria os ajustes a partir do que está valendo agora. */
  tune(n: Node) {
    n.custom ??= { arms: signature(this.armsOf(n.id)), routes: {}, rules: {}, phases: null };
    return n.custom;
  }

  lanesIn(n: Node) {
    return this.armsOf(n.id).flatMap((arm) => Array.from({ length: lanesIn(arm) }, (_, lane) => ({ arm, lane, key: laneKey(arm, lane) })));
  }

  routesAt(n: Node): Route[] {
    const out: Route[] = [];
    for (const m of this.movesAt(n)) {
      const key = laneKey(m.from, m.lane);
      if (n.custom?.routes[key]) continue;
      for (const outLane of m.outLanes) out.push({ from: m.from, lane: m.lane, to: m.to, outLane, turn: m.turn, key, outKey: laneKey(m.to, outLane) });
    }
    for (const [key, outs] of Object.entries(n.custom?.routes ?? {})) for (const outKey of outs) {
      const r = this.routeBetween(n, key, outKey);
      if (r) out.push(r);
    }
    return out;
  }

  /** A rota entre duas faixas, esteja ela ligada ou não. */
  routeBetween(n: Node, key: string, outKey: string): Route | null {
    const arms = this.armsOf(n.id);
    const own = (k: string) => arms.find((a) => armKey(a) === k.slice(0, -1));
    const [from, to, lane, outLane] = [own(key), own(outKey), +key.slice(-1), +outKey.slice(-1)];
    if (!from || !to || lane >= lanesIn(from) || outLane >= lanesOut(to)) return null;
    return { from, lane, to, outLane, turn: turnOf(from, to, arms.length), key, outKey };
  }

  toggleRoute(n: Node, key: string, outKey: string) {
    const list = this.routesAt(n).filter((r) => r.key === key).map((r) => r.outKey);
    this.tune(n).routes[key] = list.includes(outKey) ? list.filter((k) => k !== outKey) : [...list, outKey];
  }

  setRoutes(n: Node, key: string, outs: string[] | null) {
    if (outs) this.tune(n).routes[key] = outs;
    else if (n.custom) delete n.custom.routes[key];
  }

  ruleOf(n: Node, arm: Arm, lane: number): Rule {
    if (n.mode === "livre" || n.mode === "semaforo") return "segue";
    const own = n.custom?.rules[laneKey(arm, lane)];
    if (own) return own;
    const main = this.mainArms(n).some((a) => a.edge === arm.edge && a.atA === arm.atA);
    return main ? "segue" : n.mode === "pare" ? "para" : "cede";
  }

  private clear = new WeakMap<Node, { arms: Arm[]; routes: string; moves: Set<string> }>();

  /** Movimento que não cruza nem se junta com ninguém: passa direto, sem luz e sem placa. */
  isClear(n: Node, arm: Arm, turn: Turn) {
    if (!this.isJunction(n)) return false;
    const arms = this.armsOf(n.id);
    const routes = JSON.stringify(n.custom?.routes ?? null);
    let was = this.clear.get(n);
    if (was?.arms !== arms || was.routes !== routes) {
      const all = this.routesAt(n).map((r) => ({ from: r.key, path: routePath(this, n, r), head: neg(r.from.dir), move: moveKey(r.from, r.turn) }));
      const moves = new Set(all.map((r) => r.move));
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        if (clash(a, b)) { moves.delete(a.move); moves.delete(b.move); }
      }));
      this.clear.set(n, (was = { arms, routes, moves }));
    }
    return was.moves.has(moveKey(arm, turn));
  }

  /** O que este movimento obedece: a luz ou uma placa. */
  ruleFor(n: Node, arm: Arm, lane: number, turn: Turn): Rule | "luz" {
    if (this.isClear(n, arm, turn)) return "segue";
    const own = n.custom?.moves?.[moveKey(arm, turn)];
    return own ?? (n.mode === "semaforo" ? "luz" : this.ruleOf(n, arm, lane));
  }

  /** Dá uma regra só para um movimento; null volta a obedecer à entrada. */
  setMove(n: Node, key: string, rule: Rule | null) {
    // Num cruzamento sem placa, as outras entradas continuam como estavam.
    if (rule && n.mode === "livre" && this.lanesIn(n).length) this.setRule(n, this.lanesIn(n)[0].key, "segue");
    const c = this.tune(n);
    c.moves = { ...c.moves };
    if (rule) c.moves[key] = rule;
    else delete c.moves[key];
  }

  /** A faixa tem algum movimento que espera a luz? */
  litLane(n: Node, key: string) {
    const mine = this.routesAt(n).filter((r) => r.key === key);
    return !mine.length || mine.some((r) => this.ruleFor(n, r.from, r.lane, r.turn) === "luz");
  }

  setRule(n: Node, key: string, rule: Rule) {
    const now = Object.fromEntries(this.lanesIn(n).map((l) => [l.key, this.ruleOf(n, l.arm, l.lane)]));
    if (n.mode === "livre" || n.mode === "semaforo") n.mode = "preferencia";
    this.tune(n).rules = { ...now, [key]: rule };
  }

  /** Aplica um modelo pronto e esquece as regras feitas faixa a faixa. */
  preset(n: Node, mode: Mode) {
    n.mode = mode;
    if (!n.custom) return;
    n.custom.rules = {};
    // Ao ligar o semáforo, a conversão livre continua livre.
    const keep = mode === "semaforo" ? Object.entries(n.custom.moves ?? {}).filter(([, r]) => r !== "segue") : [];
    n.custom.moves = Object.fromEntries(keep);
  }

  phasesOf(n: Node): Phase[] {
    if (n.custom?.phases) return n.custom.phases;
    const main = this.mainArms(n);
    const lanes = this.lanesIn(n);
    return [true, false].map((first, i) => ({ green: n.green[i], open: lanes.filter((l) => main.includes(l.arm) === first).map((l) => l.key) }));
  }

  editPhases(n: Node, change: (list: Phase[]) => Phase[]) {
    const list = change(JSON.parse(JSON.stringify(this.phasesOf(n))) as Phase[]);
    this.tune(n).phases = list;
  }

  cycleOf(n: Node) {
    return this.phasesOf(n).reduce((sum, p) => sum + p.green + YELLOW + ALL_RED, 0);
  }

  /** Cor de uma faixa num instante do relógio. */
  lightAt(n: Node, key: string, clock: number): "verde" | "amarelo" | "vermelho" {
    const list = this.phasesOf(n);
    const cycle = this.cycleOf(n);
    let t = (((clock - (n.delay ?? 0)) % cycle) + cycle) % cycle;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const open = p.open.includes(key);
      if (t < p.green) return open ? "verde" : "vermelho";
      t -= p.green;
      if (t < YELLOW + ALL_RED) {
        if (!open) return "vermelho";
        // Segue aberta se a próxima fase também é dela.
        if (list[(i + 1) % list.length].open.includes(key)) return "verde";
        return t < YELLOW ? "amarelo" : "vermelho";
      }
      t -= YELLOW + ALL_RED;
    }
    return "vermelho";
  }

  /** Segundos de verde, amarelo e vermelho de uma faixa em cada ciclo. */
  timesOf(n: Node, key: string) {
    const out = { verde: 0, amarelo: 0, vermelho: 0 };
    const from = n.delay ?? 0;
    for (let t = 0; t < this.cycleOf(n); t++) out[this.lightAt(n, key, from + t + 0.5)]++;
    return out;
  }

  stopOf(node: number, arm: Arm) {
    return this.nodes.get(node)!.stop?.[armKey(arm)] ?? { back: 0, left: false };
  }

  /** Muda o poste de lugar; a linha de parada vai junto, até onde a via permite. */
  moveStop(n: Node, arm: Arm, back: number, left: boolean) {
    const key = armKey(arm);
    const base = cutOf(arm) + gapOf(arm);
    const free = arm.out.length - base - this.trim(arm.edge, !arm.atA) - 10;
    const ramp = arm.edge.level < 0 ? PORTAL - 3 - base : arm.edge.level > 0 ? LEAD + 4 - base : 99;
    const limit = Math.max(0, Math.min(30, free, ramp));
    n.stop = { ...n.stop, [key]: { back: Math.round(Math.max(0, Math.min(limit, back)) * 2) / 2, left } };
  }

  /** Movimentos permitidos e a faixa de onde cada um sai. */
  private movesAt(n: Node): Move[] {
    const arms = this.armsOf(n.id).filter((a) => !a.edge.deco);
    const out: Move[] = [];
    for (const from of arms) {
      const exits = arms
        .filter((a) => a !== from && lanesOut(a) > 0)
        .map((to) => {
          return { to, turn: turnOf(from, to, arms.length) };
        });
      const has = (t: Turn) => exits.some((e) => e.turn === t);
      const lanes = lanesIn(from);
      for (const { to, turn } of exits) {
        const width = lanesOut(to);
        if (!lanes || !width) continue;
        // A mureta da rodovia só deixa a alça entrar e sair pela direita.
        const [f, g] = [baseOf(from.edge.cls), baseOf(to.edge.cls)];
        if (f === "alca" && g === "alca" && arms.filter((a) => mainRoad(a.edge.cls)).length === 2) continue;
        if (turn === "esquerda" && ((f === "alca" && mainRoad(to.edge.cls)) || (g === "alca" && mainRoad(from.edge.cls)))) continue;
        // Numa emenda em que a via perdeu faixa pela esquerda, quem está na faixa que continua segue reto nela.
        const shift = arms.length === 2 ? laneShift(from.edge.cls, to.edge.cls) : 0;
        if (shift) {
          for (let lane = 0; lane < lanes; lane++) {
            const spot = (l: number) => Math.max(0, Math.min(width - 1, l + shift));
            const [lo, hi] = [lane ? spot(lane) : 0, lane === lanes - 1 ? width - 1 : spot(lane)];
            out.push({ from, to, turn, lane, outLanes: Array.from({ length: Math.max(1, hi - lo + 1) }, (_, i) => Math.min(lo, hi) + i) });
          }
          continue;
        }
        const every = Array.from({ length: lanes }, (_, i) => i);
        const spread = Array.from({ length: width }, (_, i) => i);
        // Quem vira usa a faixa do seu lado, a não ser que todos virem para lá.
        const round = from.edge.ring ? (to.edge.ring || (width > 1 && lanes > 1) ? every : [lanes - 1]) : to.edge.ring ? every : null;
        const allowed = round ?? (turn === "esquerda" && (has("reto") || has("direita")) ? [0] : turn === "direita" && (has("reto") || has("esquerda")) ? [lanes - 1] : every);
        for (const lane of allowed) {
          const outLanes = allowed.length === 1 ? spread : lane === lanes - 1 && width > lanes ? spread.slice(lane) : [Math.min(lane, width - 1)];
          out.push({ from, to, turn, lane, outLanes });
        }
      }
    }
    return out;
  }
}
