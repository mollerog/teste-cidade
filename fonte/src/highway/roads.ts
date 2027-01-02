import { add, arc, bezier, cross, dist, dot, neg, Path, right, rng, type V } from "./geo";
import { BUILD, type Cls } from "./levels";
import { axisOf, shapeOf } from "./junction";
import { Mesher } from "./mesher";
import { cutOf, gapOf, halfOf, sidesOf, isFast, LANE, laneKey, lanesIn, lanesOut, laneAt, Net, oneWay, PORTAL, SPEC, spurFrame, type Arm, type Edge, type Node, type Plan, type Spur, laneShift } from "./net";

const C = {
  walk: "#a7a194", shoulder: "#938d7d", kerb: "#c4bdae", road: "#44464a", fast: "#3b3e42", white: "#e4e1d6", yellow: "#d9a52c",
  concrete: "#cfc8ba", shade: "#a39c8e", dark: "#16191b",
};
const WALK = 0.8;
/** Altura de cada camada sobre o chão. */
export const Y = { walk: 0.14, kerb: 0.17, road: 0.2, mark: 0.235 };
/** Asfalto da saída lateral: um fio abaixo do da via principal, que assim cobre o encontro sem recortes. */
const UNDER = Y.road - 0.012;
/** Metros depois do bico em que o tom do asfalto passa de uma via para a outra. */
const BLEND = 10;
const mix = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
const tone = (c: Cls) => (isFast(c) ? C.fast : C.road);
const verge = (c: Cls) => (isFast(c) ? C.shoulder : C.walk);

/** Uma via com altura: desenha faixas entre duas distâncias e dois afastamentos do eixo. */
class Deck {
  constructor(readonly m: Mesher, readonly path: Path, readonly rise: (s: number) => number, readonly step: number) {}

  private stations(s0: number, s1: number) {
    const n = Math.max(1, Math.ceil((s1 - s0) / this.step));
    return Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n);
  }
  private spot(s: number, lat: number, y: number): [number, number, number] {
    const p = add(this.path.at(s), right(this.path.dir(s)), lat);
    return [p.x, this.rise(s) + y, p.z];
  }
  band(s0: number, s1: number, l: number, r: number, y: number, color: string) {
    const st = this.stations(s0, s1);
    for (let i = 1; i < st.length; i++) {
      this.m.quad(this.spot(st[i - 1], l, y), this.spot(st[i - 1], r, y), this.spot(st[i], r, y), this.spot(st[i], l, y), color);
    }
  }
  /** Parede de lado; `base` recebe a altura da pista e devolve até onde ela desce. */
  wall(s0: number, s1: number, lat: number, y: number, base: (h: number) => number, color: string) {
    const st = this.stations(s0, s1);
    for (let i = 1; i < st.length; i++) {
      const [a, b] = [this.spot(st[i - 1], lat, y), this.spot(st[i], lat, y)];
      const [c, d] = [[b[0], base(this.rise(st[i])), b[2]], [a[0], base(this.rise(st[i - 1])), a[2]]] as [number, number, number][];
      this.m.quad(a, b, c, d, color);
      this.m.quad(d, c, b, a, color);
    }
  }
  /** Mureta ou guarda-corpo: uma barra contínua. */
  bar(s0: number, s1: number, lat: number, w: number, y0: number, y1: number, color: string, top = color) {
    this.band(s0, s1, lat - w / 2, lat + w / 2, y1, top);
    for (const k of [-w / 2, w / 2]) this.wall(s0, s1, lat + k, y1, (h) => h + y0, color);
  }
  /** Seta reta no sentido do desenho da via. */
  arrow(s: number, lat: number, color = C.white, y = Y.mark) {
    this.band(s, s + 2.6, lat - 0.14, lat + 0.14, y, color);
    const [a, b, c] = [this.spot(s + 2.5, lat - 0.55, y), this.spot(s + 2.5, lat + 0.55, y), this.spot(s + 4, lat, y)];
    this.m.tri(a, b, c, color);
  }
  dashes(s0: number, s1: number, lat: number, w: number, on: number, off: number, color: string) {
    for (let s = s0; s + on * 0.4 < s1; s += on + off) this.band(s, Math.min(s1, s + on), lat - w / 2, lat + w / 2, Y.mark, color);
  }
}

function patch(m: Mesher, out: Path, d0: number, d1: number, l0: number, l1: number, color: string) {
  const r = right(out.dir((d0 + d1) / 2));
  const [a, b] = [out.at(d0), out.at(d1)];
  m.poly([add(a, r, l0), add(a, r, l1), add(b, r, l1), add(b, r, l0)], Y.mark, color);
}

/** Seta pintada na faixa: um desenho próprio para cada combinação, todas com o mesmo pé. */
function arrow(m: Mesher, out: Path, d: number, lat: number, turns: Set<string>) {
  const o = out.at(d);
  // f aponta para o cruzamento; r é a direita do motorista.
  const away = out.dir(d);
  const f = { x: -away.x, z: -away.z };
  const r = right(f);
  const ahead = turns.has("reto");
  const sides = ([["direita", 1], ["esquerda", -1]] as const).filter(([name]) => turns.has(name)).map(([, k]) => k);
  // Quem só vira para um lado tem a haste um pouco para o outro, e a seta fica no meio da faixa.
  const shift = sides.length === 1 ? -sides[0] * (ahead ? 0.3 : 0.55) : 0;
  const at = (fw: number, rt: number) => add(add(o, f, fw), r, lat + shift + rt);
  const W = 0.15;
  const head = (fw: number, rt: number, k: number) => m.poly(k ? [at(fw - 0.55, rt), at(fw + 0.55, rt), at(fw, rt + k * 0.95)] : [at(fw, rt - 0.5), at(fw, rt + 0.5), at(fw + 1.35, rt)], Y.mark, C.white);
  const bend = ahead ? -1.5 : 0.5;
  const size = sides.length > 1 ? 0.65 : ahead ? 0.8 : 0.9;
  m.ribbon([at(-2.6, 0), at(ahead ? 1.7 : bend, 0)], -W, W, Y.mark, C.white);
  if (ahead) head(1.65, 0, 0);
  for (const k of sides) {
    const curve = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * (Math.PI / 2);
      return at(bend + Math.sin(a) * size, k * (1 - Math.cos(a)) * size);
    });
    m.ribbon(curve, -W, W, Y.mark, C.white);
    head(bend + size, k * (size - 0.02), k);
  }
}

/** Emenda ou cotovelo entre duas vias: um arco só, com as bordas paralelas ao eixo. */
function elbow(m: Mesher, n: Node, arms: Arm[], plain = false, f?: V) {
  // O arco anda no sentido em que a via foi desenhada, para as faixas caírem do lado certo.
  const [a, b] = !arms[0].atA || arms[1].atA ? arms : [arms[1], arms[0]];
  const path = new Path(arc(a.out.at(a.setback), neg(a.out.dir(a.setback)), b.out.at(b.setback), b.out.dir(b.setback)));
  const wide = a.half >= b.half ? a : b;
  for (const [grow, y, color] of [[WALK, Y.walk, verge(wide.edge.cls)], [0.28, Y.kerb, C.kerb], [0, Y.road, tone(wide.edge.cls)]] as const) {
    const rim = path.pts.map((p, i) => {
      // Nas pontas vale o rumo exato da via, para não sobrar fresta na emenda.
      const r = right(i === 0 ? neg(a.out.dir(a.setback)) : i === path.pts.length - 1 ? b.out.dir(b.setback) : path.dir(path.cum[i]));
      const t = i / (path.pts.length - 1);
      const ease = t * t * (3 - 2 * t);
      return [add(p, r, -(a.right + (b.left - a.right) * ease) - grow), add(p, r, a.left + (b.right - a.left) * ease + grow)];
    });
    for (let i = 1; i < rim.length; i++) m.poly([rim[i - 1][0], rim[i - 1][1], rim[i][1], rim[i][0]], y, color);
  }
  const same = a.edge.cls === b.edge.cls && (a.atA !== b.atA || SPEC[a.edge.cls].lanes[0] === SPEC[a.edge.cls].lanes[1]);
  if (!same || (n.custom && !plain)) {
    if (!n.deco) guides(m, path, a, b);
    return false;
  }
  const l = path.length;
  // `f`: uma via sai daqui pela direita desse rumo, e a borda desse lado fica com ela.
  const open = f && (dot(path.dir(l / 2), f) > 0 ? 1 : 0);
  lanes(new Deck(m, path, () => 0, 1), a.edge.cls, 0, l, 0, l, 0, l, [0, 1].map((k) => (k === open ? [0, 0] : [0, l]) as [number, number]));
  return true;
}

