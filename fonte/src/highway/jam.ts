import { givesWay, shapeOf } from "./junction";
import type { Net, Node } from "./net";
import type { Car, Conn, Seg, Traffic } from "./traffic";

/** Tamanho de cada pedaço de faixa que ganha uma cor, em metros. */
const CELL = 12;
/** Segundos entre uma medida e outra. */
const EVERY = 1 / 6;
/** No mapa livre o teste não acaba: o que passou há uns dois minutos vai perdendo peso. */
const FADE = 120;
/** Espera somada, em segundos, a partir da qual um cruzamento entra na lista. */
const NOTABLE = 30;

/** Lentidão de uma faixa, pedaço a pedaço: 0 anda livre, 1 está parada. */
export type Strip = { seg: Seg; heat: Float64Array };
export type Culprit = {
  node: number;
  /** Parte de toda a espera do teste causada aqui, de 0 a 1. */
  share: number;
  /** Maior número de veículos parados ao mesmo tempo por causa daqui. */
  peak: number;
};

/** Mede onde o trânsito perde tempo e de qual cruzamento é a culpa. Só observa a simulação. */
export class Jam {
  strips: Strip[] = [];
  private held = new Map<number, { wait: number; peak: number }>();
  /** Quem vem segurando a fila na saída de cada cidade. */
  private gates = new Map<string, Map<number, number>>();
  private merges = new Map<Node, boolean>();
  private due = 0;

  constructor(readonly net: Net, readonly game: Traffic) {}

  begin() {
    this.strips = this.game.segs.map((seg) => ({ seg, heat: new Float64Array(Math.max(1, Math.round(seg.path.length / CELL))) }));
    this.merges.clear();
    this.held.clear();
    this.gates.clear();
    this.due = 0;
  }

  /** Chamar depois de cada passo da simulação. */
  watch(dt: number) {
    this.due += dt;
    if (this.due < EVERY) return;
    const t = this.due;
    this.due = 0;
    this.warm(t);
    this.blame(t);
  }

  private warm(t: number) {
    for (const { seg, heat } of this.strips) {
      const sum = new Float64Array(heat.length);
      const count = new Float64Array(heat.length);
      // Ônibus e caminhão não passam de 15 m/s nem com a via vazia.
      const top = Math.min(seg.vmax, 15);
      for (const c of seg.cars) {
        const i = Math.max(0, Math.min(heat.length - 1, Math.floor((c.s / seg.path.length) * heat.length)));
        sum[i] += 1 - Math.min(1, c.v / top);
        count[i]++;
      }
      const k = 1 - Math.exp(-t / 6);
      for (let i = 0; i < heat.length; i++) heat[i] += ((count[i] ? sum[i] / count[i] : 0) - heat[i]) * k;
    }
  }

  private blame(t: number) {
    const fade = this.game.level.free ? Math.exp(-t / FADE) : 1;
    for (const h of this.held.values()) h.wait *= fade;
    const near = Math.exp(-t / 15);
    for (const g of this.gates.values()) for (const [id, w] of g) g.set(id, w * near);
    const now = new Map<number, number>();
    const known = new Map<Seg, Node>();
    const holder = (seg: Seg) => {
      let n = known.get(seg);
      if (!n) known.set(seg, (n = this.holder(seg)));
      return n;
    };
    for (const c of this.game.cars) {
      if (c.v >= 1) continue;
      // Quem espera o trem não está preso no cruzamento adiante.
      if (!c.conn && c.seg.cars.some((o) => o.atRail && o.s >= c.s)) continue;
      const n = c.conn ? (this.full(c.conn.to, c) ? holder(c.conn.to) : c.conn.node) : holder(c.seg);
      if (n.place) continue;
      now.set(n.id, (now.get(n.id) ?? 0) + 1);
      if (c.conn || !c.seg.from) continue;
      const g = this.gates.get(c.seg.from) ?? new Map<number, number>();
      g.set(n.id, (g.get(n.id) ?? 0) + t);
      this.gates.set(c.seg.from, g);
    }
    for (const [id, k] of now) {
      const h = this.held.get(id) ?? { wait: 0, peak: 0 };
      h.wait += k * t;
      h.peak = Math.max(h.peak, k);
      this.held.set(id, h);
    }
  }

