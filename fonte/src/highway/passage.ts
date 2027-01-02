// As nuvens são a tela de carregamento: toda página começa coberta (script no <head> do
// index.html) e elas abrem já com a tela de destino desenhada. Entre a tela de início e o
// mapa, na ida e na volta, elas fecham antes de a página recarregar. O estado fica no
// atributo data-nuvens da página.
const page = document.documentElement;

/** Fecha as nuvens e chama `then` com a tela toda coberta. */
export function closeClouds(then: () => void) {
  if (page.dataset.nuvens) return;
  page.dataset.nuvens = "fechando";
  const banks = [...document.querySelectorAll("#nuvens img")].flatMap((el) => el.getAnimations());
  void Promise.allSettled(banks.map((a) => a.finished)).then(then);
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
