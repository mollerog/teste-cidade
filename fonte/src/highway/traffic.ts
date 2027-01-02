import { crossings, lerp, neg, offset, Path, rng, type V } from "./geo";
import { closedAt, RAIL } from "./rails";
import type { Day, Level } from "./levels";
import { atGrade, clash, givesWay, routePath } from "./junction";
import { cutOf, gapOf, isFast, laneAt, minCurve, Net, SPEC, type Arm, type Node, type Turn } from "./net";

export type Phase = "obra" | "pico" | "pausa" | "venceu" | "perdeu";
/** Velocidade de quem passa num cruzamento direto de rodovia, em m/s. */
const HARSH_SPEED = 7;

export type Light = "verde" | "amarelo" | "vermelho";
export type Kind = "carro" | "moto" | "onibus" | "caminhao";

/** Segundos com a fila chegando à placa da cidade até perder. */
export const SPILL_LIMIT = 8;
/** Segundos de chuva e, com um carro quebrado, até o guincho levar. */
export const RAIN_TIME = 60;
export const TOW_TIME = 30;
/** Quando a chuva começa e quando o carro quebra, em partes do pico. */
const RAIN_AT = 0.22;
const CRASH_AT = 0.5;
/** Na chuva: quanto a velocidade cai e o espaço entre os carros aumenta. */
const RAIN_SLOW = 0.25;
const RAIN_GAP = 0.3;
/** Da origem dos carros até a placa da cidade, em metros. */
export const SIGN = 86;
/** Onde fica a placa; em saída curta ela recua, para não cair no cruzamento. */
export const signAt = (line: V[]) => Math.min(SIGN, new Path(line).length * 0.7);
/** Ônibus e caminhão não passam disto, em m/s. */
const HEAVY_SPEED = 15;
const SIZE: Record<Kind, number> = { carro: 4.3, moto: 2.1, onibus: 10, caminhao: 9 };

/** Trecho menor que isto não dá espaço para trocar de faixa. */
const SHIFT_ROOM = 40;
/** Segundos que uma troca de faixa custa para quem já está na via. */
const SHIFT_COST = 4;
/** Ao planejar o caminho ela pesa mais: quem pode já entra na faixa certa. */
const PLAN_COST = 25;
/** Quanto pesa um veículo parado no meio da faixa, sem fila na frente dele. */
const BLOCK_COST = 30;
/** Só troca por vantagem quem ganha mais do que isto, em segundos. */
const SHIFT_GAIN = 4;
/** Perto do cruzamento a divisa é cheia: só troca quem precisa. */
const SOLID = 20;

/** Uma faixa de uma via, num sentido. */
export type Seg = {
  id: number;
  edge: number;
  lane: number;
  path: Path;
  /** Altura em cada posição da faixa. */
  rise: (s: number) => number;
  hidden: (s: number) => boolean;
  vmax: number;
  /** Número da rotatória de que este trecho faz parte; 0 fora dela. */
  ring: number;
  /** Segundos que cada um deixa até o carro da frente. */
  headway: number;
  /** Quantos carros já passaram por aqui neste pico. */
  flow: number;
  node: Node;
  from: string | null;
  to: string | null;
  outs: Conn[];
  cars: Car[];
  /** As faixas deste sentido, da esquerda para a direita; só ela mesma onde não dá para trocar. */
  row: Seg[];
  /** Quem já trocou, mas ainda ocupa um pedaço desta faixa. */
  ghosts: Car[];
  /** Onde a faixa cruza um trilho: posição nela, qual linha e em que ponto dela. */
  tracks: { s: number; rail: number; at: number }[];
};
/** Troca de faixa: o carro já conta na faixa nova e desliza até ela entre `s0` e `s0 + len`. */
type Shift = { from: Seg; to: Seg; s0: number; len: number };
/** Caminho dentro do cruzamento, de uma faixa a outra. */
export type Conn = {
  id: number;
  node: Node;
  from: Seg;
  to: Seg;
  arm: Arm;
  lane: number;
  /** Faixa de chegada, na mesma chave usada pelos ajustes do cruzamento. */
  key: string;
  /** Altura da pista em cada ponto. */
  rise: (s: number) => number;
  turn: Turn;
  head: V;
  path: Path;
  vmax: number;
  free: boolean;
  /** Fora de cruzamento, duas faixas viram uma e os carros se intercalam. */
  zip: boolean;
  rivals: { conn: Conn; mine: [number, number]; theirs: [number, number] }[];
  /** Até onde este caminho ainda está colado em cada outro que sai da mesma faixa. */
  split: Map<Conn, number>;
  /** Liberados para entrar, dentro, ou com a traseira ainda dentro. */
  users: Car[];
};
export type Car = {
  id: number;
  kind: Kind;
  len: number;
  tint: number;
  home: string;
  dest: string;
  seg: Seg;
  conn: Conn | null;
  next: Conn | null;
  prev: Conn | null;
  prevSeg: Seg | null;
  s: number;
  v: number;
  go: boolean;
  atLine: number;
  travel: number;
  shift: Shift | null;
  /** Faixa em que precisa entrar para não perder a saída. */
  want: Seg | null;
  /** Segundos até pensar de novo em trocar. */
  think: number;
  /** Segundos parado. */
  still: number;
  /** Esperando na cancela do trem. */
  atRail?: boolean;
};


