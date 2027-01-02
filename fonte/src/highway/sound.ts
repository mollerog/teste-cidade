// Liga os sons (synth.ts) ao jogo e aos volumes de Configurações.
import { settings } from "./settings";
import { BAR, bar, beds, horn, SOUNDS, type Sound } from "./synth";
import type { Traffic } from "./traffic";

type Audio = {
  ctx: AudioContext;
  music: GainNode;
  effects: GainNode;
  /** Sons que vêm do mapa: seguem o zoom da câmera. */
  world: GainNode;
  beds: ReturnType<typeof beds>;
};

let audio: Audio | null = null;
let next = 0;
let index = 0;
let hornAt = 0;

/** Distâncias da câmera: de FAR para cima o mapa é mudo; em CLOSE (ou menos) soa no máximo. */
const FAR = 500;
const CLOSE = 80;
/** Em proporção, como a roda do mouse aproxima. */
const nearness = (distance: number) => Math.max(0, Math.min(1, Math.log(FAR / distance) / Math.log(FAR / CLOSE)));
const WORLD: Sound[] = ["quebrou", "guincho"];

/** O controle de 0 a 100 em volume: ao quadrado, para o meio soar como meio. */
const loud = (v: number) => (v / 100) ** 2;

function start(): Audio | null {
  if (audio) return audio;
  if (typeof AudioContext === "undefined") return null;
  const ctx = new AudioContext();
  // Segura os picos quando muitos sons se somam.
  const limit = ctx.createDynamicsCompressor();
  limit.connect(ctx.destination);
  const bus = () => {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(limit);
    return gain;
  };
  const effects = bus();
  const world = ctx.createGain();
  world.gain.value = 0;
  world.connect(effects);
  audio = { ctx, music: bus(), effects, world, beds: beds(ctx, world) };
  return audio;
}

/** Agenda a música um pouco à frente e acompanha os volumes. */
function tick() {
  if (!audio) return;
  const { ctx, music, effects } = audio;
  if (ctx.state !== "running") return;
  music.gain.setTargetAtTime(loud(settings.musica), ctx.currentTime, 0.05);
  effects.gain.setTargetAtTime(loud(settings.efeitos), ctx.currentTime, 0.05);
  // Sem música, nada é agendado; ao voltar, recomeça dali.
  if (!settings.musica) return void (next = 0);
  if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
  while (next < ctx.currentTime + 1.2) {
    bar(ctx, music, next, index++);
    next += BAR;
  }
}

export function play(sound: Sound) {
  if (audio?.ctx.state !== "running" || !settings.efeitos) return;
  tick();
  SOUNDS[sound](audio.ctx, WORLD.includes(sound) ? audio.world : audio.effects, audio.ctx.currentTime + 0.01);
}

/** Chamado a cada quadro: ronco dos carros, chuva e buzinas de quem está parado. `distance` é a da câmera. */
export function ambient(game: Traffic, distance: number) {
  if (audio?.ctx.state !== "running") return;
  const { ctx, world, beds } = audio;
  const near = nearness(distance);
  world.gain.setTargetAtTime(near, ctx.currentTime, 0.12);
  const live = game.phase === "pico";
  let moving = 0;
  let stuck = 0;
  if (live) {
    for (const c of game.cars) {
      if (c.v > 1) moving++;
      else if (c.still > 4) stuck++;
    }
  }
  beds.road.setTargetAtTime(Math.min(1, moving / 120) * 0.28, ctx.currentTime, 0.3);
  beds.rain.setTargetAtTime((live ? game.wet : 0) * 0.18, ctx.currentTime, 0.3);
  // Poucos parados é um sinal fechado; só a fila de verdade buzina, e mais quanto maior ela for.
  if (stuck < 5 || !settings.efeitos || !near) return;
  if (ctx.currentTime < hornAt) return;
  if (hornAt) horn(ctx, world, ctx.currentTime + 0.01, Math.random(), 0.5 + 0.5 * Math.random());
  hornAt = ctx.currentTime + (0.6 + Math.random() * 1.6) * Math.max(1, 25 / stuck) * 1.4;
}

/** Liga o som no primeiro gesto (o navegador não deixa antes) e o clique dos botões. */
export function soundControls() {
  const wake = () => {
    const a = start();
    if (a && a.ctx.state !== "running" && !document.hidden) void a.ctx.resume().then(tick, () => {});
  };
  // Depois de recarregar para entrar num mapa, muitos navegadores já deixam tocar.
  wake();
  for (const event of ["pointerdown", "pointerup", "keydown"]) addEventListener(event, wake, true);
  setInterval(tick, 200);
  addEventListener("click", (e) => {
    if ((e.target as Element).closest?.("button")) play("clique");
  }, true);
  // Escolhendo o volume dos efeitos, uma buzina mostra como ficou.
  document.getElementById("config-efeitos")?.addEventListener("change", () => play("construir"));
  // Com a aba escondida, silêncio.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void audio?.ctx.suspend();
    else wake();
  });
}
