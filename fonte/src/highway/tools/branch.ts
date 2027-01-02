import { add, cross, dist, dot, neg, Path, right, unit, type V } from "../geo";
import { armKey, LANE, laneAt, lanesIn, lanesOut, laneKey, maxLanes, oneWay, sidesOf, type Arm, type Net, type Node, type Snap } from "../net";
import { changeLanes, runOf, stretchOf, WIDEN } from "./stretch";

/** Sentido da via (1 é o do desenho) e faixa, contada de dentro, em que a saída começa ou a entrada chega. */
export type Side = { k: 1 | -1; lane: number; /** Rumo dos carros ali. */ flow?: V; /** Meio da faixa, onde a via nova começa ou termina. */ at?: V };
/** Faixas novas na via que já existia: caminho no sentido dos carros e afastamentos do eixo. */
export type Strip = { pts: V[]; from: number; to: number; open: boolean; close: boolean };

/** Quanto antes da saída, ou depois da entrada, a faixa nova existe. */
const ROOM = WIDEN;
/** A partir de que ângulo a saída de todas as faixas vira cruzamento, e a partir de qual o outro sentido também entra nela. */
export const OPEN = 0.35;
const ACROSS = 0.68;

/** Saída ou entrada de mão única por um lado só: ninguém do outro sentido entra nela, e faltando faixa a via se alarga. */
export function branchOff(net: Net, pts: V[], from: Snap, to: Snap): { why: string; strips: Strip[] } {
  const strips: Strip[] = [];
  for (const [s, leaving] of [[from, true], [to, false]] as const) {
    if (s.kind === "node" && s.side) share(net, s.id);
    if (s.kind !== "edge" || !s.side) continue;
    const n = [...net.nodes.values()].find((x) => !x.deco && Math.hypot(x.x - s.p.x, x.z - s.p.z) < 0.5);
    const path = new Path(pts);
    const heading = leaving ? unit(path.at(0), path.at(7)) : neg(unit(path.at(path.length - 7), path.at(path.length)));
    const why = n ? join(net, n, s.side, leaving, heading, strips) : "";
    if (why) return { why, strips };
  }
  return { why: "", strips };
}

/** Saída que ganhou faixa depois de pronta: a via de onde ela sai, ou onde entra, se alarga como se ela já nascesse assim. */
export function widenEnds(net: Net, id: number): string {
  for (const atA of [true, false]) {
    const e = net.edges.get(id);
    if (!e) return "";
    const n = net.nodes.get(atA ? e.a : e.b)!;
    const spur = net.spurAt(n);
    if (!spur || spur.kid.edge !== e) continue;
    const { f, leaving, kid, along, other } = spur;
    const main = net.path(along.edge);
    const k = dot(main.dir(along.atA ? 0 : main.length), f) > 0 ? 1 : -1;
    const before = [along, other].find((a) => dot(a.dir, f) < 0)!;
    const why = join(net, n, { k, lane: lanesIn(before) - 1, flow: f }, leaving, kid.dir, []);
    if (why) return why;
    net.layout();
  }
  return "";
}

/** Na ponta repartida, cada faixa segue para a via que está na frente dela. */
function share(net: Net, id: number) {
  const n = net.nodes.get(id)!;
  const fork = net.forkAt(n);
  if (!fork || fork.kids.length < 2) return;
  const { main, kids } = fork;
  const r = right(neg(main.dir));
  const lat = (a: Arm, lane: number, k: number) => dot(r, { x: a.out.at(0).x - n.x, z: a.out.at(0).z - n.z }) + k * laneAt(a.edge.cls, lane);
  const list = (arms: Arm[], count: (a: Arm) => number, k: number) => arms.flatMap((a) => Array.from({ length: count(a) }, (_, l) => ({ key: laneKey(a, l), at: lat(a, l, k) })));
  const near = <T extends { at: number }>(all: T[], x: number) => all.reduce((a, b) => (Math.abs(a.at - x) <= Math.abs(b.at - x) ? a : b));
  // k é o lado do eixo em que esses carros andam.
  for (const [ins, outs] of [[list([main], lanesIn, 1), list(kids, lanesOut, 1)], [list(kids, lanesIn, -1), list([main], lanesOut, -1)]]) {
    if (!ins.length || !outs.length) continue;
    const links = new Map(ins.map((i) => [i.key, new Set([near(outs, i.at).key])]));
    // Faixa de saída que ninguém escolheu recebe da mais próxima.
    for (const o of outs) if (![...links.values()].some((x) => x.has(o.key))) links.get(near(ins, o.at).key)!.add(o.key);
    for (const [key, to] of links) net.setRoutes(n, key, [...to]);
  }
}