export class Traffic {
  phase: Phase = "obra";
  day: Day;
  clock = 0;
  cars: Car[] = [];
  segs: Seg[] = [];
  conns: Conn[] = [];
  served = 0;
  entered = 0;
  delay = 0;
  /** Relógio dos trens, que passam também durante a obra, e a parte da espera na cancela. */
  trainTime = 0;
  railDelay = 0;
  /** Trocas de faixa feitas no meio da via. */
  shifts = 0;
  /** Carro parado na pista e segundos até o guincho levar. */
  broken: { car: Car; left: number } | null = null;
  /** Segundos de chuva que faltam. */
  rain = 0;
  onEvent: (what: "chuva" | "sol" | "quebrou" | "guincho") => void = () => {};
  /** Imprevistos do dia que ainda não aconteceram. */
  private due = { rain: false, crash: false };
  spill: Record<string, number> = {};
  lostAt: string | null = null;
  private far = new Map<string, Float64Array>();
  private wait: number[] = [];
  private rnd = rng(1);
  private nextId = 1;
  private reroute = 0;
  /** Cruzamentos em que ninguém atravessa ninguém. */
  private soft = new Set<Node>();
  private harsh = new Set<Node>();
  /** Caminhos que chegam a cada faixa. */
  private into = new Map<Seg, Conn[]>();
  private busy: [Node, Seg[], Conn[]][] = [];

  constructor(readonly net: Net, readonly level: Level) {
    this.day = level.days[0];
    this.clear();
  }

  clear() {
    this.phase = "obra";
    this.clock = 0;
    this.cars = [];
    this.segs = [];
    this.conns = [];
    this.served = this.entered = this.delay = this.shifts = 0;
    this.trainTime = this.railDelay = 0;
    this.broken = null;
    this.rain = 0;
    this.due = { rain: false, crash: false };
    this.spill = Object.fromEntries(this.level.places.map((p) => [p.id, 0]));
    this.lostAt = null;
    this.rnd = rng(this.level.seed);
    this.wait = this.level.demand.map(() => this.rnd());
    this.nextId = 1;
    this.reroute = 0;
  }

  /** Primeira viagem sem caminho, ou null se dá para soltar o trânsito. */
  missing(): [string, string] | null {
    this.prepare();
    for (const [a, b, rate] of this.level.demand) {
      if (!rate) continue;
      const far = this.far.get(b)!;
      if (!this.segs.some((s) => s.from === a && far[s.id] < Infinity)) return [a, b];
    }
    return null;
  }

  /** Refaz as ligações depois de uma mudança na obra. */
  survey() {
    if (this.phase === "obra") this.prepare();
  }

  /** O caminho que a viagem faria agora, trecho a trecho; null se ainda falta ligar. */
  trip(a: string, b: string): { path: Path; rise: (s: number) => number }[] | null {
    const far = this.far.get(b);
    if (!far) return null;
    let seg = this.segs.filter((s) => s.from === a && far[s.id] < Infinity).sort((p, q) => far[p.id] - far[q.id])[0];
    if (!seg) return null;
    const list: { path: Path; rise: (s: number) => number }[] = [seg];
    for (let i = 0; i < 80 && seg.to !== b; i++) {
      const aside = this.better(seg, b);
      if (aside) {
        // A linha muda de faixa no meio do trecho.
        const shift = { from: seg, to: aside, s0: aside.path.length / 2 - 12, len: 24 };
        const n = Math.ceil(aside.path.length / 2);
        list[list.length - 1] = { path: new Path(Array.from({ length: n + 1 }, (_, k) => slide(shift, (aside.path.length * k) / n))), rise: aside.rise };
        seg = aside;
      }
      const c = this.pick(seg, b);
      if (!c) return null;
      list.push(c, c.to);
      seg = c.to;
    }
    return list;
  }

  /** Veículos desta viagem na malha e quantos deles estão parados. */
  onRoute(a: string, b: string) {
    const all = this.cars.filter((c) => c.home === a && c.dest === b);
    return { all: all.length, still: all.filter((c) => c.v < 1).length };
  }

  start() {
    this.clear();
    if (this.missing()) return false;
    this.phase = "pico";
    if (!this.level.free) this.due = { rain: !!this.day.rain, crash: !!this.day.crash };
    return true;
  }

  /** Quanto está molhado, de 0 a 1: a chuva chega e passa aos poucos. */
  get wet() {
    return this.rain > 0 ? Math.min(1, (RAIN_TIME - this.rain) / 4, this.rain / 4) : 0;
  }

  shower() {
    if (this.rain > 0) return false;
    this.rain = RAIN_TIME;
    this.onEvent("chuva");
    return true;
  }

  /** Quebra um carro na via mais movimentada em que dá para parar; falso se não há nenhum agora. */
  breakdown() {
    if (this.broken) return false;
    let best: Car | null = null;
    for (const c of this.cars) {
      const { seg } = c;
      // Fora de cruzamento e rotatória, com espaço para frear e para quem vem atrás desviar.
      if (c.conn || c.go || c.prev || c.shift || seg.ring || c.s < c.len + 8) continue;
      if (seg.path.length - c.s < c.v ** 2 / 12 + 25) continue;
      // Perto da placa da cidade seria derrota na certa.
      if (seg.from && c.s < SIGN + 20) continue;
      // Nem em cima do trilho.
      if (seg.tracks.some((t) => Math.abs(t.s - c.s) < 30)) continue;
      if (!best || seg.flow > best.seg.flow) best = c;
    }
    if (!best) return false;
    this.broken = { car: best, left: TOW_TIME };
    this.reconsider();
    this.onEvent("quebrou");
    return true;
  }

  /** Quem ainda pode escolher a saída escolhe de novo, com a via como está agora. */
  private reconsider() {
    this.measure();
    for (const c of this.cars) if (!c.conn && !c.go && c.next) c.next = this.pick(c.seg, c.dest);
  }

