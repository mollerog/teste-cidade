// Confere as regras do jogo sem abrir a tela. Rode com: npm run check
import { LEVELS, type Cls, type Height } from "../src/highway/levels";
import { shapeOf } from "../src/highway/junction";
import { Net, type Mode } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";

const level = LEVELS[0];
let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  console.log(ok ? "ok   " : "FALHA", name, extra);
  failed += +!ok;
};
type Step = [number, number, number, number, Cls, Height?];
const plan = (net: Net, [x, z, X, Z, cls, height]: Step) => {
  const a = net.snap({ x, z });
  return net.plan(a, net.snap({ x: X, z: Z }, a), cls, height ?? 0);
};
function build(steps: Step[]) {
  const net = new Net(level);
  for (const s of steps) if (!net.build(plan(net, s))) throw new Error(`não construiu ${s}: ${plan(net, s).why}`);
  return net;
}
const junctions = (net: Net) => [...net.nodes.values()].filter((n) => net.isJunction(n));
const set = (net: Net, mode: Mode, green: [number, number] = [16, 12]) => junctions(net).forEach((n) => { n.green = green; net.preset(n, mode); });
function run(net: Net, day: number) {
  const t = new Traffic(net, level);
  t.day = level.days[day];
  if (!t.start()) throw new Error("sem caminho");
  let crash = 0;
  for (let i = 0; t.phase === "pico"; i++) {
    t.step(1 / 30);
    if (i % 5) continue;
    const at = t.cars.map((c) => t.spot(c, c.len / 2));
    for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) {
      if (Math.abs(at[a].y - at[b].y) < 3 && Math.hypot(at[a].p.x - at[b].p.x, at[a].p.z - at[b].p.z) < 1.3) crash++;
    }
  }
  return { t, crash, text: `${t.phase} ${t.clock.toFixed(0)} s, ${t.served}/${t.entered}, espera ${t.meanWait.toFixed(1)}, estrelas ${t.stars(level.budget)}` };
}
const T = (cls: Cls): Step[] => [[-136, -50, 0, -34, cls], [0, -34, 136, -62, cls], [-30, 92, -30, -38, cls]];
const triangle: Step[] = [[-136, -50, 0, -34, "avenida"], [0, -34, 136, -62, "avenida"], [-30, 92, -84, -44, "avenida"], [-30, 92, 55, -46, "rua"]];

// ---- Dificuldade ----
const lazy = build(T("rua"));
check("T de rua sem placa perde no dia útil", run(lazy, 1).t.phase === "perdeu");
const mid = build(T("avenida"));
set(mid, "semaforo", [20, 14]);
check("T de avenida passa no domingo e perde no dia útil", run(mid, 0).t.phase === "venceu" && run(mid, 1).t.phase === "perdeu");
const good = build(triangle);
// Ponta de São Paulo, lado de Osasco e lado de Guarulhos.
const [, west, east] = junctions(good).sort((a, b) => b.z - a.z || a.x - b.x);

for (const n of junctions(good)) { n.green = [12, 8]; net4(n.id); }
function net4(id: number) {
  const n = good.nodes.get(id)!;
  good.preset(n, n === west || n === east ? "semaforo" : "preferencia");
}
const a = run(good, 0);
const b = run(good, 0);
check("três ligações seguram o domingo", a.t.phase === "venceu", a.text);
check("mesma obra, mesmo resultado", a.t.served === b.t.served && a.t.delay === b.t.delay);
check("nenhuma batida", a.crash + run(mid, 2).crash + run(good, 2).crash === 0);

// ---- Cortar a travessia de um T ----
const cut = build(T("avenida"));
const [n] = junctions(cut);
for (const r of cut.routesAt(n).filter((r) => r.turn === "esquerda")) cut.toggleRoute(n, r.key, r.outKey);
const shape = shapeOf(cut, n);
const side = cut.armsOf(n.id).find((arm) => arm.dir.z > 0.8)!;
check("sem travessia, só quem entra espera", shape.soft && [...shape.busy].every((k) => k.startsWith(`${side.edge.id}`)), [...shape.busy]);
check("o eixo da via fica fechado", shape.through.length === 1);
check("avisa o caminho que faltou", new Traffic(cut, level).missing() !== null);

