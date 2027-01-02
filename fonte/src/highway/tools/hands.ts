import { add, cross, dot, Path, right, unit, type V } from "../geo";
import { Mesher } from "../mesher";
import { LANE, maxLanes, Net, oneWay, sidesOf, SPEC, type Edge } from "../net";
import { taper } from "../roads";
import type { Hand, View } from "../scene";
import { copyEdges, flipClip, paste, settle, turnClip, type Clip } from "./clip";
import { attempt, BITE, changeLanes, demolish, demolishLane, hasLane, laneUnder, runOf, stretchOf, WIDEN, type Lane, type Run, type Stretch } from "./stretch";

const GO = "#1fa37a";
const STOP = "#e0392b";
const PICK = "#2f7fe0";

type Hooks = {
  money: (k: number) => string;
  note: (text: string) => void;
  /** Chamado com a obra de antes, depois de uma mudança que deu certo. */
  done: (before: ReturnType<Net["save"]>, text: string) => void;
  /** A ferramenta mudou de estado: os botões e a ajuda precisam se refazer. */
  redraw: () => void;
};

/** Faixa pintada por cima da via, entre dois afastamentos do eixo. */
function paint(m: Mesher, net: Net, edge: Edge | undefined, path: Path, s0: number, s1: number, l: number, r: number, color: string) {
  const rise = (s: number) => (edge && edge.level > 0 ? Math.max(0, net.heightAt(path, edge.level, s)) : 0);
  const n = Math.max(1, Math.ceil((s1 - s0) / 2.5));
  const spot = (i: number, lat: number): [number, number, number] => {
    const s = s0 + ((s1 - s0) * i) / n;
    const p = add(path.at(s), right(path.dir(s)), lat);
    return [p.x, rise(s) + 0.55, p.z];
  };
  for (let i = 1; i <= n; i++) m.quad(spot(i - 1, l), spot(i - 1, r), spot(i, r), spot(i, l), color);
}

/** Ferramentas que agem num trecho de via: um clique pega o pedaço sob o mouse; arrastar pega mais. */
export class StretchHand implements Hand {
  tip = "";
  private start: { run: Run; s: number; along: boolean; lane: Lane } | null = null;
  /** No Construir, um clique marca o começo e o outro termina a faixa. */
  private held = false;
  private seen = "";
  private last: { at: Stretch; along: boolean; lane: Lane | null; why: string; cost: number } | null = null;

  constructor(readonly view: View, readonly net: Net, readonly hooks: Hooks, readonly job: "demolir" | 1 | -1, readonly whole = false, readonly single = false) {}

  get busy() {
    return !!this.start;
  }
  get grabs() {
    return !!this.start && !this.held;
  }

  /** O que o Shift faria agora, quando ainda não está apertado. */
  get more() {
    return this.last && this.job === "demolir" && !this.single && !this.last.lane && [...this.last.at.run.ids].some((id) => { const e = this.net.edges.get(id); return e && !e.ring && SPEC[e.cls].lanes[0] + SPEC[e.cls].lanes[1] > 1; }) ? "Só uma faixa" : "";
  }

  private change(at: Stretch, along: boolean, lane: Lane | null) {
    return () => (this.job === "demolir" ? (lane ? demolishLane(this.net, at, lane) : demolish(this.net, at)) : changeLanes(this.net, at, along, this.job));
  }

  private aim(p: V, e?: PointerEvent) {
    const { net, job } = this;
    const edge = this.start ? null : net.edgeAt(p, false, job === 1 ? 16 : 7);
    const run = this.start?.run ?? (edge && runOf(net, edge.id));
    if (!run) return null;
    const { s } = run.path.nearest(p);
    const t = run.path.dir(s);
    const c = run.path.at(s);
    const along = this.start?.along ?? (run.oneWay ? dot(t, this.flow(run, s)) > 0 : cross(t, { x: p.x - c.x, z: p.z - c.z }) > 0);
    const under = this.start?.lane ?? laneUnder(net, run, edge!, p);
    const lane = job === "demolir" && (this.single || e?.shiftKey) ? under : null;
    const all = run.solid || this.whole;
    const at = all ? { run, s0: 0, s1: run.path.length } : stretchOf(net, run, this.start?.s ?? s, s, job === "demolir" && !lane ? BITE : WIDEN);
    return { at, along, s, all, lane, under };
  }