/** Linhas das faixas que seguem de uma via para a outra, com a faixa a mais abrindo ou fechando no meio. */
function guides(m: Mesher, path: Path, a: Arm, b: Arm) {
  const ease = (s: number) => { const t = s / path.length; return t * t * (3 - 2 * t); };
  const along = (p: number, q: number) => new Path(path.pts.map((v, i) => add(v, right(path.dir(path.cum[i])), p + (q - p) * ease(path.cum[i]))));
  // De um lado os carros vão de `a` para `b`; do outro, voltam.
  for (const [k, here, there] of [[1, lanesIn(a), lanesOut(b)], [-1, lanesOut(a), lanesIn(b)]] as const) {
    if (!here || !there) continue;
    // Faixas contadas a partir da mais à esquerda das duas vias.
    const shift = laneShift(a.edge.cls, b.edge.cls);
    const [h, t] = [Math.max(0, shift), Math.max(0, -shift)];
    for (let l = Math.max(h, t) + +!shift; l < Math.min(h + here, t + there) + +(h + here !== t + there); l++) {
      const [p, q] = [[a, h], [b, t]].map(([x, from]) => k * (laneAt((x as Arm).edge.cls, l - (from as number)) - LANE / 2));
      const line = along(p, q);
      for (let s = 0.5; s + 1 < line.length; s += 7.5) m.ribbon(line.cut(s, Math.min(line.length, s + 3)), -0.075, 0.075, Y.mark, C.white);
    }
  }
  if (oneWay(a.edge.cls) && oneWay(b.edge.cls) && a.atA !== b.atA) {
    const [p, q] = a.atA ? [a.left, b.right] : [-a.right, -b.left];
    m.ribbon(along(p - (a.atA ? 0.25 : -0.25), q - (a.atA ? 0.25 : -0.25)).pts, -0.08, 0.08, Y.mark, C.yellow);
  }
}

/** Da borda do asfalto até a linha pintada, na via nova e na principal. */
const INSET = 0.22;

/** O bico da saída lateral: a borda de cada via e onde as duas linhas pintadas se encontram. */
function goreOf(net: Net, spur: Spur) {
  const { kid, along, other, f, leaving } = spur;
  const { at, across } = spurFrame(net, spur);
  const e = dot(along.dir, f) > 0 ? along.right : along.left;
  const inn = leaving ? -kid.left : kid.right;
  const rim = (s: number, side = inn) => add(kid.out.at(s), right(kid.out.dir(s)), side);
  const nose = kid.spur!.inner;
  const back = (from: number, wide: (s: number) => number) => { let s = from; while (s > 0 && wide(s) > 0) s -= 0.25; return Math.max(0, s); };
  // As linhas se encontram antes de o asfalto das duas vias se separar.
  const split = back(nose, (s) => across(rim(s)).y - e);
  // Na faixa própria as duas já nascem juntas, na divisa, e só depois se afastam dela.
  const own = split < 0.5;
  const inset = (d: number) => INSET * (own ? Math.min(1, Math.max(0, d / 6)) : 1);
  const line = (s: number) => rim(s, inn + (leaving ? 1 : -1) * inset(s));
  const edge = (x: number) => e - inset(x);
  const tip = own ? 0 : back(nose, (s) => across(line(s)).y - edge(nose));
  // Canto de fora: a borda larga da via principal termina em `turn` e a da via nova começa em `join`.
  const wide = dot(other.dir, f) > 0 ? other.right : other.left;
  const out = leaving ? kid.right : -kid.left;
  const corner = across(rim(kid.spur!.outer, out)).x;
  // Quanto mais virada a saída, mais aberto o canto, para o carro não subir na calçada.
  const leg = Math.max(4, 6 * Math.tan(Math.min(2, net.bendOf(spur)) / 2));
  return { e, inn, rim, line, edge, nose, split, tip, at, across, wide, out, corner, turn: corner - leg, join: Math.min(kid.out.length, kid.spur!.outer + leg) };
}

