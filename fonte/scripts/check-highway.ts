// Confere as regras do jogo sem abrir a tela. Rode com: npm run check
import { LEVELS, type Cls, type Height } from "../src/highway/levels";
import { oldMap } from "./old-map";
import { Jam } from "../src/highway/jam";
import { shapeOf } from "../src/highway/junction";
import { MAX_GRADE, Net, rampOf, RISE, spanOf, TIMES, type Mode } from "../src/highway/net";
import { Traffic, type Car } from "../src/highway/traffic";

const level = oldMap;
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

// Quem não cruza nem se junta com ninguém passa direto, mesmo no semáforo.
const lights = build(T("avenida"));
set(lights, "semaforo");
const [tee] = junctions(lights);
// Uma saída por faixa: a da esquerda vira à esquerda ou segue, a da direita segue ou vira à direita.
const every = lights.routesAt(tee);
for (const key of new Set(every.map((r) => r.key))) {
  const arm = every.find((r) => r.key === key)!.from;
  const inner = key.endsWith("0");
  const has = (turn: string) => every.some((r) => r.from === arm && r.turn === turn);
  const turn = inner ? (has("esquerda") ? "esquerda" : "reto") : has("direita") ? "direita" : "reto";
  const options = every.filter((r) => r.key === key && r.turn === turn);
  lights.setRoutes(tee, key, [(options.find((r) => r.outLane === (inner ? 0 : 1)) ?? options[0]).outKey]);
}
const met = new Set(shapeOf(lights, tee).pairs.flat().map((r) => `${r.key}>${r.turn}`));
const loose = lights.routesAt(tee).filter((r) => lights.ruleFor(tee, r.from, r.lane, r.turn) !== "luz");
check("no semáforo fica livre quem não encontra ninguém", loose.length > 0 && loose.every((r) => !met.has(`${r.key}>${r.turn}`)) && lights.routesAt(tee).length - loose.length === met.size, loose.map((r) => r.turn));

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

// ---- Troca de faixa no meio da via ----
{
  /** Solta o trânsito e, quando `pick` acha um carro, faz dele o que `each` mandar até ele chegar. */
  const follow = (net: Net, place: (t: Traffic) => Car | undefined, secs: number, each: (c: Car, t: Traffic) => void = () => {}) => {
    const t = new Traffic(net, { ...level, free: true });
    t.start();
    let car: Car | undefined;
    for (let i = 0; i < 30 * 40 && !car; i++) { t.step(1 / 30); car = place(t); }
    if (!car) throw new Error("nenhum carro serviu");
    for (let i = 0; i < 30 * secs; i++) { each(car, t); t.step(1 / 30); }
    return { t, car };
  };
  const wrong = follow(mid, (t) => {
    for (const c of t.cars) {
      const other = c.seg.row.find((s) => s !== c.seg);
      if (!other || c.conn || c.go || !c.next || c.s < c.len + 2 || c.s > c.seg.path.length - 30) continue;
      // Só serve se a outra faixa não leva aonde ele vai e tem lugar.
      if (other.outs.some((o) => o.to.edge === c.next!.to.edge) || other.cars.some((o) => Math.abs(o.s - c.s) < 20)) continue;
      c.seg.cars.splice(c.seg.cars.indexOf(c), 1);
      const i = other.cars.findIndex((o) => o.s < c.s);
      other.cars.splice(i < 0 ? other.cars.length : i, 0, c);
      c.seg = other;
      c.next = null;
      return c;
    }
  }, 150);
  check("quem está na faixa errada troca e não perde a saída", wrong.car.s < 0 && wrong.t.shifts > 0, [wrong.car.s, wrong.t.shifts]);
  // Um carro quebrado no meio da faixa: quem vem atrás passa pela outra.
  const passed = new Set<Car>();
  const behind = new Set<Car>();
  follow(mid, (t) => t.cars.find((x) => x.seg.from === "osasco" && !x.conn && x.s > 60 && x.seg.row.length > 1), 60, (c) => {
    c.v = 0;
    c.go = false;
    for (const q of c.seg.row) for (const o of q.cars) if (o !== c) {
      if (q === c.seg && o.s < c.s) behind.add(o);
      if (q !== c.seg && o.s > c.s + 5 && behind.has(o)) passed.add(o);
    }
  });
  check("faixa parada no meio da via: os de trás passam pela outra", passed.size > 2, `${passed.size} de ${behind.size}`);
  let worst = 0;
  for (const net of [mid, good]) for (const d of [1, 2]) {
    const t = new Traffic(net, level);
    t.day = level.days[d];
    t.start();
    while (t.phase === "pico") { t.step(1 / 30); for (const c of t.cars) if (!c.next && !c.seg.to && !c.conn) worst = Math.max(worst, c.still); }
  }
  check("ninguém fica preso na faixa errada", worst < 45, `${worst.toFixed(0)} s`);
}