function join(net: Net, n: Node, side: Side, leaving: boolean, heading: V, strips: Strip[]): string {
  const find = () => {
    const arms = net.armsOf(n.id);
    if (arms.length !== 3) return null;
    const own = arms.reduce((a, b) => (dot(a.dir, heading) > dot(b.dir, heading) ? a : b));
    const main = arms.filter((a) => a !== own);
    const [before, after] = [main.find((a) => (side.flow ? dot(a.dir, side.flow) < 0 : a.atA === side.k < 0)), main.find((a) => (side.flow ? dot(a.dir, side.flow) > 0 : a.atA === side.k > 0))];
    return before && after ? { own, before, after } : null;
  };
  let at = find();
  if (!at) return "";
  const wide = (x: NonNullable<typeof at>) => (leaving ? x.before : x.after);
  const have = leaving ? lanesIn(at.before) : lanesOut(at.after);
  const need = leaving ? lanesOut(at.own) : lanesIn(at.own);
  // A entrada chega pela faixa de fora; mais para dentro ela cruzaria quem já vem.
  // Onde a via passaria do máximo de faixas, a saída ou a entrada divide as que já existem com quem segue.
  const max = maxLanes((leaving ? at.before : at.after).edge.cls);
  const first = Math.max(0, have - need, Math.min(leaving ? side.lane : have - 1, max - need));
  const extra = need - (have - first);
  const word = leaving ? "sair" : "entrar";
  if (have + extra > max) return `Para ${word} daqui a via teria ${have + extra} faixas, e o limite é ${max} por sentido. ${leaving ? "Comece por uma faixa mais de dentro" : "Use uma via mais estreita"}.`;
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
    const inner = sidesOf(edge.cls)[oneWay(edge.cls) || side.k > 0 ? 1 : 0];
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
  // A saída que leva todas as faixas do sentido abre um cruzamento: cada uma segue reto ou vira.
  const bend = Math.atan2(cross(at.after.dir, heading), dot(at.after.dir, heading));
  // A de uma faixa também, se começou mais para dentro: só a faixa de fora vira, e o outro sentido ganha acesso.
  const all = need > 1 && need === have && !first;
  const single = need === 1 && side.lane < have - 1 && lanesIn(at.after) > 0;
  if (leaving && (all || single) && !extra && bend > OPEN) {
    n.open = true;
    net.layout();
    at = find();
    if (!at) return "Não há espaço para o cruzamento aqui.";
  }
  const { own, before, after } = at;
  const links = new Map<string, string[]>();
  const link = (a: Arm, l: number, b: Arm, m: number) => links.set(laneKey(a, l), [...(links.get(laneKey(a, l)) ?? []), laneKey(b, m)]);
  const [come, go] = [lanesIn(before), lanesOut(after)];
  if (n.open) {
    for (let l = 0; l < come; l++) {
      link(before, l, after, Math.min(l, go - 1));
      if (l >= first) link(before, l, own, l - first);
    }
    for (let l = 0; l < lanesIn(after); l++) link(after, l, before, Math.min(l, lanesOut(before) - 1));
    // Quem vem no outro sentido só alcança a saída se ela for aberta o bastante.
    if (lanesIn(after) && bend > ACROSS) for (let m = 0; m < need; m++) link(after, 0, own, m);
    for (const { key } of net.lanesIn(n)) net.setRoutes(n, key, links.get(key) ?? []);
    return "";
  }
  // À direita da primeira faixa da saída, todos saem: quem seguisse reto dali cruzaria a saída.
  const pass = leaving ? first + 1 : come;
  // Faixa que acaba aqui vira a saída; não volta para a via.
  for (let l = 0; l < pass; l++) if (!(leaving && l >= go && l >= first)) for (let m = l; m < (l === pass - 1 && leaving ? Math.max(go, l + 1) : l + 1); m++) link(before, l, after, Math.min(m, go - 1));
  if (leaving) for (let m = 0; m < need; m++) link(before, Math.min(first + m, come - 1), own, m);
  else for (let m = 0; m < need; m++) link(own, m, after, Math.min(first + m, go - 1));
  // Quem vem no outro sentido só segue em frente.
  for (const r of net.routesAt(n)) if (r.from === after && r.to === before) link(after, r.lane, before, r.outLane);
  for (const { arm, key } of net.lanesIn(n)) net.setRoutes(n, key, links.get(key) ?? (arm === own ? [] : [armKey(arm === before ? after : before) + 0]));
  settle(net, n, own, after.dir, laneAt((leaving ? before : after).edge.cls, first));
  return "";
}

/** Saída pronta que passou a usar uma faixa mais de dentro: a ponta dela desliza até lá, sem degrau na calçada. */
function settle(net: Net, n: Node, own: Arm, flow: V, lane: number) {
  const o = own.out.at(0);
  if (dist(o, n) < 0.5) return;
  const r = right(flow);
  const gap = lane + laneAt(own.edge.cls, 0) * -1 - dot(r, { x: o.x - n.x, z: o.z - n.z });
  if (Math.abs(gap) < 0.5) return;
  const { out, edge, atA } = own;
  const span = Math.min(28, out.length * 0.45);
  const steps = Math.ceil(span / 2);
  const pts = Array.from({ length: steps }, (_, i) => {
    const t = i / steps;
    return add(out.at(t * span), r, gap * (1 - t * t * (3 - 2 * t)));
  });
  pts.push(...out.cut(span, out.length));
  edge.pts = atA ? pts : pts.reverse();
  net.layout();
}
