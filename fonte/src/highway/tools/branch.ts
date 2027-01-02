import { dot, neg, Path, unit, type V } from "../geo";
import { armKey, LANE, lanesIn, lanesOut, laneKey, MAX_LANES, oneWay, sidesOf, type Arm, type Net, type Node, type Snap } from "../net";
import { changeLanes, runOf, stretchOf, WIDEN } from "./stretch";

/** Sentido da via (1 é o do desenho) e faixa, contada de dentro, em que a saída começa ou a entrada chega. */
export type Side = { k: 1 | -1; lane: number };
/** Faixas novas na via que já existia: caminho no sentido dos carros e afastamentos do eixo. */
export type Strip = { pts: V[]; from: number; to: number; open: boolean; close: boolean };

/** Quanto antes da saída, ou depois da entrada, a faixa nova existe. */
const ROOM = 48;

/** Saída ou entrada de mão única por um lado só: ninguém do outro sentido entra nela, e faltando faixa a via se alarga. */
export function branchOff(net: Net, pts: V[], from: Snap, to: Snap): { why: string; strips: Strip[] } {
  const strips: Strip[] = [];
  for (const [s, p, leaving] of [[from, pts[0], true], [to, pts[pts.length - 1], false]] as const) {
    if (s.kind !== "edge" || !s.side) continue;
    const n = [...net.nodes.values()].find((x) => !x.deco && Math.hypot(x.x - p.x, x.z - p.z) < 0.5);
    const path = new Path(pts);
    const heading = leaving ? unit(path.at(0), path.at(7)) : neg(unit(path.at(path.length - 7), path.at(path.length)));
    const why = n ? join(net, n, s.side, leaving, heading, strips) : "";
    if (why) return { why, strips };
  }
  return { why: "", strips };
}

function join(net: Net, n: Node, side: Side, leaving: boolean, heading: V, strips: Strip[]): string {
  const find = () => {
    const arms = net.armsOf(n.id);
    if (arms.length !== 3) return null;
    const own = arms.reduce((a, b) => (dot(a.dir, heading) > dot(b.dir, heading) ? a : b));
    const main = arms.filter((a) => a !== own);
    const [before, after] = [main.find((a) => a.atA === side.k < 0), main.find((a) => a.atA === side.k > 0)];
    return before && after ? { own, before, after } : null;
  };
  let at = find();
  if (!at) return "";
  const wide = (x: NonNullable<typeof at>) => (leaving ? x.before : x.after);
  const have = leaving ? lanesIn(at.before) : lanesOut(at.after);
  const need = leaving ? lanesOut(at.own) : lanesIn(at.own);
  // A entrada chega sempre pela faixa de fora; mais para dentro ela cruzaria quem já vem.
  const first = leaving ? Math.max(side.lane, have - need) : have - 1;
  const extra = need - (have - first);
  const word = leaving ? "sair" : "entrar";
  if (have + extra > MAX_LANES) return `Para ${word} daqui a via teria ${have + extra} faixas, e o limite é ${MAX_LANES} por sentido. ${leaving ? "Comece por uma faixa mais de dentro" : "Use uma via mais estreita"}.`;
  if (extra) {
    const { edge } = wide(at);
    const run = runOf(net, edge.id);
    if (!run) return `A via da cidade não ganha faixa. Encaixe mais longe da borda do mapa ou use uma via de ${need - extra} ${need - extra > 1 ? "faixas" : "faixa"}.`;
    const here = run.path.nearest(n).s;
    const atEnd = here > run.path.length / 2;
    const st = stretchOf(net, run, here, here + (atEnd ? -ROOM : ROOM), WIDEN);
    const line = run.path.cut(st.s0, st.s1);
    const flows = atEnd === leaving;
    const tip = atEnd ? st.s0 > 1 : st.s1 < run.path.length - 1;
    const inner = Math.abs(sidesOf(edge.cls)[oneWay(edge.cls) || side.k > 0 ? 1 : 0]);
    strips.push({ pts: flows ? line : line.reverse(), from: inner, to: inner + extra * LANE, open: leaving && tip, close: !leaving && tip });
    for (let i = 0; i < extra; i++) {
      const again = i ? runOf(net, wide(at!).edge.id)! : run;
      const spot = again.path.nearest(n).s;
      const why = changeLanes(net, stretchOf(net, again, spot, spot + (spot > again.path.length / 2 ? -ROOM : ROOM), WIDEN), flows, 1);
      if (why) return `A via precisa de mais uma faixa aqui, e ela não cabe. ${why}`;
      at = find();
      if (!at) return "Não há espaço para a faixa nova aqui.";
    }
  }
  // Pôr a faixa pode ter recarregado a malha.
  n = net.nodes.get(n.id)!;
  const { own, before, after } = at;
  const links = new Map<string, string[]>();
  const link = (a: Arm, l: number, b: Arm, m: number) => links.set(laneKey(a, l), [...(links.get(laneKey(a, l)) ?? []), laneKey(b, m)]);
  const [come, go] = [lanesIn(before), lanesOut(after)];
  // À direita da primeira faixa da saída, todos saem: quem seguisse reto dali cruzaria a saída.
  const pass = leaving ? first + 1 : come;
  for (let l = 0; l < pass; l++) for (let m = l; m < (l === pass - 1 && leaving ? Math.max(go, l + 1) : l + 1); m++) link(before, l, after, Math.min(m, go - 1));
  if (leaving) for (let m = 0; m < need; m++) link(before, Math.min(first + m, come - 1), own, m);
  else for (let m = 0; m < need; m++) link(own, m, after, Math.min(first + m, go - 1));
  // Quem vem no outro sentido só segue em frente.
  for (const r of net.routesAt(n)) if (r.from === after && r.to === before) link(after, r.lane, before, r.outLane);
  for (const { arm, key } of net.lanesIn(n)) net.setRoutes(n, key, links.get(key) ?? (arm === own ? [] : [armKey(arm === before ? after : before) + 0]));
  return "";
}
