/**
 * Simulação de um cruzamento, sem nada de desenho.
 * Unidade: metro e segundo. x cresce para leste, z para sul. Mão direita.
 */
export type V = { x: number; z: number };
export type ArmId = "oeste" | "leste" | "norte" | "sul";
export type Side = "norte" | "sul";
export type Mode = "livre" | "preferencia" | "pare" | "semaforo";
export type Phase = "obra" | "pico" | "pausa" | "venceu" | "perdeu";
export type Light = "verde" | "amarelo" | "vermelho";
export type Kind = "carro" | "moto" | "onibus";

export const LANE = 3.3;
export const AVE_HALF = LANE * 2;
export const SIDE_HALF = LANE;
export const CORNER = 7;
/** Distância entre o fim da esquina e a linha de parada; a faixa de pedestres fica no meio. */
export const STOP_GAP = 4.6;
export const BOARD = { x: 128, z: 94 };
export const PEAK = 150;
export const J_RANGE = 34;
const MIN_RADIUS = 11;
/** Segundos com a fila chegando à borda do mapa até perder. */
export const SPILL_LIMIT = 8;

export const STUBS: Record<Side, V[]> = {
  norte: [
    { x: -20, z: -BOARD.z },
    { x: -18, z: -80 },
    { x: -15, z: -68 },
    { x: -13, z: -56 },
  ],
  sul: [
    { x: 22, z: BOARD.z },
    { x: 20, z: 80 },
    { x: 17, z: 68 },
    { x: 15, z: 56 },
  ],
};

export const ARM_NAMES: Record<ArmId, string> = {
  oeste: "Centro",
  leste: "Porto",
  norte: "Jacarandá",
  sul: "Vila Tijolo",
};

/** Viagens por minuto no auge do pico. */
const DEMAND: [ArmId, ArmId, number][] = [
  ["oeste", "leste", 16],
  ["leste", "oeste", 16],
  ["oeste", "norte", 2],
  ["oeste", "sul", 3],
  ["leste", "norte", 3],
  ["leste", "sul", 2],
  ["norte", "sul", 4.5],
  ["norte", "leste", 2.5],
  ["norte", "oeste", 3],
  ["sul", "norte", 4.5],
  ["sul", "oeste", 2.5],
  ["sul", "leste", 3],
];

const SIZE: Record<Kind, number> = { carro: 4.3, moto: 2.1, onibus: 10 };

export class Path {
  readonly cum: number[] = [0];
  constructor(readonly pts: V[]) {
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    }
  }
  get length() {
    return this.cum[this.cum.length - 1];
  }
  at(s: number): V {
    const { cum, pts } = this;
    if (s <= 0) return pts[0];
    if (s >= this.length) return pts[pts.length - 1];
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return { x: pts[lo].x + (pts[hi].x - pts[lo].x) * t, z: pts[lo].z + (pts[hi].z - pts[lo].z) * t };
  }
}

function unit(a: V, b: V): V {
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
}

/** Desloca a linha para a direita de quem anda nela. */
export function offset(pts: V[], d: number): V[] {
  return pts.map((p, i) => {
    const t = unit(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]);
    return { x: p.x - t.z * d, z: p.z + t.x * d };
  });
}

export function bezier(a: V, b: V, c: V, d: V, n = 24): V[] {
  const out: V[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    out.push({
      x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x,
      z: w[0] * a.z + w[1] * b.z + w[2] * c.z + w[3] * d.z,
    });
  }
  return out;
}

export function minRadius(pts: V[]) {
  let best = Infinity;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = unit(pts[i - 1], pts[i]);
    const b = unit(pts[i], pts[i + 1]);
    const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z));
    const step = Math.hypot(pts[i + 1].x - pts[i - 1].x, pts[i + 1].z - pts[i - 1].z) / 2;
    if (turn > 1e-5) best = Math.min(best, step / turn);
  }
  return best;
}

