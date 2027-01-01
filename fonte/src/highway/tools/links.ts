import { armKey, lanesIn, lanesOut, laneKey, type Arm, type Net, type Node, type Rule } from "../net";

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

// ---- Placas ---------------------------------------------------------------

export type Sign = Rule | "livre" | "luz" | "misto";
export function signOf(net: Net, n: Node, arm: Arm): Sign {
  if (n.mode === "semaforo") return "luz";
  if (n.mode === "livre") return "livre";
  const rules = new Set(Array.from({ length: lanesIn(arm) }, (_, l) => net.ruleOf(n, arm, l)));
  return rules.size > 1 ? "misto" : [...rules][0];
}
/** O que o próximo clique põe no lugar. */
export const NEXT: Record<Exclude<Sign, "luz">, Rule> = { livre: "cede", segue: "cede", cede: "para", para: "segue", misto: "segue" };

export function turnSign(net: Net, n: Node, arm: Arm) {
  const now = signOf(net, n, arm);
  if (now === "luz") return;
  for (let l = 0; l < lanesIn(arm); l++) net.setRule(n, armKey(arm) + l, NEXT[now]);
}
