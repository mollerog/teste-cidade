import { DIFFICULTIES, levelId, saveKey, type Difficulty } from "./levels";

import { MISSION_KEY, MISSIONS } from "./missions";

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

/** Abre a tela de início. `play` recebe o modo escolhido. */
export function openMenu(play: (mode: Difficulty | "sandbox") => void) {
  const show = (panel: "modos" | "missoes" | "dificuldades", focus = true) => {
    for (const id of ["modos", "missoes", "dificuldades"]) $(id).hidden = panel !== id;
    if (focus) $(panel).querySelector<HTMLElement>(".via-placa")!.focus();
  };

  const sizes = (mission: (typeof MISSIONS)[number]["level"]) => $("dificuldades-lista").replaceChildren(...DIFFICULTIES.map((d) => {
    const more = d === "facil" ? undefined : mission.more?.[d];
    const places = [...mission.places, ...(more?.places ?? [])];
    const gates = places.filter((p) => p.gate).length;
    const won = starsOf(levelId(mission.id, d));
    const b = document.createElement("button");
    b.type = "button";
    b.className = "via-placa";
    b.dataset.dificuldade = d;
    b.innerHTML = `<svg viewBox="0 0 30 30" aria-hidden="true">${TILES[d].map(([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" rx="2"/>`).join("")}</svg><span><b></b><small></small><small></small></span><i></i>`;
    const [name, size, cities] = b.querySelectorAll("b, small");
    name.textContent = NAME[d];
    size.textContent = SIZE[d];
    cities.textContent = count(places.length - gates, "cidade", "cidades") + (gates ? ` e ${count(gates, "rodovia de fora", "rodovias de fora")}` : "");
    const stars = b.querySelector("i")!;
    stars.textContent = `★ ${won}/${mission.days.length * 3}`;
    stars.setAttribute("aria-label", `${won} de ${mission.days.length * 3} estrelas`);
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

  $("campanha").onclick = () => show("missoes");
  $("missoes-voltar").onclick = () => show("modos");
  $("livre").onclick = () => play("sandbox");
  $("menu-voltar").onclick = () => show("missoes");
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("dificuldades").hidden) show("missoes");
    else if (!$("missoes").hidden) show("modos");
  });
  show("modos", false);
  $("inicio").hidden = false;
  // O jogo fica escondido, e fora do alcance do teclado, até a pessoa escolher.
  document.body.classList.add("no-menu");
}
