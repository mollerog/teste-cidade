import { add, crossings, dist, dot, Path, type V } from "../geo";
import type { Cls, Height } from "../levels";
import { armKey, Net, oneWay, signature, SPEC, type Node, type Snap } from "../net";

type Arms = { key: string; dir: V }[];
/** Pedaço da obra copiado, com o centro em (0, 0). */
export type Clip = {
  nodes: { p: V; loose: boolean; arms: Arms; node: Node }[];
  edges: { pts: V[]; cls: Cls; level: Height; ring?: number }[];
  /** Espelhar troca direita por esquerda, então as conexões de faixa voltam ao padrão. */
  mirrored: boolean;
};

export function copyEdges(net: Net, ids: Iterable<number>): Clip | null {
  const picked = new Set(ids);
  // Um pedaço de rotatória traz a rotatória inteira.
  const rings = new Set([...net.edges.values()].filter((e) => e.ring && picked.has(e.id)).map((e) => e.ring));
  const edges = [...net.edges.values()].filter((e) => !e.fixed && !e.deco && (picked.has(e.id) || rings.has(e.ring ?? -1)))
    .sort((a, b) => +!!b.ring - +!!a.ring);
  if (!edges.length) return null;
  const all = edges.flatMap((e) => e.pts);
  const mid = (k: "x" | "z") => (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
  const c = { x: -mid("x"), z: -mid("z") };
  const shift = (p: V) => ({ x: p.x + c.x, z: p.z + c.z });
  const own = new Set(edges);
  return {
    mirrored: false,
    edges: edges.map((e) => ({ pts: e.pts.map(shift), cls: e.cls, level: e.level, ring: e.ring })),
    nodes: [...new Set(edges.flatMap((e) => [e.a, e.b]))].map((id) => {
      const arms = net.armsOf(id);
      const node: Node = JSON.parse(JSON.stringify(net.nodes.get(id)!));
      return {
        p: shift(node), node, loose: arms.filter((a) => own.has(a.edge)).length === 1,
        arms: arms.map((a) => ({ key: armKey(a), dir: a.dir })),
      };
    }),
  };
}

function change(clip: Clip, f: (p: V) => V, mirrored = clip.mirrored): Clip {
  return {
    mirrored,
    edges: clip.edges.map((e) => ({ ...e, pts: e.pts.map(f) })),
    nodes: clip.nodes.map((n) => ({ ...n, p: f(n.p), arms: n.arms.map((a) => ({ ...a, dir: f(a.dir) })) })),
  };
}
export function turnClip(clip: Clip, rad: number) {
  const [c, s] = [Math.cos(rad), Math.sin(rad)];
  return change(clip, (p) => ({ x: p.x * c - p.z * s, z: p.x * s + p.z * c }));
}
export function flipClip(clip: Clip, axis: "x" | "z"): Clip {
  const c = change(clip, (p) => ({ ...p, [axis]: -p[axis] }), !clip.mirrored);
  // O trânsito continua pela direita, então alça, rotatória e mão única trocam de sentido.
  return { ...c, edges: c.edges.map((e) => (SPEC[e.cls].lanes[0] !== SPEC[e.cls].lanes[1] ? { ...e, pts: [...e.pts].reverse() } : e)) };
}

/** Encosta a ponta solta mais próxima numa via ou ponta que já existe. */
export function settle(net: Net, clip: Clip, at: V, link: boolean): V {
  let best = at;
  let d = Infinity;
  for (const n of clip.nodes) {
    if (!n.loose) continue;
    const p = add(n.p, at, 1);
    const s = net.snap(p, undefined, link);
    if (s.kind === "free" || dist(s.p, p) >= d) continue;
    d = dist(s.p, p);
    best = { x: at.x + s.p.x - p.x, z: at.z + s.p.z - p.z };
  }
  return best;
}

function exact(net: Net, p: V): Snap {
  for (const n of net.nodes.values()) if (!n.deco && !n.place && dist(n, p) < 0.5) return { kind: "node", id: n.id, p: { x: n.x, z: n.z } };
  for (const e of net.edges.values()) {
    if (e.deco || e.level !== 0) continue;
    const hit = net.path(e).nearest(p);
    if (hit.d < 0.5) return { kind: "edge", id: e.id, s: hit.s, p: net.path(e).at(hit.s) };
  }
  return { kind: "free", p };
}

/** Centro e raio de um arco, por três pontos dele. */
function circle([a, b, c]: V[]) {
  const k = 2 * (a.x * (b.z - c.z) + b.x * (c.z - a.z) + c.x * (a.z - b.z));
  const [p, q, r] = [a, b, c].map((v) => v.x * v.x + v.z * v.z);
  const o = { x: (p * (b.z - c.z) + q * (c.z - a.z) + r * (a.z - b.z)) / k, z: (p * (c.x - b.x) + q * (a.x - c.x) + r * (b.x - a.x)) / k };
  return { c: o, r: dist(o, a) };
}

/** Constrói a cópia com o centro em `at`; devolve o motivo se não couber. */
export function paste(net: Net, clip: Clip, at: V): string {
  const rings = new Map<number, number>();
  for (const e of clip.edges) {
    if (!e.ring || rings.has(e.ring)) continue;
    rings.set(e.ring, net.freshId());
    const { c, r } = circle([e.pts[0], e.pts[e.pts.length >> 1], e.pts[e.pts.length - 1]].map((p) => add(p, at, 1)));
    const plan = net.planRing(c, r, e.cls);
    if (!plan.ok) return plan.why;
    const line = new Path(plan.pts);
    if ([...net.edges.values()].some((x) => !x.deco && x.level === 0 && crossings(line, net.path(x)).length)) return "A rotatória copiada pede uma área livre.";
  }
  for (const e of clip.edges) {
    const pts = e.pts.map((p) => add(p, at, 1));
    const from = exact(net, pts[0]);
    const to = exact(net, pts[pts.length - 1]);
    pts[0] = from.p;
    pts[pts.length - 1] = to.p;
    if (e.ring) {
      const had = new Set(net.edges.keys());
      net.insert(pts, from, to, e.cls, 0);
      for (const x of net.edges.values()) if (!had.has(x.id)) Object.assign(x, { ring: rings.get(e.ring) });
      for (const n of net.nodes.values()) if (dist(n, pts[0]) < 0.1 || dist(n, pts[pts.length - 1]) < 0.1) n.mode = "preferencia";
      net.layout();
      continue;
    }
    const why = net.refuse(new Path(pts), from, to, e.cls, e.level);
    if (why) return why;
    net.insert(pts, from, to, e.cls, e.level);
  }
  for (const c of clip.nodes) {
    const n = [...net.nodes.values()].find((x) => !x.deco && dist(x, add(c.p, at, 1)) < 0.6);
    if (!n) continue;
    const arms = net.armsOf(n.id);
    // Com outra forma, os ajustes antigos não têm a que se aplicar.
    if (arms.length !== c.arms.length || arms.length < 2) continue;
    const pairs = c.arms.map((a) => [a.key, arms.find((b) => dot(a.dir, b.dir) > 0.97)] as const);
    if (pairs.some(([, b]) => !b) || new Set(pairs.map(([, b]) => b)).size !== arms.length) continue;
    const names = new Map(pairs.map(([k, b]) => [k, armKey(b!)]));
    const rename = <T>(x: T): T => JSON.parse(JSON.stringify(x).replace(/"(\d+[ab])([0-2]?|:[a-z]+)"/g, (_, k, l) => `"${names.get(k) ?? k}${l}"`));
    const { mode, green, flip, open, custom, stop, delay } = c.node;
    Object.assign(n, { mode: arms.length > 2 || arms.some((a) => a.edge.ring) ? mode : "livre", green: [...green], flip, delay, ...(open ? { open } : {}) });
    if (clip.mirrored && arms.some((a) => oneWay(a.edge.cls))) continue;
    if (stop) n.stop = rename(stop);
    if (custom) n.custom = { ...rename(custom), routes: clip.mirrored ? {} : rename(custom.routes), moves: clip.mirrored ? {} : rename(custom.moves ?? {}), arms: signature(arms) };
  }
  net.layout();
  return net.unsound();
}
