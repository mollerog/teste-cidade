import { neg, offset, Path, rng, type V } from "./geo";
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
/** Da origem dos carros até a placa da cidade, em metros. */
export const SIGN = 86;
/** Onde fica a placa; em saída curta ela recua, para não cair no cruzamento. */
export const signAt = (line: V[]) => Math.min(SIGN, new Path(line).length * 0.7);
const SIZE: Record<Kind, number> = { carro: 4.3, moto: 2.1, onibus: 10, caminhao: 9 };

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
  node: Node;
  from: string | null;
  to: string | null;
  outs: Conn[];
  cars: Car[];
};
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
    this.served = this.entered = this.delay = 0;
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
    return true;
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
        for (let lane = 0; lane < SPEC[e.cls].lanes[leavesA ? 0 : 1]; lane++) {
          const path = new Path(offset(centre, laneAt(e.cls, lane)));
          const k = (full.length - cut0 - cut1) / path.length;
          const seg: Seg = {
            id: this.segs.length, edge: e.id, lane, path,
            rise: (s) => net.heightAt(full, e.level, cut0 + s * k),
            hidden: (s) => net.hidden(full, e.level, cut0 + s * k),
            vmax: Math.min(SPEC[e.cls].speed, curve), ring: e.ring ?? 0, headway: isFast(e.cls) ? 0.8 : 1.15, node: to, from: from.place ?? null, to: to.place ?? null, outs: [], cars: [],
          };
          this.segs.push(seg);
          bySeat.set(seat(e.id, leavesA, lane), seg);
        }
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
      const cost = (s: Seg) => s.path.length / s.vmax + s.cars.length * 1.5;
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
    const margin = (rule === "para" ? 0.2 : rule === "cede" ? (c.to.ring ? 0.4 : 1.7) : this.soft.has(c.node) ? 0.3 : 0.8) + (this.harsh.has(c.node) ? 1.2 : 0);
    const reach = (d: number) => {
      const t = Math.max(0, (c.vmax - car.v) / 2.2);
      const run = car.v * t + 1.1 * t * t;
      return d <= run ? (-car.v + Math.sqrt(car.v * car.v + 4.4 * d)) / 2.2 : t + (d - run) / c.vmax;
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
        prev: null, prevSeg: null, s: 0, v: Math.min(seg.vmax * 0.8, Math.max(0, ahead - 4)), go: false, atLine: 0, travel: 0,
      };
      seg.cars.push(car);
      this.cars.push(car);
      this.wait[i] -= 1;
      this.entered++;
    });
  }

  step(dt: number) {
    if (this.phase !== "pico") return;
    this.clock += dt;
    this.reroute -= dt;
    if (this.reroute <= 0) {
      this.reroute = 4;
      this.measure();
    }
    this.spawn(dt);

    for (const [n, segs] of this.busy) {
      const heads: Car[] = [];
      for (const s of segs) {
        // Quem já foi liberado não trava o próximo da fila.
        const h = s.cars.find((c) => !c.go);
        if (h?.next) heads.push(h);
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
    if (c.kind === "caminhao" || c.kind === "onibus") want = Math.min(want, 15);
    const pull = c.kind === "caminhao" || c.kind === "onibus" ? 1.5 : 2.2;
    const star = (c.go || c.conn || gap > 3 ? 2 : 0.5) + Math.max(0, c.v * (c.conn ? Math.min(c.conn.from.headway, c.conn.to.headway) : c.seg.headway) + (c.v * (c.v - lead)) / 5.1);
    const brake = gap === Infinity ? 0 : (star / Math.max(0.3, gap)) ** 2;
    c.v = Math.max(0, c.v + Math.max(-8, pull * (1 - (c.v / want) ** 4 - brake)) * dt);
    if (gap < 0.5) c.v = Math.min(c.v, Math.max(0, lead * 0.8));
    c.s += c.v * dt;
    c.travel += dt;
    if (!c.conn && !c.go && c.next) c.s = Math.min(c.s, c.seg.path.length);
    if (c.v < 1) this.delay += dt;
  }

  private advance(c: Car) {
    if (!c.conn && c.s >= c.seg.path.length) {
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
      c.seg.cars.push(c);
      c.next = c.seg.to ? null : this.pick(c.seg, c.dest);
    } else if (c.prev && c.s - c.len > 1) {
      drop(c.prev.users, c);
      c.prev = null;
    }
  }

  /** Ponto da pista `back` metros atrás da frente do carro. */
  spot(c: Car, back: number): { p: V; y: number; hidden: boolean } {
    let s = c.s - back;
    if (c.conn) {
      if (s >= 0) return { p: c.conn.path.at(s), y: c.conn.rise(s), hidden: false };
      const g = c.prevSeg!;
      s += g.path.length;
      return { p: g.path.at(s), y: g.rise(s), hidden: g.hidden(s) };
    }
    if (s >= 0 || !c.prev) return { p: c.seg.path.at(s), y: c.seg.rise(Math.max(0, s)), hidden: c.seg.hidden(s) };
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

/** Sorteia o veículo. As motos são sempre a mesma parte do que não é caminhão nem ônibus. */
export function kindOf(roll: number, { truck, bus } = { truck: 0.05, bus: 0.05 }): Kind {
  const light = Math.max(0, 1 - truck - bus);
  return roll < light * (0.13 / 0.9) ? "moto" : roll < light ? "carro" : roll < light + truck ? "caminhao" : "onibus";
}

function drop<T>(list: T[], x: T) {
  const i = list.indexOf(x);
  if (i >= 0) list.splice(i, 1);
}