  private surprises(dt: number) {
    if (this.due.rain && this.clock >= this.level.peak * RAIN_AT) this.due.rain = !this.shower();
    if (this.due.crash && this.clock >= this.level.peak * CRASH_AT) this.due.crash = !this.breakdown();
    if (this.rain > 0) {
      this.rain = Math.max(0, this.rain - dt);
      if (!this.rain) this.onEvent("sol");
    }
    const b = this.broken;
    if (!b || (b.left -= dt) > 0) return;
    drop(b.car.seg.cars, b.car);
    drop(this.cars, b.car);
    this.entered--;
    this.broken = null;
    this.reconsider();
    this.onEvent("guincho");
  }

  togglePause() {
    if (this.phase === "pico") this.phase = "pausa";
    else if (this.phase === "pausa") this.phase = "pico";
  }

  private prepare() {
    const { net } = this;
    this.segs = [];
    this.conns = [];
    const bySeat = new Map<string, Seg>();
    const seat = (edge: number, leavesA: boolean, lane: number) => `${edge}${leavesA ? "a" : "b"}${lane}`;
    for (const e of net.edges.values()) {
      const line = net.path(e);
      const curve = Math.sqrt(2.6 * minCurve(line));
      for (const leavesA of [true, false]) {
        const pts = leavesA ? e.pts : [...e.pts].reverse();
        const full = new Path(pts);
        const cut0 = net.trim(e, leavesA, false);
        const cut1 = net.trim(e, !leavesA, true);
        const centre = full.cut(cut0, full.length - cut1);
        const from = net.nodes.get(leavesA ? e.a : e.b)!;
        const to = net.nodes.get(leavesA ? e.b : e.a)!;
        const first = this.segs.length;
        for (let lane = 0; lane < SPEC[e.cls].lanes[leavesA ? 0 : 1]; lane++) {
          const path = new Path(offset(centre, laneAt(e.cls, lane)));
          const k = (full.length - cut0 - cut1) / path.length;
          const tracks = e.level !== 0 ? [] : net.rails.flatMap((r, rail) => crossings(path, r).map((h) => ({ s: h.sa, rail, at: h.sb })));
          const seg: Seg = {
            id: this.segs.length, edge: e.id, lane, path,
            rise: (s) => net.heightAt(full, e.level, cut0 + s * k),
            hidden: (s) => net.hidden(full, e.level, cut0 + s * k),
            vmax: Math.min(SPEC[e.cls].speed, curve), ring: e.ring ?? 0, headway: isFast(e.cls) ? 0.8 : 1.15, node: to, from: from.place ?? null, to: to.place ?? null, outs: [], cars: [], row: [], ghosts: [], flow: 0, tracks,
          };
          this.segs.push(seg);
          bySeat.set(seat(e.id, leavesA, lane), seg);
        }
        const row = this.segs.slice(first);
        for (const s of row) s.row = !e.ring && row.every((q) => q.path.length >= SHIFT_ROOM) ? row : [s];
      }
    }
    for (const n of net.nodes.values()) {
      if (n.place) continue;
      const here: Conn[] = [];
      for (const m of net.routesAt(n)) {
          const from = bySeat.get(seat(m.from.edge.id, !m.from.atA, m.lane))!;
          const to = bySeat.get(seat(m.to.edge.id, m.to.atA, m.outLane))!;
          const path = routePath(net, n, m);
          const slow = Math.max(5.5, Math.sqrt(4.4 * minCurve(path)));
          const joint = path.length < 8;
          const open = net.isJunction(n);
          const { back } = net.stopOf(n.id, m.from);
          const edge = m.from.edge;
          const conn: Conn = {
            id: this.conns.length, node: n, from, to, arm: m.from, lane: m.lane, key: m.key, turn: m.turn, head: neg(m.from.dir), path,
            rise: (s) => (s < back ? net.heightAt(m.from.out, edge.level, cutOf(m.from) + gapOf(m.from) + back - s) : 0),
            vmax: joint ? from.vmax : open ? Math.min(slow, from.vmax, m.turn === "reto" ? 13 : 9) : Math.min(slow, from.vmax), free: false, zip: !open && m.turn === "reto", rivals: [], split: new Map(), users: [],
          };
          this.conns.push(conn);
          from.outs.push(conn);
          here.push(conn);
      }
      for (const a of here) for (const b of here) {
        if (a !== b && a.from === b.from) {
          let s = 0;
          while (s < b.path.length && a.path.nearest(b.path.at(s)).d < 2.3) s += 0.7;
          a.split.set(b, s);
        }
        const hit = clash(a, b);
        if (hit) a.rivals.push({ conn: b, ...hit });
      }
    }
    for (const c of this.conns) {
      c.free = !c.rivals.length;
      // Sem ninguém para cruzar, a via segue na velocidade dela.
      if (c.turn === "reto" && c.rivals.every((r) => r.conn.to.edge === c.to.edge && r.conn.turn !== "reto")) c.vmax = Math.min(c.from.vmax, c.to.vmax);
    }
    this.soft = new Set([...net.nodes.values()].filter((n) => this.conns.every((c) => c.node !== n || c.rivals.every((r) => r.conn.to.edge === c.to.edge))));
    // Cruzamento direto na rodovia: todos freiam forte e pedem uma brecha maior.
    this.harsh = new Set([...net.nodes.values()].filter((n) => net.isJunction(n) && atGrade(net, n, this.soft.has(n))));
    for (const c of this.conns) if (this.harsh.has(c.node)) c.vmax = Math.min(c.vmax, HARSH_SPEED);
    this.into = new Map();
    for (const c of this.conns) this.into.set(c.to, [...(this.into.get(c.to) ?? []), c]);
    this.busy = [];
    for (const n of net.nodes.values()) {
      const conns = this.conns.filter((c) => c.node === n);
      if (conns.length) this.busy.push([n, [...new Set(conns.map((c) => c.from))], conns]);
    }
    this.measure();
  }

