import { ICON } from "./icons";
import { WORLD, type Level } from "./levels";
import { addMap, listMaps, OPEN_MAP, openMap, readMap, removeMap, renameMap, type MapInfo } from "./maps";
import { NORMAL, saveScenery, setTraffic, TINTS, trafficOf, type Flow } from "./sandbox";
import type { V } from "./geo";

type Panel = "transito" | "mapas";
type Deps = {
  level: Level;
  note: (text: string) => void;
  /** Quanto o dia escolhido multiplica o trânsito. */
  load: () => number;
  /** Enquanto arrasta: só os números. No fim: também as rotas que faltam. */
  retraffic: (done: boolean) => void;
  /** Grava a obra da tela antes de copiar ou trocar de mapa. */
  keep: () => void;
  /** Recarrega a página no Sandbox. */
  reload: () => void;
  /** Pega a ferramenta Cenário. */
  scenery: () => void;
};

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (text: string, run: () => void, label = text) => {
  const b = make("button", "", text);
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.onclick = run;
  return b;
};
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Painéis do Sandbox: trânsito de cada cidade e mapas salvos. */
export function sandboxPanels(box: HTMLElement, tabs: Record<Panel, HTMLButtonElement>, deps: Deps) {
  const { level, note } = deps;
  let shown: Panel | null = null;
  /** Mapa que espera a confirmação para ser apagado. */
  let doomed = "";
  let refreshers: (() => void)[] = [];

  function show(next: Panel | null) {
    const inside = box.contains(document.activeElement);
    const was = shown;
    shown = next;
    doomed = "";
    for (const [k, b] of Object.entries(tabs)) b.setAttribute("aria-expanded", String(k === next));
    box.hidden = !next;
    if (next) render();
    else if (inside && was) tabs[was].focus();
  }
  for (const k of Object.keys(tabs) as Panel[]) tabs[k].onclick = () => show(shown === k ? null : k);

  function render() {
    refreshers = [];
    const head = make("header");
    const close = button("", () => show(null), "Fechar painel");
    close.innerHTML = ICON.fechar;
    head.append(make("h2", "", shown === "mapas" ? "Seus mapas" : "Trânsito"), close);
    const top = box.scrollTop;
    box.setAttribute("aria-label", shown === "mapas" ? "Seus mapas" : "Trânsito");
    box.replaceChildren(head, ...(shown === "mapas" ? maps() : traffic()));
    box.scrollTop = top;
  }

  // ---- Trânsito ----
  function traffic(): HTMLElement[] {
    if (!level.places.length) {
      const go = button("Colocar cidades", () => {
        show(null);
        deps.scenery();
      });
      go.className = "forte";
      return [make("p", "", "Coloque cidades ou rodovias de fora em Cenário. Cada uma aparece aqui com o trânsito dela."), go];
    }
    const reset = button("Tudo no padrão", () => {
      for (const p of level.places) setTraffic(level, p.id, NORMAL);
      done();
      render();
    });
    const total = make("div", "total");
    const sum = make("b");
    const add = () => {
      const all = level.places.reduce((s, p) => s + Math.round(trafficOf(p.id).flow * deps.load()), 0);
      sum.textContent = `${all}/min`;
    };
    add();
    refreshers.push(add);
    total.append(make("span", "", "Saindo no mapa todo"), sum);
    return [
      make("p", "", "Veículos que saem de cada lugar por minuto. Quem tem mais trânsito também recebe mais."),
      total,
      ...level.places.map((p) => {
        const row = make("section", "fluxo");
        row.style.setProperty("--cor", p.tint);
        const title = make("h3", "", p.name);
        title.append(make("small", "", p.id[0] === "g" ? "Rodovia de fora" : "Cidade"));
        row.append(
          title,
          slider("Veículos", p, "flow", 60, 2, (v) => (v ? `${Math.round(v * deps.load())}/min` : "nenhum")),
          slider("Caminhões", p, "truck", 0.5, 0.05, (v) => `${Math.round(v * 100)}%`),
          slider("Ônibus", p, "bus", 0.5, 0.05, (v) => `${Math.round(v * 100)}%`),
        );
        return row;
      }),
      reset,
    ];
  }
  function done() {
    if (!saveScenery()) note("O navegador não deixou salvar o trânsito.");
    deps.retraffic(true);
  }
  function slider(name: string, place: { id: string; name: string }, key: keyof Flow, max: number, step: number, text: (v: number) => string) {
    const label = make("label");
    const input = make("input");
    const out = make("output");
    Object.assign(input, { type: "range", min: "0", max: String(max), step: String(step) });
    input.value = String(trafficOf(place.id)[key]);
    input.setAttribute("aria-label", `${name}, ${place.name}`);
    const tell = () => {
      out.textContent = text(Number(input.value));
      input.setAttribute("aria-valuetext", out.textContent);
    };
    tell();
    refreshers.push(tell);
    input.oninput = () => {
      setTraffic(level, place.id, { [key]: Number(input.value) });
      tell();
      // O total também muda enquanto arrasta.
      refreshers.forEach((f) => f());
      deps.retraffic(false);
    };
    input.onchange = done;
    label.append(make("span", "", name), input, out);
    return label;
  }

  // ---- Mapas ----
  function attempt(run: () => void) {
    try {
      run();
      return true;
    } catch {
      note("O navegador não deixou salvar. Apague um mapa antigo para abrir espaço.");
      return false;
    }
  }
  function go(id: string) {
    deps.keep();
    if (attempt(() => openMap(id))) deps.reload();
  }
  function maps(): HTMLElement[] {
    deps.keep();
    const fresh = button("Novo mapa", () => attempt(() => go(addMap().id)));
    fresh.className = "forte";
    return [make("p", "", "O mapa aberto se salva sozinho a cada mudança. Para testar uma ideia sem perder o que fez, duplique antes."), fresh, ...listMaps().map(mapRow)];
  }
  function mapRow(m: MapInfo) {
    const open = m.id === OPEN_MAP;
    const row = make("section", "mapa");
    row.dataset.aberto = String(open);
    const { picture, about } = preview(m.id);
    const name = make("input");
    Object.assign(name, { type: "text", value: m.name, maxLength: 40 });
    name.setAttribute("aria-label", `Nome do mapa ${m.name}`);
    name.onchange = () => {
      const text = name.value.trim();
      if (text) attempt(() => renameMap(m.id, text));
      render();
    };
    name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };
    const acts = make("div");
    if (doomed === m.id) {
      const yes = button("Apagar de vez", () => {
        doomed = "";
        if (attempt(() => removeMap(m.id))) note(`${m.name} foi apagado.`);
        render();
      }, `Apagar ${m.name} de vez`);
      yes.className = "perigo";
      acts.append(yes, button("Manter", () => { doomed = ""; render(); }, `Manter ${m.name}`));
    } else {
      if (!open) acts.append(button("Abrir", () => go(m.id), `Abrir ${m.name}`));
      acts.append(button("Duplicar", () => {
        deps.keep();
        attempt(() => note(`Cópia salva como ${addMap(m).name}.`));
        render();
      }, `Duplicar ${m.name}`));
      if (!open) acts.append(button("Apagar", () => { doomed = m.id; render(); }, `Apagar ${m.name}`));
    }
    const info = make("small", "", about);
    if (open) info.prepend(make("em", "", "Aberto"));
    row.append(picture, name, info, acts);
    return row;
  }

  return {
    get open() {
      return !!shown;
    },
    close: () => show(null),
    /** O dia mudou: os números por minuto também. */
    refresh: () => refreshers.forEach((f) => f()),
  };
}