/** Curva que sai alinhada à ponta da rua e chega de frente na avenida. */
export function linkCurve(side: Side, jx: number) {
  const stub = STUBS[side];
  const end = stub[stub.length - 1];
  const dir = unit(stub[stub.length - 2], end);
  const sign = side === "norte" ? -1 : 1;
  const reach = (Math.abs(end.z) - AVE_HALF - CORNER - 2) * 0.42;
  const pts = bezier(
    end,
    { x: end.x + dir.x * reach, z: end.z + dir.z * reach },
    { x: jx, z: sign * (AVE_HALF + CORNER + 2 + reach) },
    { x: jx, z: sign * (AVE_HALF + CORNER + 2) },
    28,
  );
  return { pts, ok: minRadius(pts) >= MIN_RADIUS };
}

export function smoothStub(side: Side): V[] {
  const p = STUBS[side];
  return bezier(p[0], p[1], p[2], p[3], 16);
}

/** Linha central da borda do mapa até o centro do cruzamento. */
export function sideCentre(side: Side, jx: number): V[] {
  return [...smoothStub(side), ...linkCurve(side, jx).pts.slice(1), { x: jx, z: 0 }];
}

type Turn = "reto" | "direita" | "esquerda";
type Movement = {
  id: number;
  from: ArmId;
  to: ArmId;
  lane: number;
  turn: Turn;
  inKey: string;
  outKey: string;
  path: Path;
  stop: number;
  exit: number;
  vmax: number;
  vturn: number;
  /** Trecho [de, até] ocupado por conflito, por movimento rival. */
  conflicts: Map<number, [number, number]>;
};

export type Car = {
  id: number;
  kind: Kind;
  len: number;
  tint: number;
  move: Movement;
  s: number;
  v: number;
  go: boolean;
  waited: number;
  atLine: number;
  born: number;
};

const OPPOSITE: Record<ArmId, ArmId> = { oeste: "leste", leste: "oeste", norte: "sul", sul: "norte" };
/** Quem chega pela direita de cada aproximação. */
const FROM_RIGHT: Record<ArmId, ArmId> = { oeste: "sul", sul: "leste", leste: "norte", norte: "oeste" };
const ARMS: ArmId[] = ["oeste", "leste", "norte", "sul"];
const isAve = (a: ArmId) => a === "oeste" || a === "leste";

function turnOf(from: ArmId, to: ArmId): Turn {
  if (OPPOSITE[from] === to) return "reto";
  return FROM_RIGHT[from] === to ? "direita" : "esquerda";
}

function trim(pts: V[], from: number, to: number): V[] {
  const p = new Path(pts);
  const out = [p.at(from)];
  for (let i = 0; i < pts.length; i++) if (p.cum[i] > from + 0.05 && p.cum[i] < to - 0.05) out.push(pts[i]);
  out.push(p.at(to));
  return out;
}

export class Crossing {
  links: Partial<Record<Side, true>> = {};
  jx: number | null = null;
  mode: Mode = "livre";
  green = { avenida: 18, rua: 12 };
  phase: Phase = "obra";
  time = 0;
  clock = 0;
  cars: Car[] = [];
  served = 0;
  delay = 0;
  spill: Record<ArmId, number> = { oeste: 0, leste: 0, norte: 0, sul: 0 };
  lostAt: ArmId | null = null;
  moves: Movement[] = [];
  private order: Side[] = [];
  private wait: number[] = DEMAND.map(() => 0);
  private seed: number;
  private nextId = 1;

  constructor(readonly startSeed = 7, readonly load = 1.15) {
    this.seed = startSeed;
    this.wait = DEMAND.map(() => this.rnd());
  }

