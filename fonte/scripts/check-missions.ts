// Confere as missões novas em cada tamanho: as regras próprias e se o primeiro dia dá para vencer. Rode com: npm run check:missions
import "./mode";
import { PLAY, type Cls, type Height } from "../src/highway/levels";
import { MISSIONS } from "../src/highway/missions";
import { Net } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";
import { withPairs } from "./pairs";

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
const port = (c: Cls): Step[] => [[-136, -18, -20, -18, c], [-20, -92, -20, -18, c], [-20, -18, 70, 20, "avenida~3-3" as Cls], [70, 20, 136, -44, c], [70, 20, 136, 62, c]];
const camp: Step[] = [[-50, -92, -40, -46, A], [-136, -50, -40, -46, A], [-40, -46, -20, 48, A3], [-20, 48, -20, 92, A], [-20, 48, 136, 48, A]];
const ouro: Step[] = [[-40, -92, -80, -40, A], [-136, -26, -80, -40, A], [-80, -40, -80, 44, A3], [-80, 44, -40, 92, A], [-80, 44, 44, 50, A], [44, 50, 136, 14, A]];
const negro: Step[] = [[-50, -92, -20, -55, A], [136, -64, -20, -55, A], [-20, -55, 20, 55, A3], [20, 55, 20, 92, A], [-136, 70, 20, 55, A]];
/** `p` é o x da faixa plana entre o maciço e a baía, nas medidas do mapa fácil. */
const rioSteps = (p: number): Step[] => [[-136, -66, -80, -55, A], [-80, -55, -30, -55, A], [-30, -92, -30, -55, A], [-30, -55, p, -12, A3], [p, -12, p, 48, A3], [-136, 80, -40, 66, A], [-40, 66, p, 48, A], [p, 48, 136, 30, A3]];
const LAYOUTS: Record<string, { k: number; steps: Step[] }> = {
  "facil serra-do-mar": { k: 1, steps: [...s2(A).slice(0, -1), [60, -70.2, 120, 74.6, A, -1]] },
  "facil baixada-santista": { k: 2, steps: bay(A, A3) },
  "medio serra-do-mar": { k: 1, steps: [...scale(...M, s2(A)), [86, -137, 62, -93, A]] },
  "medio baixada-santista": { k: 2, steps: [...scale(...M, bay(A, A3)), [-206, -60, -110, -44, A]] },
  "dificil serra-do-mar": { k: 1, steps: [...scale(...D, s2(A)), [120, -207, 120, -138, A], [-160, -207, -160, -138, A], [-120, 207, -120, 134, A], [-215, -145, -215, 147, A, -1]] },
  "dificil baixada-santista": { k: 2, steps: [[-180, -184, -120, 60, A], [-272, 108, -120, 60, A], [-120, 60, 140, 60, A3], [140, 60, 272, 112, A], [140, 60, 210, -40, A], [210, -40, 272, -124, A], [210, -207, 240, -82, A], [-60, -207, -60, -40, A], [-60, -40, 210, -40, A], [-296, -96, -163, -110, A], [-145, -40, -60, -40, A]] },
  "facil brasilia": { k: 3, steps: [[-40, -92, -40, -30, A], [-40, -30, -40, 30, A3], [-40, 30, -40, 92, A], [-136, -34, -40, -30, A], [-40, 30, 136, 28, A]] },
  "facil pantanal": { k: 4, steps: [[-136, 48, -34, 46, A3], [-34, 46, -30, 92, A], [-34, 46, 4, 6, A], [-20, -92, 4, 6, A], [4, 6, 136, 10, A]] },
  "facil paranagua": { k: 5, steps: port(A) },
  "facil manaus": { k: 6, steps: negro },
  "medio paranagua": { k: 5, steps: [...scale(...M, port(A)), [-206, 82, -120, 40, A], [-120, 40, -110, -25, A]] },
  "medio manaus": { k: 6, steps: [...scale(...M, negro), [120, 137, 110, 70, A], [110, 70, 29, 77, A]] },
  "dificil paranagua": { k: 5, steps: [...scale(...D, port(A)), [-200, -207, -120, -150, A], [-120, -150, -110, -36, A], [-296, 104, -220, 96, A], [-220, 96, -200, -36, A], [-130, 207, -90, 100, A], [-90, 100, -110, -36, A]] },
  "dificil manaus": { k: 6, steps: [[-100, -184, -40, -110, A3], [272, -128, 60, -110, A], [60, -110, -40, -110, A3], [-40, -110, 40, 110, A3], [40, 110, 40, 184, A3], [-272, 140, 40, 110, A], [-220, -207, -100, -184, A], [150, -207, 150, -118, A], [150, 207, 140, 130, A], [140, 130, 40, 110, A]] },
  "medio brasilia": { k: 3, steps: [[-57.5, -128, -57.5, -47, A], [-195.5, -47, -57.5, -47, A], [-57.5, -47, -57.5, 55, A3], [-57.5, 55, -57.5, 128, A], [-206, 68, -57.5, 55, A], [-57.5, 55, 195.5, 39, A]] },
  "medio pantanal": { k: 4, steps: [[-195.5, 67, -150, 66, A], [-206, -74, -150, 66, A], [-150, 66, -49, 66, A], [-49, 66, -43, 128, A], [-49, 66, 6, 8, A], [-29, -128, 6, 8, A], [6, 8, 195.5, 14, A]] },
  "dificil brasilia": { k: 3, steps: [[-80, -184, -80, -68, A], [-272, -68, -80, -68, A], [-80, -68, -80, 80, A3], [-80, 80, -80, 184, A], [-296, 104, -80, 80, A], [-80, 80, 220, 56, A], [296, -104, 220, 56, A], [230, 207, 220, 56, A], [220, 56, 272, 56, A]] },
  "dificil pantanal": { k: 4, steps: [[-272, 96, -160, 94, A], [-160, 94, -68, 92, A3], [-296, -104, -230, 10, A], [-230, 10, -160, 94, A], [-140, 207, -160, 94, A], [-68, 92, -60, 184, A], [-68, 92, 8, 12, A3], [-40, -184, 8, 12, A], [8, 12, 190, 18, A], [296, -124, 190, 18, A], [190, 18, 272, 20, A]] },
  "facil campinas": { k: 7, steps: camp },
  "facil ouro-preto": { k: 8, steps: ouro },
  "medio campinas": { k: 7, steps: [...scale(...M, camp), [-206, 68, -28.75, 66.8, A]] },
  "medio ouro-preto": { k: 8, steps: [...scale(...M, ouro), [-206, 68, -115, 61.2, A]] },
  "dificil campinas": { k: 7, steps: [...scale(...D, camp).map((s, i) => (i === 4 ? ([...s.slice(0, 4), A3] as unknown as Step) : s)), [296, -104, 272, 96, A], [-296, 104, -40, 96, A], [240, 207, 272, 96, A]] },
  "dificil ouro-preto": { k: 8, steps: [...scale(...D, ouro), [296, -114, 272, 28, A], [-296, 104, -160, 88, A], [230, -207, 220, -40, A], [220, -40, 272, 28, A]] },
  "facil rio-de-janeiro": { k: 9, steps: rioSteps(22) },
  "medio rio-de-janeiro": { k: 9, steps: [...scale(...M, rioSteps(32)), [-96, -137, -115, -76.5, A]] },
  "dificil rio-de-janeiro": { k: 9, steps: [...scale(...D, rioSteps(40)), [296, -112, 272, 60, A], [-130, -207, -160, -110, A], [-296, 90, -80, 132, A, 0, "curva"]] },
};

