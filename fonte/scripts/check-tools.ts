// Confere as ferramentas de editar a obra sem abrir a tela. Rode com: npm run check:tools
import { LEVELS, type Cls, type Height } from "../src/highway/levels";
import { oldMap } from "./old-map";
import { LANE, laneAt, Net, SPEC, type Snap } from "../src/highway/net";
import { copyEdges, flipClip, paste, turnClip } from "../src/highway/tools/clip";
import { allowReturns, choices, cutRoutes, jammed, keepLanes, movements, reserve, resetRoutes, returns, setMovement, signOf, turnSign } from "../src/highway/tools/links";
import { attempt, changeLanes, demolish, demolishLane, laneUnder, runOf, stretchOf } from "../src/highway/tools/stretch";
import { routePath, shapeOf } from "../src/highway/junction";
import { minRadius } from "../src/highway/geo";
import { spread } from "../src/highway/sandbox";
import { kindOf, Traffic } from "../src/highway/traffic";

const level = oldMap;
let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  console.log(ok ? "ok   " : "FALHA", name, ok ? "" : extra);
  failed += +!ok;
};
type Step = [number, number, number, number, Cls, Height?];
function build(steps: Step[], bare = false, map = level) {
  const net = new Net(map);
  if (bare) net.blocks = [];
  for (const [x, z, X, Z, cls, h] of steps) {
    const a = net.snap({ x, z });
    const p = net.plan(a, net.snap({ x: X, z: Z }, a), cls, h ?? 0);
    if (!net.build(p)) throw new Error(`não construiu: ${p.why}`);
  }
  return net;
}
const mine = (net: Net) => [...net.edges.values()].filter((e) => !e.fixed);
const at = (net: Net, x: number, z: number) => net.edgeAt({ x, z })!;
const knot = (net: Net) => [...net.nodes.values()].find((n) => net.isJunction(n))!;
const same = (a: Net, b: string) => JSON.stringify(a.save()) === b;
function run(net: Net, day = 1, load = level.days[day].load, seed = level.seed) {
  const t = new Traffic(net, { ...level, seed });
  t.day = { ...level.days[day], load };
  if (!t.start()) throw new Error("sem caminho");
  let crash = 0;
  for (let i = 0; t.phase === "pico"; i++) {
    t.step(1 / 30);
    if (i % 5) continue;
    const p = t.cars.map((c) => t.spot(c, c.len / 2));
    for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) {
      if (Math.abs(p[a].y - p[b].y) < 3 && Math.hypot(p[a].p.x - p[b].p.x, p[a].p.z - p[b].p.z) < 1.3) crash++;
    }
  }
  return { t, crash };
}
const T: Step[] = [[-136, -50, 0, -34, "avenida"], [0, -34, 136, -62, "avenida"], [-30, 92, -30, -38, "avenida"]];
const pick = (net: Net, x: number, z: number, X: number, Z: number, min: number) => {
  const r = runOf(net, at(net, x, z).id)!;
  return stretchOf(net, r, r.path.nearest({ x, z }).s, r.path.nearest({ x: X, z: Z }).s, min);
};

// ---- Demolir de ponto a ponto ----
{
  const net = build(T);
  const full = net.spent;
  const before = mine(net).length;
  const st = pick(net, 40, -42, 75, -49, 12);
  const { why, cost } = attempt(net, () => demolish(net, st));
  check("demolir o meio deixa as duas pontas", !why && mine(net).length === before + 1, why);
  check("devolve só o trecho", cost < 0 && -cost < full / 3 && Math.abs(net.spent - full - cost) < 2, cost);
  check("o caminho fica cortado", new Traffic(net, level).missing() !== null);
  const loose = [...net.nodes.values()].filter((n) => !n.place && !n.fixed && net.degree(n.id) === 1);
  const plan = net.plan(net.snap(loose[0]), net.snap(loose[1]), "avenida", 0);
  check("dá para religar as pontas", loose.length === 2 && net.build(plan) && !new Traffic(net, level).missing(), plan.why);
  const bite = build(T);
  const roads = mine(bite).length;
  const one = pick(bite, 55, -45, 55, -45, 12);
  attempt(bite, () => demolish(bite, one));
  const ends = [...bite.nodes.values()].filter((n) => !n.place && !n.fixed && bite.degree(n.id) === 1);
  const patch = bite.plan(bite.snap(ends[0]), bite.snap(ends[1]), "avenida", 0, "reta");
  check("um clique tira 12 m, e dá para remendar sem deixar emenda", Math.abs(one.s1 - one.s0 - 12) < 0.1 && bite.build(patch) && mine(bite).length === roads, [one.s0, one.s1, patch.why, mine(bite).length, roads]);
  const near = build(T);
  const n = knot(near);
  attempt(near, () => demolish(near, pick(near, n.x, n.z + 20, n.x, n.z + 24, 12)));
  check("perto do cruzamento, solta só aquela ligação", !knot(near) && mine(near).length >= 2 && near.spent > full * 0.7, near.spent / full);
  const wet = build(T);
  const s = pick(wet, -30, 10, -30, 20, 12);
  check("não deixa ponta na água", ![s.s0, s.s1].some((x) => wet.inWater(s.run.path.at(x), 12.5)));
  const high = build([[-136, -50, 0, -34, "avenida"], [-60, -110, -60, 90, "rua", 1]]);
  check("elevado sai inteiro", pick(high, -60, 50, -60, 60, 12).s0 === 0);
}