  /** Sentido dos carros numa mão única, que pode ser contrário ao da corrida. */
  private flow(run: Run, s: number): V {
    const p = run.path.at(s);
    const e = [...run.ids].map((id) => this.net.edges.get(id)!).sort((a, b) => this.net.path(a).nearest(p).d - this.net.path(b).nearest(p).d)[0];
    const path = this.net.path(e);
    return path.dir(path.nearest(p).s);
  }

  /** Bordas da via à esquerda e à direita da corrida. */
  private sides(e: Edge, run: Run, s: number): [number, number] {
    const own = this.net.path(e);
    const same = dot(own.dir(own.nearest(run.path.at(s)).s), run.path.dir(s)) > 0;
    const [l, r] = sidesOf(e.cls);
    return same ? [l, r] : [r, l];
  }

  /** O ponto está logo ao lado do asfalto de uma via que pode ganhar faixa ali? Se sim, já mostra a faixa. */
  beside(p: V) {
    const e = this.net.edgeAt(p, false, 16);
    if (!e || e.ring || e.level !== 0) return false;
    const path = this.net.path(e);
    const { s } = path.nearest(p);
    const c = path.at(s);
    const lat = cross(path.dir(s), { x: p.x - c.x, z: p.z - c.z });
    if (oneWay(e.cls) && lat < 0) return false;
    const gap = Math.abs(lat) - sidesOf(e.cls)[lat > 0 ? 1 : 0];
    // Nas pontas quem manda é o encaixe da via, e no cruzamento não há beira livre.
    const ends = ([[e.a, true], [e.b, false]] as const).map(([id, atA]) => (this.net.degree(id) < 3 ? -4.5 : this.net.trim(e, atA, false)));
    const near = gap > -0.2 && gap < LANE + 0.6 && s > ends[0] + 5 && s < path.length - ends[1] - 5 && SPEC[e.cls].lanes[oneWay(e.cls) || lat > 0 ? 0 : 1] < maxLanes(e.cls);
    if (!near) return false;
    // Só oferece a faixa que dá para construir; senão o mouse continua encaixando a via.
    const aim = this.aim(p);
    if (aim && !this.show(aim).why) return true;
    this.clean();
    return false;
  }

  private show(aim: NonNullable<ReturnType<StretchHand["aim"]>>) {
    const { at, along, lane } = aim;
    const key = [...at.run.ids, at.s0.toFixed(0), at.s1.toFixed(0), along, lane?.side, lane?.rim].join();
    if (key === this.seen && this.last) return this.last;
    this.seen = key;
    const { why, cost } = attempt(this.net, this.change(at, along, lane), false);
    const meters = Math.round(at.s1 - at.s0);
    const price = this.hooks.money(Math.abs(Math.round(cost)));
    const name = lane ? "Demolir uma faixa em" : this.job === "demolir" ? "Demolir" : this.job > 0 ? "Adicionar faixa em" : "Tirar uma faixa de";
    this.tip = why || `${name} ${meters} m, ${cost > 0 ? `custa ${price}` : `volta ${price}`}`;
    this.last = { at, along, lane, why, cost };
    const m = new Mesher();
    const { path } = at.run;
    const edges = [...at.run.ids].map((id) => this.net.edges.get(id)!);
    for (const e of edges) {
      const own = this.net.path(e);
      const ends = [own.at(0), own.at(own.length)].map((p) => path.nearest(p).s);
      // Num laço as duas pontas caem no mesmo lugar.
      const [a, b] = edges.length === 1 ? [0, path.length] : [Math.min(...ends), Math.max(...ends)];
      const [s0, s1] = [Math.max(a, at.s0), Math.min(b, at.s1)];
      if (s1 <= s0) continue;
      const [left, side] = this.sides(e, at.run, (s0 + s1) / 2);
      if (lane) {
        if (!hasLane(this.net, at.run, e, lane)) continue;
        const k = lane.side;
        paint(m, this.net, e, path, s0, s1, Math.min(k * lane.rim, k * (lane.rim - LANE)), Math.max(k * lane.rim, k * (lane.rim - LANE)), STOP);
      } else if (this.job === "demolir") paint(m, this.net, e, path, s0, s1, -left, side, STOP);
      else {
        // Na mão única a faixa entra e sai pela direita de quem anda.
        const out = along ? side : -left;
        const k = along ? 1 : -1;
        // O trecho inteiro aparece de leve, porque de longe uma faixa só é fina demais.
        paint(m, this.net, e, path, s0, s1, -left, side, PICK);
        if (this.job < 0) paint(m, this.net, e, path, s0, s1, Math.min(out, out - k * LANE), Math.max(out, out - k * LANE), STOP);
        else if (e.level === 0) {
          // A ponta que cai numa emenda ou cruzamento não afunila.
          const open = s0 === at.s0 && s0 > 1;
          const close = s1 === at.s1 && s1 < path.length - 1;
          const piece = new Path(path.cut(Math.max(0, s0 - (open ? 9 : 0)), Math.min(path.length, s1 + (close ? 9 : 0))));
          taper(m, piece, out, out + k * LANE, open, close, why ? STOP : GO);
        } else paint(m, this.net, e, path, s0, s1, Math.min(out, out + k * LANE), Math.max(out, out + k * LANE), why ? STOP : GO);
      }
    }
    this.view.paintOver(m);
    return this.last;
  }

