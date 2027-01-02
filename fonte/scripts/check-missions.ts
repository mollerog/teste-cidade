// Confere as missões novas em cada tamanho: as regras próprias e se o primeiro dia dá para vencer. Rode com: npm run check:missions
import "./mode";
import { PLAY, type Cls, type Height } from "../src/highway/levels";
import { MISSIONS } from "../src/highway/missions";
import { Net } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";

declare const process: { exit(code: number): void };
let failed = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => {
  console.log(ok ? "ok   " : "FALHA", `${PLAY}: ${name}`, extra);
  failed += +!ok;
};

type Step = [number, number, number, number, Cls, Height?, ("reta" | "curva")?];
const A = "avenida" as Cls, U = "rua" as Cls, A3 = "avenida~3-3" as Cls;
const scale = (kx: number, kz: number, l: Step[]): Step[] => l.map(([a, b, c, d, ...r]) => [a * kx, b * kz, c * kx, d * kz, ...r] as Step);
const M = [230 / 160, 160 / 115] as const, D = [2, 2] as const;
const s2 = (c: Cls): Step[] => [[-136, -76, -22, -62, c], [-22, -62, 136, -78, c], [-136, 78, -22, 62, c], [-22, 62, 136, 76, c], [-22, -62, -22, 62, c], [90, -71, 90, 71, A, -1]];
const bay = (c: Cls, b: Cls): Step[] => [[-90, -92, -60, 30, c], [-136, 54, -60, 30, c], [-60, 30, 70, 30, b], [70, 30, 136, 56, c], [70, 30, 120, -46, c], [120, -46, 136, -62, c]];
const LAYOUTS: Record<string, { k: number; steps: Step[] }> = {
  "facil serra-do-mar": { k: 1, steps: s2(A) },
  "facil baixada-santista": { k: 2, steps: bay(A, A3) },
  "medio serra-do-mar": { k: 1, steps: [...scale(...M, s2(A)), [86, -137, 62, -93, A]] },
  "medio baixada-santista": { k: 2, steps: [...scale(...M, bay(A, A3)), [-206, -60, -110, -44, A]] },
  "dificil serra-do-mar": { k: 1, steps: [...scale(...D, s2(A)), [120, -207, 120, -138, A], [-160, -207, -160, -138, A], [-120, 207, -120, 134, A], [-215, -145, -215, 147, A, -1]] },
  "dificil baixada-santista": { k: 2, steps: [[-180, -184, -120, 60, A], [-272, 108, -120, 60, A], [-120, 60, 140, 60, A3], [140, 60, 272, 112, A], [140, 60, 210, -40, A], [210, -40, 272, -124, A], [210, -207, 240, -82, A], [-60, -207, -60, -40, A], [-60, -40, 210, -40, A], [-296, -96, -163, -110, A], [-145, -40, -60, -40, A]] },
};

for (const [name, { k, steps }] of Object.entries(LAYOUTS)) {
  if (!name.startsWith(`${PLAY} `)) continue;
  const { id, level } = MISSIONS[k];
  const net = new Net(level);
  for (const [x, z, X, Z, cls, height, shape] of steps) {
    const a = net.snap({ x, z });
    const plan = net.plan(a, net.snap({ x: X, z: Z }, a), cls as Cls, (height ?? 0) as Height, shape ?? "reta");
    if (!plan.ok || !net.build(plan)) check(`${id}: constrói ${x},${z} a ${X},${Z}`, false, plan.why);
  }
  for (const n of net.nodes.values()) if (net.isJunction(n)) { n.green = [14, 10]; net.preset(n, "semaforo"); }
  const game = new Traffic(net, level);
  game.day = level.days[0];
  check(`${id}: todas as viagens têm caminho`, game.start(), game.missing() ?? "");
  while (game.phase === "pico") game.step(1 / 30);
  check(`${id}: dá para segurar o primeiro dia dentro do orçamento`, game.phase === "venceu" && net.spent <= level.budget, `${game.phase} ${game.clock.toFixed(0)} s, espera ${game.meanWait.toFixed(1)} s, obra ${net.spent} de ${level.budget}`);
}

const [, serra, santista] = MISSIONS.map((m) => new Net(m.level));
const over = serra.plan({ kind: "free", p: { x: 60, z: -60 } }, { kind: "free", p: { x: 60, z: 60 } }, "rua", 0, "reta");
check("rua não passa por cima da serra", !over.ok && over.why.includes("serra"), over.why);
const deck = serra.plan({ kind: "free", p: { x: 60, z: -100 } }, { kind: "free", p: { x: 60, z: 100 } }, "rua", 1, "reta");
check("elevado também não", !deck.ok && deck.why.includes("serra"), deck.why);
if (PLAY === "facil") {
  const cross = (z: number) => santista.plan(santista.snap({ x: -60, z }), santista.snap({ x: 70, z }), "rua", 0, "reta");
  check("a primeira travessia do canal é aceita", santista.build(cross(30)));
  check("a segunda é recusada", cross(-40).why.includes("travessia"), cross(-40).why);
}
if (failed) process.exit(1);