for (const [name, { k, steps }] of Object.entries(LAYOUTS)) {
  if (!name.startsWith(`${PLAY} `)) continue;
  const { id, level } = MISSIONS[k];
  const { net, failed: stuck } = withPairs(level, (net, at) => {
    const failed: string[] = [];
    for (const [x, z, X, Z, cls, height, shape] of steps) {
      const a = net.snap(at({ x, z }));
      const plan = net.plan(a, net.snap(at({ x: X, z: Z }), a), cls as Cls, (height ?? 0) as Height, shape ?? "reta");
      if (!plan.ok || !net.build(plan)) failed.push(`${x},${z} a ${X},${Z}: ${plan.why}`);
    }
    return failed;
  });
  check(`${id}: constrói a obra`, !stuck.length, stuck.join(" "));
  for (const n of net.nodes.values()) if (net.isJunction(n)) { n.green = [14, 10]; net.preset(n, level.noSignals ? "preferencia" : "semaforo"); }
  const game = new Traffic(net, level);
  game.day = level.days[0];
  check(`${id}: todas as viagens têm caminho`, game.start(), game.missing() ?? "");
  while (game.phase === "pico") game.step(1 / 30);
  if (level.rails) check(`${id}: a cancela segura os carros na passagem do trem`, game.railDelay > 0, `${game.railDelay.toFixed(0)} s de espera somada`);
  check(`${id}: dá para segurar o primeiro dia dentro do orçamento`, game.phase === "venceu" && net.spent <= level.budget, `${game.phase} ${game.lostAt ?? ""} ${game.clock.toFixed(0)} s, espera ${game.meanWait.toFixed(1)} s, obra ${net.spent} de ${level.budget}`);
}

