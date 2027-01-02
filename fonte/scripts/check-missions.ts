import "./mode";
import { BUILD, PLAY, type Cls, type Height } from "../src/highway/levels";
import { MISSIONS } from "../src/highway/missions";
import { Net } from "../src/highway/net";
import { Traffic } from "../src/highway/traffic";
declare const process: { exit(code: number): void; argv: string[] };
type Step = [number, number, number, number, Cls, Height?];
const K = { x: BUILD.x / 160, z: BUILD.z / 115 };
function attempt(name: string, k: number, steps: Step[], setup?: (net: Net) => void) {
  const { level } = MISSIONS[k];
  const net = new Net(level);
  for (const [x, z, X, Z, cls, h] of steps) {
    const a = net.snap({ x, z });
    const p = net.plan(a, net.snap({ x: X, z: Z }, a), cls, h ?? 0, "reta");
    if (!p.ok || !net.build(p)) return console.log(name, "não construiu", x, z, X, Z, cls, p.why);
  }
  for (const n of net.nodes.values()) if (net.isJunction(n)) { n.green = [14, 10]; net.preset(n, "semaforo"); }
  setup?.(net);
  const t = new Traffic(net, level);
  const miss = t.missing();
  if (miss) return console.log(name, "falta", miss);
  for (const d of level.days) {
    t.day = d; t.start();
    while (t.phase === "pico") t.step(1 / 30);
    console.log(PLAY, name, d.name, t.phase, t.clock.toFixed(0), `${t.served}/${t.entered}`, "espera", t.meanWait.toFixed(1), "obra", net.spent, "de", level.budget, "estrelas", t.stars(level.budget), t.lostAt ?? "");
  }
}
console.log(K);

const [W, E] = [-136, 136];
const base = (c: Cls): Step[] => [[W, -76, -22, -62, c], [-22, -62, E, -78, c], [W, 78, -22, 62, c], [-22, 62, E, 76, c], [-22, -62, -22, 62, c]];
attempt("serra só garganta", 1, base("avenida"));
attempt("serra só garganta, rua", 1, base("rua"));
attempt("serra garganta + túnel oeste", 1, [...base("avenida"), [-100, -71, -100, 73, "avenida", -1]]);
attempt("serra garganta + túnel leste", 1, [...base("avenida"), [90, -71, 90, 71, "rua", -1]]);
attempt("serra 2 túneis", 1, [...base("avenida"), [-100, -71, -100, 73, "avenida", -1], [90, -71, 90, 71, "rua", -1]]);
attempt("serra 2 túneis sem garganta", 1, [...base("avenida").slice(0, 4), [-100, -71, -100, 73, "avenida", -1], [90, -71, 90, 71, "avenida", -1]]);
const bay = (c: Cls, b: Cls): Step[] => [[-90, -92, -60, 30, c], [W, 54, -60, 30, c], [-60, 30, 70, 30, b], [70, 30, E, 56, c], [70, 30, 120, -46, c], [120, -46, E, -62, c]];
attempt("canal rua", 2, bay("rua", "rua"));
attempt("canal avenida", 2, bay("avenida", "avenida"));
attempt("canal avenida 3-3", 2, bay("avenida", "avenida~3-3"));
attempt("canal avenida + atalhos", 2, [...bay("avenida", "avenida~3-3"), [-84, -70, -100, 46, "avenida"], [120, 50, 120, -46, "avenida"]]);