/** Saída ou entrada lateral: a via principal segue inteira e a nova se solta dela, com um bico pintado entre as duas. */
function spurred(m: Mesher, net: Net, n: Node, { kid, along, other, f, leaving }: Spur, whole = true) {
  if (whole) {
    if (!elbow(m, n, [other, along], true, isFast(kid.edge.cls) ? f : undefined) && !oneWay(along.edge.cls)) axes(m, [[other, along]]);
  }
  const { at, across, rim, inn, e: near, line, edge, nose, split, tip, wide, out, corner, turn, join } = goreOf(net, { kid, along, other, f, leaving });
  const x = (p: V) => across(p).x;
  const cls = kid.edge.cls;
  // Canto de fora, arredondado.
  const bend = (grow: number) => {
    const c = at(corner, wide + grow);
    const [p, q] = [at(turn, wide + grow), rim(join, out + Math.sign(out) * grow)];
    return Array.from({ length: 9 }, (_, i) => { const u = i / 8; return { x: (1 - u) ** 2 * p.x + 2 * u * (1 - u) * c.x + u * u * q.x, z: (1 - u) ** 2 * p.z + 2 * u * (1 - u) * c.z + u * u * q.z }; });
  };
  // A boca da saída tem o tom da via principal; o da via nova só aparece depois do bico.
  const floor = tone(along.edge.cls);
  for (const [grow, y, color] of [[WALK, Y.walk, verge(cls)], [0.28, Y.kerb, C.kerb], [0, UNDER, floor]] as const) {
    const curve = bend(grow);
    // Um palmo para dentro das duas vias, para não sobrar fresta entre o canto e o asfalto.
    const core = add(at(corner, wide - 0.6), right(kid.out.dir(kid.spur!.outer)), -Math.sign(out) * 0.6);
    for (let i = 1; i < curve.length; i++) m.poly([core, curve[i - 1], curve[i]], y, color);
  }
  // Faixa extra que vira a saída: o asfalto dela segue inteiro até a via nova.
  if (wide > near + 1) m.poly([at(-3, wide - LANE), at(-3, wide), rim(kid.spur!.outer + 2, out), rim(kid.spur!.outer + 2, inn)], UNDER, floor);
  // Bico entre as duas, até a folga da calçada.
  const steps = Math.max(1, Math.ceil(nose - split));
  const foot = (s: number, over = 0) => at(x(rim(s, inn)), near - over);
  // Um palmo por cima de cada asfalto, para a guia de baixo não aparecer na emenda.
  const lap = (s: number) => rim(s, inn + Math.sign(out - inn) * 0.12);
  // Saída que volta para trás: não há bico, e as duas calçadas se encontram numa quina.
  const past = net.bendOf({ kid, along, other, f, leaving }) > Math.PI / 2 + 0.03;
  if (past) for (const [grow, y, color] of [[WALK, Y.walk, verge(cls)], [0.28, Y.kerb, C.kerb]] as const) {
    const side = inn - Math.sign(out - inn) * grow;
    let s = 0;
    while (s < nose + 8 && across(rim(s, side)).y < near + grow) s += 0.1;
    const d = rim(s, side);
    m.poly([rim(split, inn), rim(nose + 0.3, inn), rim(nose + 0.3, side), d, at(x(d), near)], y, color);
  }
  if (past) m.poly([at(x(rim(split, inn)), near - 0.5), rim(split, inn), rim(split + 0.5, inn), rim(split + 0.5, out), at(x(rim(0, out)), near - 0.5)], UNDER, floor);
  for (let i = 1; i <= steps && !past; i++) {
    const [u, v] = [split + ((nose - split) * (i - 1)) / steps, split + ((nose - split) * i) / steps];
    m.poly([foot(u, 0.12), lap(u), lap(v), foot(v, 0.12)], UNDER, floor);
  }
  if (!past) m.poly([foot(nose), rim(nose, inn), rim(nose + 0.3, inn), at(x(foot(nose)) + 0.3, near)], Y.kerb, C.kerb);
  // As duas linhas cheias que fecham o bico; a da via principal segue um pouco além da calçada.
  const row = (from: number, to: number, spot: (k: number) => V) => { const n = Math.max(1, Math.ceil(Math.abs(to - from))); return Array.from({ length: n + 1 }, (_, i) => spot(from + ((to - from) * i) / n)); };
  const thin = isFast(cls) ? 0.08 : 0.1;
  const stroke = (pts: V[], w = thin) => m.ribbon(pts, -w, w, Y.mark, C.white);
  const [x0, x1] = [x(line(tip)), x(line(nose))];
  // Ela para antes do próximo cruzamento, mas passa por uma saída do outro lado da via.
  const ahead = net.nodes.get(along.atA ? along.edge.b : along.edge.a)!;
  const next = net.spurAt(ahead);
  const long = along.out.length;
  const room = next ? (dot(next.f, f) < 0 ? Infinity : long - 6) : net.armsOf(ahead.id).length === 2 ? Infinity : long - 12;
  // Via quase em ângulo reto não deixa bico: a esquina fica limpa, sem uma seta espremida.
  const sharp = x1 - x0 < 2.5;
  if (!sharp) stroke(row(tip, nose, line));
  if (!sharp) stroke(row(x0, Math.max(x1, Math.min(x1 + 8, room)), (k) => at(k, edge(k))));
  // Com faixa própria para a via nova, a divisa dela já vem cheia antes do bico.
  if (wide - near > kid.left + kid.right - 1) stroke(row(Math.max(x0 - 16, -other.out.length + 2), x0, (k) => at(k, near)));
  // Na rodovia, a linha de fora acompanha o canto em vez de atravessar a boca da saída.
  if (isFast(along.edge.cls)) {
    if (turn > 0) stroke(row(0, turn, (k) => at(k, wide - INSET)));
    if (isFast(cls)) stroke(bend(-INSET));
    // A via nova não tem linha de borda: a da rodovia segue pontilhada pela boca da saída.
    else for (let k = turn; k < x0 - 0.9; k += 2.4) stroke(row(k, Math.min(x0, k + 1.2), (v) => at(v, edge(v))));
  }
  // Setas do bico, do nariz para a ponta, enquanto couberem entre as linhas.
  for (let s = nose - 0.7; !sharp && s > tip; s -= 2.4) {
    const [p, q] = [line(s), line(s + 0.35)];
    const { x: k, y } = across(p);
    const gap = y - edge(k);
    if (gap < 0.8) break;
    const [a, b] = [0, 0.35].map((d) => at(k + d - gap * 0.6, edge(k) + gap / 2));
    m.poly([at(k, edge(k)), a, b, at(k + 0.35, edge(k))], Y.mark, C.white);
    m.poly([a, p, q, b], Y.mark, C.white);
  }
  // Quem entra e espera tem uma linha tracejada; com semáforo, a linha é cheia.
  const shape = shapeOf(net, n);
  const lit = n.mode === "semaforo";
  for (const a of [kid, along, other]) for (let l = 0; l < lanesIn(a); l++) {
    if (!lit && (a !== kid || !shape.busy.has(laneKey(a, l)))) continue;
    const [mid, d] = [-laneAt(a.edge.cls, l), cutOf(a) + gapOf(a) + net.stopOf(n.id, a).back];
    if (d + 1 > a.out.length) continue;
    for (const k of lit ? [0] : [-1.2, -0.4, 0.4, 1.2]) patch(m, a.out, d, d + 0.4, mid + k - (lit ? LANE / 2 - 0.15 : 0.22), mid + k + (lit ? LANE / 2 - 0.15 : 0.22), C.white);
  }
}

/** Piso do encontro das vias, com as esquinas arredondadas. */
function junction(m: Mesher, n: Node, arms: Arm[]) {
  const centre = { x: n.x, z: n.z };
  for (const [grow, y, pick] of [[WALK, Y.walk, verge], [0.28, Y.kerb, () => C.kerb], [0, Y.road, tone]] as const) {
    const side = (a: Arm, k: number) => add(a.out.at(a.setback), right(a.out.dir(a.setback)), k * ((k > 0 ? a.right : a.left) + grow));
    const rim: V[] = [];
    if (arms.length === 1) {
      const a = arms[0];
      const back = Math.atan2(-a.dir.z, -a.dir.x);
      rim.push(side(a, -1), side(a, 1));
      for (let i = 1; i < 10; i++) {
        const t = back - Math.PI / 2 + (i / 10) * Math.PI;
        // Ponta quase reta, para um corte curto aparecer como corte.
        const [out, lat] = [Math.cos(t - back) * (0.8 + grow * 0.6), Math.sin(t - back) * ((t < back ? a.right : a.left) + grow)];
        rim.push({ x: n.x - a.dir.x * out + a.dir.z * lat, z: n.z - a.dir.z * out - a.dir.x * lat });
      }
    } else {
      arms.forEach((a, i) => {
        const b = arms[(i + 1) % arms.length];
        const [p, q] = [side(a, 1), side(b, -1)];
        rim.push(side(a, -1), p);
        const da = a.out.dir(a.setback);
        const db = b.out.dir(b.setback);
        const den = cross(da, db);
        const t = Math.abs(den) < 0.12 ? 1 : cross({ x: q.x - p.x, z: q.z - p.z }, db) / den;
        const mid = add(p, da, t);
        // Sem um canto entre as duas bordas, elas se ligam numa curva só, sem quina.
        if (t > 0 || dist(mid, centre) > 40 || dot({ x: mid.x - q.x, z: mid.z - q.z }, db) > 0) {
          const k = dist(p, q) / 3;
          for (const v of bezier(p, add(p, da, -k), add(q, db, -k), q, 12).slice(1, -1)) rim.push(v);
          return;
        }
        for (let k = 1; k < 10; k++) {
          const u = k / 10;
          const w = [(1 - u) ** 2, 2 * u * (1 - u), u * u];
          rim.push({ x: w[0] * p.x + w[1] * mid.x + w[2] * q.x, z: w[0] * p.z + w[1] * mid.z + w[2] * q.z });
        }
      });
    }
    const color = pick(arms.reduce((a, b) => (a.half >= b.half ? a : b)).edge.cls);
    for (let i = 0; i < rim.length; i++) m.poly([centre, rim[i], rim[(i + 1) % rim.length]], y, color);
  }
}