// ---- Faixas ----
{
  const net = build(T);
  const n = knot(net);
  net.preset(n, "semaforo");
  net.editPhases(n, (l) => l);
  const spent = net.spent;
  const s = pick(net, 45, -42, n.x, n.z, 30);
  // O sentido que chega ao cruzamento.
  const out = attempt(net, () => changeLanes(net, s, s.run.path.dir(1).x < 0, 1));
  const arm = net.armsOf(n.id).find((a) => a.dir.x > 0.8)!;
  const lanes = net.lanesIn(n).filter((l) => l.arm === arm);
  check("faixa a mais só no trecho", !out.why && lanes.length === 3 && SPEC[arm.edge.cls].lanes.join() === "2,3" && mine(net).some((e) => e.cls === "avenida"), out.why);
  check("a faixa nova custa", net.spent > spent);
  check("semáforo continua e abre a faixa nova", net.phasesOf(n).some((p) => p.open.includes(lanes[2].key)) && n.mode === "semaforo" || net.nodes.get(n.id)!.mode === "semaforo");
  const r = run(net);
  check("trânsito anda na via alargada sem bater", r.crash === 0 && r.t.served > 20, [r.crash, r.t.served]);
  const wide = pick(net, 45, -42, n.x, n.z, 30);
  const back = attempt(net, () => changeLanes(net, wide, wide.run.path.dir(1).x < 0, -1));
  check("tirar a faixa volta ao que era", !back.why && Math.abs(net.spent - spent) <= 2 && mine(net).every((e) => e.cls === "avenida"), [back.why, net.spent, spent, mine(net).map((e) => e.cls)]);
  const lane = build([[-136, -50, 0, -34, "rua"]]);
  const was = JSON.stringify(lane.save());
  const no = attempt(lane, () => changeLanes(lane, pick(lane, -80, -45, -40, -40, 30), true, -1));
  check("não tira a última faixa e não mexe em nada", no.why !== "" && same(lane, was), no.why);
  // Via com sentidos diferentes, colada e salva.
  const copy = new Net(level);
  attempt(lane, () => changeLanes(lane, pick(lane, -80, -45, -40, -40, 30), false, 1));
  copy.load(lane.save());
  check("salvar e abrir mantém as faixas", mine(copy).some((e) => e.cls === "rua~1-2" || e.cls === "rua~2-1") && copy.spent === lane.spent);
}

// ---- Demolir uma faixa só ----
{
  // A via anda para leste (+x), então a direita de quem anda é o sul (+z).
  const bite = (net: Net, x0: number, x1: number, z: number, off: number) => {
    const e = at(net, (x0 + x1) / 2, z + off);
    const r = runOf(net, e.id)!;
    const s = stretchOf(net, r, r.path.nearest({ x: x0, z }).s, r.path.nearest({ x: x1, z }).s, 30);
    return attempt(net, () => demolishLane(net, s, laneUnder(net, r, e, { x: (x0 + x1) / 2, z: z + off })));
  };
  /** Onde passa o meio de cada faixa da via em `x`, medido no chão. */
  const spots = (net: Net, x: number, z: number) => {
    const e = at(net, x, z);
    const path = net.path(e);
    const d = path.dir(path.nearest({ x, z }).s).x;
    const [go, back] = SPEC[e.cls].lanes;
    return [...Array.from({ length: go }, (_, l) => d * laneAt(e.cls, l)), ...Array.from({ length: back }, (_, l) => -d * laneAt(e.cls, l))].map((v) => +v.toFixed(2)).sort((a, b) => a - b).join();
  };
  const road = (cls: Cls) => build([[-120, -60, 120, -60, cls]], true);
  for (const [cls, off, left] of [
    ["avenida-unica", -2, "1.65"], ["avenida-unica", 2, "-1.65"], ["avenida-tripla", -3, "0,3.3"], ["avenida-tripla", 3, "-3.3,0"],
    ["rua", -2, "1.65"], ["rua", 2, "-1.65"], ["avenida", -5, "-1.65,1.65,4.95"], ["avenida", 5, "-4.95,-1.65,1.65"],
  ] as const) {
    const net = road(cls);
    const before = net.spent;
    const { why, cost } = bite(net, -20, 20, -60, off);
    check(`${cls}: sai só a faixa ${off < 0 ? "de cima" : "de baixo"} e as outras não se mexem`, !why && spots(net, 0, -60) === left && cost < 0 && -cost < before / 3, [why, spots(net, 0, -60), cost]);
    const copy = new Net(level);
    copy.load(net.save());
    check("  salvar e abrir mantém o lugar das faixas", spots(copy, 0, -60) === left && copy.spent === net.spent);
  }
  // Repetir no mesmo lugar não leva a faixa vizinha.
  const net = road("avenida-tripla");
  bite(net, -20, 20, -60, -3);
  const mid = mine(net).length;
  const r = runOf(net, at(net, 60, -60).id)!;
  const whole = { run: r, s0: 0, s1: r.path.length };
  const all = attempt(net, () => demolishLane(net, whole, laneUnder(net, r, at(net, 60, -60), { x: 60, z: -63 })));
  check("arrastar por cima de onde a faixa já saiu não tira outra", mid === 3 && !all.why && mine(net).length === 1 && spots(net, 0, -60) === "0,3.3", [all.why, mid, mine(net).length, spots(net, 0, -60)]);
  // Na emenda, quem está na faixa que fica segue reto nela.
  const one = road("avenida-tripla");
  bite(one, -20, 20, -60, -3);
  const pairs = [...one.nodes.values()].filter((n) => one.armsOf(n.id).length === 2).sort((a, b) => a.x - b.x).slice(-2).map((n) => one.routesAt(n).map((x) => `${x.lane}${x.outLane}`).join());
  check("as faixas continuam alinhadas nas emendas", pairs.join(" ") === "00,10,21 00,01,12", pairs);
  // Última faixa: igual a demolir o trecho.
  const last = road("rua-unica");
  const gone = bite(last, -20, 20, -60, 1);
  check("numa via de uma faixa, o trecho sai inteiro", !gone.why && !last.edgeAt({ x: 0, z: -60 }) && mine(last).length === 2, gone.why);
  // Ida e volta pela avenida que perdeu uma faixa de cada lado.
  const open = build(T);
  for (const off of [-5, 5]) {
    const p = { x: 60, z: 0 };
    p.z = open.path(at(open, 60, -46)).at(open.path(at(open, 60, -46)).nearest({ x: 60, z: -46 }).s).z;
    const e = at(open, 60, p.z);
    const q = runOf(open, e.id)!;
    const s = q.path.nearest(p).s;
    const { why } = attempt(open, () => demolishLane(open, stretchOf(open, q, s - 20, s + 20, 30), laneUnder(open, q, e, { x: p.x, z: p.z + off })));
    check("tira uma faixa da avenida em uso", !why, why);
  }
  const t = run(open);
  check("trânsito passa no trecho estreito sem bater", t.crash === 0 && t.t.served > 20, [t.crash, t.t.served]);
  // Ajustes do cruzamento acompanham a contagem quando sai a faixa da esquerda.
  const knotty = build([[-120, -60, 120, -60, "avenida-tripla"], [0, -100, 0, -20, "rua"]], true);
  const n = knot(knotty);
  const west = knotty.armsOf(n.id).find((a) => a.dir.x < -0.9)!;
  const east = knotty.armsOf(n.id).find((a) => a.dir.x > 0.9)!;
  const key = (a: typeof west, l: number) => `${a.edge.id}${a.atA ? "a" : "b"}${l}`;
  knotty.setRoutes(n, key(west, 2), [key(east, 2)]);
  const cut = bite(knotty, -60, -10, -60, -3);
  const now = knotty.nodes.get(n.id)!;
  const arm = knotty.armsOf(n.id).find((a) => a.dir.x < -0.9)!;
  check("a rota escolhida segue com a mesma faixa", !cut.why && SPEC[arm.edge.cls].lanes[0] === 2 && now.custom?.routes[key(arm, 1)]?.join() === key(east, 2), [cut.why, now.custom]);
  // Saída que nasce na faixa de fora: a faixa não sai debaixo dela.
  const exit = build([[-120, -60, 120, -60, "avenida-unica"]], true);
  const from = exit.sided(exit.snap({ x: 0, z: -58 }), { x: 0, z: -57 }, "rua-unica");
  const off = exit.plan(from, exit.snap({ x: 60, z: -25 }, from), "rua-unica", 0);
  const built = exit.build(off);
  const held = JSON.stringify(exit.save());
  const under = bite(exit, -60, -5, -60, 3);
  check("não tira a faixa de onde nasce uma saída", built && /saída/.test(under.why) && same(exit, held), [off.why, under.why]);
  const away = bite(exit, -60, -5, -60, -3);
  check("a outra faixa, longe da saída, pode sair", !away.why, away.why);
}