  move(p: V, e: PointerEvent) {
    const aim = this.aim(p, e);
    if (!aim) {
      this.clean();
      return false;
    }
    this.show(aim);
    return true;
  }

  down(e: PointerEvent, p: V | null) {
    if (this.held) return;
    const aim = p && this.aim(p, e);
    if (!aim) return;
    this.start = { run: aim.at.run, s: aim.s, along: aim.along, lane: aim.under };
    this.show(aim);
  }

  click(p: V) {
    if (!this.start) return this.hooks.note(this.net.edgeAt(p, true) ? "Esta via é da cidade. Só dá para mexer nas que você construiu." : "Toque em cima de uma via construída por você.");
    if (this === this.view.widener && !this.held) {
      this.held = true;
      return this.hooks.redraw();
    }
    this.commit();
  }

  up() {
    if (this.start && !this.held) this.commit();
  }

  private commit() {
    const { at, along, lane } = this.last!;
    const before = this.net.save();
    const { why, cost } = attempt(this.net, this.change(at, along, lane));
    this.cancel();
    if (why) return this.hooks.note(why);
    const price = this.hooks.money(Math.abs(Math.round(cost)));
    this.hooks.done(before, lane ? `Faixa demolida. Voltaram ${price} para a obra.` : this.job === "demolir" ? `Trecho demolido. Voltaram ${price} para a obra.` : this.job > 0 ? `Faixa nova por ${price}. Clique na bolinha da emenda para escolher quem entra nela.` : `Faixa retirada. Voltaram ${price} para a obra.`);
  }

  private clean() {
    this.seen = this.tip = "";
    this.last = null;
    this.view.paintOver(null);
  }

  cancel() {
    this.start = null;
    this.held = false;
    this.clean();
    this.hooks.redraw();
  }
}

/** Passo de cada giro da cópia. */
const TURN = Math.PI / 12;

/** Copiar: arrasta uma área, e a cópia segue o mouse até o clique que cola. */
export class CopyHand implements Hand {
  tip = "";
  clip: Clip | null = null;
  private drag: { x: number; y: number } | null = null;
  private ids: number[] = [];
  private spot: V = { x: 0, z: 0 };
  private timer = 0;
  private ok = { why: "", cost: 0 };
  private checked = "";
  private version = 0;
  private loop = document.createElement("div");

  constructor(readonly view: View, readonly net: Net, readonly hooks: Hooks) {
    this.loop.id = "laco";
    this.loop.hidden = true;
    document.body.append(this.loop);
  }

  get busy() {
    return !!this.clip || !!this.drag;
  }
  /** Enquanto escolhe a área, arrastar não move a câmera. */
  get grabs() {
    return !this.clip;
  }

  down(e: PointerEvent) {
    if (!this.clip) this.drag = { x: e.clientX, y: e.clientY };
  }

  move(p: V, e: PointerEvent) {
    if (this.drag) {
      this.lasso(e);
      return true;
    }
    if (!this.clip) {
      this.tip = this.net.edgeAt(p) ? "Copiar esta via, ou arraste uma área" : "Arraste para escolher a área";
      return true;
    }
    this.follow(p);
    return true;
  }