function crossMarks(m: Mesher, net: Net, n: Node, arms: Arm[]) {
  const shape = n.deco ? null : shapeOf(net, n);
  for (const a of arms) {
    const b = a.setback;
    const { cls } = a.edge;
    const keys = Array.from({ length: lanesIn(a) }, (_, l) => laneKey(a, l));
    // A faixa de pedestre só existe onde alguém precisa parar.
    const stops = keys.map((k) => !shape || n.mode === "semaforo" || shape.busy.has(k));
    if (a.out.length < b + 9) continue;
    if (stops.some(Boolean) && !a.edge.ring) for (let l = -a.left + 0.35; l < a.right - 0.4; l += 1.05) {
      if (Math.abs(l + 0.27) > SPEC[cls].median) patch(m, a.out, b + 0.9, b + 3.7, l, l + 0.55, C.white);
    }
    if (!shape) continue;
    const line = b + gapOf(a) + net.stopOf(n.id, a).back;
    keys.forEach((key, lane) => {
      const mid = laneAt(cls, lane);
      const turns = new Set(shape.routes.filter((k) => k.key === key).map((k) => k.turn as string));
      // Quem chega anda à esquerda de quem sai.
      if (stops[lane]) patch(m, a.out, line, line + 0.45, -mid - LANE / 2 + 0.12, -mid + LANE / 2 - 0.12, C.white);
      if (a.out.length < line + 9) return;
      if (turns.size) arrow(m, a.out, line + (a.out.length > line + 13 ? 9.4 : 6), mid, turns);
      // Faixa sem saída: hachura no asfalto.
      else for (let d = 0; d < 9; d += 1.8) patch(m, a.out, line + d, line + d + 0.6, -mid - LANE / 2 + 0.3, -mid + LANE / 2 - 0.3, C.yellow);
    });
  }
  if (shape) axes(m, shape.through);
}

/** Emenda entre duas vias: a divisa segue, a não ser que haja retorno; faixa sem saída fica hachurada. */
function jointMarks(m: Mesher, net: Net, n: Node, arms: Arm[]) {
  const shape = n.custom && shapeOf(net, n);
  if (!shape) {
    if (!arms.some((a) => oneWay(a.edge.cls))) axes(m, [[arms[0], arms[1]]]);
    return;
  }
  axes(m, shape.through);
  for (const a of arms) for (let l = 0; l < lanesIn(a); l++) {
    if (shape.routes.some((r) => r.key === laneKey(a, l)) || a.out.length < a.setback + 14) continue;
    const mid = laneAt(a.edge.cls, l);
    for (let d = a.setback + 2; d < a.setback + 11; d += 1.8) patch(m, a.out, d, d + 0.6, -mid - LANE / 2 + 0.3, -mid + LANE / 2 - 0.3, C.yellow);
  }
}

/** Onde ninguém atravessa, o eixo da via passa direto e o cruzamento some. */
function axes(m: Mesher, through: [Arm, Arm][]) {
  for (const [a, b] of through) {
    const axis = axisOf(a, b);
    const d = new Deck(m, axis, () => 0, 2);
    if (SPEC[a.edge.cls].median && SPEC[b.edge.cls].median) divider(d, 0, axis.length, a.edge.cls);
    else for (const k of [-0.2, 0.2]) d.band(0, axis.length, k - 0.08, k + 0.08, Y.mark, C.yellow);
    for (const arm of [a, b]) {
      const c = new Deck(m, arm.out, () => 0, 2);
      if (SPEC[arm.edge.cls].median) divider(c, arm.setback, Math.min(arm.out.length, arm.setback + gapOf(arm) + 0.5), arm.edge.cls);
      else for (const k of [-0.2, 0.2]) c.band(arm.setback, Math.min(arm.out.length, arm.setback + gapOf(arm) + 0.5), k - 0.08, k + 0.08, Y.mark, C.yellow);
    }
  }
}

/** Rotas desenhadas sobre o asfalto, para o painel do cruzamento. */
export function routeGeometry(list: { path: Path; color: string; strong: boolean }[]) {
  const m = new Mesher();
  for (const { path, color, strong } of list) {
    const y = strong ? 0.62 : 0.5;
    const w = strong ? 0.55 : 0.32;
    const end = path.length;
    if (strong) m.ribbon(path.pts, -w - 0.22, w + 0.22, y - 0.03, "#1d2726");
    m.ribbon(path.cut(0, end - 1.6), -w, w, y, color);
    const t = path.dir(end);
    const r = right(t);
    const tip = path.at(end);
    m.poly([add(add(tip, t, -1.9), r, -1.15), add(add(tip, t, -1.9), r, 1.15), add(tip, t, 0.5)], y + 0.01, color);
  }
  return m.build();
}

/** Caminho de uma viagem inteira por cima das vias, ou tracejado reto quando ainda falta ligar. */
export function tripGeometry(legs: { path: Path; rise: (s: number) => number }[] | null, ends: [V, V], color: string) {
  const m = new Mesher();
  const draw = (path: Path, y: (s: number) => number, on: number, off: number) => {
    for (let s = 0; s < path.length; s += on + off) {
      const bit = path.cut(s, Math.min(path.length, s + on));
      const h = y(s + on / 2);
      m.ribbon(bit, -1.5, 1.5, h + 0.75, "#1d2726");
      m.ribbon(bit, -1, 1, h + 0.8, color);
    }
  };
  if (legs) for (const { path, rise } of legs) draw(path, rise, 3, 0);
  else draw(new Path(ends), () => 1, 8, 5);
  return m.build();
}

/** Mureta da rodovia ou canteiro gramado da avenida. */
function divider(d: Deck, s0: number, s1: number, cls: Cls, at = 0) {
  if (isFast(cls)) return d.bar(s0, s1, at, 0.5, 0.1, 0.95, "#ddd6c8", "#f2ecdf");
  const w = (SPEC[cls].median - 0.35) * 2;
  d.bar(s0, s1, at, w, 0.1, 0.5, C.kerb);
  d.band(s0, s1, at - w / 2 + 0.25, at + w / 2 - 0.25, 0.52, "#7f9a4c");
  d.bar(s0, s1, at, 0.9, 0.5, 1.15, "#527a34", "#6b9440");
}

/** Pintura de faixas, conforme o tipo da via. */
function lanes(d: Deck, cls: Cls, a: number, b: number, m0: number, m1: number, y0 = a, y1 = b, rims: [number, number][] = [[a, b], [a, b]]) {
  const { lanes: [go, back], median } = SPEC[cls];
  const [left, side] = sidesOf(cls);
  const line = (lat: number, s0: number, s1: number, color: string) => d.band(s0, s1, lat - 0.08, lat + 0.08, Y.mark, color);
  if (back) {
    if (median) {
      divider(d, m0, m1, cls);
      for (const k of [-1, 1]) line(k * (median - 0.2), m0, m1, C.yellow);
    } else if (go + back === 2) d.dashes(m0, m1, 0, 0.16, 2.4, 2.4, C.yellow);
    else for (const k of [-0.2, 0.2]) line(k, m0, m1, C.yellow);
    for (let i = 1; i < go; i++) d.dashes(m0, m1, median + LANE * i, 0.15, 3, 4.5, C.white);
    for (let i = 1; i < back; i++) d.dashes(m0, m1, -median - LANE * i, 0.15, 3, 4.5, C.white);
  } else {
    // Mão única: linha amarela à esquerda de quem anda e setas de sentido.
    if (y1 > y0) line(-left + INSET, y0, y1, C.yellow);
    for (let i = 1; i < go; i++) d.dashes(m0, m1, -left + LANE * i, 0.15, 3, 4.5, C.white);
    for (let s = m0 + 14; s < m1 - 12; s += 34) for (let i = 0; i < go; i++) d.arrow(s, laneAt(cls, i));
  }
  if (isFast(cls)) for (const k of back ? [0, 1] : [1]) if (rims[k][1] > rims[k][0]) line(k ? side - INSET : INSET - left, ...rims[k], C.white);
}