  /** Tempo de cada faixa até cada destino, contando as filas do momento. */
  private measure() {
    for (const p of this.level.places) {
      const far = new Float64Array(this.segs.length).fill(Infinity);
      const open: Seg[] = [];
      // A faixa com o carro quebrado custa caro: muito, se não há outra ao lado.
      const stalled = (s: Seg) => (this.broken?.car.seg !== s ? 0 : s.row.length < 2 ? 60 : 6);
      // Cada cancela custa, em média, alguns segundos de espera.
      const cost = (s: Seg) => s.path.length / s.vmax + s.cars.length * 1.5 + stalled(s) + s.tracks.length * 4;
      for (const s of this.segs) if (s.to === p.id) { far[s.id] = cost(s); open.push(s); }
      const back = new Map<Seg, Seg[]>();
      for (const c of this.conns) back.set(c.to, [...(back.get(c.to) ?? []), c.from]);
      while (open.length) {
        open.sort((a, b) => far[b.id] - far[a.id]);
        const s = open.pop()!;
        for (const q of back.get(s) ?? []) {
          const d = far[s.id] + cost(q) + 3;
          if (d < far[q.id] - 1e-6) { far[q.id] = d; if (!open.includes(q)) open.push(q); }
        }
        for (const q of s.row) {
          const d = far[s.id] + PLAN_COST * Math.abs(q.lane - s.lane);
          if (d < far[q.id] - 1e-6) { far[q.id] = d; if (!open.includes(q)) open.push(q); }
        }
      }
      this.far.set(p.id, far);
    }
  }

  private pick(seg: Seg, dest: string): Conn | null {
    const far = this.far.get(dest)!;
    let best: Conn | null = null;
    let d = Infinity;
    for (const c of seg.outs) {
      const k = far[c.to.id] + c.to.cars.length * 0.5;
      if (k < d) { d = k; best = c; }
    }
    return best;
  }

  /** Segundos do fim desta faixa até o destino, sem trocar mais de faixa nela. */
  private onward(seg: Seg, dest: string) {
    if (seg.to) return seg.to === dest ? 0 : Infinity;
    const far = this.far.get(dest)!;
    return seg.outs.reduce((d, c) => Math.min(d, far[c.to.id] + 3), Infinity);
  }

  /** Para a viagem desenhada: a outra faixa do trecho de onde o caminho é mais curto. */
  private better(seg: Seg, dest: string) {
    const cost = (s: Seg) => this.onward(s, dest) + SHIFT_COST * Math.abs(s.lane - seg.lane);
    const best = seg.row.reduce((a, b) => (cost(b) < cost(a) ? b : a), seg);
    return best === seg ? null : best;
  }

  /** Segundos daqui ao destino por esta faixa, contando a fila e quem vai devagar na frente. */
  private laneCost(c: Car, seg: Seg, s: number) {
    const on = this.onward(seg, c.dest);
    if (on === Infinity) return on;
    let queue = 0;
    let lead: Car | null = null;
    let blocked = 0;
    let clear = seg.path.length - 9;
    for (const o of seg.cars) {
      if (o === c || o.s <= s) break;
      queue++;
      if (o.still > 3 && !o.go && o.s < clear) blocked = BLOCK_COST;
      clear = o.s - o.len - 8;
      lead = o;
    }
    const top = Math.min(seg.vmax, c.kind === "caminhao" || c.kind === "onibus" ? HEAVY_SPEED : Infinity);
    const pace = lead && lead.v > 4 && lead.s - s < 45 ? Math.min(top, lead.v) : top;
    return (seg.path.length - s) / pace + queue * 1.5 + blocked + on;
  }

  /** Decide se o carro troca de faixa: antes da saída dele, para fugir da fila ou para ultrapassar. */
  private swerve(c: Car, dt: number) {
    const { seg } = c;
    if (c.conn || c.go || c.prev || seg.row.length < 2 || c.s < c.len + 1 || c === this.broken?.car) return;
    c.think -= dt;
    if (c.think > 0 || c.shift) return;
    c.think = 0.4;
    c.want = null;
    const costs = seg.row.map((q) => this.laneCost(c, q, (c.s * q.path.length) / seg.path.length));
    const from = (lane: number) => Math.min(...costs.map((k, i) => k + SHIFT_COST * Math.abs(i - lane)));
    // Quem está na faixa errada troca assim que puder.
    const must = costs[seg.lane] === Infinity;
    const stay = must ? from(seg.lane) : costs[seg.lane];
    const gain = (q: Seg) => stay - from(q.lane) - (must || costs[q.lane] < Infinity ? 0 : Infinity);
    const to = seg.row.filter((q) => Math.abs(q.lane - seg.lane) === 1).reduce<Seg | null>((a, q) => (gain(q) > (a ? gain(a) : must ? 0 : SHIFT_GAIN) ? q : a), null);
    if (!to) return;
    const s = (c.s * to.path.length) / seg.path.length;
    const left = to.path.length - s;
    if (must) c.want = to;
    // Sai de trás do carro da frente antes de encostar nele.
    const front = seg.cars[seg.cars.indexOf(c) - 1];
    const gap = front ? front.s - front.len - c.s - Math.max(0, c.v - front.v) : Infinity;
    const len = Math.min(Math.max(must ? 8 : 12, c.v * 1.8), left - 1, gap * 1.5 + 2);
    if (left < (must ? 9 : SOLID + len) || len < Math.max(4.5, c.v) || !this.fits(c, to, s, must)) return;
    drop(seg.cars, c);
    seg.ghosts.push(c);
    const i = to.cars.findIndex((o) => o.s < s);
    to.cars.splice(i < 0 ? to.cars.length : i, 0, c);
    c.shift = { from: seg, to, s0: s, len };
    c.seg = to;
    c.s = s;
    c.atLine = 0;
    c.want = null;
    c.next = to.to ? null : this.pick(to, c.dest);
    c.think = must ? 0.4 : 5;
    this.shifts++;
  }

