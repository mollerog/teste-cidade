import { cross, dist, dot, Path, right, type V } from "../geo";
import { armKey, lanesIn, lanesOut, lostLeft, maxLanes, Net, oneWay, sidesOf, signature, SPEC, withLanes, type Edge, type Node } from "../net";
import { widenEnds } from "./branch";

/** Via contínua de um cruzamento a outro, mesmo que tenha emendas no meio. */
export type Run = {
  path: Path;
  ids: Set<number>;
  /** Pontas e emendas, em metros desde o começo. */
  joints: number[];
  /** Menor sobra que ainda cabe ao lado de cada ponta ou emenda. */
  gaps: number[];
  /** Elevado, túnel e rotatória não se cortam. */
  solid: boolean;
  oneWay: boolean;
};
export type Stretch = { run: Run; s0: number; s1: number };

const editable = (e: Edge) => !e.fixed && !e.deco;

export function runOf(net: Net, id: number): Run | null {
  const first = net.edges.get(id);
  if (!first || !editable(first)) return null;
  const seen = new Set([id]);
  /** Vias seguintes, saindo de `e` pela ponta `node`, com os pontos no sentido da caminhada. */
  const walk = (e: Edge, node: number) => {
    const out: V[][] = [];
    while (first.level === 0 && !first.ring) {
      const arms = net.armsOf(node);
      const next = arms.length === 2 ? arms.find((a) => a.edge.id !== e.id) : undefined;
      if (!next || seen.has(next.edge.id) || !editable(next.edge) || next.edge.level !== 0 || next.edge.ring) break;
      e = next.edge;
      seen.add(e.id);
      out.push(next.out.pts);
      node = next.atA ? e.b : e.a;
    }
    return out;
  };
  const ahead = walk(first, first.b);
  const behind = walk(first, first.a).map((p) => [...p].reverse()).reverse();
  const joints = [0];
  const pts: V[] = [];
  for (const part of [...behind, first.pts, ...ahead]) {
    pts.push(...(pts.length ? part.slice(1) : part));
    joints.push(joints[joints.length - 1] + new Path(part).length);
  }
  const nodes = [...new Set([...seen].flatMap((i) => { const e = net.edges.get(i)!; return [e.a, e.b]; }))].map((i) => net.nodes.get(i)!);
  const gaps = joints.map((s, i) => {
    const end = i === 0 ? pts[0] : i === joints.length - 1 ? pts[pts.length - 1] : new Path(pts).at(s);
    const node = nodes.find((n) => Math.hypot(n.x - end.x, n.z - end.z) < 0.2);
    const arms = node ? net.armsOf(node.id).filter((a) => seen.has(a.edge.id)) : [];
    return 9 + Math.max(0, ...arms.map((a) => net.trim(a.edge, a.atA)));
  });
  return { path: new Path(pts), ids: seen, joints, gaps, solid: first.level !== 0 || !!first.ring, oneWay: oneWay(first.cls) };
}

/** Menor trecho de cada obra: demolir solta pedaços curtos; a faixa nova precisa de espaço para abrir e fechar. */
export const BITE = 12;
export const WIDEN = 30;

/** Trecho entre dois pontos, ajustado para não deixar sobra curta nem ponta na água. */
export function stretchOf(net: Net, run: Run, a: number, b: number, min: number): Stretch {
  const end = run.path.length;
  if (run.solid) return { run, s0: 0, s1: end };
  const near = (s: number, ok: (j: number) => boolean) => run.joints.filter((j, i) => ok(j) && Math.abs(j - s) < (min < WIDEN ? run.gaps[i] : Math.max(WIDEN, run.gaps[i] + 9))).sort((x, y) => Math.abs(x - s) - Math.abs(y - s))[0] ?? s;
  const dry = (s: number, step: number) => {
    while (s > 0 && s < end && net.inWater(run.path.at(s), 13)) s += step;
    return Math.max(0, Math.min(end, s));
  };
  let [s0, s1] = [Math.min(a, b), Math.max(a, b)];
  const lack = (min - (s1 - s0)) / 2;
  if (lack > 0) [s0, s1] = [s0 - lack, s1 + lack];
  s0 = near(dry(s0, -1), (j) => j < end);
  s1 = dry(Math.max(s1, s0 + min), 1);
  s1 = near(s1, (j) => j > s0 + min / 2);
  if (s1 - s0 < min) s0 = near(dry(s1 - min, -1), (j) => j < s1 - min / 2);
  return { run, s0, s1 };
}

/** Corta a via nas pontas do trecho e devolve os pedaços de dentro. */
function carve(net: Net, { run, s0, s1 }: Stretch): Edge[] {
  const others = new Set([...net.edges.keys()].filter((id) => !run.ids.has(id)));
  const mine = () => [...net.edges.values()].filter((e) => !others.has(e.id));
  for (const s of [s0, s1]) {
    if (run.joints.some((j) => Math.abs(j - s) < 0.5)) continue;
    const p = run.path.at(s);
    const e = mine().find((x) => net.path(x).nearest(p).d < 0.1);
    if (e) net.split(e, net.path(e).nearest(p).s);
  }
  net.layout();
  return mine().filter((e) => {
    const mid = run.path.nearest(net.path(e).at(net.path(e).length / 2)).s;
    return mid > s0 && mid < s1;
  });
}