function road(m: Mesher, net: Net, e: Edge) {
  const path = net.path(e);
  const cut = (atA: boolean) => net.edgeOf(e, atA);
  let [s0, s1] = [cut(true), path.length - cut(false)];
  const root = net.nodes.get(e.a)!;
  // Fora da área de obra quem desenha esta pista é o cenário.
  if (root.place && !net.level.free) while (Math.abs(path.at(s0).x) > BUILD.x || Math.abs(path.at(s0).z) > BUILD.z) s0 += 0.25;
  const half = halfOf(e.cls);
  const [left, side] = sidesOf(e.cls);
  const d = new Deck(m, path, (s) => net.heightAt(path, e.level, s), net.scenery ? 7 : e.pts.length < 3 && e.level === 0 ? 4 : 2.5);
  const spans: [number, number][] = e.level < 0 ? [[s0, PORTAL + 1], [path.length - PORTAL - 1, s1]] : [[s0, s1]];
  for (const [a, b] of spans) {
    if (b <= a) continue;
    // Na saída lateral o asfalto começa dentro da via, e cada calçada só onde ele já está fora dela.
    const [p, q] = [s0 === a ? net.armsOf(e.a) : [], s1 === b ? net.armsOf(e.b) : []].map((l, i) => l.find((x) => x.edge === e && x.atA === !i)?.spur);
    const rim = (k: 0 | 1) => [p ? p[k ? "outer" : "inner"] : a, q ? path.length - q[k ? "outer" : "inner"] : b] as const;
    const mid = (side - left) / 2;
    for (const [grow, y, color] of [[WALK, Y.walk, verge(e.cls)], [0.28, Y.kerb, C.kerb]] as const) {
      if (!p && !q) d.band(a, b, -left - grow, side + grow, y, color);
      else for (const k of [0, 1] as const) {
        const [u, v] = rim(k);
        if (v > u) d.band(u, v, k ? mid : -left - grow, k ? side + grow : mid, y, color);
      }
    }
    if (!p && !q) d.band(a, b, -left, side, Y.road, tone(e.cls));
    else {
      // Junto da saída o tom é o da via principal e vai passando, aos poucos, para o da via nova.
      const [from, to] = [p ? 0 : a, q ? path.length : b];
      const ends = [[p, e.a, true], [q, e.b, false]] as const;
      const shade = ends.map(([s, id]) => (s ? tone(net.spurAt(net.nodes.get(id)!)!.along.edge.cls) : tone(e.cls)));
      const near = (v: number, k: 0 | 1) => { const s = ends[k][0]; return s ? Math.max(0, Math.min(1, 1 - ((k ? path.length - v : v) - s.inner) / BLEND)) : 0; };
      const cuts = new Set([from, to]);
      ends.forEach(([s], k) => { if (s) for (let i = 0; i <= 8; i++) cuts.add(Math.max(from, Math.min(to, k ? path.length - s.inner - (BLEND * i) / 8 : s.inner + (BLEND * i) / 8))); });
      const list = [...cuts].sort((x, y) => x - y);
      for (let i = 1; i < list.length; i++) {
        const v = (list[i - 1] + list[i]) / 2;
        d.band(list[i - 1], list[i], -left, side, UNDER, mix(mix(tone(e.cls), shade[0], near(v, 0)), shade[1], near(v, 1)));
      }
    }
    const [m0, m1] = [a + (s0 === a && net.armsOf(e.a).length > 2 ? (gapOf(net.armsOf(e.a).find((x) => x.edge === e && x.atA)!) && gapOf(net.armsOf(e.a).find((x) => x.edge === e && x.atA)!) + 0.5) : 0), b - (s1 === b && net.armsOf(e.b).length > 2 ? (gapOf(net.armsOf(e.b).find((x) => x.edge === e && !x.atA)!) && gapOf(net.armsOf(e.b).find((x) => x.edge === e && !x.atA)!) + 0.5) : 0)];
    if (m1 - m0 < 2) continue;
    // Linha de borda: falha onde outra via sai ou entra; nesta, começa depois do canto.
    const rims: [number, number][] = [[a, b], [a, b]];
    if (isFast(e.cls)) for (const atA of [true, false]) {
      if (atA ? s0 !== a : s1 !== b) continue;
      const spur = net.spurAt(net.nodes.get(atA ? e.a : e.b)!);
      if (!spur) continue;
      const g = goreOf(net, spur);
      const arm = [spur.kid, spur.along, spur.other].find((x) => x.edge === e && x.atA === atA)!;
      if (!isFast(spur.along.edge.cls)) continue;
      const from = arm === spur.kid ? g.join : arm === spur.along ? g.across(g.line(g.tip)).x : Math.max(0, -g.turn);
      const k = arm === spur.kid || dot(arm.dir, spur.f) > 0 === atA ? 1 : 0;
      rims[k][atA ? 0 : 1] = atA ? from : path.length - from;
    }
    // No bico, a linha amarela da via nova dá lugar à branca.
    lanes(d, e.cls, a, b, m0, m1, p ? p.inner : a, q ? path.length - q.inner : b, rims);
  }
  if (e.level < 0) for (const atA of [true, false]) portal(m, path, atA, half);
  else raise(m, net, e, d, s0, s1);
  return m;
}