/** Miniatura do mapa visto de cima, e o que há nele. */
function preview(id: string) {
  const picture = make("div", "miniatura");
  const line = (pts: V[], width: number, tint: string) =>
    `<path d="M${pts.map((p) => `${p.x.toFixed(0)} ${p.z.toFixed(0)}`).join("L")}" fill="none" stroke="${tint}" stroke-width="${width}" stroke-linejoin="round"/>`;
  try {
    const { scene: { cities = [], gates = [], river = [] }, roads } = readMap(id);
    const edges: { pts: V[] }[] = roads.net?.edges ?? [];
    const body = (river.length > 1 ? line(river, 30, "#6fb3c4") : "")
      + edges.map((e) => line(e.pts, 11, "#50545a")).join("")
      + cities.map((c: { name: number; p: V }) => `<circle cx="${c.p.x.toFixed(0)}" cy="${c.p.z.toFixed(0)}" r="36" fill="${TINTS[c.name]}"/>`).join("");
    picture.innerHTML = `<svg viewBox="${-WORLD.x} ${-WORLD.z} ${WORLD.x * 2} ${WORLD.z * 2}" aria-hidden="true">${body}</svg>`;
    const about = [cities.length && count(cities.length, "cidade", "cidades"), gates.length && count(gates.length, "rodovia de fora", "rodovias de fora")].filter(Boolean).join(" e ");
    return { picture, about: about || "sem cidades" };
  } catch {
    return { picture, about: "sem prévia" };
  }
}