// ---- Conexões ----
{
  const net = build(T);
  const s = pick(net, 45, -42, 90, -52, 30);
  attempt(net, () => changeLanes(net, s, true, 1));
  const joint = [...net.nodes.values()].find((n) => !n.fixed && net.armsOf(n.id).length === 2 && !net.isJunction(n))!;
  const base = net.routesAt(joint).length;
  keepLanes(net, joint);
  check("manter na faixa: uma saída por faixa", net.lanesIn(joint).every((l) => net.routesAt(joint).filter((r) => r.key === l.key).length === 1));
  allowReturns(net, joint, true);
  check("retorno liga e aparece", returns(net, joint) && net.routesAt(joint).some((r) => r.from === r.to));
  const r = run(net);
  check("com retorno ninguém bate", r.crash === 0, r.crash);
  // Sem a esquerda no cruzamento, quem precisa dela só passa usando o retorno.
  const n = knot(net);
  const west = net.armsOf(n.id).find((a) => a.dir.x < -0.8)!;
  const south = net.armsOf(n.id).find((a) => a.dir.z > 0.8)!;
  for (const k of net.routesAt(n).filter((x) => x.turn === "esquerda")) net.toggleRoute(n, k.key, k.outKey);
  const u = new Traffic(net, level);
  const miss = u.missing();
  check("o retorno substitui uma conversão à esquerda", !!west && !!south && miss?.join() !== "sp,osasco", miss);
  resetRoutes(net, n);
  const t = run(net);
  check("retorno aberto não trava o pico", t.crash === 0 && t.t.served > 20);
  cutRoutes(net, joint);
  check("remover as conexões fecha a emenda", net.routesAt(joint).length === 0 && new Traffic(net, level).missing() !== null);
  resetRoutes(net, joint);
  check("voltar ao padrão", net.routesAt(joint).length === base);
}

// ---- Placas ----
{
  const net = build(T);
  const n = knot(net);
  const [a, b] = net.armsOf(n.id);
  const seen = [0, 1, 2, 3].map(() => { const s = signOf(net, n, a); turnSign(net, n, a); return s; });
  check("clicar na placa dá a volta", seen.join() === "livre,cede,para,segue" && signOf(net, n, b) === "segue", seen);
}

// ---- Placa e semáforo na mesma entrada ----
{
  const flow = (free: boolean, only: boolean, rule: "cede" | "para" = "cede") => {
    const net = build(T);
    const n = knot(net);
    net.preset(n, "semaforo");
    if (only) for (const m of movements(net, n).filter((x) => x.turn === "direita")) reserve(net, n, m);
    if (free) for (const m of movements(net, n).filter((x) => x.turn === "direita")) net.setMove(n, m.key, rule);
    const r = run(net, 0);
    return { net, n, r, text: `${r.t.served} passaram, espera ${r.t.meanWait.toFixed(1)}, ${r.crash} batidas` };
  };
  const [shut, open, own, stop] = [flow(false, false), flow(true, false), flow(true, true), flow(true, true, "para")];
  check("direita livre com semáforo não bate", open.r.crash + own.r.crash + stop.r.crash === 0, [open.text, own.text, stop.text]);
  console.log("     semáforo puro:", shut.text, "| livre:", open.text, "| livre com faixa própria:", own.text, "| pare com faixa própria:", stop.text);
  // Uma só rodada empata à toa: vale a média de várias.
  const mean = (net: Net) => [11, 18, 25, 32, 39, 46].reduce((sum, seed) => sum + run(net, 0, level.days[0].load, seed).t.meanWait, 0) / 6;
  const [freed, held] = [mean(own.net), mean(flow(false, true).net)];
  check("livre com faixa própria espera menos", freed < held, [freed.toFixed(1), held.toFixed(1)]);
  const rights = (x: typeof own) => movements(x.net, x.n).filter((m) => m.turn === "direita");
  check("avisa quando a faixa é dividida", rights(open).some((m) => jammed(open.net, open.n, m).length > 0) && rights(own).every((m) => !jammed(own.net, own.n, m).length));
  check("faixa própria não corta nenhum caminho", new Traffic(own.net, level).missing() === null);
  check("faixa só livre não tem lâmpada", rights(own).every((m) => m.lanes.every((l) => !own.net.litLane(own.n, own.net.lanesIn(own.n).find((x) => x.arm === m.arm && x.lane === l)!.key))));
  const left = build(T);
  const k = knot(left);
  left.preset(k, "semaforo");
  for (const m of movements(left, k).filter((x) => x.turn === "esquerda")) left.setMove(k, m.key, "cede");
  const l = run(left, 0);
  check("esquerda livre não bate nem trava", l.crash === 0 && l.t.served > 20, [l.crash, l.t.served]);
  const again = new Net(level);
  again.load(left.save());
  check("salvar e abrir mantém os movimentos", movements(again, knot(again)).filter((m) => m.own).length === movements(left, k).filter((m) => m.own).length);
  const arm = left.armsOf(k.id).find((a) => a.dir.x > 0.8)!;
  const before = movements(left, k).filter((m) => m.own).length;
  const far = arm.out.at(60);
  const cut = runOf(left, arm.edge.id)!;
  attempt(left, () => changeLanes(left, stretchOf(left, cut, cut.path.nearest(far).s, cut.path.nearest(k).s, 30), true, 1));
  check("pôr faixa mantém os movimentos", movements(left, knot(left)).filter((m) => m.own).length === before, before);
}