  /** Cabe na outra faixa sem ninguém precisar frear forte. */
  private fits(c: Car, to: Seg, s: number, must: boolean) {
    const k = must ? 0.6 : 1;
    const ok = (at: number, o: Car) => (at > s
      ? at - o.len - s > k * (2 + c.v * 0.4) + Math.max(0, c.v ** 2 - o.v ** 2) / 6
      : s - c.len - at > k * (2 + o.v * 0.4) + Math.max(0, o.v ** 2 - c.v ** 2) / 6);
    // Não entra na frente de quem já foi liberado para o cruzamento.
    if (to.cars.some((o) => !ok(o.s, o) || (o.go && o.s <= s))) return false;
    if (to.ghosts.some((o) => !ok((o.s * to.path.length) / o.seg.path.length, o))) return false;
    let coming = 0;
    for (const u of this.coming(to)) {
      if (u.conn && !ok(u.s - u.conn.path.length, u)) return false;
      coming += u.len + 2;
    }
    return !coming || s - c.len > coming + 2;
  }

  /** Liberados no cruzamento de trás que ainda não chegaram a esta faixa. */
  private coming(to: Seg) {
    return (this.into.get(to) ?? []).flatMap((k) => k.users.filter((u) => u.seg !== to));
  }

  light(n: Node, key: string): Light {
    return this.net.lightAt(n, key, this.clock);
  }

  /** Segundos até a faixa mudar de cor; null se ela nunca muda. */
  countdown(n: Node, key: string) {
    const now = this.light(n, key);
    for (let t = 0; t < this.net.cycleOf(n) + 1; t += 0.5) if (this.net.lightAt(n, key, this.clock + t) !== now) return Math.ceil(t);
    return null;
  }

  private mayEnter(car: Car, force = false): boolean {
    const c = car.next!;
    const mode = this.net.isJunction(c.node) ? c.node.mode : "livre";
    const gap = c.from.path.length - car.s;
    // Não fecha o cruzamento: só entra se couber do outro lado.
    const tail = c.to.cars[c.to.cars.length - 1];
    let room = tail ? tail.s - tail.len + (tail.v > 3 ? 12 : 0) : c.to.path.length;
    for (const k of this.conns) if (k.to === c.to) for (const o of k.users) if (o.seg !== c.to) room -= o.len + 2;
    // Num trecho curto e vazio o ônibus não cabe inteiro, mas precisa poder passar.
    if (room < car.len + 2 && (tail || room < c.to.path.length)) return false;
    // Rotatória cheia trava em círculo: quem chega só entra se sobrar vaga em outro trecho dela.
    if (c.to.ring && !c.from.ring && !this.segs.some((s) => s.ring === c.to.ring && s !== c.to && this.airy(s))) return false;
    // Entre duas saídas vizinhas não dá para esperar: só passa se ninguém estiver entrando logo depois.
    if (!force && c.turn === "reto" && c.to.path.length < 30 && this.net.isJunction(c.node)) for (const o of c.to.outs) {
      if (o.turn === "reto" && this.soft.has(o.node) && o.rivals.some((r) => r.conn.turn !== "reto" && r.conn.users.some((u) => u.conn === r.conn))) return false;
    }
    const own = c.zip || mode === "livre" ? "segue" : this.net.ruleFor(c.node, c.arm, c.lane, c.turn);
    const lit = own === "luz";
    if (c.free && !lit) return true;
    if (lit) {
      const light = this.light(c.node, c.key);
      if (light === "vermelho") return false;
      const turning = c.turn === "esquerda" && car.atLine > 1;
      if (light === "amarelo" && !turning && (car.v * car.v) / 6.4 < gap) return false;
    }
    const rule = lit ? "segue" : own;
    if (rule === "para" && car.atLine < 0.7) return false;
    // Quem parou enxerga melhor e aceita uma brecha menor.
    const slick = 1 - RAIN_SLOW * this.wet;
    const vmax = c.vmax * slick;
    const margin = ((rule === "para" ? 0.2 : rule === "cede" ? (c.to.ring ? 0.4 : 1.7) : this.soft.has(c.node) ? 0.3 : 0.8) + (this.harsh.has(c.node) ? 1.2 : 0)) / slick;
    const reach = (d: number) => {
      const t = Math.max(0, (vmax - car.v) / 2.2);
      const run = car.v * t + 1.1 * t * t;
      return d <= run ? (-car.v + Math.sqrt(car.v * car.v + 4.4 * d)) / 2.2 : t + (d - run) / vmax;
    };
    for (const { conn: o, mine, theirs } of c.rivals) {
      for (const u of o.users) {
        if (u === car) continue;
        const rear = u.conn === o ? u.s - u.len : u.seg === o.to ? o.path.length + u.s - u.len : -u.len;
        if (rear < (c.zip ? theirs[0] + 1 : theirs[1])) return false;
      }
      // No trecho curto entre duas saídas, quem já foi liberado lá atrás não consegue parar.
      if (force && o.from.path.length < 30 && o.turn === "reto" && this.conns.some((k) => k.to === o.from && k.users.length)) return false;
      if (c.zip || force || !givesWay(this.net, c.node, c, o, this.soft.has(c.node))) continue;
      if (mode === "semaforo" && this.net.ruleFor(o.node, o.arm, o.lane, o.turn) === "luz") {
        const light = this.light(o.node, o.key);
        // Quem está livre espera também quem ainda aproveita o amarelo.
        if (light === "vermelho" || (light === "amarelo" && lit)) continue;
      }
      const clear = reach(gap + mine[1] + car.len);
      for (const r of o.from.cars) {
        if (r.next !== o || r.go) continue;
        const d = o.from.path.length - r.s;
        if (d > 75) break;
        if (o.from.cars[0] !== r && r.v < 0.3) continue;
        if ((d + theirs[0]) / Math.max(r.v, 6) < clear + margin) return false;
      }
      // Trecho curto entre duas saídas vizinhas: quem vem por ele ainda está no trecho de antes.
      const span = o.from.path.length;
      if (span < 30 && o.turn === "reto") for (const k of this.conns) {
        if (k.to !== o.from) continue;
        const late = (d: number, v: number) => (d + theirs[0]) / Math.max(v, 6) < clear + margin;
        if (k.users.some((u) => (u.conn === k || u.seg === k.from) && late(span + k.path.length - u.s + (u.conn ? 0 : k.from.path.length), u.v))) return false;
        if (k.from.cars.some((r) => r.next === k && !r.go && (r === k.from.cars[0] || r.v > 0.3) && late(span + k.path.length + k.from.path.length - r.s, r.v))) return false;
      }
    }
    return true;
  }

