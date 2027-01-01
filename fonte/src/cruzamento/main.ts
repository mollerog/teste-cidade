import "./style.css";
import { ARM_NAMES, BOARD, Crossing, PEAK, STUBS, type ArmId, type Mode } from "./sim";
import { View } from "./scene";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const game = new Crossing();
const ARMS: ArmId[] = ["oeste", "leste", "norte", "sul"];
const SPOT: Record<ArmId, [number, number]> = {
  oeste: [-BOARD.x + 22, 0],
  leste: [BOARD.x - 22, 0],
  norte: [STUBS.norte[1].x, STUBS.norte[1].z],
  sul: [STUBS.sul[1].x, STUBS.sul[1].z],
};
const MODE_HELP: Record<Mode, string> = {
  livre: "Sem placa: passa primeiro quem vem da direita.",
  preferencia: "A avenida passa direto. As ruas cedem a vez e entram quando há espaço.",
  pare: "As ruas param sempre, mesmo com a avenida vazia.",
  semaforo: "Avenida e ruas se revezam. Ajuste o verde de cada uma, até durante o pico.",
};

let view: View;
try {
  view = new View($<HTMLCanvasElement>("mapa"), game);
} catch (error) {
  $("falha").hidden = false;
  throw error;
}

let speed = 1;
let noteUntil = 0;
const note = (text: string, seconds = 4) => {
  $("nota").textContent = text;
  noteUntil = performance.now() + seconds * 1000;
};
view.onNote = (text) => note(text, 6);
view.onBuild = (side, x) => {
  if (!game.connect(side, x)) return note("Não dá para ligar aqui.");
  view.refresh();
  note(game.ready ? "Cruzamento pronto. Escolha a sinalização e solte o trânsito." : "Rua ligada. Falta a do outro lado.", 6);
  draw();
};

const tags = Object.fromEntries(
  ARMS.map((arm) => {
    const el = document.createElement("div");
    el.className = "lugar";
    const name = document.createElement("b");
    name.textContent = ARM_NAMES[arm];
    const bar = document.createElement("i");
    const fill = document.createElement("s");
    bar.append(fill);
    el.append(name, bar);
    $("lugares").append(el);
    return [arm, { el, fill }];
  }),
) as unknown as Record<ArmId, { el: HTMLElement; fill: HTMLElement }>;

function setMode(mode: Mode) {
  game.mode = mode;
  view.refresh();
  draw();
}

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-modo]")) b.onclick = () => setMode(b.dataset.modo as Mode);
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-vel]")) {
  b.onclick = () => {
    speed = Number(b.dataset.vel);
    draw();
  };
}
for (const key of ["avenida", "rua"] as const) {
  $<HTMLInputElement>(`verde-${key}`).oninput = (e) => {
    game.green[key] = Number((e.target as HTMLInputElement).value);
    draw();
  };
}
$("desfazer").onclick = () => {
  view.cancel();
  if (game.undo()) {
    view.refresh();
    note("Última ligação desfeita.");
  }
  draw();
};
$("camera").onclick = () => view.home();
$("soltar").onclick = () => {
  if (game.phase === "obra") {
    if (!game.ready) return note("Ligue as duas ruas à avenida antes de soltar o trânsito.");
    view.cancel();
    game.start();
    note("Trânsito solto. Não deixe a fila chegar à borda do mapa.");
  } else game.togglePause();
  draw();
};
const restart = () => {
  game.again();
  $("fim").hidden = true;
  note("Mesma malha, mesmo trânsito. Mude a sinalização e tente de novo.", 6);
  draw();
};
$("parar").onclick = restart;
$("de-novo").onclick = restart;
addEventListener("keydown", (e) => {
  if (e.key === "Escape") view.cancel();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") $("desfazer").click();
});

function draw() {
  const p = game.phase;
  const left = Math.max(0, Math.ceil(PEAK - game.clock));
  $("relogio").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("passaram").textContent = String(game.served);
  $("espera").textContent = `${Math.round(game.meanWait)} s`;
  const undo = $<HTMLButtonElement>("desfazer");
  undo.hidden = p !== "obra";
  undo.disabled = !game.canUndo;
  $("parar").hidden = p === "obra";
  $("velocidade").hidden = p === "obra";
  const go = $<HTMLButtonElement>("soltar");
  go.textContent = p === "pico" ? "Pausar" : p === "pausa" ? "Continuar" : "Soltar trânsito";
  go.classList.toggle("espera", p === "obra" && !game.ready);
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-modo]")) b.setAttribute("aria-pressed", String(b.dataset.modo === game.mode));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-vel]")) b.setAttribute("aria-pressed", String(Number(b.dataset.vel) === speed));
  $("ajuda").textContent = MODE_HELP[game.mode];
  $("tempos").hidden = game.mode !== "semaforo";
  for (const key of ["avenida", "rua"] as const) {
    $<HTMLInputElement>(`verde-${key}`).value = String(game.green[key]);
    $(`valor-${key}`).textContent = `${game.green[key]} s`;
  }
}

function finish() {
  const won = game.phase === "venceu";
  $("fim-titulo").textContent = won ? "O cruzamento aguentou" : "O cruzamento travou";
  const time = Math.round(game.clock);
  $("fim-texto").textContent = won
    ? `Passaram ${game.served} veículos, com espera média de ${Math.round(game.meanWait)} s. Dá para baixar essa espera?`
    : `A fila de ${ARM_NAMES[game.lostAt!]} chegou à borda do mapa aos ${time} s. ${
        game.mode === "semaforo" ? "Reveja quanto verde cada via recebe." : "Nesse movimento, quem cede a vez quase não encontra espaço para entrar."
      }`;
  $("fim").hidden = false;
}

let last = performance.now();
let frames = 0;
let since = last;
let acc = 0;
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.phase === "pico") {
    acc += dt * speed;
    // Passo fixo: a mesma malha dá sempre o mesmo resultado.
    while (acc >= 1 / 30) {
      game.step(1 / 30);
      acc -= 1 / 30;
    }
    draw();
  }
  if ((game.phase === "venceu" || game.phase === "perdeu") && $("fim").hidden) {
    draw();
    finish();
  }
  view.cover(innerWidth > innerHeight * 2.2 ? 0 : $("mesa").offsetHeight + 12);
  view.render(now);
  for (const arm of ARMS) {
    const [x, z] = SPOT[arm];
    const at = view.project(x, 9, z);
    const { el, fill } = tags[arm];
    const pad = el.offsetWidth / 2 + 8;
    const px = Math.max(pad, Math.min(innerWidth - pad, at.x));
    const py = Math.max(112, Math.min(innerHeight - $("mesa").offsetHeight - 20, at.y));
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    const q = game.queue(arm);
    fill.style.width = `${Math.round(q * 100)}%`;
    el.dataset.nivel = game.spill[arm] > 0 || q > 0.85 ? "cheio" : q > 0.5 ? "medio" : "bom";
  }
  $("nota").classList.toggle("visivel", now < noteUntil);
  frames++;
  if (now - since > 1000) {
    $("fps").textContent = `${Math.round((frames * 1000) / (now - since))} quadros/s`;
    frames = 0;
    since = now;
  }
  requestAnimationFrame(loop);
}
draw();
note("Toque em um dos círculos laranja para puxar a rua até a avenida.", 12);
view.cover($("mesa").offsetHeight + 12);
view.home();
requestAnimationFrame(loop);

/** Usado só pelas conferências automáticas. */
Object.assign(window, { malhaCruzamento: { game, view } });
