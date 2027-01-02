// Nas conferências, quem chega em duas pistas ganha uma travessa à frente, e cada pista entra nela num ponto.
import { add, dist, right, unit, type V } from "../src/highway/geo";
import { waysOf, type Cls, type Level } from "../src/highway/levels";
import { laneKey, lanesIn, lanesOut, Net, oneWay } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";

/** Onde a travessa de um lugar fica: quanto à frente das pontas, quanto para cada lado e a sobra além disso. */
type Shape = [ahead: number, out: number, rest: number, cross: Cls];
const SHAPES: Shape[] = [30, 38, 24, 48, 60, 72, 20].flatMap((a) => [46, 34, 40, 26, 20, 54].flatMap((o) => [0, 16].flatMap((r) => (["rua", "avenida"] as Cls[]).map((c): Shape => [a, o, r, c]))));

export type Build = (net: Net, at: (v: V) => V) => string[];

/**
 * Onde uma pista entra ou sai, a sobra da travessa leva as faixas "em frente"; como o jogador faria no painel
 * Rotas, liga as faixas até a pista.
 */
function openAll(net: Net) {
  for (const n of net.nodes.values()) {
    if (!net.isJunction(n)) continue;
    const arms = net.armsOf(n.id);
    for (const from of arms) {
      if (!lanesIn(from)) continue;
      for (let lane = 0; lane < lanesIn(from); lane++) for (const to of arms) {
        const key = laneKey(from, lane);
        const has = net.routesAt(n).some((r) => r.key === key && r.to === to);
        if (to !== from && !has && lanesOut(to) && (oneWay(from.edge.cls) || oneWay(to.edge.cls))) net.toggleRoute(n, key, laneKey(to, Math.min(lane, lanesOut(to) - 1)));
      }
    }
  }
}

/** Constrói as travessas e depois a obra; tenta outros formatos até tudo caber. */
export function withPairs(level: Level, build: Build) {
  const places = level.places.filter((p) => p.back);
  const pick = places.map(() => 0);
  const attempt = () => {
    const net = new Net(level);
    const failed: string[] = [];
    const moved = places.map((p, i) => {
      const [ahead, out, rest, cross] = SHAPES[pick[i]];
      const tip = p.line[p.line.length - 1];
      const d = unit(p.line[0], tip);
      const side = right(d);
      const hub = add(tip, d, ahead);
      const [go, back] = waysOf(p);
      const steps: [V, V, Cls][] = [
        [add(hub, side, -out - rest), hub, cross], [hub, add(hub, side, out + rest), cross],
        [go.line[go.line.length - 1], add(hub, side, out), go.cls], [add(hub, side, -out), back.line[0], back.cls],
      ];
      for (const [a, b, cls] of steps) {
        const from = net.snap(a);
        const plan = net.plan(from, net.snap(b, from), cls, 0, "reta");
        if (!plan.ok || !net.build(plan)) failed.push(`${p.name}: ${plan.why}`);
      }
      return { tip, hub };
    });
    failed.push(...build(net, (v) => moved.find((m) => dist(m.tip, v) < 2)?.hub ?? v));
    openAll(net);
    const cut = new Traffic(net, level).missing();
    if (cut) failed.push(`sem caminho: ${cut.join(" → ")}`);
    return { net, failed };
  };
  let best = attempt();
  for (let round = 0; round < 3 && best.failed.length; round++) {
    for (let i = 0; i < places.length && best.failed.length; i++) {
      let kept = pick[i];
      for (let k = 0; k < SHAPES.length && best.failed.length; k++) {
        pick[i] = k;
        const next = attempt();
        if (next.failed.length < best.failed.length) [best, kept] = [next, k];
      }
      pick[i] = kept;
    }
  }
  return best;
}
