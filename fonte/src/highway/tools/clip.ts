import { add, dist, dot, Path, type V } from "../geo";
import type { Cls, Height } from "../levels";
import { armKey, Net, signature, type Node, type Snap } from "../net";

type Arms = { key: string; dir: V }[];
/** Pedaço da obra copiado, com o centro em (0, 0). */
export type Clip = {
  nodes: { p: V; loose: boolean; arms: Arms; node: Node }[];
  edges: { pts: V[]; cls: Cls; level: Height }[];
  /** Espelhar troca direita por esquerda, então as conexões de faixa voltam ao padrão. */
  mirrored: boolean;
};

export function copyEdges(net: Net, ids: Iterable<number>): Clip | null {
  const edges = [...ids].map((id) => net.edges.get(id)).filter((e) => !!e && !e.fixed && !e.deco).map((e) => e!);
  if (!edges.length) return null;
  const all = edges.flatMap((e) => e.pts);
  const mid = (k: "x" | "z") => (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
  const c = { x: -mid("x"), z: -mid("z") };
  const shift = (p: V) => ({ x: p.x + c.x, z: p.z + c.z });
  const own = new Set(edges);
  return {
    mirrored: false,
    edges: edges.map((e) => ({ pts: e.pts.map(shift), cls: e.cls, level: e.level })),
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
export const flipClip = (clip: Clip, axis: "x" | "z") => change(clip, (p) => ({ ...p, [axis]: -p[axis] }), !clip.mirrored);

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

/** Constrói a cópia com o centro em `at`; devolve o motivo se não couber. */
export function paste(net: Net, clip: Clip, at: V): string {
  for (const e of clip.edges) {
    const pts = e.pts.map((p) => add(p, at, 1));
    const from = exact(net, pts[0]);
    const to = exact(net, pts[pts.length - 1]);
    pts[0] = from.p;
    pts[pts.length - 1] = to.p;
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
    const rename = <T>(x: T): T => JSON.parse(JSON.stringify(x).replace(/"(\d+[ab])([0-2]?)"/g, (_, k, l) => `"${names.get(k) ?? k}${l}"`));
    const { mode, green, flip, custom, stop, delay } = c.node;
    Object.assign(n, { mode: arms.length > 2 ? mode : "livre", green: [...green], flip, delay });
    if (stop) n.stop = rename(stop);
    if (custom) n.custom = { ...rename(custom), routes: clip.mirrored ? {} : rename(custom.routes), arms: signature(arms) };
  }
  net.layout();
  return "";
}
