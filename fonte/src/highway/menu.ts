import { DIFFICULTIES, LEVELS, levelId, saveKey, type Difficulty } from "./levels";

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
  const mission = LEVELS[0];
  const show = (panel: "modos" | "dificuldades", focus = true) => {
    $("modos").hidden = panel !== "modos";
    $("dificuldades").hidden = panel !== "dificuldades";
    if (focus) $(panel).querySelector<HTMLElement>(".via-placa")!.focus();
  };

  $("dificuldades-lista").replaceChildren(...DIFFICULTIES.map((d) => {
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
    b.onclick = () => play(d);
    return b;
  }));

  $("campanha").onclick = () => show("dificuldades");
  $("livre").onclick = () => play("sandbox");
  $("menu-voltar").onclick = () => show("modos");
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("dificuldades").hidden) show("modos");
  });
  show("modos", false);
  $("inicio").hidden = false;
  // O jogo fica escondido, e fora do alcance do teclado, até a pessoa escolher.
  document.body.classList.add("no-menu");
}
