import { Crossing, linkCurve, type Mode } from "../src/cruzamento/sim";

function play(mode: Mode, green = { avenida: 18, rua: 12 }, seed = 7, jx = 0) {
  const g = new Crossing(seed);
  if (!g.connect("norte", jx) || !g.connect("sul", jx)) throw new Error("não ligou");
  g.mode = mode;
  g.green = green;
  g.start();
  let hits = 0;
  while (g.phase === "pico") {
    g.step(1 / 30);
    // Colisão: centros de dois carros liberados, de origens diferentes, a menos de 1,5 m.
    const inside = g.cars.filter((c) => c.go && c.s - c.len / 2 < c.move.exit);
    for (const a of inside) for (const b of inside) {
      if (a.id >= b.id || a.move.from === b.move.from) continue;
      const p = a.move.path.at(a.s - a.len / 2);
      const q = b.move.path.at(b.s - b.len / 2);
      if (Math.hypot(p.x - q.x, p.z - q.z) < 1.5) hits++;
    }
  }
  return { mode, green: `${green.avenida}/${green.rua}`, seed, fim: g.phase, em: Math.round(g.clock), onde: g.lostAt ?? "-", passaram: g.served, espera: +g.meanWait.toFixed(1), colisoes: hits };
}

const rows = (["livre", "preferencia", "pare"] as Mode[]).map((m) => play(m));
for (const [avenida, rua] of [[18, 12], [18, 18], [20, 24], [35, 8], [8, 35]]) rows.push(play("semaforo", { avenida, rua }));
for (const jx of [-20, 20]) rows.push(play("semaforo", { avenida: 18, rua: 18 }, 7, jx));
console.table(rows);

const fim = (i: number, quer: string) => {
  if (rows[i].fim !== quer) throw new Error(`${rows[i].mode} ${rows[i].green}: esperava ${quer}, deu ${rows[i].fim}`);
};
if (rows.some((r) => r.colisoes)) throw new Error("Carros se atravessaram.");
for (const i of [0, 1, 2, 6]) fim(i, "perdeu");
for (const i of [4, 5]) fim(i, "venceu");
if (JSON.stringify(play("pare")) !== JSON.stringify(play("pare"))) throw new Error("A mesma malha deu resultados diferentes.");

const g = new Crossing();
if (g.start()) throw new Error("Largou sem as ruas ligadas.");
if (linkCurve("sul", -34).ok || g.connect("sul", -34)) throw new Error("Aceitou curva fechada demais.");
if (!g.connect("norte", 5) || !g.connect("sul", -10) || g.jx !== 5) throw new Error("A segunda rua deveria grudar no cruzamento.");
if (!g.undo() || g.ready || g.jx !== 5 || !g.undo() || g.jx !== null) throw new Error("Desfazer falhou.");
console.log("ok");