  private rnd() {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Onde a rua cairia na avenida: gruda no cruzamento que já existe. */
  snap(x: number) {
    return this.jx ?? Math.max(-J_RANGE, Math.min(J_RANGE, x));
  }

  connect(side: Side, x: number): boolean {
    if (this.phase !== "obra" || this.links[side]) return false;
    const jx = this.snap(x);
    if (!linkCurve(side, jx).ok) return false;
    this.jx = jx;
    this.links[side] = true;
    this.order.push(side);
    if (this.ready) this.buildMoves();
    return true;
  }

  undo() {
    if (this.phase !== "obra") return false;
    const last = this.order.pop();
    if (!last) return false;
    delete this.links[last];
    if (!this.order.length) this.jx = null;
    this.moves = [];
    return true;
  }

  get canUndo() {
    return this.phase === "obra" && this.order.length > 0;
  }

  get ready() {
    return !!this.links.norte && !!this.links.sul;
  }

  start() {
    if (!this.ready || this.phase !== "obra") return false;
    this.phase = "pico";
    return true;
  }

  togglePause() {
    if (this.phase === "pico") this.phase = "pausa";
    else if (this.phase === "pausa") this.phase = "pico";
  }

  /** Volta para a obra com o mesmo traçado e a mesma sinalização. */
  again() {
    this.phase = "obra";
    this.time = 0;
    this.clock = 0;
    this.cars = [];
    this.served = 0;
    this.delay = 0;
    this.spill = { oeste: 0, leste: 0, norte: 0, sul: 0 };
    this.lostAt = null;
    this.seed = this.startSeed;
    this.wait = DEMAND.map(() => this.rnd());
    this.nextId = 1;
  }

  private centre(arm: ArmId): V[] {
    const jx = this.jx!;
    if (arm === "norte" || arm === "sul") return sideCentre(arm, jx);
    const x0 = arm === "oeste" ? -BOARD.x : BOARD.x;
    return [
      { x: x0, z: 0 },
      { x: jx, z: 0 },
    ];
  }

  private buildMoves() {
    this.moves = [];
    const setback = (a: ArmId) => (isAve(a) ? SIDE_HALF : AVE_HALF) + CORNER;
    for (const [from, to] of DEMAND) {
      const turn = turnOf(from, to);
      const lanes = isAve(from) ? (turn === "reto" ? [0, 1] : turn === "esquerda" ? [0] : [1]) : [0];
      for (const lane of lanes) {
        const outLane = !isAve(to) ? 0 : isAve(from) ? lane : turn === "direita" ? 1 : 0;
        const off = (l: number) => LANE * (l + 0.5);
        const inC = this.centre(from);
        const inFull = new Path(inC).length;
        const inPts = offset(trim(inC, 0, inFull - setback(from) - STOP_GAP), off(lane));
        const outC = [...this.centre(to)].reverse();
        const outFull = new Path(outC).length;
        const outPts = offset(trim(outC, setback(to), outFull), off(outLane));
        const a = inPts[inPts.length - 1];
        const b = outPts[0];
        const da = unit(inPts[inPts.length - 2], a);
        const db = unit(b, outPts[1]);
        const k = Math.hypot(b.x - a.x, b.z - a.z) * (turn === "reto" ? 0.33 : 0.5);
        const mid = bezier(
          a,
          { x: a.x + da.x * k, z: a.z + da.z * k },
          { x: b.x - db.x * k, z: b.z - db.z * k },
          b,
          20,
        );
        const stop = new Path(inPts).length;
        const exit = stop + new Path(mid).length;
        this.moves.push({
          id: this.moves.length,
          from,
          to,
          lane,
          turn,
          inKey: `${from}${lane}`,
          outKey: `${to}${outLane}`,
          path: new Path([...inPts, ...mid.slice(1), ...outPts.slice(1)]),
          stop,
          exit,
          vmax: isAve(from) ? 13.9 : 11.1,
          vturn: turn === "reto" ? 12 : turn === "direita" ? 5.5 : 7,
          conflicts: new Map(),
        });
      }
    }
    for (const a of this.moves) {
      for (const b of this.moves) {
        if (a.from === b.from) continue;
        let lo = Infinity;
        let hi = -Infinity;
        for (let s = a.stop; s <= a.exit + 1; s += 0.6) {
          const p = a.path.at(s);
          for (let r = b.stop; r <= b.exit + 1; r += 0.6) {
            const q = b.path.at(r);
            if (Math.hypot(p.x - q.x, p.z - q.z) > 2.5) continue;
            lo = Math.min(lo, s);
            hi = Math.max(hi, s);
            break;
          }
        }
        if (hi >= lo) a.conflicts.set(b.id, [lo, hi]);
      }
    }
  }

  light(arm: ArmId): Light {
    const { avenida, rua } = this.green;
    const cycle = avenida + rua + 8;
    const t = this.time % cycle;
    const mine = isAve(arm) ? t : t - avenida - 4;
    const len = isAve(arm) ? avenida : rua;
    if (mine >= 0 && mine < len) return "verde";
    if (mine >= len && mine < len + 3) return "amarelo";
    return "vermelho";
  }

  /** Verdadeiro quando `a` precisa esperar `b`. */
  private yields(a: Movement, b: Movement): boolean {
    if (this.mode === "semaforo") {
      return a.turn === "esquerda" && OPPOSITE[a.from] === b.from && b.turn !== "esquerda";
    }
    if (this.mode === "livre") return FROM_RIGHT[a.from] === b.from || this.leftAgainst(a, b);
    if (isAve(a.from) !== isAve(b.from)) return !isAve(a.from);
    return this.leftAgainst(a, b);
  }

  private leftAgainst(a: Movement, b: Movement) {
    return a.turn === "esquerda" && OPPOSITE[a.from] === b.from && b.turn !== "esquerda";
  }

  private mayEnter(car: Car, lineup: Car[], force = false): boolean {
    const m = car.move;
    const gap = m.stop - car.s;
    if (this.mode === "semaforo") {
      const light = this.light(m.from);
      if (light === "vermelho") return false;
      // No amarelo passa quem não consegue parar ou quem já esperava para virar à esquerda.
      const turning = m.turn === "esquerda" && car.atLine > 1;
      if (light === "amarelo" && !turning && (car.v * car.v) / (2 * 3.2) < gap) return false;
    }
    if (this.mode === "pare" && !isAve(m.from) && car.atLine < 0.9) return false;
    // Não fecha o cruzamento: só entra se couber do outro lado.
    for (const o of this.cars) {
      if (o === car || o.move.outKey !== m.outKey || o.s < o.move.stop) continue;
      const rear = o.s - o.len - o.move.exit;
      if (rear < car.len + 2.5 && o.v < 3) return false;
    }
    const reach = (d: number) => {
      // Tempo até percorrer d acelerando a partir da velocidade atual.
      const a = 2.2;
      const top = m.vturn;
      const tTop = Math.max(0, (top - car.v) / a);
      const dTop = car.v * tTop + (a * tTop * tTop) / 2;
      return d <= dTop ? (-car.v + Math.sqrt(car.v * car.v + 2 * a * d)) / a : tTop + (d - dTop) / top;
    };
    for (const [rid, mine] of m.conflicts) {
      const rival = this.moves[rid];
      const theirs = rival.conflicts.get(m.id);
      if (!theirs) continue;
      const clear = reach(mine[1] - car.s + car.len);
      for (const o of this.cars) {
        if (o.move !== rival) continue;
        if (o.go) {
          if (o.s - o.len < theirs[1]) return false;
          continue;
        }
        if (force || !this.yields(m, rival)) continue;
        if (this.mode === "semaforo" && this.light(rival.from) !== "verde") continue;
        const eta = (theirs[0] - o.s) / Math.max(o.v, 6);
        if (eta < clear + 0.8 && !(o.v < 0.3 && !lineup.includes(o))) return false;
      }
    }
    return true;
  }

  private factor() {
    const t = this.clock / PEAK;
    return t < 0.45 ? 0.55 + t : 1;
  }

  private spawn(dt: number) {
    DEMAND.forEach(([from, to, perMin], i) => {
      this.wait[i] += (dt * perMin * this.load * this.factor() * (0.5 + this.rnd())) / 60;
      if (this.wait[i] < 1) return;
      const options = this.moves.filter((m) => m.from === from && m.to === to);
      const load = (m: Movement) => this.cars.filter((c) => c.move.inKey === m.inKey && !c.go).length;
      options.sort((a, b) => load(a) - load(b));
      const roll = this.rnd();
      const kind: Kind = roll < 0.16 ? "moto" : roll > 0.94 && isAve(from) && isAve(to) ? "onibus" : "carro";
      for (const m of options) {
        const last = Math.min(...this.cars.filter((c) => c.move.inKey === m.inKey).map((c) => c.s - c.len), 99);
        if (last < 4) continue;
        this.wait[i] -= 1;
        this.cars.push({
          id: this.nextId++,
          kind,
          len: SIZE[kind],
          tint: this.rnd(),
          move: m,
          s: 0,
          v: Math.min(m.vmax * 0.7, Math.max(0, last - 3)),
          go: false,
          waited: 0,
          atLine: 0,
          born: this.clock,
        });
        return;
      }
      this.wait[i] = Math.min(this.wait[i], 3);
    });
  }

  step(dt: number) {
    if (this.phase !== "pico") return;
    this.time += dt;
    this.clock += dt;
    this.spawn(dt);

    // Primeiro carro ainda não liberado de cada faixa.
    const heads = new Map<string, Car>();
    for (const c of this.cars) {
      if (c.go) continue;
      const h = heads.get(c.move.inKey);
      if (!h || c.s > h.s) heads.set(c.move.inKey, c);
    }
    const lineup = [...heads.values()];
    let freed = false;
    for (const c of lineup.sort((a, b) => b.atLine - a.atLine)) {
      const gap = c.move.stop - c.s;
      if (gap < 1.6 && c.v < 0.6) c.atLine += dt;
      if (gap < Math.max(15, (c.v * c.v) / (2 * 2.6) + 3) && this.mayEnter(c, lineup)) {
        c.go = true;
        freed = true;
      }
    }
    // Impasse (todos cedendo a vez): passa quem espera há mais tempo e não cruza com ninguém.
    if (!freed && this.mode !== "semaforo") {
      const near = this.mode === "livre" ? 12 : 30;
      const coming = lineup.some((c) => c.atLine === 0 && c.move.stop - c.s < near);
      const stuck = lineup.filter((c) => c.atLine > 1.6);
      if (stuck.length > 1 && !coming) {
        const first = stuck.find((c) => this.mayEnter(c, lineup, true));
        if (first) first.go = true;
      }
    }

    for (const c of this.cars) {
      const m = c.move;
      let gap = Infinity;
      let lead = 0;
      const see = (g: number, v: number) => {
        if (g < gap) {
          gap = g;
          lead = v;
        }
      };
      for (const o of this.cars) {
        if (o === c) continue;
        if (o.move.inKey === m.inKey && o.s > c.s && (o.move === m || o.s - o.len < o.move.stop + 5)) {
          see(o.s - o.len - c.s, o.v);
        } else if (o.move.outKey === m.outKey && c.go && o.go) {
          const mine = m.path.length - c.s;
          const other = o.move.path.length - o.s;
          if (other < mine || (other === mine && o.id < c.id)) see(mine - other - o.len, o.v);
        }
      }
      if (!c.go) see(m.stop - c.s, 0);
      let want = m.vmax;
      if (c.s < m.exit) {
        const d = Math.max(0, m.stop - c.s);
        want = Math.min(want, Math.sqrt(m.vturn * m.vturn + 2 * 2.4 * d));
      }
      const star = (c.go || gap > 3 ? 2 : 0.5) + Math.max(0, c.v * 1.15 + (c.v * (c.v - lead)) / (2 * Math.sqrt(2.2 * 3)));
      const brake = gap === Infinity ? 0 : (star / Math.max(0.3, gap)) ** 2;
      const acc = Math.max(-8, 2.2 * (1 - (c.v / want) ** 4 - brake));
      c.v = Math.max(0, c.v + acc * dt);
      if (gap < 0.5) c.v = Math.min(c.v, Math.max(0, lead * 0.8));
      c.s += c.v * dt;
      if (!c.go && c.s > m.stop) c.s = m.stop;
      if (c.v < 1) {
        c.waited += dt;
        this.delay += dt;
      }
    }

    const before = this.cars.length;
    this.cars = this.cars.filter((c) => c.s < c.move.path.length);
    this.served += before - this.cars.length;

    for (const arm of ARMS) {
      const full = this.cars.some((c) => c.move.from === arm && c.s < 14 && c.v < 0.8);
      this.spill[arm] = Math.max(0, this.spill[arm] + (full ? dt : -dt * 0.5));
      if (this.spill[arm] >= SPILL_LIMIT) {
        this.phase = "perdeu";
        this.lostAt = arm;
        return;
      }
    }
    if (this.clock >= PEAK) this.phase = "venceu";
  }

  /** Quanto da rua a fila ocupa, de 0 a 1. */
  queue(arm: ArmId) {
    let far = 0;
    for (const c of this.cars) {
      if (c.move.from !== arm || c.go || c.v > 2) continue;
      far = Math.max(far, (c.move.stop - c.s + c.len) / c.move.stop);
    }
    return Math.min(1, far);
  }

  /** Espera parada média, por veículo que já entrou no mapa. */
  get meanWait() {
    return this.delay / Math.max(1, this.nextId - 1);
  }
}