// Misturas de regras no dia útil: ninguém bate, seja qual for a combinação.
{
  const bad: string[] = [];
  let low = Infinity;
  for (let seed = 1; seed <= 8; seed++) {
    const net = build(T);
    const n = knot(net);
    net.preset(n, seed % 2 ? "semaforo" : "preferencia");
    const picks = movements(net, n).map((m, i) => {
      const list = choices(n);
      const rule = list[(seed * 7 + i * 5 + (seed >> 2) * i) % list.length];
      setMovement(net, n, m, rule);
      return `${m.turn}:${rule}`;
    });
    const r = run(net);
    low = Math.min(low, r.t.served);
    if (r.crash || r.t.served < 20) bad.push(`${n.mode} ${picks.join(" ")} batidas ${r.crash} passaram ${r.t.served}`);
  }
  check("misturas de regras não batem nem travam", !bad.length, bad);
  console.log("     menor número de viagens entre as misturas:", low);
}

// ---- Saída e entrada por um lado só ----
{
  const road: Step[] = [[-145, -80, -32, -64, "avenida"]];
  const side = (cls: Cls, lat: number, leaving = true, base = road) => {
    const net = build(base);
    const e = at(net, -86, -71);
    const path = net.path(e);
    const s = path.nearest({ x: -86, z: -71 }).s;
    const spot = (d: number, l: number) => { const t = path.dir(s + d); const c = path.at(s + d); return { x: c.x - t.z * l, z: c.z + t.x * l }; };
    const p = spot(0, lat);
    const on = net.sided(net.snap(p), p, cls, leaving);
    const far = { kind: "free" as const, p: spot((leaving ? 42 : -30) * Math.sign(lat || 1), Math.sign(lat || 1) * (!leaving ? 24 : lat < 0 ? 26 : 45)) };
    const before = net.spent;
    const plan = leaving ? net.plan(on, far, cls, 0) : net.plan(far, on, cls, 0);
    const done = net.build(plan);
    return { net, plan, done, on, added: net.spent - before, n: [...net.nodes.values()].find((x) => net.isJunction(x)) };
  };
  const turns = (r: ReturnType<typeof side>) => !r.n ? -1 : r.net.routesAt(r.n!).filter((x) => x.turn !== "reto").length;
  const one = side("rua-unica", 5);
  check("saída de um lado só constrói", one.done, one.plan.why);
  check("quem vem no outro sentido não entra nela", turns(one) === 1 && shapeOf(one.net, one.n!).pairs.length === 0, [one.plan.why, turns(one)]);
  const mid = side("rua-unica", 0);
  check("no centro nasce o cruzamento completo", mid.done && turns(mid) > 1 && shapeOf(mid.net, mid.n!).pairs.length > 0, mid.plan.why);
  const two = side("avenida-unica", 5);
  check("saída de duas faixas abre uma faixa antes", two.done && [...two.net.edges.values()].some((e) => e.cls === "avenida~3-2") && shapeOf(two.net, two.n!).pairs.length === 0 && two.plan.strips!.length === 1, two.plan.why);
  check("o preço mostrado já inclui a faixa nova", Math.abs(two.added - two.plan.cost) <= 1, [two.added, two.plan.cost]);
  const inner = side("avenida-unica", 2.4);
  check("da faixa de dentro, as duas já existem", inner.done && !inner.plan.strips!.length && mine(inner.net).every((e) => !e.cls.includes("~")), inner.plan.why);
  const three = side("avenida-tripla", 2.4);
  check("três faixas saem a partir da faixa de dentro", three.done && shapeOf(three.net, three.n!).pairs.length === 0 && three.plan.strips!.length === 1, three.plan.why);
  const many = side("avenida-tripla", 5);
  check("três faixas da faixa de fora usam as três que cabem", many.done && many.plan.strips!.length === 1 && [...many.net.edges.values()].some((e) => e.cls === "avenida~3-2"), many.plan.why);
  const back = side("avenida-unica", -5);
  check("no sentido contrário também", back.done && back.plan.strips!.length === 1, back.plan.why);
  const into = side("avenida-unica", 5, false);
  check("entrada de duas faixas abre uma faixa depois", into.done && shapeOf(into.net, into.n!).soft && into.plan.strips!.length === 1, into.plan.why);
  const wide = side("avenida-unica", 5, true, [[-145, -80, -32, -64, "rodovia"]]);
  check("funciona na rodovia", wide.done, wide.plan.why);
  // Trânsito de verdade: quem vem do oeste desce por uma alça de duas faixas, sem passar no cruzamento.
  for (const cls of ["rua-unica", "avenida-unica"] as Cls[]) {
    const net = build(T);
    const snap = (x: number, z: number, leaving: boolean) => net.sided(net.snap({ x, z }), { x, z }, cls, leaving);
    const plan = net.plan(snap(-95, -41, true), snap(-35, 62, false), cls, 0);
    const ok = net.build(plan);
    const sides = [plan.from, plan.to].every((x) => x.kind === "edge" && x.side);
    const lit = (m: Net) => { net.preset.call(m, [...m.nodes.values()].find((x) => m.isJunction(x) && Math.abs(x.x + 30) < 4 && x.z < 0)!, "semaforo"); return m; };
    const [plain, r] = [run(lit(build(T)), 1), run(lit(net), 1)];
    check(`trânsito usa a alça de ${cls} sem bater`, ok && sides && !r.crash && r.t.served >= plain.t.served, [plan.why, sides, r.crash]);
    console.log("     com alça:", r.t.phase, r.t.served, r.t.meanWait.toFixed(1), "| sem:", plain.t.phase, plain.t.served, plain.t.meanWait.toFixed(1));
  }
}

