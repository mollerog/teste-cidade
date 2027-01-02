import { readLast } from "./last";
import { DIFFICULTIES, levelId, saveKey, type Difficulty } from "./levels";
import { listMaps, openMap } from "./maps";

import { MISSION_KEY, MISSIONS } from "./missions";
import { settingsPanel } from "./settings";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const NAME: Record<Difficulty, string> = { facil: "Fácil", medio: "Médio", dificil: "Difícil" };
const SIZE: Record<Difficulty, string> = { facil: "Mapa normal", medio: "Mapa com o dobro do tamanho", dificil: "Mapa 4 vezes maior" };
/** Um quadrado para cada mapa normal que cabe naquele. */
const TILES: Record<Difficulty, [number, number][]> = { facil: [[9, 9]], medio: [[2, 9], [16, 9]], dificil: [[2, 2], [16, 2], [2, 16], [16, 16]] };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Estrelas ganhas naquele mapa, somando os dias. */
function starsOf(id: string) {
  try {
    const { stars } = JSON.parse(localStorage.getItem(saveKey(id)) ?? "{}") as { stars?: Record<string, number> };
    return Object.values(stars ?? {}).reduce((a, b) => a + b, 0);
  } catch {
    return 0;
  }
}

/** Estrelas que abrem cada tamanho, contadas na própria missão: as somadas nos tamanhos de `from`. */
const LOCK: Partial<Record<Difficulty, { need: number; from: Difficulty[]; where: string }>> = {
  medio: { need: 2, from: ["facil"], where: "no Fácil" },
  dificil: { need: 4, from: ["facil", "medio"], where: "entre Fácil e Médio" },
};
const PADLOCK = '<path d="M9 13V9a6 6 0 0 1 12 0v4h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V15a2 2 0 0 1 2-2zm3 0h6V9a3 3 0 0 0-6 0z"/>';

/** Quantas estrelas ainda faltam para abrir o tamanho `d` da missão. */
function missing(mission: string, d: Difficulty) {
  const lock = LOCK[d];
  return lock ? Math.max(0, lock.need - lock.from.reduce((sum, f) => sum + starsOf(levelId(mission, f)), 0)) : 0;
}

/** Mostra o botão de voltar à última partida, se ela ainda existir. */
function resume(play: (mode: Difficulty | "sandbox") => void) {
  const last = readLast();
  if (!last) return;
  const remember = (mission: string) => {
    try {
      sessionStorage.setItem(MISSION_KEY, mission);
    } catch {
      // Sem armazenamento: abre a primeira missão.
    }
  };
  let text: string;
  let go: () => void;
  if (last.mode === "sandbox") {
    const map = listMaps().find((m) => m.id === last.map);
    if (!map) return;
    text = `Sandbox · ${map.name}`;
    go = () => {
      try {
        openMap(map.id);
      } catch {
        // Sem armazenamento: abre o último mapa.
      }
      play("sandbox");
    };
  } else {
    const d = DIFFICULTIES.find((d) => d === last.mode);
    const mission = MISSIONS.find((m) => m.id === last.mission);
    if (!d || !mission) return;
    const day = mission.level.days.find((x) => x.id === last.day);
    text = [mission.level.title, NAME[d], day?.name].filter(Boolean).join(" · ");
    go = () => {
      remember(mission.id);
      play(d);
    };
  }
  $("continuar").querySelector("small")!.textContent = text;
  $("continuar").onclick = go;
  $("continuar").hidden = false;
}

/** Encolhe o menu o quanto for preciso para a tela de início caber sem rolagem. */
function fit() {
  const screen = $("inicio");
  const menu = $("inicio-menu");
  menu.style.zoom = "";
  const { paddingTop, paddingBottom } = getComputedStyle(screen);
  const room = screen.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
  // Abaixo da metade as letras ficam ilegíveis; aí, e só aí, a tela rola.
  if (menu.offsetHeight > room) menu.style.zoom = String(Math.max(0.5, room / menu.offsetHeight));
}

