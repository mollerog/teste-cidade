import { Sim } from "../src/game/engine.ts";

const sim = new Sim();
if (sim.phase !== "brief") {
  throw new Error("A fase deveria abrir no briefing.");
}
sim.dismissBrief();
const refused = sim.tryStart();
if (refused || sim.phase !== "build") {
  throw new Error("A largada deveria ser recusada com as vias ainda soltas.");
}
if (!sim.note.includes("ligad")) {
  throw new Error(`Mensagem inesperada: ${sim.note}`);
}

sim.cls = "street";
sim.elev = 0;
sim.commit([
  { x: 392, y: 226 },
  { x: 414, y: 530 },
]);
sim.commit([
  { x: 414, y: 530 },
  { x: 818, y: 362 },
]);

if (!sim.allConnected()) {
  throw new Error(`Ainda desligado: ${sim.disconnectedPlaces().join(", ")}`);
}

const started = sim.tryStart();
if (!started || sim.phase !== "run") {
  throw new Error("A largada deveria abrir com a malha ligada.");
}

for (let i = 0; i < 60 * 25; i++) sim.step(1 / 60);

if (sim.arrived < 3) {
  throw new Error(`Poucas chegadas: ${sim.arrived}`);
}

const loads = sim.hud().places.map((p) => `${p.name}:${p.band}:${p.load.toFixed(2)}`);
console.log("ok", { arrived: sim.arrived, cars: sim.cars.length, loads, spent: sim.spent });