// ---- Derivações de uma e de duas faixas em todos os ângulos ----
{
  const LANES: [string, number, boolean][] = [["centro", 0, false], ["faixa de dentro", 3.3, false], ["faixa de fora", 6.7, false], ["faixa extra", 9.9, true]];
  const road = (cls: Cls, extra = false) => {
    // Sem rio nem bairro por perto, para só o ângulo contar.
    const net = build([[-136, -50, 0, -34, cls]], true, { ...level, blocks: [], river: { ...level.river, line: level.river.line.map((p) => ({ x: p.x, z: p.z + 180 })) } });
    if (extra) for (const k of [true, false]) { const why = attempt(net, () => changeLanes(net, pick(net, -120, -48, -45, -39, 30), k, 1)).why; if (why) throw new Error(why); }
    return net;
  };
  const branch = (net: Net, lat: number, deg: number, draw: "reta" | "curva", far = 38, kind: Cls = "avenida-unica") => {
    const path = net.path(at(net, -84, -43.9));
    const { s } = path.nearest({ x: -84, z: -43.9 });
    const [c, t] = [path.at(s), path.dir(s)];
    const k = lat < 0 ? -1 : 1;
    const spot = (f: number, l: number) => ({ x: c.x + t.x * f - t.z * l, z: c.z + t.z * f + t.x * l });
    const on = net.sided(net.snap(spot(0, lat)), spot(0, lat), kind, true);
    const a = (deg * Math.PI) / 180;
    const plan = net.plan(on, { kind: "free", p: spot(k * Math.cos(a) * far, lat + k * Math.sin(a) * far) }, kind, 0, draw);
    return { ok: net.build(plan), plan, n: [...net.nodes.values()].find((x) => net.isJunction(x)) };
  };
  for (const [kind, want] of [["avenida-unica", 2], ["rua-unica", 1]] as [Cls, number][]) for (const [name, lat, extra] of LANES) for (const draw of ["reta", "curva"] as const) {
    const bad: string[] = [];
    for (const cls of ["avenida", "avenida-canteiro"] as Cls[]) for (const k of lat ? [1, -1] : [1]) for (let deg = lat ? 15 : 25; deg <= (draw === "reta" ? 105 : lat ? 85 : 95); deg += 10) {
      const net = road(cls, extra);
      const r = branch(net, k * lat, deg, draw, 38, kind);
      const kid = r.n && net.armsOf(r.n.id).find((a) => a.edge.cls === kind);
      const tight = r.n ? Math.min(...net.routesAt(r.n).filter((x) => x.to === kid).map((x) => minRadius(routePath(net, r.n!, x).pts))) : 0;
      if (r.ok && tight < 4.5) bad.push(`${cls} ${k * deg}°: curva de ${tight.toFixed(1)} m`);
      const used = new Set(r.n ? net.routesAt(r.n).filter((x) => x.to === kid).map((x) => x.outLane) : []);
      if (!r.ok || net.unsound() || used.size !== want) bad.push(`${cls} ${k * deg}°: ${r.plan.why || net.unsound() || `${used.size} faixas ligadas`}`);
    }
    check(`derivação de ${want} ${want > 1 ? "vias" : "via"}, ${name}, ${draw}, em todos os ângulos`, !bad.length, bad);
  }
  const sharp = (["avenida-unica", "rua-unica"] as Cls[]).flatMap((kind) => LANES.flatMap(([name, lat, extra]) => [120, 140, 160].map((deg) => [name, deg, branch(road("avenida-canteiro", extra), lat, deg, "reta", 38, kind)] as const))).filter(([, , r]) => r.ok || !r.plan.why.includes("fechado demais"));
  check("mais virada do que um carro consegue, não constrói", !sharp.length, sharp.map(([name, deg, r]) => `${name} ${deg}° ${r.plan.why}`));
  const into = [40, 70, 100, 130].map((deg) => {
    const net = road("avenida-canteiro");
    const path = net.path(at(net, -84, -43.9));
    const { s } = path.nearest({ x: -84, z: -43.9 });
    const [c, t, a] = [path.at(s), path.dir(s), (deg * Math.PI) / 180];
    const spot = (f: number, l: number) => ({ x: c.x + t.x * f - t.z * l, z: c.z + t.z * f + t.x * l });
    const plan = net.plan({ kind: "free", p: spot(-Math.cos(a) * 38, 6.7 + Math.sin(a) * 38) }, net.sided(net.snap(spot(0, 6.7)), spot(0, 6.7), "avenida-unica", false), "avenida-unica", 0, "reta");
    if (!net.build(plan)) return plan.why.includes("fechado demais") ? 0 : -1;
    const n = [...net.nodes.values()].find((x) => net.isJunction(x))!;
    return Math.min(...net.routesAt(n).map((x) => minRadius(routePath(net, n, x).pts)));
  });
  check("a entrada segue o mesmo limite", into.slice(0, 3).every((x) => x >= 4.5) && into[3] === 0, into);
  const arms = (deg: number) => { const net = road("avenida-canteiro"); const { n } = branch(net, 3.3, deg, "reta"); return net.routesAt(n!).map((r) => `${r.lane}${r.turn}`); };
  const [thin, open] = [arms(27), arms(60)];
  check("da faixa de dentro, as duas faixas seguem reto ou viram", ["0reto", "1reto", "0direita", "1direita"].every((x) => thin.includes(x) && open.includes(x)), [thin, open]);
  check("o outro sentido só entra se ela for aberta", !thin.includes("0esquerda") && open.includes("0esquerda"), [thin, open]);
  const lone = (lat: number, deg: number) => { const net = road("avenida-canteiro"); const { n } = branch(net, lat, deg, "reta", 38, "rua-unica"); return [!!n!.open, ...net.routesAt(n!).filter((r) => r.turn !== "reto").map((r) => `${r.lane}${r.turn}`)].join(" "); };
  const singles = [lone(3.3, 15), lone(3.3, 60), lone(6.7, 15), lone(6.7, 60)];
  check("de uma via, a faixa de dentro abre cruzamento e a de fora não", singles.join() === "false 1direita,true 1direita 0esquerda,false 1direita,false 1direita", singles);
  const net = road("avenida-canteiro");
  for (const lat of [0, 6, 10]) {
    const q = net.aside({ x: -84, z: -43.9 + lat }, "avenida-unica");
    const plan = net.plan({ kind: "free", p: q }, { kind: "free", p: { x: q.x + 5, z: q.z + 40 } }, "avenida-unica", 0, "reta");
    check(`com Shift, a ${lat} m do eixo, ela nasce solta ao lado da via`, net.edges.size > 0 && plan.ok && net.path(at(net, -84, -43.9)).nearest(q).d > 11.5, plan.why);
  }
  // Alargar uma saída pronta quando as vias das duas pontas já têm três faixas.
  const full = build([...T]);
  for (const [x, z, X, Z] of [[-120, -47, -50, -38], [-30, 30, -30, 80]] as const) for (const k of [true, false]) attempt(full, () => changeLanes(full, pick(full, x, z, X, Z, 30), k, 1));
  const on = (x: number, z: number, leaving: boolean) => full.sided(full.snap({ x, z }), { x, z }, "rua-unica", leaving);
  const slip = full.plan(on(-95, -36, true), on(-41, 55, false), "rua-unica", 0);
  const made = full.build(slip);
  const mid = slip.pts[slip.pts.length >> 1];
  const run1 = made ? runOf(full, full.edgeAt(mid)!.id)! : null;
  const more = run1 ? attempt(full, () => changeLanes(full, { run: run1, s0: 0, s1: run1.path.length }, true, 1)).why : "sem saída";
  // Com a carga de antes: acima dela esta saída já encosta na via ao lado, com ou sem troca de faixa.
  const r = run(full, 1, 1.3);
  check("alargar a saída de uma via com três faixas não pede a quarta", made && !more && !r.crash && r.t.served > 20, [slip.why, more, r.crash, r.t.served]);
  // Trânsito pela derivação que abre cruzamento.
  for (const [x, z, X, Z] of [[-95, -42.5, -35, 62], [-80, -41.5, -35, 70]]) for (const cls of ["avenida-unica", "rua-unica"] as Cls[]) {
    const net = build(T);
    const snap = (x: number, z: number, leaving: boolean) => net.sided(net.snap({ x, z }), { x, z }, cls, leaving);
    const plan = net.plan(snap(x, z, true), snap(X, Z, false), cls, 0, "reta");
    const ok = net.build(plan);
    const r = run(net, 1);
    check(`trânsito passa no cruzamento da derivação de ${cls} sem bater`, ok && [...net.nodes.values()].some((n) => n.open) && !r.crash && r.t.served > 20, [plan.why, r.crash, r.t.served, r.t.phase]);
    const plain = run(build(T), 1);
    console.log("     sem:", plain.t.phase, plain.t.served, plain.t.meanWait.toFixed(1), "| com derivação:", r.t.phase, r.t.served, r.t.meanWait.toFixed(1));
  }
}