const [, serra, santista, , pantanal] = MISSIONS.map((m) => new Net(m.level));
const over = serra.plan({ kind: "free", p: { x: 60, z: -60 } }, { kind: "free", p: { x: 60, z: 60 } }, "rua", 0, "reta");
check("rua não passa por cima da serra", !over.ok && over.why.includes("serra"), over.why);
const deck = serra.plan({ kind: "free", p: { x: 60, z: -100 } }, { kind: "free", p: { x: 60, z: 100 } }, "rua", 1, "reta");
check("elevado também não", !deck.ok && deck.why.includes("serra"), deck.why);
if (PLAY === "facil") {
  const cross = (z: number) => santista.plan(santista.snap({ x: -60, z }), santista.snap({ x: 70, z }), "rua", 0, "reta");
  check("a primeira travessia do canal é aceita", santista.build(cross(30)));
  check("a segunda é recusada", cross(-40).why.includes("travessia"), cross(-40).why);
}
const lake = MISSIONS[4].level.reserves![0];
const through = (height: Height) => pantanal.plan({ kind: "free", p: { x: lake.x, z: lake.z - lake.r - 56 } }, { kind: "free", p: { x: lake.x, z: lake.z + lake.r + 56 } }, "rua", height, "reta");
check("a área alagada recusa rua", through(0).why.includes("alagada"), through(0).why);
check("e recusa túnel", through(-1).why.includes("alagada"), through(-1).why);
if (PLAY === "facil") check("mas aceita viaduto", through(1).ok, through(1).why);
const campinas = new Net(MISSIONS[7].level);
const across = (x: number, z0: number, z1: number, height: Height) => campinas.plan({ kind: "free", p: { x, z: z0 } }, { kind: "free", p: { x, z: z1 } }, "rua", height, "reta");
check("o trem aceita passagem de nível", across(20, -60, 60, 0).ok, across(20, -60, 60, 0).why);
check("aceita viaduto e túnel por baixo", across(20, -80, 80, 1).ok && across(20, -80, 80, -1).ok, `${across(20, -80, 80, 1).why} ${across(20, -80, 80, -1).why}`);
check("recusa ponta de via junto ao trilho", across(20, -60, 16, 0).why.includes("trilho"), across(20, -60, 16, 0).why);
const tombada = new Net(MISSIONS[8].level).plan({ kind: "free", p: { x: 90, z: -80 } }, { kind: "free", p: { x: 90, z: 80 } }, "rua", 1, "reta");
check("cidade tombada recusa viaduto", !tombada.ok && tombada.why.includes("viaduto"), tombada.why);
if (failed) process.exit(1);
