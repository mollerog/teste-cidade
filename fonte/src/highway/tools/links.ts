import { armKey, lanesIn, lanesOut, laneKey, moveKey, type Arm, type Net, type Node, type Rule, type Turn } from "../net";

const backs = (net: Net, n: Node) => net.armsOf(n.id)
  .filter((a) => lanesIn(a) && lanesOut(a))
  // Retorna da faixa de dentro para a de dentro, sem atravessar as outras.
  .map((a) => ({ key: laneKey(a, 0), out: laneKey(a, 0) }));
const outsOf = (net: Net, n: Node, key: string) => net.routesAt(n).filter((r) => r.key === key).map((r) => r.outKey);

export const canReturn = (net: Net, n: Node) => backs(net, n).length > 0;
export const returns = (net: Net, n: Node) => canReturn(net, n) && backs(net, n).every((b) => outsOf(net, n, b.key).includes(b.out));

export function allowReturns(net: Net, n: Node, on: boolean) {
  for (const { key, out } of backs(net, n)) {
    const rest = outsOf(net, n, key).filter((k) => k !== out);
    net.setRoutes(n, key, on ? [...rest, out] : rest);
  }
}

export function resetRoutes(net: Net, n: Node) {
  for (const k of Object.keys(n.custom?.routes ?? {})) net.setRoutes(n, k, null);
}

export function cutRoutes(net: Net, n: Node) {
  for (const { key } of net.lanesIn(n)) net.setRoutes(n, key, []);
}

/** Ninguém troca de faixa: cada uma segue na sua, e quem vira usa a faixa do seu lado. */
export function keepLanes(net: Net, n: Node) {
  const turning = returns(net, n);
  resetRoutes(net, n);
  const all = net.routesAt(n);
  for (const { key, lane } of net.lanesIn(n)) {
    const mine = all.filter((r) => r.key === key);
    const outs = [...new Set(mine.map((r) => r.to))].map((to) => {
      const { turn } = mine.find((r) => r.to === to)!;
      const last = lanesOut(to) - 1;
      return laneKey(to, turn === "esquerda" ? 0 : turn === "direita" ? last : Math.min(lane, last));
    });
    net.setRoutes(n, key, outs);
  }
  if (turning) allowReturns(net, n, true);
}

// ---- Movimentos -----------------------------------------------------------

export const TURNS: Turn[] = ["esquerda", "reto", "direita"];
export type Movement = { key: string; arm: Arm; turn: Turn; to: Arm; lanes: number[]; rule: Rule | "luz" | "misto" | "livre"; own: boolean; clear: boolean };

/** Para onde dá para ir a partir de cada entrada, e o que cada movimento obedece. */
export function movements(net: Net, n: Node): Movement[] {
  const all = net.routesAt(n);
  return net.armsOf(n.id).flatMap((arm) => TURNS.flatMap((turn) => {
    const mine = all.filter((r) => r.from === arm && r.turn === turn);
    if (!mine.length) return [];
    const key = moveKey(arm, turn);
    const rules = new Set(mine.map((r) => net.ruleFor(n, arm, r.lane, turn)));
    const to = (mine.find((r) => r.to !== arm) ?? mine[0]).to;
    const clear = net.isClear(n, arm, turn);
    return [{ key, arm, turn, to, lanes: [...new Set(mine.map((r) => r.lane))], clear, own: !clear && !!n.custom?.moves?.[key], rule: clear || n.mode === "livre" ? "livre" as const : rules.size > 1 ? "misto" as const : [...rules][0] }];
  }));
}

/** As regras que um movimento pode ter, na ordem dos cliques. */
export const choices = (n: Node): (Rule | "luz")[] => n.mode === "semaforo" ? ["luz", "cede", "para"] : ["segue", "cede", "para"];
export const setMovement = (net: Net, n: Node, m: Movement, rule: Rule | "luz") => net.setMove(n, m.key, rule === "luz" ? null : rule);
export function turnMovement(net: Net, n: Node, m: Movement) {
  const list = choices(n);
  setMovement(net, n, m, list[(list.indexOf(m.rule as Rule) + 1) % list.length]);
}
/** A entrada inteira volta a obedecer à mesma luz ou placa. */
export function sameForAll(net: Net, n: Node, arm: Arm) {
  for (const t of TURNS) if (n.custom?.moves?.[moveKey(arm, t)]) net.setMove(n, moveKey(arm, t), null);
}

/** Faixas em que quem espera a luz tranca este movimento livre. */
export function jammed(net: Net, n: Node, m: Movement): number[] {
  if (n.mode !== "semaforo" || m.rule === "luz") return [];
  return m.lanes.filter((l) => net.routesAt(n).some((r) => r.from === m.arm && r.lane === l && r.turn !== m.turn && net.ruleFor(n, r.from, l, r.turn) === "luz"));
}

/** Reserva uma faixa só para este movimento; os outros vão para as faixas vizinhas. */
export function reserve(net: Net, n: Node, m: Movement): string {
  const count = lanesIn(m.arm);
  if (count < 2) return "Esta entrada tem uma faixa só. Ponha outra com a ferramenta Faixas.";
  const pick = m.turn === "esquerda" ? Math.min(...m.lanes) : Math.max(...m.lanes);
  const routes = net.routesAt(n).filter((r) => r.from === m.arm);
  const next = pick ? pick - 1 : 1;
  const outs = new Map(Array.from({ length: count }, (_, l) => [l, routes.filter((r) => r.lane === l && (l === pick) === (r.turn === m.turn)).map((r) => r.outKey)]));
  // Destino que ficou sem faixa passa para a vizinha.
  for (const r of routes) {
    if (r.turn === m.turn || [...outs].some(([l, list]) => l !== pick && list.some((k) => k.startsWith(armKey(r.to)) && k.length === armKey(r.to).length + 1))) continue;
    outs.get(next)!.push(r.outKey);
  }
  for (const [l, list] of outs) net.setRoutes(n, laneKey(m.arm, l), list);
  return "";
}

// ---- Placas ---------------------------------------------------------------

export type Sign = Rule | "livre" | "luz" | "misto";
export function signOf(net: Net, n: Node, arm: Arm): Sign {
  const own = TURNS.some((t) => n.custom?.moves?.[moveKey(arm, t)]) && movements(net, n).some((m) => m.arm === arm && m.own);
  if (n.mode === "livre") return "livre";
  if (own) return "misto";
  if (n.mode === "semaforo") return "luz";
  const rules = new Set(Array.from({ length: lanesIn(arm) }, (_, l) => net.ruleOf(n, arm, l)));
  return rules.size > 1 ? "misto" : [...rules][0];
}
/** O que o próximo clique põe no lugar. */
export const NEXT: Record<Exclude<Sign, "luz">, Rule> = { livre: "cede", segue: "cede", cede: "para", para: "segue", misto: "segue" };

export function turnSign(net: Net, n: Node, arm: Arm) {
  const now = signOf(net, n, arm);
  if (now === "luz" || n.mode === "semaforo") return;
  sameForAll(net, n, arm);
  for (let l = 0; l < lanesIn(arm); l++) net.setRule(n, armKey(arm) + l, NEXT[now]);
}