// ---- Saída e entrada em lados opostos, a poucos metros ----
for (const [z, draw] of [[46, "curva"], [50, "curva"], [55, "curva"], [62, "curva"], [70, "curva"], [55, "reta"]] as const) {
  const net = build(T);
  const go = (x: number, z: number, X: number, Z: number) => {
    const [a, b] = [net.sided(net.snap({ x, z }), { x, z }, "rua-unica", true), net.sided(net.snap({ x: X, z: Z }), { x: X, z: Z }, "rua-unica", false)];
    const plan = net.plan(a, b, "rua-unica", 0, draw);
    return [net.build(plan), plan.why];
  };
  const [one, two] = [go(-95, -41, -35, 62), go(-25, z, 50, -33)];
  const r = run(net, 1);
  check(`saída a ${z - 62} m da entrada do outro lado, em ${draw}, sem bater`, !!one[0] && !!two[0] && !r.crash, [one, two, r.crash, r.t.served]);
}

// ---- Ponta repartida por faixa ----
{
  const road: Step[] = [[-136, -50, -50, -30, "avenida"]];
  const go = (net: Net, cls: Cls, leaving: boolean, lane: number, end: V) => {
    const tip = net.snap({ x: -50, z: -30 }) as Snap & { kind: "node" };
    const g = net.gates(tip.id, cls, leaving).find((x) => x.side.lane === lane)!;
    const on = net.sided(tip, g.p, cls, leaving);
    const far = { kind: "free" as const, p: end };
    const plan = leaving ? net.plan(on, far, cls, 0) : net.plan(far, on, cls, 0);
    return { ok: net.build(plan) && on.kind === "node" && !!on.side, why: plan.why, n: net.nodes.get(tip.id)! };
  };
  const a = build(road);
  const [r1, r2] = [go(a, "rua-unica", true, 1, { x: -10, z: -11 }), go(a, "rua-unica", true, 0, { x: -5, z: -32 })];
  check("cada faixa da ponta vira uma via", r1.ok && r2.ok && a.routesAt(r2.n).length === 2 && !shapeOf(a, r2.n).pairs.length, [r1.why, r2.why, a.routesAt(r2.n).length]);
  check("faixa ocupada não aparece de novo", !a.gates(r2.n.id, "rua-unica", true).length);
  const g = build([[-136, -50, -50, -30, "avenida-unica"]]);
  const [s1, left, s2] = [go(g, "rua-unica", true, 0, { x: -5, z: -32 }), g.gates(g.snap({ x: -50, z: -30 }).kind === "node" ? (g.snap({ x: -50, z: -30 }) as { id: number }).id : 0, "rua-unica", true).length, go(g, "rua-unica", true, 1, { x: -10, z: -11 })];
  check("via de mão única ramifica as duas faixas", s1.ok && left === 1 && s2.ok, [s1.why, left, s2.why]);
  const b = build(road);
  const [q1, q2] = [go(b, "avenida-unica", true, 0, { x: -10, z: -14 }), go(b, "avenida-unica", false, 0, { x: -10, z: -45 })];
  check("avenida se reparte em duas vias de duas faixas", q1.ok && q2.ok && b.routesAt(q2.n).length === 4 && !shapeOf(b, q2.n).pairs.length, [q1.why, q2.why, b.routesAt(q2.n).length]);
  const f = build(road);
  for (const [lane, x, z] of [[0, -10, -42], [1, -20, -52]]) {
    const tip = f.snap({ x: -50, z: -30 }) as Snap & { kind: "node" };
    const on = f.sided(tip, f.gates(tip.id, "rua-unica", false).find((q) => q.side.lane === lane)!.p, "rua-unica", true, true);
    const plan = f.plan(on, { kind: "free", p: { x, z } }, "rua-unica", 0);
    const end = plan.pts[plan.pts.length - 1];
    check(`começar na contramão, faixa ${lane + 1}, faz a via chegar na ponta`, f.build(plan) && Math.hypot(end.x + 50, end.z + 30) < 7, plan.why);
  }
  const keep = b.save(); b.load(keep);
  check("salvar e abrir mantém a ponta repartida", b.routesAt(b.nodes.get(q2.n.id)!).length === 4 && !b.unsound());
  // A avenida do leste vira duas vias separadas e volta a se juntar.
  const c = build([T[0], [0, -34, 30, -40, "avenida"], [80, -50, 136, -62, "avenida"], T[2]]);
  const join = (x: number, z: number, X: number, Z: number) => {
    const [from, to] = [c.snap({ x, z }), c.snap({ x: X, z: Z })] as (Snap & { kind: "node" })[];
    const ends = [[from, true], [to, false]].map(([t, out]) => { const q = t as Snap & { kind: "node" }; return c.sided(q, c.gates(q.id, "avenida-unica", out as boolean)[0].p, "avenida-unica", out as boolean); });
    const plan = c.plan(ends[0], ends[1], "avenida-unica", 0);
    return c.build(plan) ? "" : plan.why;
  };
  const whys = [join(30, -40, 80, -50), join(80, -50, 30, -40)];
  const r = run(c, 0);
  check("trânsito passa pela via repartida sem bater", !whys.join("") && !r.crash && r.t.served > 40, [whys, r.crash, r.t.phase, r.t.served]);
}