/** Laterais, guarda-corpo e pilares de tudo que sobe do chão. */
function raise(m: Mesher, net: Net, e: Edge, d: Deck, s0: number, s1: number) {
  const { path } = d;
  const [left, side] = sidesOf(e.cls);
  const half = (left + side) / 2;
  let from = -1;
  for (let s = s0; s <= s1 + 2; s += 2) {
    const up = s <= s1 && d.rise(s) > 0.12;
    if (up && from < 0) from = s;
    if (up || from < 0) continue;
    const to = Math.min(s1, s);
    for (const k of [-left - WALK, side + WALK]) {
      // Aterro até certa altura; dali em diante, só a laje.
      const wet = (x: number) => net.inWater(path.at(x), 1);
      let a = from;
      while (a < to) {
        const slab = d.rise(a) > 2.9 || wet(a);
        let b = a;
        while (b < to && (d.rise(b) > 2.9 || wet(b)) === slab) b = Math.min(to, b + 1);
        if (b === a) break;
        d.wall(a, b, k, Y.walk, slab ? (h) => h - 0.9 : () => -0.1, slab ? C.concrete : C.shade);
        a = b;
      }
      // Viga sob a borda e friso claro onde há laje.
      for (let x = from; x < to; x += 2) {
        const end = Math.min(to, x + 2);
        if (d.rise(x) <= 2.9 && !wet(x)) continue;
        d.wall(x, end, k * 0.93, -0.55, (h) => h - 1.55, C.shade);
        d.wall(x, end, k * 1.012, Y.walk + 0.02, (h) => h - 0.22, "#e9e2d3");
      }
      // Guarda-corpo: mureta baixa, montantes e corrimão de metal.
      d.bar(from, to, k * 0.985, 0.26, 0.1, 0.5, C.concrete, "#ddd7ca");
      for (let x = from + 1; x < to; x += 2.6) d.bar(x, Math.min(to, x + 0.18), k * 0.985, 0.14, 0.5, 1.12, "#6c7478");
      d.bar(from, to, k * 0.985, 0.16, 1.12, 1.26, "#aeb6ba", "#d3d9dc");
    }
    const high = (x: number) => d.rise(x) > 1.2 || net.inWater(path.at(x), 1);
    // Juntas de dilatação no tabuleiro.
    for (let x = from + 7; x < to - 2; x += 14) if (high(x)) d.band(x, x + 0.22, -left, side, Y.road + 0.008, "#26272a");
    // Postes de luz, um de cada lado, alternados.
    for (let x = from + 5, n = 0; x < to - 3; x += 15, n++) {
      if (!high(x)) continue;
      const k = n % 2 ? 1 : -1;
      const edge = k > 0 ? side + WALK : -left - WALK;
      const p = add(path.at(x), right(path.dir(x)), edge);
      const t = path.dir(x);
      // +z local cruza a pista; o braço vai para o lado de dentro.
      m.place(p.x, p.z, Math.atan2(-t.z, t.x));
      const y = d.rise(x);
      m.rod(0, y + 0.1, 0, 0.16, 0.1, 5.2, "#7b8388", 6);
      m.box(0, y + 5.2, -k * 0.75, 0.12, 0.12, 1.6, "#7b8388");
      m.box(0, y + 5.08, -k * 1.5, 0.34, 0.16, 0.6, "#5c6468", "#c9cfd2");
      m.box(0, y + 5.04, -k * 1.5, 0.24, 0.05, 0.44, "#ffe9b0");
      m.place();
    }
    if (e.level === 0) arches(m, net, d, from, to, -left - WALK, side + WALK);
    from = -1;
  }
  for (let s = s0 + 6; s < s1 - 6; s += e.level > 0 ? 12 : 9) {
    const p = add(path.at(s), right(path.dir(s)), (side - left) / 2);
    const h = d.rise(s);
    if (h < 2.9 && !net.inWater(p, 0)) continue;
    const others = [...net.edges.values()].filter((o) => o !== e && o.level >= 0);
    if (others.some((o) => net.path(o).nearest(p).d < halfOf(o.cls) + half * 0.6 + 1.4)) continue;
    const t = path.dir(s);
    m.place(p.x, p.z, Math.atan2(-t.z, t.x));
    // Sapata, pilares afinando para o alto, viga de apoio; na água, o quebra-correnteza.
    const water = net.inWater(p, 0);
    for (const k of [-0.55, 0.55]) {
      m.box(0, -0.1, k * half, 2.4, 0.5, 2.4, C.shade, "#b8b1a3");
      m.rod(0, -0.1, k * half, 0.92, 0.62, h - 1.3, "#b4ad9f", 12);
    }
    if (water) for (const x of [-1, 1]) m.rod(x * 1.5, -0.1, 0, 1.1, 0.15, 1.3, C.shade, 4);
    if (water) m.box(0, -0.1, 0, 3, 0.9, half * 1.5, C.shade, "#b8b1a3");
    m.box(0, h - 1.65, 0, 1.5, 0.45, half * 1.5, C.shade);
    m.box(0, h - 1.25, 0, 1.9, 0.7, half * 2, C.concrete, "#e9e2d3");
    m.place();
  }
}

/** Arcos brancos com tirantes nas pontes no nível do chão que atravessam água larga. */
function arches(m: Mesher, net: Net, d: Deck, from: number, to: number, l: number, r: number) {
  const { path } = d;
  let a = -1;
  for (let s = from; s <= to + 1; s += 1) {
    const wet = s <= to && net.inWater(path.at(s), 0);
    if (wet && a < 0) a = s;
    if (wet || a < 0) continue;
    const [s0, s1] = [Math.max(from, a - 3), Math.min(to, s + 2)];
    a = -1;
    if (s1 - s0 < 24) continue;
    const rise = Math.min(11, (s1 - s0) * 0.22);
    const n = 20;
    for (const lat of [l - 0.15, r + 0.15]) {
      const at = (i: number) => {
        const x = s0 + ((s1 - s0) * i) / n;
        const t = path.dir(x);
        const p = add(path.at(x), right(t), lat);
        return { x, p, t, y: d.rise(x) + 0.3 + rise * 4 * (i / n) * (1 - i / n) };
      };
      for (let i = 0; i < n; i++) {
        const [p, q] = [at(i), at(i + 1)];
        const [sp, sq] = [right(p.t), right(q.t)];
        const c = (o: typeof p, side: { x: number; z: number }, w: number, h: number): [number, number, number] => [o.p.x + side.x * w, o.y + h, o.p.z + side.z * w];
        const ring = (o: typeof p, side: { x: number; z: number }) => [c(o, side, -0.28, 0), c(o, side, 0.28, 0), c(o, side, 0.28, 0.55), c(o, side, -0.28, 0.55)];
        const [u, v] = [ring(p, sp), ring(q, sq)];
        for (let k = 0; k < 4; k++) both(m, u[k], u[(k + 1) % 4], v[(k + 1) % 4], v[k], "#e8ebe9");
        if (i % 2 === 0 && i) m.rod(p.p.x, d.rise(p.x) + 0.3, p.p.z, 0.07, 0.07, p.y - d.rise(p.x) - 0.3, "#c3c9cb", 4);
      }
    }
  }
}

type Q = [number, number, number];
/** Quadrilátero visto dos dois lados. */
function both(m: Mesher, a: Q, b: Q, c: Q, d: Q, color: string) {
  m.quad(a, b, c, d, color);
  m.quad(d, c, b, a, color);
}

