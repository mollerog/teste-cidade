// Confere o mapa de cada dificuldade. Rode com: npm run check:maps
import "./mode";
import { BUILD, LEVELS, PLAY, WORLD, type Cls } from "../src/highway/levels";
import { Path, type V } from "../src/highway/geo";
import { Net, type State } from "../src/highway/net";
import solution from "../src/highway/tutorial-obra.json";
import { Traffic } from "../src/highway/traffic";
import { withPairs } from "./pairs";

declare const process: { exit(code: number): void };
const level = LEVELS[0];
let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  console.log(ok ? "ok   " : "FALHA", `${PLAY}: ${name}`, extra);
  failed += +!ok;
};

const times = (BUILD.x * BUILD.z) / (160 * 115);
check("tamanho do mapa", times === { facil: 1, medio: 2, dificil: 4 }[PLAY as string], `${times}×`);

const empty = new Net(level);
for (const b of level.blocks) {
  check(`bairro em ${Math.round(b.x)},${Math.round(b.z)} no seco, dentro da obra e longe das cidades`,
    !empty.inWater(b, b.r) && Math.abs(b.x) + b.r < BUILD.x && Math.abs(b.z) + b.r < BUILD.z &&
    level.places.every((p) => new Path(p.line).nearest(b).d > b.r + 16) && level.blocks.every((o) => o === b || Math.hypot(o.x - b.x, o.z - b.z) > o.r + b.r));
}
for (const p of level.places) {
  const [root, tip] = p.line;
  check(`${p.name} nasce no cenário e termina na obra`, Math.abs(root.x) < WORLD.x && Math.abs(root.z) < WORLD.z && Math.abs(tip.x) < BUILD.x && Math.abs(tip.z) < BUILD.z && !empty.inWater(tip, 8));
}

// As três ligações de sempre, esticadas para o tamanho do mapa.
const tip = (id: string) => level.places.find((p) => p.id === id)?.line[1];
const [sp, gru, osa] = ["sp", "guarulhos", "osasco"].map((id) => tip(id)!);
const k = { x: BUILD.x / 160, z: BUILD.z / 115 };
const mid = { x: 0, z: -34 * k.z };
const along = (a: V, t: number) => ({ x: a.x + (mid.x - a.x) * t, z: a.z + (mid.z - a.z) * t });
const roads: [V, (t: number) => V, Cls][] = [
  [osa, () => mid, "avenida"], [mid, () => gru, "avenida"], [sp, (t) => along(osa, 0.38 + t), "avenida"], [sp, (t) => along(gru, 0.6 - t), PLAY === "facil" ? "rua" : "avenida"],
];
// No fácil, a travessa de Guarulhos já é alcançada pela via que sai de São Paulo.
if (PLAY === "facil") roads.splice(1, 1);
// As cidades a mais entram no tronco entre Osasco e Guarulhos.
for (const [id, to, t0] of [["campinas", osa, 0.7], ["fernao", gru, 0.35], ["regis", osa, 0.15], ["santos", gru, 0.15]] as const) {
  const from = tip(id);
  if (from) roads.push([from, (t) => along(to, t0 + t), "avenida"]);
}
// No mapa grande, Santos também chega a São Paulo sem passar pelo tronco.
if (PLAY === "dificil") roads.push([tip("santos")!, (t) => ({ x: sp.x + (along(gru, 0.6).x - sp.x) * (0.3 + t), z: sp.z + (along(gru, 0.6).z - sp.z) * (0.3 + t) }), "avenida"]);
const { net, failed: stuck } = withPairs(level, (net, at) => {
  const failed: string[] = [];
  for (const [a, b, cls] of roads) {
    let why = "";
    // Um encaixe pode cair em cima de um bairro: tenta um pouco mais para o lado.
    const done = [0, 0.05, 0.1, 0.15, 0.2, 0.25].some((t) => {
      const from = net.snap(at(a));
      const plan = net.plan(from, net.snap(at(b(t)), from), cls, 0);
      why = plan.why;
      return net.build(plan);
    });
    if (!done) failed.push(`${Math.round(a.x)},${Math.round(a.z)}: ${why}`);
  }
  return failed;
});
check("dá para construir todas as ligações", !stuck.length, stuck.join(" "));
const hubs = [...net.nodes.values()].filter((n) => net.isJunction(n)).sort((a, b) => b.z - a.z);
hubs.forEach((n, i) => { n.green = [12, 8]; net.preset(n, i && PLAY !== "dificil" ? "semaforo" : "preferencia"); });
for (const day of level.days) {
  const game = new Traffic(net, level);
  game.day = day;
  game.start();
  while (game.phase === "pico") game.step(1 / 30);
  const text = `${game.phase} ${game.clock.toFixed(0)} s, ${game.served} passaram, espera ${game.meanWait.toFixed(1)} s, obra ${net.spent} de ${level.budget}`;
  if (day === level.days[0]) check("dá para segurar o domingo dentro do orçamento", game.phase === "venceu" && net.spent <= level.budget, text);
  else console.log("     ", `${PLAY}: ${day.name}`, text);
}
// A obra pronta do tutorial (tutorial-obra.json) precisa continuar servindo no mapa fácil.
if (PLAY === "facil") {
  const ready = new Net(level);
  const fits = ready.fits(solution as unknown as State);
  if (fits) ready.load(solution as unknown as State);
  check("a obra pronta do tutorial liga as cidades dentro do orçamento", fits && !new Traffic(ready, level).missing() && ready.spent <= level.budget, ready.spent);
}
if (failed) process.exit(1);