  /** Cabe mais um carro no trecho, contando quem já está a caminho dele. */
  private airy(s: Seg) {
    let used = s.cars.reduce((sum, c) => sum + c.len + 2, 0);
    for (const k of this.conns) if (k.to === s) for (const u of k.users) if (u.seg !== s) used += u.len + 2;
    return !used || used + SIZE.carro + 2 < s.path.length;
  }

  private spawn(dt: number) {
    const f = this.clock / this.level.peak;
    const wave = f < 0.4 ? 0.6 + f : 1;
    this.level.demand.forEach(([from, to, perMin], i) => {
      if (!perMin) return;
      this.wait[i] += (dt * perMin * this.day.load * wave * (0.5 + this.rnd())) / 60;
      if (this.wait[i] < 1) return;
      const far = this.far.get(to)!;
      const gates = this.segs.filter((s) => s.from === from && far[s.id] < Infinity);
      const best = Math.min(...gates.map((s) => far[s.id]));
      const open = gates
        .filter((s) => far[s.id] < best + 12 && (!s.cars.length || s.cars[s.cars.length - 1].s - s.cars[s.cars.length - 1].len > 5))
        .sort((a, b) => a.cars.length - b.cars.length);
      const roll = this.rnd();
      if (!open.length) {
        this.wait[i] = Math.min(this.wait[i], 3);
        return;
      }
      const seg = open[0];
      const kind = kindOf(roll, this.level.mix?.[from]);
      const last = seg.cars[seg.cars.length - 1];
      const ahead = last ? last.s - last.len : 99;
      const car: Car = {
        id: this.nextId++, kind, len: SIZE[kind], tint: this.rnd(), home: from, dest: to, seg, conn: null, next: this.pick(seg, to),
        prev: null, prevSeg: null, s: 0, v: Math.min(seg.vmax * 0.8, Math.max(0, ahead - 4)), go: false, atLine: 0, travel: 0, shift: null, want: null, think: 0, still: 0,
      };
      seg.cars.push(car);
      seg.flow++;
      this.cars.push(car);
      this.wait[i] -= 1;
      this.entered++;
    });
  }

  step(dt: number) {
    if (this.phase !== "pico") return;
    this.clock += dt;
    this.trainTime = this.clock;
    this.reroute -= dt;
    if (this.reroute <= 0) {
      this.reroute = 4;
      this.measure();
    }
    this.spawn(dt);
    this.surprises(dt);

    for (const [n, segs] of this.busy) {
      const heads: Car[] = [];
      for (const s of segs) {
        // Quem já foi liberado não trava o próximo da fila.
        const h = s.cars.find((c) => !c.go);
        if (h?.next && h !== this.broken?.car) heads.push(h);
      }
      let freed = false;
      heads.sort((a, b) => b.atLine - a.atLine || a.id - b.id);
      for (const c of heads) {
        const gap = c.seg.path.length - c.s;
        if (gap < 1.8 && c.v < 0.6) c.atLine += dt;
        if (gap > Math.max(15, (c.v * c.v) / 5.2 + 4) || !this.mayEnter(c)) continue;
        this.free(c);
        freed = true;
      }
      if (freed || (n.mode === "semaforo" && this.net.isJunction(n)) || heads.length < 2) continue;
      // Impasse, todos cedendo a vez: passa quem espera há mais tempo.
      const near = n.mode === "livre" ? 12 : 30;
      if (heads.some((c) => c.atLine === 0 && c.seg.path.length - c.s < near)) continue;
      const stuck = heads.filter((c) => c.atLine > 1.6);
      if (stuck.length < 2) continue;
      const first = stuck.find((c) => this.mayEnter(c, true));
      if (first) this.free(first);
    }

    for (const c of this.cars) this.swerve(c, dt);
    for (const c of this.cars) this.drive(c, dt);
    for (const c of this.cars) this.advance(c);
    const gone = this.cars.filter((c) => c.s < 0);
    if (gone.length) {
      this.served += gone.length;
      this.cars = this.cars.filter((c) => c.s >= 0);
    }

    if (this.level.free) return;
    for (const p of this.level.places) {
      const full = this.segs.some((s) => s.from === p.id && s.cars.some((c) => c.s < SIGN && c.v < 0.8));
      this.spill[p.id] = Math.max(0, this.spill[p.id] + (full ? dt : -dt * 0.5));
      if (this.spill[p.id] >= SPILL_LIMIT) {
        this.phase = "perdeu";
        this.lostAt = p.id;
        return;
      }
    }
    if (this.clock >= this.level.peak) this.phase = "venceu";
  }