// ---- Semáforo, fases e poste ----
const sig = build(T("avenida"));
const [s] = junctions(sig);
sig.preset(s, "semaforo");
const key = sig.lanesIn(s)[0].key;
const before = sig.timesOf(s, key);
check("tempo aberto mais fechado dá o ciclo", before.verde + before.amarelo + before.vermelho === sig.cycleOf(s), before);
sig.editPhases(s, (l) => [...l, { green: 9, open: [key] }]);
check("fase nova soma tempo aberto", sig.timesOf(s, key).verde > before.verde, sig.timesOf(s, key));
const arm = sig.armsOf(s.id)[0];
sig.moveStop(s, arm, 12, true);
check("poste recua a linha de parada", sig.stopOf(s.id, arm).back === 12 && sig.stopOf(s.id, arm).left);
const copy = new Net(level);
copy.load(sig.save());
check("salvar e abrir mantém os ajustes", JSON.stringify(copy.save()) === JSON.stringify(sig.save()));
sig.build(plan(sig, [-90, -46, -60, 60, "rua", 1]));
const after = sig.nodes.get(s.id)!;
check("cruzamento novo ao lado não apaga os ajustes", after.custom?.phases?.length === 3 && Object.keys(after.stop ?? {}).length === 1);

// ---- Mão única, níveis e troca ----
// Trevo: as alças de São Paulo são de mão única e uma passa por cima da outra via.
const ramp = new Net(level);
for (const p of [[-136, -50, 0, -34, "avenida"], [0, -34, 136, -62, "avenida"]] as Step[]) ramp.build(plan(ramp, p));
ramp.build(plan(ramp, [-30, 92, 76, -46, "rua-unica"]));
check("só ida não basta", new Traffic(ramp, level).missing()?.join() === "guarulhos,sp", new Traffic(ramp, level).missing());
const one = [...ramp.edges.values()].find((e) => e.cls === "rua-unica")!;
const start = one.a;
check("trocar de novo inverte a mão", ramp.swap(one.id, "rua-unica") === "" && ramp.edges.get(one.id)!.b === start);
check("troca muda tipo e custo", ramp.swap(one.id, "avenida-tripla") === "" && ramp.edges.get(one.id)!.cost > one.cost);
const over = new Net(level);
over.build(plan(over, [-136, -50, 0, -34, "avenida"]));
const price = ([1, 2, 3] as Height[]).map((h) => plan(over, [-60, -100, -60, 90, "rua", h]));
check("elevado passa por cima sem abrir cruzamento", price.every((p) => p.ok) && over.build(price[0]) && junctions(over).length === 0, price.map((p) => p.why || p.cost));
const dug = new Net(level);
check("dois túneis na mesma profundidade não se cruzam", dug.build(plan(dug, [-75, -100, 25, 70, "rua", -1])) && !plan(dug, [45, -100, -55, 72, "rua", -1]).ok && plan(dug, [45, -100, -55, 72, "rua", -2]).ok, [plan(dug, [45, -100, -55, 72, "rua", -1]).why, plan(dug, [45, -100, -55, 72, "rua", -2]).why]);

// ---- Obra ----
const site = new Net(level);
check("recusa obra fora da área", plan(site, [136, -62, 158, -112, "rua"]).why !== "");
check("recusa passar por cima do bairro", plan(site, [-60, -76, 60, -76, "rua"]).why !== "");
site.build(plan(site, [-136, -50, 0, -34, "avenida"]));
const spent = site.spent;
const road = [...site.edges.values()].find((e) => !e.fixed)!;
check("demolir devolve o dinheiro", spent > 0 && site.erase(road.id) && site.spent === 0);

console.log(failed ? `${failed} falharam` : "tudo certo");
process.exit(failed ? 1 : 0);