// ---- De quem é a culpa da fila ----
function judge(net: Net, day: number, at = level) {
  const t = new Traffic(net, at);
  const jam = new Jam(net, t);
  t.day = level.days[day];
  t.start();
  jam.begin();
  while (t.phase === "pico") {
    t.step(1 / 30);
    jam.watch(1 / 30);
  }
  return { t, jam, worst: jam.worst(t.lostAt) };
}
const only = judge(lazy, 1);
// O resto é das emendas em que a avenida da cidade estreita para a rua.
check("com um cruzamento só, a culpa é dele", only.worst[0].node === junctions(lazy)[0].id && only.worst[0].share > 0.8, only.worst);
check("a fila pinta a via e a saída livre não", only.jam.strips.some((x) => Math.max(...x.heat) > 0.9) && only.jam.strips.some((x) => Math.max(...x.heat) < 0.3));
check("medir não muda o resultado", only.t.served === run(lazy, 1).t.served && only.t.delay === run(lazy, 1).t.delay);
// Só com viagens de Osasco para Guarulhos ninguém se cruza no T. Depois dele há um semáforo que quase não abre: a fila dele volta por dentro do T.
const choke = build([...T("avenida"), [55, -46, 55, -14, "rua"]]);
const [behind, cause] = junctions(choke).sort((p, q) => p.x - q.x);
const inner = choke.lanesIn(cause).filter((l) => l.arm.dir.x < -0.5).map((l) => l.key);
choke.preset(cause, "semaforo");
choke.editPhases(cause, () => [{ green: 45, open: choke.lanesIn(cause).map((l) => l.key).filter((k) => !inner.includes(k)) }, { green: 4, open: inner }]);
const far = judge(choke, 2, { ...level, demand: [["osasco", "guarulhos", 30]] });
check("fila que atravessa o cruzamento de trás culpa quem a causou", far.t.lostAt === "osasco" && far.worst[0].node === cause.id && far.worst[0].share > 0.8, [far.t.lostAt, far.worst, cause.id, behind.id]);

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
const price = ([1, 2, 3] as Height[]).map((h) => plan(over, h === 1 ? [-60, -110, -60, 90, "rua", h] : h === 2 ? [-145, -100, 140, 60, "rua", h] : [-150, -105, 152, 80, "rua", h]));
check("elevado passa por cima sem abrir cruzamento", price.every((p) => p.ok) && over.build(price[0]) && junctions(over).length === 0, price.map((p) => p.why || p.cost));
const dug = new Net(level);
const deep = (h: Height) => plan(dug, [70, -105, -90, 105, "rua", h]);
check("dois túneis na mesma profundidade não se cruzam", dug.build(plan(dug, [-90, -105, 70, 105, "rua", -1])) && !deep(-1).ok && deep(-2).ok, [deep(-1).why, deep(-2).why]);
check("altura, rampa e custo de cada nível", JSON.stringify(([-3, -2, -1, 1, 2, 3] as Height[]).map((h) => [h * RISE, rampOf(h), TIMES[h]])) === "[[-15,174,7],[-10,124,5],[-5,74,3],[5,66,2],[10,116,3],[15,166,4]]");
const steepest = ([1, 2, 3, -1, -2, -3] as Height[]).map((h) => {
  const path = over.path({ id: -h, a: 0, b: 0, pts: [{ x: -180, z: 0 }, { x: -180 + spanOf(h), z: 0 }], cls: "rua", level: h, cost: 0 });
  let most = 0;
  // Fora da água, que tem a própria lombada.
  const dry = (s: number) => over.river.nearest(path.at(s)).d > level.river.width / 2 + 12;
  for (let s = 0; s < path.length - 0.5; s += 0.5) if (dry(s) && dry(s + 0.5)) most = Math.max(most, Math.abs(over["depthAt"](path, h, s + 0.5) - over["depthAt"](path, h, s)) / 0.5);
  return most;
});
check("nenhuma ponte ou túnel passa da inclinação máxima", steepest.every((g) => g <= MAX_GRADE + 0.002), steepest.map((g) => g.toFixed(3)));
const flat = new Net(level);
check("via menor que as duas rampas é recusada", plan(flat, [-60, -100, -60, spanOf(1) - 102, "rua", 1]).why.startsWith("Elevado curto") && plan(flat, [-60, -100, -60, spanOf(-1) - 102, "rua", -1]).why.startsWith("Túnel curto"));
flat.build(plan(flat, [-136, -50, 0, -34, "avenida"]));
const edge = (h: Height) => plan(flat, [-60, -85, -60, 60, "rua", h]).why;
check("no meio da rampa não passa por cima nem por baixo", edge(1).includes("rampa") && edge(-1).includes("rampa"), [edge(1), edge(-1)]);
const old = new Net(level);
old.build(plan(old, [-60, -100, -60, 90, "rua", 1]));
const made = [...old.edges.values()].find((e) => e.level === 1)!;
made.pts = [{ x: -60, z: -100 }, { x: -60, z: -10 }];
check("elevado salvo com rampa antiga ainda chega em cima", Math.abs(old.heightAt(old.path({ ...made, id: -1 }), 1, 45) - RISE) < 0.05);

