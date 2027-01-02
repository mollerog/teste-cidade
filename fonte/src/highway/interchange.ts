import { add, dot, neg, type V } from "./geo";
import { armKey, isHighway, Net, oneWay, type Node, type Snap, type State } from "./net";
import type { Cls, Height } from "./levels";

type Step = { from: Snap; to: Snap; cls: Cls; level: Height; bend?: V };

/**
 * Troca o cruzamento direto de uma rodovia por um trevo: a outra via passa por
 * cima e quatro alças fazem as ligações. Procura o encaixe mais barato que cabe.
 * Devolve "" quando deu certo, ou o motivo.
 */
export function buildInterchange(net: Net, n: Node): string {
  const arms = net.armsOf(n.id);
  const main = arms.filter((a) => isHighway(a.edge.cls) && !oneWay(a.edge.cls));
  const sides = arms.filter((a) => !main.includes(a));
  if (main.length !== 2 || !sides.length || dot(main[0].dir, main[1].dir) > -0.8) return "O trevo precisa de uma rodovia de mão dupla que passe direto.";
  if (sides.some((a) => oneWay(a.edge.cls) || a.edge.level !== 0)) return "O trevo precisa que a outra via seja de mão dupla e venha pelo chão.";
  if (sides.some((a) => a.edge.fixed)) return "Não há espaço: a via da cidade chega colada na rodovia.";
  const start = net.save();
  const at = { x: n.x, z: n.z };
  const side = sides[0];
  const opposite = sides[1];
  // Direção da rodovia e o lado de onde a outra via vem.
  const t = main[0].dir;
  const away = opposite ? null : neg(side.dir);
  let best: { cost: number; state: State } | null = null;

  // A ponte precisa de espaço para subir: de cada lado do cruzamento, pelo menos meia ponte.
  const near = [70, 80, 90, 100, 115, 130].filter((d) => d < side.out.length + 1);
  // Se a via é curta, o trevo começa na ponta dela.
  if (side.out.length < 130) near.push(side.out.length);
  const far = opposite ? [70, 78, 86, 95].filter((d) => d < opposite.out.length - 12) : [66, 72, 78, 86];
  if (opposite && opposite.out.length < 107) far.push(opposite.out.length);
  for (const dk of near) for (const df of far) {
    net.load(start);
    const k = side.out.at(dk);
    const f = opposite ? opposite.out.at(df) : add(at, away!, df);
    if (!carve(net, n.id, armKey(side), dk)) continue;
    if (opposite && !carve(net, n.id, armKey(opposite), df)) continue;
    const bridge = put(net, { from: net.snap(k), to: opposite ? net.snap(f) : { kind: "free", p: f }, cls: "rua", level: 1 });
    if (!bridge) continue;
    const [near1, far1] = [net.snap(k), net.snap(f)];
    // Mão direita: de um lado os carros andam num sentido da rodovia, do outro no contrário.
    const flow = flowAt(side.dir, t);
    const ok = ramp(net, near1, at, flow, "entra") && ramp(net, near1, at, neg(flow), "sai")
      && ramp(net, far1, at, neg(flow), "entra") && ramp(net, far1, at, flow, "sai");
    if (!ok) continue;
    if (!opposite) for (const s of [near1, far1]) tidy(net, s);
    if (!best || net.spent < best.cost) best = { cost: net.spent, state: net.save() };
  }
  net.load(best?.state ?? start);
  return best ? "" : "Não coube um trevo aqui. Deixe uns 150 m de via livre dos dois lados da rodovia, longe do rio e das casas.";
}

/** Sentido de quem anda na pista do lado `side` da rodovia. */
function flowAt(side: V, t: V): V {
  const r = { x: -t.z, z: t.x };
  return dot(r, side) > 0 ? t : neg(t);
}

/** Corta a via a `d` metros do cruzamento e demole o pedaço colado nele. */
function carve(net: Net, node: number, key: string, d: number) {
  const arm = net.armsOf(node).find((a) => armKey(a) === key);
  if (!arm) return false;
  return net.cutBack(arm, d);
}

function put(net: Net, s: Step) {
  const p = net.plan(s.from, s.to, s.cls, s.level, s.bend);
  return p.ok && net.build(p);
}

/** Liga uma alça à rodovia, no ponto mais perto em que ela cabe. */
function ramp(net: Net, end: Snap, at: V, toward: V, kind: "entra" | "sai") {
  for (const d of [45, 55, 65, 78, 92, 106]) {
    const p = add(at, toward, d);
    const spot = net.snap(p);
    if (spot.kind === "free") continue;
    const road = spot.kind === "edge" ? isHighway(net.edges.get(spot.id)!.cls) : net.armsOf(spot.id).filter((a) => isHighway(a.edge.cls)).length === 2;
    if (!road) continue;
    const ends = kind === "entra" ? { from: end, to: spot } : { from: spot, to: end };
    // Sai de lado do cruzamento de cima e encosta inclinada na rodovia.
    const h = Math.hypot(end.p.x - at.x, end.p.z - at.z);
    for (const slope of [0.95, 1.15, 1.4]) {
      const run = d - h / Math.tan(slope);
      if (run > 12 && put(net, { ...ends, cls: "alca", level: 0, bend: add(end.p, toward, run) })) return true;
    }
    if (put(net, { ...ends, cls: "alca", level: 0 })) return true;
  }
  return false;
}

/** Num T, tira do trevo as voltas que não levam a lugar nenhum. */
function tidy(net: Net, s: Snap) {
  if (s.kind !== "node") return;
  const n = net.nodes.get(s.id)!;
  const bridge = net.armsOf(n.id).find((a) => a.edge.level > 0);
  for (const r of net.routesAt(n)) {
    const ramps = (r.from.edge.cls === "alca" ? 1 : 0) + (r.to.edge.cls === "alca" ? 1 : 0);
    const crossing = r.from === bridge || r.to === bridge;
    const hasRoad = net.armsOf(n.id).some((a) => a !== bridge && a.edge.cls !== "alca");
    if (ramps === 2 || (ramps === 1 && crossing && hasRoad)) net.toggleRoute(n, r.key, r.outKey);
  }
}
