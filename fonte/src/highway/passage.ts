// A passagem entre a tela de início e o mapa, na ida e na volta: as nuvens fecham, a
// página recarrega e elas abrem já com a tela de destino desenhada. O estado fica no atributo
// data-nuvens da página; o script no <head> do index.html já a abre coberta.
const KEY = "highway:nuvens";
const page = document.documentElement;

/** Fecha as nuvens e chama `then` com a tela toda coberta. */
export function closeClouds(then: () => void) {
  if (page.dataset.nuvens) return;
  page.dataset.nuvens = "fechando";
  const banks = [...document.querySelectorAll("#nuvens img")].flatMap((el) => el.getAnimations());
  void Promise.allSettled(banks.map((a) => a.finished)).then(() => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // Sem armazenamento, o menu volta coberto por nada: só não abre as nuvens depois.
    }
    then();
  });
}

/** Abre as nuvens, se a página começou coberta, depois que o destino apareceu. */
export function openClouds() {
  if (page.dataset.nuvens !== "fechadas") return;
  // Dois quadros: o primeiro desenha a tela (no mapa, prepara o 3D), o segundo já a mostra.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    page.dataset.nuvens = "abrindo";
    const banks = [...document.querySelectorAll("#nuvens img")].flatMap((el) => el.getAnimations());
    void Promise.allSettled(banks.map((a) => a.finished)).then(() => delete page.dataset.nuvens);
  }));
}