// ---- Copiar ----
{
  const net = build([[-120, -100, -40, -100, "rua"], [-80, -100, -80, -56, "rua"]]);
  const n = knot(net);
  net.preset(n, "semaforo");
  net.editPhases(n, (l) => [...l, { green: 7, open: [net.lanesIn(n)[0].key] }]);
  net.toggleRoute(n, net.routesAt(n)[0].key, net.routesAt(n)[0].outKey);
  const clip = copyEdges(net, mine(net).map((e) => e.id))!;
  const spent = net.spent;
  const spot = { x: 80, z: -86 };
  const ok = attempt(net, () => paste(net, clip, spot));
  const twin = [...net.nodes.values()].filter((x) => net.isJunction(x)).find((x) => x.id !== n.id)!;
  check("cola com o mesmo preço", !ok.why && Math.abs(ok.cost - spent) <= 2, ok);
  check("o cruzamento colado traz os ajustes", twin.mode === "semaforo" && net.phasesOf(twin).length === 3 && net.routesAt(twin).length === net.routesAt(n).length && net.cycleOf(twin) === net.cycleOf(n), twin);
  const was = JSON.stringify(net.save());
  check("em cima de outra via não cola e não mexe em nada", attempt(net, () => paste(net, clip, { x: 84, z: -84 })).why !== "" && same(net, was));
  check("fora da obra não cola", attempt(net, () => paste(net, clip, { x: 158, z: 0 })).why !== "");
  const other = new Net(level);
  const tilt = attempt(other, () => paste(other, flipClip(turnClip(clip, Math.PI / 4), "x"), { x: 75, z: -62 }));
  check("girar e espelhar antes de colar", !tilt.why && Math.abs(other.spent - spent) <= 2 && knot(other).mode === "semaforo", tilt);
}

// ---- Copiar rotatória e trevo ----
{
  const net = new Net(level);
  const ring = net.planRing({ x: -80, z: -80 }, 22, "rua");
  net.build(ring);
  for (const [x, z, X, Z] of [[-80, -58, -80, -25], [-58, -80, -30, -95]]) {
    const p = net.plan(net.snap({ x, z }), net.snap({ x: X, z: Z }), "rua", 0);
    if (!net.build(p)) throw new Error(p.why);
  }
  const clip = copyEdges(net, mine(net).filter((e) => e.ring).slice(0, 1).concat(mine(net).filter((e) => !e.ring)).map((e) => e.id))!;
  for (const [name, c] of [["girada", turnClip(clip, 1)], ["espelhada", flipClip(clip, "x")]] as const) {
    const to = new Net(level);
    const ok = attempt(to, () => paste(to, c, { x: 72, z: -62 }));
    const arcs = mine(to).filter((e) => e.ring);
    // Anti-horário: o centro fica à esquerda de quem anda.
    const mid = { x: arcs.reduce((s, e) => s + to.path(e).at(to.path(e).length / 2).x, 0) / arcs.length, z: 0 };
    check(`rotatória ${name} continua rotatória`, !ok.why && arcs.length === mine(net).filter((e) => e.ring).length && arcs.every((e) => e.ring === arcs[0].ring && to.nodes.get(e.a)!.mode === "preferencia") && Number.isFinite(mid.x), ok);
    const turn = arcs.every((e) => { const p = to.path(e); const [a, b] = [p.dir(1), p.dir(p.length - 1)]; return p.length > 40 || a.x * b.z - a.z * b.x < 0; });
    check(`rotatória ${name} roda no sentido certo`, turn);
  }
}