  /**
   * O cruzamento que segura a fila desta faixa. Se o primeiro da fila só não entra porque a saída
   * está cheia, a culpa é de quem segura a saída, e assim por diante.
   */
  private holder(seg: Seg): Node {
    const seen = new Set<Seg>();
    for (let s = seg; ; ) {
      seen.add(s);
      const head = s.cars.find((c) => !c.go) ?? s.cars[0];
      const next = head?.next;
      // Numa volta fechada todos esperam todos: fica com o último antes de repetir.
      // A saída para a cidade não tem cruzamento na ponta.
      if (!next || seen.has(next.to) || next.to.to) return s.node;
      // Emenda em que a via só continua não segura ninguém: quem para ali está numa fila que vem de mais adiante.
      const plain = next.free && !this.net.isJunction(s.node);
      if (plain || this.full(next.to, head)) s = next.to;
      else {
        const other = this.barred(next, seen);
        if (!other) return s.node;
        s = other;
      }
    }
  }

  /** Só entradas, ninguém atravessa. As rotas não mudam durante o teste, então basta olhar uma vez. */
  private soft(n: Node) {
    let is = this.merges.get(n);
    if (is === undefined) this.merges.set(n, (is = shapeOf(this.net, n).soft));
    return is;
  }

  /**
   * A fila da saída chega até aqui: ou este veículo não cabe, ou ela ocupa mais da metade da faixa.
   * Andando livres, os carros ficam longe um do outro e ocupam bem menos que isso.
   */
  private full(seg: Seg, c: Car) {
    const tail = seg.cars[seg.cars.length - 1];
    if (!tail || tail === c) return false;
    return (tail.v < 3 && tail.s - tail.len < c.len + 2) || seg.cars.reduce((sum, x) => sum + x.len + 2, 0) > seg.path.length / 2;
  }

  /** Quem cruza este caminho também está preso numa saída cheia: devolve essa saída. */
  private barred(next: Conn, seen: Set<Seg>): Seg | null {
    const open = (o: Conn) => !o.to.to && !seen.has(o.to);
    for (const { conn: o } of next.rivals) {
      // Parado no meio do cruzamento, na frente de quem quer passar.
      if (open(o) && o.users.some((u) => u.conn === o && u.v < 1 && this.full(o.to, u))) return o.to;
      // Parado na linha, com a preferência: quem cede a vez espera por ele do mesmo jeito.
      const first = o.from.cars[0];
      if (next.node.mode === "semaforo" || !first || first.next !== o || first.go || first.v >= 1) continue;
      if (open(o) && this.full(o.to, first) && givesWay(this.net, next.node, next, o, this.soft(next.node))) return o.to;
    }
    return null;
  }

  /** Cruzamentos que mais seguraram o trânsito. Com `lost`, quem travou a saída dessa cidade vem primeiro. */
  worst(lost: string | null = null): Culprit[] {
    // As entradas de uma rotatória contam juntas.
    const spot = (id: number) => {
      const ring = this.net.armsOf(id).find((a) => a.edge.ring)?.edge.ring;
      return ring ? `r${ring}` : `n${id}`;
    };
    const alive = (id: number) => this.net.nodes.has(id) && !this.net.nodes.get(id)!.place;
    let total = 0;
    const groups = new Map<string, { node: number; peak: number; wait: number; top: number }>();
    for (const [id, { wait, peak }] of this.held) {
      total += wait;
      if (!alive(id)) continue;
      const g = groups.get(spot(id));
      if (!g) groups.set(spot(id), { node: id, peak, wait, top: wait });
      else {
        g.wait += wait;
        g.peak = Math.max(g.peak, peak);
        if (wait > g.top) Object.assign(g, { node: id, top: wait });
      }
    }
    const gate = [...(lost ? this.gates.get(lost) ?? [] : [])].filter(([id]) => alive(id)).sort((a, b) => b[1] - a[1])[0];
    const first = gate && groups.get(spot(gate[0]));
    return [...groups.values()]
      .filter((g) => g === first || (g.wait >= NOTABLE && g.wait >= total * 0.08))
      .sort((a, b) => +(b === first) - +(a === first) || b.wait - a.wait)
      .map(({ node, peak, wait }) => ({ node, peak, share: wait / total }));
  }
}