  private lasso(e: PointerEvent) {
    const [x0, x1] = [this.drag!.x, e.clientX].sort((a, b) => a - b);
    const [y0, y1] = [this.drag!.y, e.clientY].sort((a, b) => a - b);
    Object.assign(this.loop.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    this.loop.hidden = false;
    // Entra na cópia a via que está mais dentro do que fora.
    const ids = [...this.net.edges.values()].filter((edge) => {
      if (edge.fixed || edge.deco) return false;
      const path = this.net.path(edge);
      let inside = 0;
      for (let i = 0; i <= 10; i++) {
        const q = path.at((path.length * i) / 10);
        const at = this.view.project(q.x, 0, q.z);
        if (at.x > x0 && at.x < x1 && at.y > y0 && at.y < y1) inside++;
      }
      return inside > 5;
    }).map((x) => x.id);
    this.tip = ids.length ? `Soltar copia ${ids.length} ${ids.length === 1 ? "trecho" : "trechos"}` : "Arraste por cima das vias";
    if (ids.join() === this.ids.join()) return;
    this.ids = ids;
    const m = new Mesher();
    for (const id of ids) {
      const edge = this.net.edges.get(id)!;
      const path = this.net.path(edge);
      paint(m, this.net, edge, path, 0, path.length, -sidesOf(edge.cls)[0], sidesOf(edge.cls)[1], PICK);
    }
    this.view.paintOver(m);
  }

  up(p: V | null) {
    if (!this.drag) return;
    const { ids } = this;
    this.letGo();
    this.take(ids, p);
  }

  private letGo() {
    this.drag = null;
    this.ids = [];
    this.loop.hidden = true;
    this.view.paintOver(null);
  }

  private take(ids: number[], p: V | null) {
    this.clip = copyEdges(this.net, ids);
    if (!this.clip) this.hooks.note("Nenhuma via sua ficou dentro da área.");
    else if (p) this.follow(p);
    this.hooks.redraw();
  }

  click(p: V) {
    if (!this.clip) {
      const edge = this.net.edgeAt(p);
      this.letGo();
      if (edge) this.take([edge.id], p);
      return;
    }
    this.follow(p);
    const before = this.net.save();
    const { clip, spot } = this;
    const { why, cost } = attempt(this.net, () => paste(this.net, clip, spot));
    if (why) return this.hooks.note(why);
    this.version++;
    this.hooks.done(before, `Cópia construída por ${this.hooks.money(Math.round(cost))}. ${matchMedia("(pointer: coarse)").matches ? "Toque de novo para repetir, ou em Copiar para soltar." : "Clique de novo para repetir ou volte com o botão direito."}`);
  }

  private follow(p: V) {
    this.spot = settle(this.net, this.clip!, p, this.view.aids.ligar);
    this.check();
    this.draw();
  }

  /** Conferir se cabe é pesado, então espera o mouse sossegar um instante. */
  private check() {
    const key = `${this.version},${this.spot.x.toFixed(1)},${this.spot.z.toFixed(1)}`;
    if (key === this.checked) return;
    this.checked = key;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (!this.clip) return;
      const { clip, spot } = this;
      this.ok = attempt(this.net, () => paste(this.net, clip, spot), false);
      this.tip = this.ok.why || `Colar por ${this.hooks.money(Math.round(this.ok.cost))}`;
      this.draw();
    }, 50);
  }

  private draw() {
    const m = new Mesher();
    for (const e of this.clip!.edges) {
      const path = new Path(e.pts.map((p) => add(p, this.spot, 1)));
      const [left, side] = sidesOf(e.cls);
      paint(m, this.net, undefined, path, 0, path.length, -left, side, this.ok.why ? STOP : GO);
      if (!oneWay(e.cls)) continue;
      // Seta de sentido na mão única.
      const mid = path.at(path.length / 2);
      const t = unit(path.at(path.length / 2 - 1), path.at(path.length / 2 + 1));
      m.poly([add(add(mid, t, -2), right(t), -1.3), add(add(mid, t, -2), right(t), 1.3), add(mid, t, 2)], 0.62, "#ffffff");
    }
    this.view.paintOver(m);
  }

  private reshape(f: (c: Clip) => Clip) {
    if (!this.clip) return;
    this.clip = f(this.clip);
    this.version++;
    this.follow(this.spot);
  }
  turn(side: 1 | -1) {
    this.reshape((c) => turnClip(c, side * TURN));
  }
  flip(axis: "x" | "z") {
    this.reshape((c) => flipClip(c, axis));
  }

  cancel() {
    clearTimeout(this.timer);
    this.letGo();
    this.clip = null;
    this.tip = this.checked = "";
    this.hooks.redraw();
  }
}