  private free(c: Car) {
    c.go = true;
    c.next!.users.push(c);
  }

  private drive(c: Car, dt: number) {
    if (c === this.broken?.car) {
      c.v = Math.max(0, c.v - 6 * dt);
      c.s = Math.min(c.s + c.v * dt, c.seg.path.length - 12);
      c.still = c.v < 0.3 ? c.still + dt : 0;
      return;
    }
    let gap = Infinity;
    let lead = 0;
    const see = (g: number, v: number) => {
      if (g < gap) { gap = g; lead = v; }
    };
    const into = (conn: Conn, before: number) => {
      // Carros no mesmo caminho, ou saindo da mesma faixa e ainda encostados nela.
      for (const k of conn.from.outs) for (const o of k.users) {
        if (o === c || o.conn !== k) continue;
        if (o.s <= (c.conn === conn ? c.s : -1)) continue;
        if (k === conn || o.s - o.len < conn.split.get(k)!) see(before + o.s - o.len, o.v);
      }
      if (conn.zip) for (const { conn: o } of conn.rivals) for (const u of o.users) {
        // Na intercalação, segue quem está mais perto da saída.
        if (u === c || u.conn !== o) continue;
        const lag = conn.path.length - (c.conn === conn ? c.s : 0) - (o.path.length - u.s);
        if (lag > 0 || (lag === 0 && u.id < c.id)) see(before + (c.conn === conn ? c.s : 0) + lag - u.len, u.v);
      }
      const last = conn.to.cars[conn.to.cars.length - 1];
      if (last) see(before + conn.path.length + last.s - last.len, last.v);
      for (const g of conn.to.ghosts) see(before + conn.path.length + (g.s * conn.to.path.length) / g.seg.path.length - g.len, g.v);
    };
    let want: number;
    if (c.conn) {
      into(c.conn, -c.s);
      want = c.conn.vmax;
    } else {
      const i = c.seg.cars.indexOf(c);
      const left = c.seg.path.length - c.s;
      want = c.seg.vmax;
      if (i > 0) see(c.seg.cars[i - 1].s - c.seg.cars[i - 1].len - c.s, c.seg.cars[i - 1].v);
      for (const g of c.seg.ghosts) {
        const at = (g.s * c.seg.path.length) / g.seg.path.length;
        if (at > c.s) see(at - g.len - c.s, g.v);
      }
      if (!c.go) for (const q of c.seg.row) if (q !== c.seg) for (const o of q.cars) {
        // Dá a vez a quem precisa desta faixa para sair, se ainda dá para frear com calma.
        if (o.want !== c.seg) continue;
        const at = (o.s * c.seg.path.length) / q.path.length;
        if (at <= c.s || at > c.s + 60 || (i > 0 && c.seg.cars[i - 1].s < at)) continue;
        const room = at - o.len - c.s;
        if (room > 2 + Math.max(0, c.v ** 2 - o.v ** 2) / 5) see(room, o.v);
      }
      if (!c.next && !c.seg.to) {
        // Na faixa errada, espera a brecha antes da linha. Quem vai para a direita para mais à frente, e dois que querem se trocar não emparelham.
        see(left - (c.want && c.want.lane < c.seg.lane ? 24 : 10), 0);
      }
      if (c.next) {
        want = Math.min(want, Math.sqrt(c.next.vmax ** 2 + 4.8 * Math.max(0, left)));
        if (!c.go) {
          see(left, 0);
          // Quem acabou de entrar pode ainda ter a traseira nesta faixa.
          if (i === 0) for (const k of c.seg.outs) for (const o of k.users) if (o.conn === k && o.s < o.len) see(left + o.s - o.len, o.v);
        }
        else if (i === 0 || c.seg.cars[i - 1].go) into(c.next, left);
      }
    }
    c.atRail = false;
    if (!c.conn && c.seg.tracks.length) {
      const stop = this.barrier(c.seg, c);
      if (stop < gap) {
        gap = stop;
        lead = 0;
        c.atRail = c.v < 1;
      }
    }
    if (c.kind === "caminhao" || c.kind === "onibus") want = Math.min(want, HEAVY_SPEED);
    want *= 1 - RAIN_SLOW * this.wet;
    const pull = c.kind === "caminhao" || c.kind === "onibus" ? 1.5 : 2.2;
    // No molhado, todo mundo deixa mais espaço até o da frente.
    const headway = (c.conn ? Math.min(c.conn.from.headway, c.conn.to.headway) : c.seg.headway) * (1 + RAIN_GAP * this.wet);
    const star = (c.go || c.conn || gap > 3 ? 2 : 0.5) + Math.max(0, c.v * headway + (c.v * (c.v - lead)) / 5.1);
    const brake = gap === Infinity ? 0 : (star / Math.max(0.3, gap)) ** 2;
    c.v = Math.max(0, c.v + Math.max(-8, pull * (1 - (c.v / want) ** 4 - brake)) * dt);
    if (gap < 0.5) c.v = Math.min(c.v, Math.max(0, lead * 0.8));
    c.s += c.v * dt;
    c.travel += dt;
    if (!c.conn && !c.go && c.next) c.s = Math.min(c.s, c.seg.path.length);
    if (c.v < 1) {
      this.delay += dt;
      if (c.atRail || (!c.conn && c.seg.cars.some((o) => o.atRail && o.s > c.s))) this.railDelay += dt;
    }
    c.still = c.v < 0.3 ? c.still + dt : 0;
    if (c.shift && !c.conn) {
      const past = c.s - c.len - c.shift.s0;
      if (past > c.shift.len * 0.6) drop(c.shift.from.ghosts, c);
      if (past > c.shift.len) c.shift = null;
    }
  }