/** Boca do túnel: fachada em arco, alas de contenção, interior escuro e o morro por cima. */
function portal(m: Mesher, path: Path, atA: boolean, half: number) {
  const s = atA ? PORTAL : path.length - PORTAL;
  const p = path.at(s);
  const t = path.dir(s);
  // +x local aponta para dentro do túnel.
  const k = atA ? 1 : -1;
  m.place(p.x, p.z, Math.atan2(-t.z * k, t.x * k));
  const span = half + 0.5;
  const w = span + 1.4;
  const top = 6.4;
  const face = "#b9b2a4";
  const n = 12;
  const arch = (z: number) => 3.5 + 1.6 * Math.sqrt(Math.max(0, 1 - (z / span) ** 2));
  for (let i = 0; i < n; i++) {
    const [z0, z1] = [-span + (i * 2 * span) / n, -span + ((i + 1) * 2 * span) / n];
    const [y0, y1] = [arch(z0), arch(z1)];
    both(m, [-0.25, y0, z0], [-0.25, y1, z1], [-0.25, top, z1], [-0.25, top, z0], i % 2 ? face : "#b1aa9c");
    // Aduelas em volta do vão e o teto da entrada.
    both(m, [-0.4, y0, z0], [-0.4, y1, z1], [-0.4, y1 + 0.55, z1], [-0.4, y0 + 0.55, z0], i % 2 ? "#e4ddcd" : "#d2cabb");
    both(m, [-0.4, y0, z0], [-0.4, y1, z1], [1, y1, z1], [1, y0, z0], "#6a665d");
    // Galeria por dentro: teto que escurece, piso de asfalto e o fundo preto.
    both(m, [1, y0, z0], [1, y1, z1], [3.4, y1 - 0.2, z1], [3.4, y0 - 0.2, z0], "#2c2d2c");
    both(m, [0.9, 0.21, z0], [0.9, 0.21, z1], [3.4, 0.21, z1], [3.4, 0.21, z0], "#26282a");
    // Fundo escuro, mais preto junto ao chão.
    both(m, [3.4, 0.21, z0], [3.4, 0.21, z1], [3.4, y1 - 0.2, z1], [3.4, y0 - 0.2, z0], "#050607");
  }
  for (const side of [-1, 1]) {
    m.box(0.3, 0, side * (span + 0.7), 1.3, top, 1.4, face, "#d6cfc0");
    // Lâmpadas logo na entrada.
    m.box(2, 0.2, side * (span - 0.05), 2.8, 3.3, 0.1, "#3d3f3d");
    for (const x of [0.5, 1.9]) m.box(x, 3.1, side * (span - 0.15), 0.5, 0.22, 0.16, "#ffd27a");
    // Faixas de alerta ao lado do vão.
    for (let y = 0.3; y < 2.6; y += 0.5) m.box(-0.45, y, side * (span + 0.35), 0.1, 0.25, 0.6, "#f0b62e", "#1c1d1f");
    // Ala de contenção que desce acompanhando a chegada.
    const [zi, zo] = [side * (w - 0.5), side * (w + 0.2)];
    const [a, b] = [-0.3, -7];
    both(m, [b, 0, zi], [a, 0, zi], [a, 4.6, zi], [b, 0.9, zi], face);
    both(m, [b, 0, zo], [a, 0, zo], [a, 4.6, zo], [b, 0.9, zo], "#a8a193");
    both(m, [b, 0.9, zi], [a, 4.6, zi], [a, 4.6, zo], [b, 0.9, zo], "#e4ddcd");
    both(m, [b, 0, zi], [b, 0, zo], [b, 0.9, zo], [b, 0.9, zi], face);
  }
  // Cornija e parapeito.
  m.box(0.25, top, 0, 1.5, 0.45, w * 2 + 0.5, "#d6cfc0", "#ebe5d8");
  m.box(0.35, top + 0.45, 0, 0.7, 0.55, w * 2, face, "#d6cfc0");
  // Marco no alto do arco.
  m.box(-0.5, 5.05, 0, 0.3, 0.95, 0.8, "#e4ddcd", "#ebe5d8");

  // Morro arredondado por cima da entrada, coberto de mato.
  const reach = w + 3;
  const height = (x: number, z: number) => {
    const back = Math.max(0, Math.min(1, (x - 1) / 8.5));
    const out = Math.max(0, Math.min(1, (Math.abs(z) - w + 1.2) / (reach - w + 1.2)));
    return 6.1 * (1 - back * back * (3 - 2 * back)) * Math.cos((out * Math.PI) / 2);
  };
  const greens = ["#647a3f", "#6c8144", "#5d733a", "#718647"];
  const r = rng(Math.round(Math.abs(p.x * 7 + p.z * 13)) + 5);
  const [nx, nz] = [8, 16];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [x0, x1] = [1 + (i * 8.5) / nx, 1 + ((i + 1) * 8.5) / nx];
    const [z0, z1] = [-reach + (j * 2 * reach) / nz, -reach + ((j + 1) * 2 * reach) / nz];
    both(m, [x0, height(x0, z0), z0], [x0, height(x0, z1), z1], [x1, height(x1, z1), z1], [x1, height(x1, z0), z0], greens[Math.floor(r() * 4)]);
  }
  for (let j = 0; j < nz; j++) {
    const [z0, z1] = [-reach + (j * 2 * reach) / nz, -reach + ((j + 1) * 2 * reach) / nz];
    if (z0 >= -w && z1 <= w) continue;
    both(m, [1, 0, z0], [1, 0, z1], [1, height(1, z1), z1], [1, height(1, z0), z0], "#8d8272");
  }
  for (let i = 0; i < 26; i++) {
    const [x, z] = [1.6 + r() * 6, (r() * 2 - 1) * (reach - 0.8)];
    m.blob(x, height(x, z) + 0.2, z, 0.5 + r() * 0.6, 0.8, "#2b441d", "#577832", r);
  }
  m.place();
}

/** Altura em que a marca do túnel aparece por cima da serra. */
function cover(net: Net, p: V, gap = 0.9) {
  const h = net.relief.at(p);
  return h > 0 ? h + gap : 0;
}

export function roadGeometry(net: Net) {
  const m = new Mesher();
  for (const e of net.edges.values()) {
    road(m, net, e);
    if (e.level < 0) {
      const d = new Deck(m, net.path(e), (s) => -0.14 + cover(net, net.path(e).at(s)), 2.5);
      d.dashes(PORTAL + 11, net.path(e).length - PORTAL - 11, 0, 0.5, 2, 3, "#d9d2a8");
    }
  }
  for (const n of net.nodes.values()) {
    const arms = net.armsOf(n.id);
    if (!arms.length || n.place || (n.deco && arms.length < 2)) continue;
    if (arms.length === 2) {
      if (!elbow(m, n, arms) && !n.deco) jointMarks(m, net, n, arms);
      continue;
    }
    const spur = net.spurAt(n);
    if (spur) {
      spurred(m, net, n, spur);
      continue;
    }
    junction(m, n, arms);
    if (arms.length > 2) crossMarks(m, net, n, arms);
  }
  return m.build();
}

/** Metros em que a faixa a mais abre ou fecha. */
export const TAPER = 18;
/** Faixa a mais por cima do asfalto, entre dois afastamentos do eixo, afunilada nas pontas que abrem ou fecham. */
export function taper(m: Mesher, path: Path, from: number, to: number, open: boolean, close: boolean, color: string) {
  const n = Math.max(2, Math.ceil(path.length / 1.5));
  const t = (x: number) => { const k = Math.max(0, Math.min(1, x / TAPER)); return k * k * (3 - 2 * k); };
  const row = Array.from({ length: n + 1 }, (_, i) => {
    const s = (path.length * i) / n;
    const w = Math.min(open ? t(s) : 1, close ? t(path.length - s) : 1);
    const r = right(path.dir(s));
    return [add(path.at(s), r, from), add(path.at(s), r, from + (to - from) * w)];
  });
  for (let i = 1; i <= n; i++) {
    m.poly([row[i - 1][0], row[i - 1][1], row[i][1], row[i][0]], 0.53, color);
    const [a, b] = [row[i - 1][1], row[i][1]];
    m.ribbon([a, b], -0.2, 0.2, 0.56, "#fff6dd");
  }
}

/** Canteiro ou mureta que o cruzamento novo vai abrir: a prévia cobre o pedaço com listras. */
function opened(m: Mesher, net: Net, n: Node, arms: Arm[]) {
  const shape = shapeOf(net, n);
  const main = arms.filter((a) => SPEC[a.edge.cls].median);
  if (main.length !== 2 || shape.through.length) return;
  const axis = axisOf(main[0], main[1]);
  const w = Math.max(...main.map((a) => SPEC[a.edge.cls].median)) + 0.1;
  const y = 1.25;
  m.ribbon(axis.pts, -w, w, y, C.road);
  for (const k of [-w, w]) m.ribbon(axis.pts, k - 0.08, k + 0.08, y + 0.03, C.white);
  for (let s = 1; s + 2.6 < axis.length; s += 2.6) {
    const [a, b] = [axis.at(s), axis.at(s + 2)];
    m.ribbon([add(a, right(axis.dir(s)), -w), add(b, right(axis.dir(s + 2)), w)], -0.16, 0.16, y + 0.03, C.white);
  }
}