/** Faz a mudança só se ela couber; senão deixa tudo como estava e diz por quê. */
export function attempt(net: Net, change: () => string, keep = true): { why: string; cost: number } {
  const was = net.save();
  const spent = net.spent;
  const why = change();
  const cost = net.spent - spent;
  if (why || !keep) net.load(was);
  return { why, cost };
}

export function demolish(net: Net, at: Stretch): string {
  for (const e of carve(net, at)) net.erase(e.id);
  return net.unsound() && "Sobraria um pedaço curto demais. Marque até a ponta.";
}

/** Faixa de uma ponta da pista: de que lado da corrida ela fica (1 é a direita) e a que distância do eixo está a borda dela. */
export type Lane = { side: 1 | -1; rim: number };

/** A via foi desenhada no mesmo rumo da corrida? */
export function sameWay(net: Net, run: Run, e: Edge) {
  const path = net.path(e);
  const mid = path.length / 2;
  return dot(path.dir(mid), run.path.dir(run.path.nearest(path.at(mid)).s)) > 0;
}

/** A faixa debaixo de `p`. Só as de fora saem, senão ficaria um buraco: no meio da pista vale a borda do mesmo lado. */
export function laneUnder(net: Net, run: Run, e: Edge, p: V): Lane {
  const { s } = run.path.nearest(p);
  const c = run.path.at(s);
  const lat = cross(run.path.dir(s), { x: p.x - c.x, z: p.z - c.z });
  const [l, r] = sidesOf(e.cls);
  const [left, side] = sameWay(net, run, e) ? [l, r] : [r, l];
  // Na mão dupla a divisa separa os lados; na única, o meio da pista.
  const k = lat > (oneWay(e.cls) ? (side - left) / 2 : 0) ? 1 : -1;
  return { side: k, rim: k > 0 ? side : left };
}

/** Este trecho tem a faixa marcada? Onde ela já saiu, a borda está em outro lugar. */
export function hasLane(net: Net, run: Run, e: Edge, { side, rim }: Lane) {
  return Math.abs(sidesOf(e.cls)[sameWay(net, run, e) === side > 0 ? 1 : 0] - rim) < 0.5;
}

/** Demole uma faixa só; as outras ficam onde estavam. */
export function demolishLane(net: Net, at: Stretch, lane: Lane): string {
  const parts = carve(net, at).filter((e) => hasLane(net, at.run, e, lane));
  if (parts.some((e) => e.ring)) return "A rotatória só sai inteira. Solte o Shift para demolir.";
  const ends = new Set(parts.flatMap((e) => [e.a, e.b]));
  // Saídas e entradas que nascem numa faixa, e a via em que cada uma se apoia.
  const hung = [...ends].flatMap((id) => {
    const n = net.nodes.get(id)!;
    const spur = net.spurAt(n);
    const fork = net.forkAt(n);
    const list = spur ? [[spur.kid, spur.other.dir] as const] : fork ? fork.kids.map((k) => [k, fork.main.dir] as const) : [];
    return list.filter(([k]) => dist(k.out.at(0), n) > 0.5).map(([k, dir]) => ({ n: id, p: k.out.at(0), dir }));
  });
  const gone: number[] = [];
  for (let e of parts) {
    const [go, back] = SPEC[e.cls].lanes;
    if (go + back === 1) {
      gone.push(e.id);
      continue;
    }
    const was = SPEC[e.cls].rate;
    const atRight = sameWay(net, at.run, e) === lane.side > 0;
    const first = oneWay(e.cls) && !atRight;
    if (atRight && back && go === 1) {
      // Sobrou só o sentido contrário: a mão única é sempre desenhada no rumo dos carros.
      e = net.reverse(e);
      net.layout();
      e.cls = withLanes(e.cls, [back, 0]);
    } else e.cls = oneWay(e.cls) ? withLanes(e.cls, [go - 1, 0], lostLeft(e.cls) + +first) : withLanes(e.cls, atRight ? [go - 1, back] : [go, back - 1]);
    e.cost *= SPEC[e.cls].rate / was;
    for (const id of [e.a, e.b]) carry(net, net.nodes.get(id)!, e, false, first);
  }
  net.layout();
  for (const h of hung) {
    const n = net.nodes.get(h.n)!;
    const base = net.armsOf(h.n).filter((a) => !gone.includes(a.edge.id)).find((a) => dist(a.out.at(0), n) < 0.5 && dot(a.dir, h.dir) > 0.99);
    const lat = base && dot(right(base.dir), { x: h.p.x - n.x, z: h.p.z - n.z });
    if (!base || lat! < -base.left || lat! > base.right) return "Uma saída ou entrada usa esta faixa. Demola ela primeiro, ou pare antes dela.";
  }
  for (const id of gone) net.erase(id);
  for (const id of ends) if (net.nodes.has(id) && !net.nodes.get(id)!.custom) net.dissolve(id);
  net.layout();
  return net.unsound() && "Sobraria um pedaço curto demais. Marque um trecho maior ou até a ponta.";
}

