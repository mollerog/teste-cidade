// Confere o mapa de cada dificuldade. Rode com: npm run check:maps
import "./mode";
import { BUILD, LEVELS, PLAY, WORLD, type Cls } from "../src/highway/levels";
import { Path, type V } from "../src/highway/geo";
import { Net } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";

declare const process: { exit(code: number): void };
const level = LEVELS[0];
let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  console.log(ok ? "ok   " : "FALHA", `${PLAY}: ${name}`, extra);
  failed += +!ok;
};

const times = (BUILD.x * BUILD.z) / (160 * 115);
check("tamanho do mapa", times === { facil: 1, medio: 2, dificil: 4 }[PLAY as string], `${times}×`);

const net = new Net(level);
for (const b of level.blocks) {
  check(`bairro em ${Math.round(b.x)},${Math.round(b.z)} no seco, dentro da obra e longe das cidades`,
    !net.inWater(b, b.r) && Math.abs(b.x) + b.r < BUILD.x && Math.abs(b.z) + b.r < BUILD.z &&
    level.places.every((p) => new Path(p.line).nearest(b).d > b.r + 16) && level.blocks.every((o) => o === b || Math.hypot(o.x - b.x, o.z - b.z) > o.r + b.r));
}
for (const p of level.places) {
  const [root, tip] = p.line;
  check(`${p.name} nasce no cenário e termina na obra`, Math.abs(root.x) < WORLD.x && Math.abs(root.z) < WORLD.z && Math.abs(tip.x) < BUILD.x && Math.abs(tip.z) < BUILD.z && !net.inWater(tip, 8));
}

// As três ligações de sempre, esticadas para o tamanho do mapa.
const [sp, gru, osa] = level.places.map((p) => p.line[1]);
const k = { x: BUILD.x / 160, z: BUILD.z / 115 };
const mid = { x: 0, z: -34 * k.z };
const along = (a: V, t: number) => ({ x: a.x + (mid.x - a.x) * t, z: a.z + (mid.z - a.z) * t });
const roads: [V, (t: number) => V, Cls][] = [
  [osa, () => mid, "avenida"], [mid, () => gru, "avenida"], [sp, (t) => along(osa, 0.38 + t), "avenida"], [sp, (t) => along(gru, 0.6 - t), "rua"],
];
for (const [a, b, cls] of roads) {
  let why = "";
  // Um encaixe pode cair em cima de um bairro: tenta um pouco mais para o lado.
  const done = [0, 0.05, 0.1, 0.15, 0.2, 0.25].some((t) => {
    const from = net.snap(a);
    const plan = net.plan(from, net.snap(b(t), from), cls, 0);
    why = plan.why;
    return net.build(plan);
  });
  check("dá para construir a ligação", done, why);
}
const hubs = [...net.nodes.values()].filter((n) => net.isJunction(n)).sort((a, b) => b.z - a.z);
hubs.forEach((n, i) => { n.green = [12, 8]; net.preset(n, i ? "semaforo" : "preferencia"); });
for (const day of level.days) {
  const game = new Traffic(net, level);
  game.day = day;
  game.start();
  while (game.phase === "pico") game.step(1 / 30);
  const text = `${game.phase} ${game.clock.toFixed(0)} s, ${game.served} passaram, espera ${game.meanWait.toFixed(1)} s, obra ${net.spent} de ${level.budget}`;
  if (day === level.days[0]) check("dá para segurar o domingo dentro do orçamento", game.phase === "venceu" && net.spent <= level.budget, text);
  else console.log("     ", `${PLAY}: ${day.name}`, text);
}
if (failed) process.exit(1);