// ---- Obra ----
const site = new Net(level);
check("recusa obra fora da área", plan(site, [136, -62, 158, -112, "rua"]).why !== "");
check("recusa passar por cima do bairro", plan(site, [-60, -76, 60, -76, "rua"]).why !== "");
site.build(plan(site, [-136, -50, 0, -34, "avenida"]));
const spent = site.spent;
const road = [...site.edges.values()].find((e) => !e.fixed)!;
check("demolir devolve o dinheiro", spent > 0 && site.erase(road.id) && site.spent === 0);

// ---- Imprevistos ----
{
  check("domingo sem imprevistos, dia útil com carro quebrado, véspera com os dois", level.days.map((d) => `${+!!d.crash}${+!!d.rain}`).join() === "00,10,11");
  const t = new Traffic(good, level);
  t.day = level.days[2];
  const seen: string[] = [];
  t.onEvent = (e) => seen.push(e);
  t.start();
  let moved = 0;
  let crash = 0;
  for (let i = 0; t.phase === "pico"; i++) {
    t.step(1 / 30);
    const b = t.broken;
    if (b && b.left < 20) moved = Math.max(moved, b.car.v);
    if (i % 5) continue;
    const at = t.cars.map((c) => t.spot(c, c.len / 2));
    for (let a = 0; a < at.length; a++) for (let q = a + 1; q < at.length; q++) {
      if (Math.abs(at[a].y - at[q].y) < 3 && Math.hypot(at[a].p.x - at[q].p.x, at[a].p.z - at[q].p.z) < 1.3) crash++;
    }
  }
  check("chove e um carro quebra na véspera", seen.includes("chuva") && seen.includes("quebrou"), [seen, t.phase, t.clock.toFixed(0)]);
  check("carro quebrado fica parado e ninguém bate nele", moved === 0 && crash === 0, [moved, crash]);
  const free = new Traffic(good, { ...level, free: true });
  free.day = level.days[2];
  const got: string[] = [];
  free.onEvent = (e) => got.push(e);
  free.start();
  for (let i = 0; i < 30 * 120; i++) free.step(1 / 30);
  check("no Sandbox nada acontece sozinho", !got.length);
  check("no Sandbox o jogador quebra um carro e faz chover", free.breakdown() && !free.breakdown() && free.shower() && !free.shower());
  for (let i = 0; i < 30 * 61; i++) free.step(1 / 30);
  check("o guincho leva o carro e a chuva passa", !free.broken && got.includes("guincho") && got.includes("sol"), got);
}

console.log(failed ? `${failed} falharam` : "tudo certo");
process.exit(failed ? 1 : 0);