/** Ajustes do cruzamento que sobrevivem quando um braço ganha ou perde faixa. */
function carry(net: Net, n: Node, edge: Edge, plus: boolean, first = false) {
  let c = n.custom;
  if (!c) return;
  // Saiu a faixa da esquerda: as outras andam uma casa na contagem.
  if (first) {
    const mine = net.armsOf(n.id).filter((a) => a.edge === edge).map(armKey);
    const key = (k: string) => (mine.includes(k.slice(0, -1)) ? (+k.slice(-1) ? `${k.slice(0, -1)}${+k.slice(-1) - 1}` : "") : k);
    const keys = <T>(x: Record<string, T>) => Object.fromEntries(Object.entries(x).map(([k, v]) => [key(k), v]).filter(([k]) => k)) as Record<string, T>;
    c = n.custom = {
      ...c, rules: keys(c.rules),
      // Quem só ia para a faixa que saiu fica com uma saída que não existe, e volta ao padrão logo abaixo.
      routes: Object.fromEntries(Object.entries(keys(c.routes)).map(([k, list]) => [k, list.map(key)])),
      phases: c.phases && c.phases.map((p) => ({ ...p, open: p.open.map(key).filter(Boolean) })),
    };
  }
  const arms = net.armsOf(n.id);
  for (const a of arms) {
    if (a.edge !== edge || !plus) continue;
    const fresh = armKey(a) + (lanesIn(a) - 1);
    const beside = armKey(a) + (lanesIn(a) - 2);
    // A faixa nova abre junto com a vizinha e segue a mesma regra.
    for (const p of c.phases ?? []) if (p.open.includes(beside) && !p.open.includes(fresh)) p.open.push(fresh);
    if (c.rules[beside] && !c.rules[fresh]) c.rules[fresh] = c.rules[beside];
  }
  const ins = new Set(net.lanesIn(n).map((l) => l.key));
  const outs = new Set(arms.flatMap((a) => Array.from({ length: lanesOut(a) }, (_, l) => armKey(a) + l)));
  for (const p of c.phases ?? []) p.open = p.open.filter((k) => ins.has(k));
  for (const k of Object.keys(c.rules)) if (!ins.has(k)) delete c.rules[k];
  for (const [k, list] of Object.entries(c.routes)) {
    const left = list.filter((o) => outs.has(o));
    // Se todas as saídas dela sumiram, volta ao padrão em vez de virar faixa fechada.
    if (!ins.has(k) || (list.length && !left.length)) delete c.routes[k];
    else c.routes[k] = left;
  }
  c.arms = signature(arms);
}

/** Põe (+1) ou tira (-1) uma faixa no sentido `along` da via, ou no contrário. */
export function changeLanes(net: Net, at: Stretch, along: boolean, by: 1 | -1): string {
  const parts = carve(net, at);
  const fresh: number[] = [];
  if (parts.some((e) => e.ring)) return "A rotatória não muda de faixa aqui. Demola e desenhe com outra via.";
  for (const e of parts) {
    const path = net.path(e);
    const mid = path.length / 2;
    const same = dot(path.dir(mid), at.run.path.dir(at.run.path.nearest(path.at(mid)).s)) > 0;
    const side = oneWay(e.cls) || same === along ? 0 : 1;
    const lanes = [...SPEC[e.cls].lanes] as [number, number];
    if (lanes[side] + by > maxLanes(e.cls) || lanes[side] + by < 1) continue;
    lanes[side] += by;
    const was = SPEC[e.cls].rate;
    e.cls = withLanes(e.cls, lanes);
    e.cost *= SPEC[e.cls].rate / was;
    fresh.push(e.id);
    for (const id of [e.a, e.b]) carry(net, net.nodes.get(id)!, e, by > 0);
  }
  if (!fresh.length) return by > 0 ? `Cada sentido vai até ${maxLanes(parts[0].cls)} faixas.` : "É a última faixa deste sentido.";
  net.layout();
  // Confere o espaço em volta de cada pedaço, numa obra em que ele ainda não existe.
  const now = net.save();
  for (const id of fresh) {
    const e = net.edges.get(id)!;
    const [a, b] = [e.a, e.b].map((n) => ({ kind: "node" as const, id: n, p: { x: net.nodes.get(n)!.x, z: net.nodes.get(n)!.z } }));
    net.edges.delete(id);
    net.layout();
    const why = net.refuse(new Path(e.pts), a, b, e.cls, e.level);
    net.load(now);
    if (why) return why;
  }
  for (const id of new Set(fresh.flatMap((x) => { const e = net.edges.get(x); return e ? [e.a, e.b] : []; }))) {
    if (!net.nodes.get(id)?.custom) net.dissolve(id);
  }
  net.layout();
  if (by > 0) for (const id of fresh) {
    const why = widenEnds(net, id);
    if (why) return why;
  }
  return "";
}