/** Abre a tela de início. `play` recebe o modo escolhido. */
export function openMenu(play: (mode: Difficulty | "sandbox" | "tutorial") => void) {
  const show = (panel: "modos" | "missoes" | "dificuldades", focus = true) => {
    for (const id of ["modos", "missoes", "dificuldades"]) $(id).hidden = panel !== id;
    fit();
    if (focus) $(panel).querySelector<HTMLElement>(".via-placa:not([hidden])")!.focus();
  };

  const sizes = (mission: (typeof MISSIONS)[number]["level"]) => $("dificuldades-lista").replaceChildren(...DIFFICULTIES.map((d) => {
    const more = d === "facil" ? undefined : mission.more?.[d];
    const places = [...mission.places, ...(more?.places ?? [])];
    const gates = places.filter((p) => p.gate).length;
    const won = starsOf(levelId(mission.id, d));
    const left = missing(mission.id, d);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "via-placa";
    b.dataset.dificuldade = d;
    b.innerHTML = `<svg viewBox="0 0 30 30" aria-hidden="true">${left ? PADLOCK : TILES[d].map(([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" rx="2"/>`).join("")}</svg><span><b></b><small></small><small></small></span><i></i>`;
    const [name, size, cities] = b.querySelectorAll("b, small");
    name.textContent = NAME[d];
    size.textContent = SIZE[d];
    cities.textContent = count(places.length - gates, "cidade", "cidades") + (gates ? ` e ${count(gates, "rodovia de fora", "rodovias de fora")}` : "");
    const stars = b.querySelector("i")!;
    stars.textContent = `★ ${won}/${mission.days.length * 3}`;
    stars.setAttribute("aria-label", `${won} de ${mission.days.length * 3} estrelas`);
    if (left) {
      // Continua alcançável pelo teclado, para quem usa leitor de tela ouvir o que falta.
      b.setAttribute("aria-disabled", "true");
      cities.textContent = `${left === 1 ? "Falta 1 estrela" : `Faltam ${left} estrelas`} ${LOCK[d]!.where}`;
      stars.textContent = "Bloqueado";
      stars.removeAttribute("aria-label");
      return b;
    }
    b.onclick = () => {
      try {
        sessionStorage.setItem(MISSION_KEY, mission.id);
      } catch {
        // Sem armazenamento: abre a primeira missão.
      }
      play(d);
    };
    return b;
  }));

  $("missoes-lista").replaceChildren(...MISSIONS.map(({ id, challenge, level }, i) => {
    const total = level.days.length * 3 * DIFFICULTIES.length;
    const won = DIFFICULTIES.reduce((sum, d) => sum + starsOf(levelId(id, d)), 0);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "via-placa";
    b.dataset.missao = id;
    b.innerHTML = `<span><b></b><small></small></span><i></i>`;
    b.querySelector("b")!.textContent = `${i + 1}. ${level.title}`;
    b.querySelector("small")!.textContent = challenge;
    const stars = b.querySelector("i")!;
    stars.textContent = `★ ${won}/${total}`;
    stars.setAttribute("aria-label", `${won} de ${total} estrelas`);
    b.onclick = () => {
      sizes(level);
      $("dificuldades-titulo").textContent = `${level.title}: escolha o tamanho do mapa.`;
      show("dificuldades");
    };
    return b;
  }));

  resume(play);
  $("campanha").onclick = () => show("missoes");
  $("missoes-voltar").onclick = () => show("modos");
  $("livre").onclick = () => play("sandbox");
  $("aprender").onclick = () => play("tutorial");
  $("menu-voltar").onclick = () => show("missoes");
  addEventListener("keydown", (e) => {
    // Com as configurações abertas, o Esc só fecha elas.
    if (e.key !== "Escape" || $<HTMLDialogElement>("config").open) return;
    if (!$("dificuldades").hidden) show("missoes");
    else if (!$("missoes").hidden) show("modos");
  });
  show("modos", false);
  settingsPanel();
  $("inicio").hidden = false;
  fit();
  addEventListener("resize", fit);
  void document.fonts.ready.then(fit);
  // O jogo fica escondido, e fora do alcance do teclado, até a pessoa escolher.
  document.body.classList.add("no-menu");
}