  /**
   * Quanto falta até onde o carro precisa parar por causa do trem; Infinity se pode seguir. Não entra no trilho
   * com a cancela fechada, nem quando a fila adiante o deixaria parado em cima dele.
   */
  barrier(seg: Seg, c: Car) {
    for (const t of seg.tracks) {
      const room = t.s - RAIL.stop - c.s;
      // Quem já passou da linha, ou não consegue mais parar, segue.
      if (room < -0.6 || room < (c.v * c.v) / 12 - 0.5) continue;
      const ahead = seg.cars[seg.cars.indexOf(c) - 1];
      const full = ahead && ahead.v < 2 && ahead.s - ahead.len - (t.s + RAIL.half) < c.len + 1.5;
      if (full || closedAt(this.level.rails![t.rail], this.net.rails[t.rail], t.at, this.trainTime)) return Math.max(0, room) + 0.6;
    }
    return Infinity;
  }

  private advance(c: Car) {
    if (!c.conn && c.s >= c.seg.path.length) {
      if (!c.next && !c.seg.to) {
        c.s = c.seg.path.length;
        return;
      }
      if (c.shift && (!c.next || c.go)) drop(c.shift.from.ghosts, c);
      if (!c.next) {
        c.seg.cars.splice(c.seg.cars.indexOf(c), 1);
        if (c.prev) drop(c.prev.users, c);
        c.s = -1;
        return;
      }
      if (!c.go) return;
      drop(c.seg.cars, c);
      if (c.prev) drop(c.prev.users, c);
      c.s -= c.seg.path.length;
      c.prevSeg = c.seg;
      c.prev = null;
      c.conn = c.next;
    }
    if (c.conn && c.s >= c.conn.path.length) {
      c.s -= c.conn.path.length;
      c.prev = c.conn;
      c.seg = c.conn.to;
      c.conn = null;
      c.go = false;
      c.atLine = 0;
      c.shift = null;
      c.think = 0.5;
      c.seg.cars.push(c);
      c.seg.flow++;
      c.next = c.seg.to ? null : this.pick(c.seg, c.dest);
    } else if (c.prev && c.s - c.len > 1) {
      drop(c.prev.users, c);
      c.prev = null;
    }
  }

  /** Ponto da pista `back` metros atrás da frente do carro. */
  spot(c: Car, back: number): { p: V; y: number; hidden: boolean } {
    let s = c.s - back;
    const on = (g: Seg, d: number) => (c.shift?.to === g ? slide(c.shift, d) : g.path.at(d));
    if (c.conn) {
      if (s >= 0) return { p: c.conn.path.at(s), y: c.conn.rise(s), hidden: false };
      const g = c.prevSeg!;
      s += g.path.length;
      return { p: on(g, s), y: g.rise(s), hidden: g.hidden(s) };
    }
    if (s >= 0 || !c.prev) return { p: on(c.seg, s), y: c.seg.rise(Math.max(0, s)), hidden: c.seg.hidden(s) };
    return { p: c.prev.path.at(s + c.prev.path.length), y: 0, hidden: false };
  }

  /** Quanto da via de saída a fila ocupa, de 0 a 1. */
  queue(place: string) {
    let far = 0;
    for (const s of this.segs) {
      if (s.from !== place) continue;
      for (const c of s.cars) if (c.v < 2 && !c.go) far = Math.max(far, (s.path.length - c.s + c.len) / s.path.length);
    }
    return Math.min(1, far);
  }

  /** Carros parados à espera neste cruzamento. */
  waiting(n: Node) {
    let k = 0;
    for (const [m, segs] of this.busy) if (m === n) for (const s of segs) for (const c of s.cars) if (c.v < 1) k++;
    return k;
  }

  get meanWait() {
    return this.delay / Math.max(1, this.entered);
  }

  stars(budget: number) {
    if (this.phase !== "venceu") return 0;
    return 1 + +(this.net.spent <= budget) + +(this.meanWait <= this.day.wait);
  }
}

/** Ponto de quem troca de faixa, `s` metros depois do começo da faixa nova. */
function slide({ from, to, s0, len }: Shift, s: number): V {
  const k = Math.max(0, Math.min(1, (s - s0) / len));
  return lerp(from.path.at((s * from.path.length) / to.path.length), to.path.at(s), k * k * (3 - 2 * k));
}

/** Sorteia o veículo. As motos são sempre a mesma parte do que não é caminhão nem ônibus. */
export function kindOf(roll: number, { truck, bus } = { truck: 0.05, bus: 0.05 }): Kind {
  const light = Math.max(0, 1 - truck - bus);
  return roll < light * (0.13 / 0.9) ? "moto" : roll < light ? "carro" : roll < light + truck ? "caminhao" : "onibus";
}

function drop<T>(list: T[], x: T) {
  const i = list.indexOf(x);
  if (i >= 0) list.splice(i, 1);
}
