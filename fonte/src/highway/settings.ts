// Configurações do jogo, escolhidas na engrenagem da tela de início e guardadas no navegador.
// Escolher um modo recarrega a página, então o jogo já nasce com elas.

export type Settings = {
  /** 0 a 100. O jogo ainda não tem som: os volumes ficam guardados para quando tiver. */
  musica: number;
  efeitos: number;
  /** "leve" desliga as sombras e desenha com menos pontos, para computadores mais fracos. */
  grafico: "alto" | "leve";
  /** Passagem entre as telas com as nuvens atravessando; desligada, elas só aparecem e somem. */
  nuvens: boolean;
  /** Rapidez da câmera no teclado e no zoom, em %. */
  camera: number;
};

const KEY = "highway:config";
const DEFAULTS: Settings = { musica: 70, efeitos: 80, grafico: "alto", nuvens: true, camera: 100 };

function read(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = read();

const apply = () => document.documentElement.toggleAttribute("data-calmo", !settings.nuvens);
apply();

function save() {
  apply();
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Navegador sem armazenamento: vale só até recarregar.
  }
}

/** Liga a engrenagem e o painel de configurações da tela de início. */
export function settingsPanel() {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const panel = $<HTMLDialogElement>("config");
  const sliders = ["musica", "efeitos", "camera"] as const;
  const full = $<HTMLButtonElement>("config-cheia");

  const show = () => {
    for (const key of sliders) {
      $<HTMLInputElement>(`config-${key}`).value = String(settings[key]);
      $(`config-${key}-valor`).textContent = `${settings[key]}%`;
    }
    for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-grafico]")) b.setAttribute("aria-pressed", String(b.dataset.grafico === settings.grafico));
    $<HTMLInputElement>("config-nuvens").checked = settings.nuvens;
    full.textContent = document.fullscreenElement ? "Sair da tela cheia" : "Entrar em tela cheia";
  };

  for (const key of sliders) {
    $<HTMLInputElement>(`config-${key}`).oninput = (e) => {
      settings[key] = Number((e.target as HTMLInputElement).value);
      save();
      show();
    };
  }
  for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-grafico]")) {
    b.onclick = () => {
      settings.grafico = b.dataset.grafico as Settings["grafico"];
      save();
      show();
    };
  }
  $<HTMLInputElement>("config-nuvens").onchange = (e) => {
    settings.nuvens = (e.target as HTMLInputElement).checked;
    save();
  };
  // iPhone não deixa uma página ocupar a tela toda: lá o botão some.
  $("config-cheia-linha").hidden = !document.fullscreenEnabled;
  full.onclick = () => {
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  };
  addEventListener("fullscreenchange", show);
  $("engrenagem").onclick = () => {
    show();
    panel.showModal();
  };
  $("config-fechar").onclick = () => panel.close();
  // Clique no fundo escurecido, fora da caixa, também fecha.
  panel.onclick = (e) => {
    if (e.target === panel) panel.close();
  };
}