/** A obra como ela vai ficar: constrói de verdade, desenha só o que é novo ou mudou e desfaz. `joins` diz se ela forma um cruzamento. */
export function finalGeometry(net: Net, plan: Plan) {
  const keep = net.save();
  const old = [...net.edges.values()].filter((e) => !e.deco).map((e) => ({ id: e.id, cls: e.cls, path: new Path(e.pts) }));
  const had = new Set(net.nodes.keys());
  const m = new Mesher().tint("#1fa37a", 0.62, 0.3, C.white);
  net.build(plan);
  const fresh = [...net.edges.values()].filter((e) => {
    if (e.deco) return false;
    const path = net.path(e);
    // Metade de uma via que só foi dividida continua igual; a que foi emendada e cresceu, não,
    // mesmo guardando o número de antes.
    return !old.some((o) => o.cls === e.cls && [0, 0.25, 0.5, 0.75, 1].every((k) => o.path.nearest(path.at(path.length * k)).d < 0.3));
  });
  const nodes = new Set(fresh.flatMap((e) => [e.a, e.b]));
  for (const id of net.nodes.keys()) if (!had.has(id)) nodes.add(id);
  let joins = false;
  for (const e of fresh) {
    road(m, net, e);
    const path = net.path(e);
    if (e.level < 0) new Deck(m, path, (s) => 0.2 + cover(net, path.at(s)), 2.5).dashes(PORTAL + 2, path.length - PORTAL - 2, 0, halfOf(e.cls) * 1.2, 3, 2.5, C.kerb);
  }
  for (const id of nodes) {
    const n = net.nodes.get(id)!;
    const arms = net.armsOf(id);
    if (!arms.length || n.place || n.deco) continue;
    joins ||= arms.length > 2;
    if (arms.length === 2) {
      if (!elbow(m, n, arms)) jointMarks(m, net, n, arms);
      continue;
    }
    const spur = net.spurAt(n);
    if (spur) {
      // A via que já existia só entra na prévia quando ela também muda.
      spurred(m, net, n, spur, fresh.includes(spur.along.edge) || fresh.includes(spur.other.edge));
      continue;
    }
    junction(m, n, arms);
    if (arms.length > 2) crossMarks(m, net, n, arms);
    opened(m, net, n, arms);
  }
  net.load(keep);
  // De onde a via sai e até onde ela vai.
  const path = new Path(plan.pts);
  for (const s of plan.ring ? [] : [0, path.length]) {
    const [o, t] = [path.at(s), path.dir(s)];
    const r = right(t);
    const y = Math.max(0, net.heightAt(path, plan.level, s)) + 0.7;
    const disc = (rad: number, h: number, color: string) => m.poly(Array.from({ length: 20 }, (_, i) => ({ x: o.x + Math.cos((i / 10) * Math.PI) * rad, z: o.z + Math.sin((i / 10) * Math.PI) * rad })), y + h, color);
    disc(1.7, 0, "#0d5c43");
    if (oneWay(plan.cls)) for (const w of [-1, 1]) m.ribbon([add(add(o, t, -0.5), r, w * 0.95), add(o, t, 0.6)], -0.22, 0.22, y + 0.05, C.white);
    else disc(0.7, 0.05, C.white);
  }
  return { geometry: m.build(), joins };
}

/** Desenho transparente da via que o jogador está puxando. */
export function ghostGeometry(net: Net, plan: Plan) {
  const m = new Mesher();
  const path = new Path(plan.pts);
  const half = halfOf(plan.cls);
  const d = new Deck(m, path, (s) => Math.max(0, net.heightAt(path, plan.level, s)) + (plan.level < 0 ? cover(net, path.at(s), 5) : 0), plan.ring ? 1 : 2.5);
  const c0 = plan.ok ? "#1fa37a" : "#e0392b";
  for (const s of plan.strips ?? []) taper(m, new Path(s.pts), s.from, s.to, s.open, s.close, c0);
  const [left, side] = sidesOf(plan.cls);
  const spans: [number, number][] = plan.level < 0 && path.length > PORTAL * 2 + 2 ? [[0, PORTAL], [path.length - PORTAL, path.length]] : [[0, path.length]];
  // Encaixada num lado só, a prévia começa na faixa escolhida, e não no eixo da outra via.
  const skip = (s: Plan["from"], at: (d: number) => V) => {
    if (s.kind !== "edge" || !s.side || !net.edges.has(s.id)) return 0;
    const e = net.edges.get(s.id)!;
    let d = 0;
    while (d < 20 && net.path(e).nearest(at(d)).d < laneAt(e.cls, s.side.lane)) d += 0.5;
    return d;
  };
  spans[0][0] += skip(plan.from, (x) => path.at(x));
  spans[spans.length - 1][1] -= skip(plan.to, (x) => path.at(path.length - x));
  for (const [a, b] of spans) {
    d.band(a, b, -left, side, 0.5, c0);
    for (const k of [-left - 0.25, side + 0.25]) d.band(a, b, k - 0.25, k + 0.25, 0.52, "#fff6dd");
  }
  // Listras no trecho que impede a obra.
  if (plan.snag !== undefined) for (let s = Math.max(1, plan.snag - 6); s < Math.min(path.length - 1, plan.snag + 6); s += 1.5) {
    const [o, t] = [path.at(s), path.dir(s)];
    m.ribbon([add(add(o, t, -1), right(t), -left + 0.2), add(add(o, t, 1), right(t), side - 0.2)], -0.22, 0.22, 0.6, "#ffffff");
  }
  if (plan.ring) for (let l = 0; l < SPEC[plan.cls].lanes[0]; l++) for (const k of [0.1, 0.6]) d.arrow(path.length * k, laneAt(plan.cls, l), "#ffffff", 0.56);
  else if (oneWay(plan.cls)) for (let s = 8; s < path.length - 6; s += 16) d.arrow(s, 0, "#ffffff", 0.56);
  if (spans.length > 1) d.dashes(PORTAL, path.length - PORTAL, 0, half * 1.2, 3, 2.5, c0);
  // A rotatória que abre para receber a via aparece já no tamanho novo.
  if (plan.wider) {
    const w = new Deck(m, new Path(plan.wider.rim), () => 0, 1);
    const wide = halfOf(plan.wider.cls);
    w.band(0, w.path.length, -wide, wide, 0.5, c0);
    for (const k of [-wide - 0.25, wide + 0.25]) w.band(0, w.path.length, k - 0.25, k + 0.25, 0.52, "#fff6dd");
  }
  if (plan.ring) {
    const { c, r } = plan.ring;
    const { lanes: [go] } = SPEC[plan.cls];
    for (let l = 1; l < go; l++) for (let s = 0; s < path.length - 2; s += 5) d.band(s, s + 2.4, -half + l * LANE - 0.1, -half + l * LANE + 0.1, 0.53, "#fff6dd");
    for (let s = 3; s < r - half - 2; s += 5) m.ribbon([{ x: c.x + s, z: c.z }, { x: c.x + Math.min(s + 3, r - half), z: c.z }], -0.3, 0.3, 0.52, "#fff6dd");
    m.ribbon([{ x: c.x - 2, z: c.z }, { x: c.x + 2, z: c.z }], -0.3, 0.3, 0.53, c0);
    m.ribbon([{ x: c.x, z: c.z - 2 }, { x: c.x, z: c.z + 2 }], -0.3, 0.3, 0.53, c0);
  }
  return m.build();
}

/** Poste do braço: na linha de parada, à direita de quem chega ou do outro lado. */
export function poleSpot(net: Net, n: Node, a: Arm) {
  const stop = net.stopOf(n.id, a);
  const d = Math.min(cutOf(a) + gapOf(a) + stop.back, a.out.length);
  return { p: a.out.at(d), t: a.out.dir(d), d, left: stop.left };
}
