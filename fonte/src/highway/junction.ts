import { add, arc, bezier, cross, crossings, dist, dot, neg, offset, Path, right, type V } from "./geo";
import { armKey, cutOf, gapOf, isHighway, laneAt, Net, oneWay, type Arm, type Node, type Route } from "./net";

/** Linha que o carro percorre da faixa de chegada até a de saída. */
export function routePath(net: Net, n: Node, r: Route) {
  const back = net.isJunction(n) ? net.stopOf(n.id, r.from).back : 0;
  const near = cutOf(r.from) + (net.isJunction(n) ? gapOf(r.from) : 0);
  const lead = offset([...r.from.out.cut(near, near + Math.max(back, 0.8))].reverse(), laneAt(r.from.edge.cls, r.lane));
  const exit = offset(r.to.out.cut(cutOf(r.to, false), cutOf(r.to, false) + 1), laneAt(r.to.edge.cls, r.outLane));
  const [a, b] = [lead[lead.length - 1], exit[0]];
  const da = neg(r.from.out.dir(near));
  const db = r.to.out.dir(cutOf(r.to, false));
  // Numa emenda ou cotovelo, a faixa acompanha o arco do asfalto.
  if (!net.isJunction(n) && r.from !== r.to) return new Path(arc(a, da, b, db));
  // Saída e entrada por faixa: um arco só, com a curva igual do começo ao fim.
  if (r.turn === "direita" && (n.open || net.spurAt(n))) {
    const line = arc(a, da, b, db);
    return new Path(back > 0 ? [...lead.slice(0, -1), ...line] : line);
  }
  const k = r.from === r.to ? Math.max(6, dist(a, b) * 0.67) : dist(a, b) * (r.turn === "reto" ? 0.35 : 0.5);
  const curve = bezier(a, { x: a.x + da.x * k, z: a.z + da.z * k }, { x: b.x - db.x * k, z: b.z - db.z * k }, b, 18);
  return new Path(back > 0 ? [...lead.slice(0, -1), ...curve] : curve);
}

type Line = { path: Path; from: unknown; head: V };
/** Trecho em que dois caminhos se atrapalham, medido em cada um; null se convivem. */
export function clash(a: Line, b: Line) {
  if (a.from === b.from) return null;
  // Faixas vizinhas do mesmo braço só brigam se acabam na mesma faixa ou se cortam.
  const near = dot(a.head, b.head) > 0.999 ? 1.6 : 2.5;
  let [lo, hi, lo2, hi2] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let s = 0; s <= a.path.length; s += 0.7) for (let r = 0; r <= b.path.length; r += 0.7) {
    if (dist(a.path.at(s), b.path.at(r)) > near) continue;
    lo = Math.min(lo, s); hi = Math.max(hi, s); lo2 = Math.min(lo2, r); hi2 = Math.max(hi2, r);
  }
  return hi >= lo ? { mine: [lo, hi] as [number, number], theirs: [lo2, hi2] as [number, number] } : null;
}

type Flow = { arm: Arm; turn: Route["turn"]; head: V; lane: number };
const RANK = { segue: 0, cede: 1, para: 2 } as const;

/**
 * Se `a` precisa esperar por `b`. `soft` diz que ali ninguém atravessa ninguém,
 * só se juntam: sem placa, quem entra espera quem já vinha.
 */
export function givesWay(net: Net, n: Node, a: Flow, b: Flow, soft: boolean) {
  // Da mesma via, quem vira cortando a faixa do lado espera quem segue reto por ela.
  if (a.arm === b.arm && (a.turn === "reto") !== (b.turn === "reto")) return b.turn === "reto";
  const facing = dot(a.head, b.head) < -0.6;
  const left = a.turn === "esquerda" && facing && b.turn !== "esquerda";
  const fromRight = !facing && cross(a.head, b.head) < -0.5;
  if (n.mode === "livre" && soft && (a.turn === "reto") !== (b.turn === "reto")) return b.turn === "reto";
  if (n.mode === "livre") return left || fromRight;
  const [oa, ob] = [net.ruleFor(n, a.arm, a.lane, a.turn), net.ruleFor(n, b.arm, b.lane, b.turn)];
  if (oa === "luz" || ob === "luz") {
    // Quem tem a luz passa antes de quem está livre. Duas faixas abertas juntas seguem a regra da direita.
    return oa === ob ? left || fromRight : ob === "luz";
  }
  const [ra, rb] = [RANK[oa], RANK[ob]];
  return ra === rb ? left || (ra > 0 && fromRight) : ra > rb;
}

export type Drawn = Route & { path: Path; head: V };
/** O cruzamento como ele ficou depois das conexões que o jogador permitiu. */
export type Shape = {
  routes: Drawn[];
  /** Faixas de chegada que precisam esperar por outra. */
  busy: Set<string>;
  /** Ninguém atravessa ninguém, só há entradas. */
  soft: boolean;
  /** Pares de faixas que se encontram. */
  pairs: [Drawn, Drawn][];
  /** Braços opostos entre os quais ninguém atravessa: o eixo segue sem corte. */
  through: [Arm, Arm][];
};

export function shapeOf(net: Net, n: Node): Shape {
  const routes: Drawn[] = net.routesAt(n).map((r) => ({ ...r, path: routePath(net, n, r), head: neg(r.from.dir) }));
  const busy = new Set<string>();
  const pairs: [Drawn, Drawn][] = [];
  routes.forEach((a, i) => routes.slice(i + 1).forEach((b) => {
    if (!clash({ ...a, from: a.key }, { ...b, from: b.key })) return;
    pairs.push([a, b]);
  }));
  const soft = pairs.every(([a, b]) => a.to === b.to);
  for (const [a, b] of pairs) {
    const [x, y] = [{ ...a, arm: a.from }, { ...b, arm: b.from }];
    if (givesWay(net, n, x, y, soft)) busy.add(a.key);
    if (givesWay(net, n, y, x, soft)) busy.add(b.key);
  }
  const through: [Arm, Arm][] = [];
  const arms = net.armsOf(n.id);
  arms.forEach((a, i) => arms.slice(i + 1).forEach((b) => {
    if (dot(a.dir, b.dir) > -0.8 || oneWay(a.edge.cls) || oneWay(b.edge.cls)) return;
    const axis = axisOf(a, b);
    // Quem anda ao longo do eixo encosta nele, mas não atravessa.
    if (!routes.some((r) => crossings(new Path(r.path.pts), axis).length)) through.push([a, b]);
  }));
  return { routes, busy, soft, pairs, through };
}

export function axisOf(a: Arm, b: Arm) {
  const [p, q] = [a, b].map((x) => x.out.at(x.setback));
  return new Path(arc(p, neg(a.out.dir(a.setback)), q, b.out.dir(b.setback)));
}

/** Letra de cada braço e número de cada faixa, contados a partir do norte no sentido horário. */
export function laneNames(net: Net, n: Node) {
  const arms = [...net.armsOf(n.id)].sort((a, b) => ((a.angle + Math.PI / 2 + 6.5) % 6.2832) - ((b.angle + Math.PI / 2 + 6.5) % 6.2832));
  const names = new Map<string, string>();
  arms.forEach((a, i) => [0, 1, 2, 3].forEach((l) => names.set(`${armKey(a)}${l}`, `${"ABCD"[i]}${l + 1}`)));
  return names;
}

/** Rodovia com cruzamento direto: alguém atravessa a pista no mesmo nível. */
export function atGrade(net: Net, n: Node, soft: boolean) {
  return !soft && net.armsOf(n.id).filter((a) => isHighway(a.edge.cls)).length > 1;
}