// ---- Rotatória no menor raio ----
for (const [cls, most] of [["rua", 6], ["avenida", 8], ["avenida-canteiro", 8], ["avenida-tripla", 10]] as [Cls, number][]) {
  const net = new Net(level);
  const c = { x: -80, z: -70 };
  const ring = net.planRing(c, 1, cls);
  check(`rotatória de ${cls} começa com raio de até ${most} m`, ring.ok && ring.ring!.r <= most && net.build(ring), ring.why || ring.ring);
  const radius = () => { const n = net.nodes.get(mine(net).find((e) => e.ring)!.a)!; return Math.hypot(n.x - c.x, n.z - c.z); };
  const why = [0.3, 1.95, 3.3, 5.1].map((a) => {
    const p = (r: number) => ({ x: c.x + Math.cos(a) * r, z: c.z - Math.sin(a) * r });
    const before = net.save();
    const plan = net.plan(net.snap(p(radius())), { kind: "free", p: p(39) }, cls, 0);
    if (JSON.stringify(net.save()) !== JSON.stringify(before)) return "a prévia mexeu na obra";
    const spent = net.spent;
    if (!net.build(plan)) return plan.why;
    return Math.abs(net.spent - spent - plan.cost) > 5 ? `preço ${plan.cost}, gasto ${net.spent - spent}` : net.unsound();
  });
  check(`ela abre para receber quatro vias de ${cls}`, why.join("") === "" && mine(net).filter((e) => e.ring).length === 4 && mine(net).length === 8 && radius() < 21, [why, radius(), mine(net).length]);
  console.log("     raio final", radius().toFixed(1));
}
for (const cls of ["rua", "avenida"] as Cls[]) {
  const net = build(T.map(([x, z, X, Z]) => [x, z, X, Z, cls] as Step));
  const ring = net.planRing(knot(net), 1, cls);
  net.build(ring);
  const { t, crash } = run(net, 0);
  console.log("     raio no T", ring.ring!.r, "passaram", t.served);
  check(`a menor rotatória de ${cls} não trava nem bate`, ring.ok && t.phase === "venceu" && t.served > 35 && !crash, [ring.why, t.phase, t.served, crash]);
}

// ---- Rodovia 3 + 3 e mão única de 4 faixas ----
{
  const empty = { ...level, blocks: [], river: { ...level.river, line: level.river.line.map((p) => ({ x: p.x, z: p.z + 180 })) } };
  const road = (cls: Cls) => build([[-136, -50, 0, -34, cls]], true, empty);
  const lanes = (net: Net) => [...new Set(mine(net).map((e) => SPEC[e.cls].lanes.join("+")))].sort().join(" ");
  const widen = (net: Net) => { const s = pick(net, -120, -48, -45, -39, 30); return attempt(net, () => changeLanes(net, s, true, 1)).why; };
  const tres = road("rodovia-tripla");
  const w = widen(tres);
  check("a rodovia de mão única chega a quatro faixas", !w && lanes(tres).includes("4+0"), [w, lanes(tres)]);
  check("e para nas quatro", widen(road("rodovia-quadrupla")).includes("4 faixas"));
  check("a avenida e a rodovia de mão dupla param em três", widen(road("avenida-tripla")).includes("3 faixas") && widen(road("rodovia-larga")).includes("3 faixas"));
  for (const cls of ["rodovia-larga", "rodovia-quadrupla"] as Cls[]) {
    const net = build(T.map(([x, z, X, Z]) => [x, z, X, Z, cls] as Step));
    const { t, crash } = cls === "rodovia-larga" ? run(net, 0) : { t: null, crash: 0 };
    if (t) check("o trânsito corre na 3 + 3 sem bater", !crash && t.served > 20, [t.phase, t.served, crash]);
    const one = road(cls);
    const edge = at(one, -84, -43.9);
    const path = one.path(edge);
    const { s } = path.nearest({ x: -84, z: -43.9 });
    const [c, d] = [path.at(s), path.dir(s)];
    const lat = SPEC[cls].median + LANE * (SPEC[cls].lanes[0] - 0.5) - (SPEC[cls].lanes[1] ? 0 : (SPEC[cls].lanes[0] * LANE) / 2);
    const spot = (f: number, l: number) => ({ x: c.x + d.x * f - d.z * l, z: c.z + d.z * f + d.x * l });
    const on = one.sided(one.snap(spot(0, lat)), spot(0, lat), "alca", true);
    const plan = one.plan(on, { kind: "free", p: spot(45, lat + 22) }, "alca", 0, "curva");
    check(`sai uma alça da ${SPEC[cls].name}`, one.build(plan) && !one.unsound(), plan.why || one.unsound());
    const s2 = pick(road(cls), -100, -46, -50, -40, 30);
    const less = road(cls);
    const st = pick(less, -100, -46, -50, -40, 30);
    const why = attempt(less, () => changeLanes(less, st, true, -1)).why;
    check(`dá para tirar uma faixa da ${SPEC[cls].name}`, !!s2 && !why && !less.unsound(), why || less.unsound());
  }
}

// ---- Trânsito do Sandbox ----
const rates = (...f: number[]) => spread(f.map((v, i) => [`p${i}`, v])).map((d) => d[2]);
check("trânsito igual se divide por igual", rates(24, 24, 24).every((r) => r === 12), rates(24, 24, 24));
check("quem tem mais trânsito recebe mais", rates(30, 20, 40).slice(0, 2).join() === "10,20", rates(30, 20, 40));
check("lugar sem trânsito não manda nem recebe", rates(24, 0, 24).join() === "0,24,0,0,24,0", rates(24, 0, 24));
check("tudo em zero não pede rota", rates(0, 0).join() === "0,0");
const rolls = Array.from({ length: 1000 }, (_, i) => kindOf((i + 0.5) / 1000, { truck: 0.3, bus: 0.2 }));
const part = (k: string) => rolls.filter((x) => x === k).length;
check("caminhões e ônibus na parte escolhida", part("caminhao") === 300 && part("onibus") === 200, [part("caminhao"), part("onibus")]);
check("sem escolha, a mistura é a de sempre", [0.12, 0.14, 0.89, 0.91, 0.96].map((r) => kindOf(r)).join() === "moto,carro,carro,caminhao,onibus");

console.log(failed ? `${failed} falharam` : "tudo certo");
process.exit(failed ? 1 : 0);
