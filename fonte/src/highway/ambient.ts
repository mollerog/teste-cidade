import { rng, type Path, type V } from "./geo";
import type { Car, Conn, Kind, Seg, Traffic } from "./traffic";

/** Passeio na obra: um veículo a cada tantos metros de faixa, nunca mais que o teto. */
const EVERY = 320;
const MOST = 18;
/** Distância, em metros, para aparecer e sumir sem estalo. */
const FADE = 9;
const LEN: Record<Kind, number> = { carro: 4.3, moto: 2.1, onibus: 10, caminhao: 9 };

export type Stroller = Car & { grow: number; pace: number; run: number; held: number };

/**
 * Veículos que passeiam pelas vias enquanto o mapa é montado. São só enfeite: não seguem
 * destino nem sinalização, não formam fila e não entram em nenhuma conta do jogo.
 */
export class Ambient {
  cars: Stroller[] = [];
  private segs: Seg[] | null = null;
  private doors: Seg[] = [];
  private most = 0;
  private wait = 0;
  private rnd = rng(7);
  private nextId = 1;

  constructor(private readonly game: Traffic) {}

  clear() {
    this.cars = [];
    this.segs = null;
    this.wait = 0;
  }

  step(dt: number) {
    const g = this.game;
    // Depois de um teste as ligações voltam vazias até a próxima mudança.
    if (!g.segs.length && g.net.edges.size) g.survey();
    if (g.segs !== this.segs) this.resettle();
    g.trainTime += dt;
    this.wait -= dt;
    if (this.wait <= 0 && this.cars.length < this.most) this.spawn();
    for (const c of this.cars) this.drive(c, dt);
    this.cars = this.cars.filter((c) => c.s >= 0);
  }

  /** A obra mudou: quem está numa pista que continua de pé segue nela; os outros saem. */
  private resettle() {
    const { segs, conns } = this.game;
    this.segs = segs;
    const fed = new Set(conns.map((c) => c.to));
    // Entram pelas cidades e pelas pontas soltas, para não surgir no meio do caminho.
    this.doors = segs.filter((s) => s.from !== null || !fed.has(s));
    if (!this.doors.length) this.doors = segs;
    const length = segs.reduce((sum, s) => sum + s.path.length, 0);
    this.most = segs.length ? Math.min(MOST, Math.max(2, Math.round(length / EVERY))) : 0;

    this.cars = this.cars.filter((c) => {
      const old = c.conn ?? c.seg;
      const at = old.path.at(c.s);
      const way = old.path.dir(c.s);
      const conn = c.conn ? find(conns, at, way) : null;
      if (conn) {
        Object.assign(c, { conn: conn.item, s: conn.s, seg: conn.item.from, prevSeg: conn.item.from, next: conn.item, prev: null });
        return true;
      }
      const seg = find(segs, at, way);
      if (!seg) return false;
      Object.assign(c, { seg: seg.item, s: seg.s, conn: null, prev: null, next: this.turn(seg.item) });
      return true;
    });
  }

  private turn(seg: Seg): Conn | null {
    return seg.outs.length ? seg.outs[Math.floor(this.rnd() * seg.outs.length)] : null;
  }

  private spawn() {
    this.wait = 1 + this.rnd() * 3;
    const seg = this.doors[Math.floor(this.rnd() * this.doors.length)];
    // Só entra com a porta livre.
    const door = seg.path.at(0);
    if (this.cars.some((c) => near(this.place(c, 0), door, 30))) return;
    const roll = this.rnd();
    const kind: Kind = roll < 0.13 ? "moto" : roll > 0.95 ? "onibus" : roll > 0.9 ? "caminhao" : "carro";
    this.cars.push({
      id: this.nextId++, kind, len: LEN[kind], tint: this.rnd(), home: "", dest: "", seg, conn: null, next: this.turn(seg),
      prev: null, prevSeg: null, s: 0, v: 0, go: true, atLine: 0, travel: 0, shift: null, want: null, think: 0, still: 0,
      grow: 0, pace: 0.75 + this.rnd() * 0.25, run: 0, held: 0,
    });
  }

  private place(c: Car, ahead: number): V {
    return (c.conn ?? c.seg).path.at(c.s + ahead);
  }

  private drive(c: Stroller, dt: number) {
    const way = c.conn ?? c.seg;
    const heavy = c.kind === "caminhao" || c.kind === "onibus";
    // Alguém logo à frente: espera um instante, mas nunca a ponto de juntar fila.
    const front = this.place(c, c.len / 2 + 3);
    const blocked = this.cars.some((o) => o !== c && o.id < c.id && near(this.place(o, -o.len / 2), front, o.len / 2 + 2));
    c.held = blocked ? c.held + dt : 0;
    // Na cancela, o passeio também espera o trem.
    const shut = !c.conn && c.seg.tracks.length > 0 && this.game.barrier(c.seg, c) < (c.v * c.v) / 14 + 1.5;
    const want = shut || (blocked && c.held < 2) ? 0 : Math.min(way.vmax, heavy ? 11 : 14) * c.pace;
    c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
    c.s += c.v * dt;
    c.run += c.v * dt;

    const dead = !c.conn && !c.next;
    // Nas pontas soltas o veículo encolhe até sumir; nas cidades a própria cena já faz isso.
    c.grow = Math.min(1, c.run / FADE, dead && !c.seg.to ? Math.max(0, (c.seg.path.length - c.s) / FADE) : 1);

    const path: Path = way.path;
    if (c.s < path.length) {
      if (c.prev && c.s > c.len) c.prev = null;
      return;
    }
    c.s -= path.length;
    if (c.conn) {
      c.prev = c.conn;
      c.seg = c.conn.to;
      c.conn = null;
      // Depois de muito rodar, segue até uma ponta em vez de girar para sempre.
      c.next = c.seg.to ? null : this.turn(c.seg);
    } else if (c.next && c.run < 2500) {
      c.prevSeg = c.seg;
      c.prev = null;
      c.conn = c.next;
    } else c.s = -1;
  }
}

const near = (a: V, b: V, r: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;

/** A pista que passa por este ponto, no mesmo sentido. */
function find<T extends { path: Path }>(list: T[], at: V, way: V): { item: T; s: number } | null {
  let best: { item: T; s: number } | null = null;
  let d = 0.6;
  for (const item of list) {
    const hit = item.path.nearest(at);
    if (hit.d >= d) continue;
    const dir = item.path.dir(hit.s);
    if (dir.x * way.x + dir.z * way.z < 0.9) continue;
    d = hit.d;
    best = { item, s: hit.s };
  }
  return best;
}
