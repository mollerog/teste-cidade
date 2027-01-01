import "./style.css";
import { Path } from "./geo";
import { ICON, heightIcon, roadIcon } from "./icons";
import { LEVELS, type Cls, type Height } from "./levels";
import { buildInterchange } from "./interchange";
import { atGrade, laneNames, shapeOf } from "./junction";
import { lanesIn, lanesOut, laneKey, TIMES, MAX_PHASES, Net, oneWay, SPEC, type Arm, type Mode, type Rule, type State } from "./net";
import { ARM_TINT, View, type Draw, type Tab } from "./scene";
import { StretchHand } from "./tools/hands";
import { SIGN, Traffic } from "./traffic";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const all = (q: string) => [...document.querySelectorAll<HTMLButtonElement>(q)];
const level = LEVELS[0];
const net = new Net(level);
const game = new Traffic(net, level);
const cityName = (id: string) => level.places.find((p) => p.id === id)!.name;
const money = (k: number) => (k >= 1000 ? `R$ ${(k / 1000).toFixed(2).replace(".", ",")} mi` : `R$ ${k} mil`);

const MODE: Record<Mode, string> = { livre: "Sem placa", preferencia: "Preferência", pare: "Pare", semaforo: "Semáforo" };
const TOUCH = matchMedia("(pointer: coarse)").matches;
const HOW = TOUCH ? "" : "WASD move a câmera, a roda aproxima e o botão direito volta.";
const RULE: Record<Rule, string> = { segue: "passa direto", cede: "cede a vez", para: "para sempre" };

// ---- Obra salva no navegador ----
type Saved = { net?: State; stars: Record<string, number> };
const KEY = `highway:${level.id}:1`;
let saved: Saved = { stars: {} };
try {
  saved = { stars: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  if (saved.net) net.load(saved.net);
} catch {
  // Sem armazenamento, ou obra de uma versão antiga: começa do zero.
}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved, net: net.save() }));
  } catch {
    // Navegador sem armazenamento: o jogo segue, só não guarda.
  }
};

let view: View;
try {
  view = new View($<HTMLCanvasElement>("mapa"), net, game);
} catch (error) {
  $("falha").hidden = false;
  throw error;
}

const undo: State[] = [];
let speed = 1;
let noteUntil = 0;
let pricing = "";
const note = (text: string, seconds = 5) => {
  $("nota").textContent = text;
  noteUntil = performance.now() + seconds * 1000;
};

function changed() {
  if (view.selected !== null && !(net.nodes.has(view.selected) && net.isJunction(net.nodes.get(view.selected)!))) view.open(null);
  view.refresh();
  chips();
  routes();
  keep();
  draw();
}
view.onNote = (text) => note(text);
view.onPlan = (p) => {
  pricing = p ? (p.ok ? `${p.ring ? `Raio de ${p.ring.r} m, ` : ""}${p.meters} m, ${money(p.cost)}` : p.why) : "";
  draw();
};
view.onBuild = (plan) => {
  undo.push(net.save());
  const before = [...net.nodes.values()].filter((n) => net.isJunction(n)).length;
  net.build(plan);
  const fresh = [...net.nodes.values()].filter((n) => net.isJunction(n)).length > before;
  changed();
  if (fresh && worst()) note("Essa via cruza a rodovia no chão, e a rodovia trava ali. Clique no aviso e monte um trevo.", 9);
  else if (!game.missing()) note("As três cidades estão ligadas. Escolha a sinalização e solte o trânsito.", 7);
  else if (plan.ring) note("Rotatória pronta. Quem já está nela passa primeiro. Ligue as vias pela borda.", 7);
  else if (fresh) note("Cruzamento novo. Clique nele para editar rotas, preferência e semáforo.", 7);
};
const hooks = {
  money, note,
  redraw: () => draw(),
  done: (before: State, text: string) => {
    undo.push(before);
    changed();
    note(text, 7);
  },
};

// ---- Etiquetas sobre o mapa ----
const tags = level.places.map((p) => {
  const el = document.createElement("div");
  el.className = "lugar";
  const name = document.createElement("b");
  name.textContent = p.name;
  el.style.setProperty("--cor", p.tint);
  const bar = document.createElement("i");
  const fill = document.createElement("s");
  bar.append(fill);
  el.append(name, bar);
  $("lugares").append(el);
  return { id: p.id, el, fill, spot: new Path(p.line).at(SIGN + 6) };
});
/** Nome dos lugares onde ninguém atravessa. */
const kinds = new Map<number, string>();
let nodes: { id: number; el: HTMLButtonElement }[] = [];
/** Há rodovia cruzada no mesmo nível em algum ponto? */
const worst = () => [...kinds.values()].includes(CROSSED);
const CROSSED = "Rodovia trava aqui";
function chips() {
  $("nos").replaceChildren();
  kinds.clear();
  for (const n of net.nodes.values()) {
    if (!net.isJunction(n)) continue;
    const { pairs, soft } = shapeOf(net, n);
    kinds.set(n.id, atGrade(net, n, soft) ? CROSSED : !pairs.length ? "Via livre" : soft ? "Só entrada" : "");
  }
  nodes = [...net.nodes.values()].filter((n) => net.isJunction(n)).map((n) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "no";
    el.onclick = () => {
      pick(view.selected === n.id ? null : n.id);
    };
    $("nos").append(el);
    return { id: n.id, el };
  });
}

// ---- Lista de rotas ----
type Trip = { from: string; to: string; rate: number; linked: boolean; row: HTMLButtonElement; stat: HTMLElement };
const trips: Trip[] = level.demand.map(([from, to, rate]) => {
  const row = document.createElement("button");
  row.type = "button";
  const names = document.createElement("span");
  names.append(cityName(from), " → ", cityName(to));
  const stat = document.createElement("small");
  row.append(names, stat);
  row.style.setProperty("--cor", level.places.find((p) => p.id === from)!.tint);
  const trip: Trip = { from, to, rate, linked: false, row, stat };
  // Com o mouse basta passar por cima; no toque, um toque mostra e outro esconde.
  row.onpointerenter = (e) => { if (e.pointerType === "mouse") trace(trip); };
  row.onpointerleave = (e) => { if (e.pointerType === "mouse") trace(pinned); };
  row.onclick = () => {
    pinned = pinned === trip ? null : trip;
    trace(pinned);
  };
  return trip;
});
let pinned: Trip | null = null;
let traced: Trip | null = null;
function trace(t: Trip | null) {
  traced = t;
  const at = (id: string) => level.places.find((p) => p.id === id)!;
  view.showTrip(t && at(t.from), t && at(t.to));
  for (const x of trips) x.row.setAttribute("aria-pressed", String(x === pinned));
}
/** Refaz a lista depois de uma mudança na obra: as que faltam vêm primeiro. */
function routes() {
  game.survey();
  for (const t of trips) t.linked = !!game.trip(t.from, t.to);
  const group = (name: string, list: Trip[]) => {
    if (!list.length) return [];
    const title = document.createElement("b");
    title.textContent = name;
    return [title, ...list.map((t) => t.row)];
  };
  $("rotas-lista").replaceChildren(...group("Falta ligar", trips.filter((t) => !t.linked)), ...group("Já tem caminho", trips.filter((t) => t.linked)));
  const left = trips.filter((t) => !t.linked).length;
  $("rotas").dataset.falta = String(left);
  $("rotas-titulo").firstElementChild!.textContent = left ? `${left === 1 ? "Falta" : "Faltam"} ${left} de ${trips.length} rotas` : `As ${trips.length} rotas têm caminho`;
  trace(traced);
}
/** Na obra, quantos carros por minuto cada rota pede; no pico, quantos estão parados. */
function routeStats() {
  for (const t of trips) {
    const { all, still } = game.onRoute(t.from, t.to);
    const live = game.phase !== "obra";
    const text = !live ? `${(t.rate * game.day.load).toFixed(0)}/min` : still ? `${still} de ${all} parados` : `${all} andando`;
    if (t.stat.textContent !== text) t.stat.textContent = text;
    t.row.dataset.trava = String(live && still >= 4 && still > all * 0.4);
  }
}
function foldRoutes(open: boolean) {
  $("rotas-titulo").setAttribute("aria-expanded", String(open));
  $("rotas-lista").hidden = !open;
}
$("rotas-titulo").onclick = () => foldRoutes($("rotas-lista").hidden);
foldRoutes(innerWidth >= 1116 && !TOUCH);

// ---- Painel do cruzamento ----
let tokens: { el: HTMLElement; place: () => { x: number; y: number }; tick?: () => void }[] = [];
function pick(id: number | null) {
  view.cancel();
  if (id !== null) trace((pinned = null));
  view.open(id);
  draw();
  sheet();
}
view.onPick = pick;

/** Depois de mexer no cruzamento: o desenho do chão se refaz conforme as conexões. */
function reshape(ground = true) {
  if (ground) {
    view.refresh();
    chips();
    routes();
  }
  else view.signal();
  keep();
  draw();
  sheet();
}

function button(text: string, run: () => void, on?: boolean) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  if (on !== undefined) press(b, on);
  b.onclick = run;
  return b;
}

/** Botões sobre as faixas do cruzamento aberto. */
function laneTokens() {
  $("faixas").replaceChildren();
  tokens = [];
  const n = chosen();
  if (!n) return;
  const names = laneNames(net, n);
  const arms = net.armsOf(n.id);
  const { tab, lane } = view.sheet;
  const building = game.phase === "obra";
  const put = (el: HTMLElement, place: () => { x: number; y: number }, tick?: () => void) => {
    $("faixas").append(el);
    tokens.push({ el, place, tick });
  };
  const signal = tab === "sinal" && n.mode === "semaforo";
  const phase = net.phasesOf(n)[view.sheet.phase];
  arms.forEach((arm, i) => {
    for (let l = 0; l < Math.max(lanesIn(arm), lanesOut(arm)); l++) {
      const key = laneKey(arm, l);
      const name = names.get(key)!;
      const el = button(name, () => {
        if (signal && phase) {
          net.editPhases(n, (list) => {
            const p = list[view.sheet.phase];
            p.open = p.open.includes(key) ? p.open.filter((k) => k !== key) : [...p.open, key];
            return list;
          });
          return reshape(false);
        }
        view.sheet.lane = lane === key ? null : key;
        view.sheet.hover = null;
        reshape(false);
      });
      el.className = "faixa";
      if (l >= lanesIn(arm)) el.hidden = true;
      el.style.setProperty("--cor", ARM_TINT[i]);
      el.setAttribute("aria-label", `Faixa ${name}, chegando`);
      if (!el.hidden) press(el, signal ? phase.open.includes(key) : lane === key);
      put(el, () => view.lanePoint(n, arm, l, false), n.mode === "semaforo" && !building ? () => {
        const left = game.countdown(n, key);
        el.textContent = left === null ? name : `${name} ${left}`;
        el.dataset.luz = game.light(n, key);
      } : undefined);

      if (tab !== "rotas" || !lane || !building) continue;
      const source = arms.find((a) => Array.from({ length: lanesIn(a) }, (_, k) => laneKey(a, k)).includes(lane));
      if (source === arm || l >= lanesOut(arm)) continue;
      const linked = net.routesAt(n).some((r) => r.key === lane && r.outKey === key);
      const exit = button(name, () => {
        net.toggleRoute(n, lane, key);
        reshape();
      });
      exit.className = "saida";
      exit.style.setProperty("--cor", ARM_TINT[i]);
      exit.setAttribute("aria-label", `${linked ? "Cortar" : "Permitir"} a ida de ${names.get(lane)} para ${name}`);
      press(exit, linked);
      exit.onpointerenter = () => aimExit(key);
      exit.onpointerleave = () => aimExit(null);
      exit.dataset.ligada = String(linked);
      put(exit, () => view.lanePoint(n, arm, l, true));
    }
    if (building && lanesIn(arm) && (signal || (tab === "regras" && n.mode !== "livre"))) poleHandle(n, arm, put);
  });
}

function aimExit(key: string | null) {
  if (view.sheet.hover === key) return;
  view.sheet.hover = key;
  view.paintRoutes();
}

function poleHandle(n: NonNullable<ReturnType<typeof chosen>>, arm: Arm, put: (el: HTMLElement, place: () => { x: number; y: number }) => void) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "poste";
  el.setAttribute("aria-label", "Arrastar o poste");
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (m) => view.dragPole(n, arm, m);
  };
  el.onpointerup = el.onpointercancel = () => {
    el.onpointermove = null;
    reshape();
  };
  put(el, () => view.polePoint(n, arm));
}

function sheet() {
  const n = chosen();
  laneTokens();
  if (!n) return;
  const { tab, lane } = view.sheet;
  const building = game.phase === "obra";
  const names = laneNames(net, n);
  const shape = shapeOf(net, n);
  const body = $("ajuste");
  const row = (...parts: HTMLElement[]) => {
    const d = document.createElement("div");
    d.className = "grupo";
    d.append(...parts);
    return d;
  };
  for (const b of all("[data-aba]")) press(b, b.dataset.aba === tab);
  const rows: HTMLElement[] = [];
  let help = "";
  const lost = game.phase === "obra" ? game.missing() : null;
  const closed = net.lanesIn(n).filter((l) => !shape.routes.some((r) => r.key === l.key)).map((l) => names.get(l.key));

  if (tab === "rotas") {
    const outs = lane ? shape.routes.filter((r) => r.key === lane).map((r) => names.get(r.outKey)) : [];
    if (!building) help = "As rotas só mudam durante a obra.";
    else if (lane) {
      help = outs.length ? `${names.get(lane)} pode ir para ${outs.join(", ")}. Toque nos círculos para ligar ou cortar.` : `${names.get(lane)} está fechada: nenhum carro entra por ela.`;
      rows.push(row(
        button("Cortar todas", () => { net.setRoutes(n, lane, []); reshape(); }),
        button("Voltar ao padrão", () => { net.setRoutes(n, lane, null); reshape(); }),
      ));
    } else {
      help = shape.pairs.length
        ? "Toque numa faixa que chega para escolher para onde ela pode ir."
        : "Nenhuma rota se cruza aqui: o cruzamento deixou de existir e ninguém para.";
      if (shape.pairs.length && shape.soft) help = `Aqui ninguém atravessa: a via principal passa direto e quem entra espera a vez. ${help}`;
      if (Object.keys(n.custom?.routes ?? {}).length) rows.push(row(button("Todas no padrão", () => {
        for (const k of Object.keys(n.custom?.routes ?? {})) net.setRoutes(n, k, null);
        reshape();
      })));
    }
    if (building && !lane && atGrade(net, n, shape.soft)) {
      help = "Alguém cruza a rodovia no chão: todos freiam e a vantagem dela some. No trevo, a outra via passa por cima e as alças ligam as duas.";
      rows.unshift(row(button("Montar trevo", () => {
        const before = net.save();
        const spent = net.spent;
        const why = buildInterchange(net, n);
        if (why) return note(why, 8);
        undo.push(before);
        pick(null);
        changed();
        note(`Trevo montado por ${money(net.spent - spent)}. Se não gostar, use Desfazer.`, 8);
      })));
    }
    if (closed.length && !lane) help += ` Fechadas: ${closed.join(", ")}.`;
  }

  if (tab === "regras") {
    rows.push(row(...(["livre", "preferencia", "pare"] as Mode[]).map((m) => button(MODE[m], () => { net.preset(n, m); reshape(false); }, n.mode === m)),
      button("Trocar a principal", () => { n.flip = !n.flip; net.preset(n, n.mode === "pare" ? "pare" : "preferencia"); reshape(false); })));
    const at = net.lanesIn(n).find((l) => l.key === lane);
    if (at && n.mode !== "semaforo") {
      const now = net.ruleOf(n, at.arm, at.lane);
      rows.push(row(...(["segue", "cede", "para"] as Rule[]).map((x) => button(`${names.get(lane!)} ${RULE[x]}`, () => { net.setRule(n, lane!, x); reshape(false); }, now === x && n.mode !== "livre"))));
    }
    help = n.mode === "semaforo"
      ? "Com o semáforo ligado, quem manda é a luz. Escolha um modelo acima para desligar."
      : n.mode === "livre"
        ? "Sem placa, passa primeiro quem vem da direita. Toque numa faixa para dar uma regra só para ela."
        : "Verde passa direto, amarelo cede a vez, vermelho para sempre. Toque numa faixa para mudar só a dela.";
  }

  if (tab === "sinal") {
    if (n.mode !== "semaforo") {
      rows.push(row(button("Ligar o semáforo", () => { net.preset(n, "semaforo"); reshape(); })));
      help = "Com o semáforo você define as fases, a ordem delas e quanto tempo cada faixa fica aberta.";
    } else {
      const list = net.phasesOf(n);
      const s = view.sheet;
      s.phase = Math.min(s.phase, list.length - 1);
      const strip = row(
        ...list.map((p, i) => button(`Fase ${i + 1}: ${p.green} s`, () => { s.phase = i; reshape(false); }, i === s.phase)),
        ...(list.length < MAX_PHASES ? [button("+ Fase", () => { net.editPhases(n, (l) => [...l, { green: 10, open: [] }]); s.phase = list.length; reshape(false); })] : []),
      );
      const move = (d: number) => () => {
        const to = (s.phase + d + list.length) % list.length;
        net.editPhases(n, (l) => { [l[s.phase], l[to]] = [l[to], l[s.phase]]; return l; });
        s.phase = to;
        reshape(false);
      };
      const order = row(button("Antes", move(-1)), button("Depois", move(1)),
        button("Apagar", () => { net.editPhases(n, (l) => l.filter((_, i) => i !== s.phase)); reshape(false); }),
        button("Desligar", () => { net.preset(n, "livre"); reshape(); }));
      (order.children[2] as HTMLButtonElement).disabled = list.length < 2;
      const times = document.createElement("div");
      times.id = "tempos";
      times.append(
        slider(`Verde da fase ${s.phase + 1}`, 4, 45, list[s.phase].green, (v) => net.editPhases(n, (l) => { l[s.phase].green = v; return l; })),
        slider("Atraso do ciclo", 0, 60, n.delay ?? 0, (v) => { n.delay = v; }),
      );
      rows.push(strip, order, times, cycleChart(n, names));
      const never = net.lanesIn(n).filter((l) => !list.some((p) => p.open.includes(l.key)) && shape.routes.some((r) => r.key === l.key)).map((l) => names.get(l.key));
      const crossing = shape.pairs.filter(([a, b]) => a.from !== b.from && !(a.head.x * b.head.x + a.head.z * b.head.z < -0.6) && list[s.phase].open.includes(a.key) && list[s.phase].open.includes(b.key));
      help = never.length
        ? `Atenção: ${never.join(", ")} nunca abre.`
        : crossing.length
          ? `Atenção: ${names.get(crossing[0][0].key)} e ${names.get(crossing[0][1].key)} se cruzam abertas na mesma fase.`
          : "Toque nas faixas para abrir ou fechar nesta fase. Arraste o poste pelo círculo branco.";
    }
  }
  if (lost) help = `Atenção: falta caminho de ${cityName(lost[0])} para ${cityName(lost[1])}. ${help}`;
  body.replaceChildren(...rows);
  $("ajuda").textContent = help;
}

function slider(name: string, min: number, max: number, value: number, set: (v: number) => void) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  const out = document.createElement("output");
  Object.assign(input, { type: "range", min: String(min), max: String(max) });
  input.value = String(value);
  out.textContent = `${value} s`;
  input.oninput = () => {
    set(Number(input.value));
    out.textContent = `${input.value} s`;
    keep();
  };
  // Só refaz o painel no fim, para não soltar o controle da mão do jogador.
  input.onchange = () => sheet();
  label.append(name, input, out);
  return label;
}

/** Linha do tempo do ciclo: quanto cada faixa fica aberta e fechada. */
function cycleChart(n: NonNullable<ReturnType<typeof chosen>>, names: Map<string, string>) {
  const box = document.createElement("div");
  box.id = "ciclo";
  const cycle = net.cycleOf(n);
  for (const { key } of net.lanesIn(n)) {
    const line = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = names.get(key)!;
    const bar = document.createElement("i");
    const stops: string[] = [];
    const tint = { verde: "#2fae68", amarelo: "#f0b62e", vermelho: "#d9a79f" };
    let was = net.lightAt(n, key, 0.01);
    let from = 0;
    for (let t = 1; t <= cycle; t++) {
      const now = t === cycle ? null : net.lightAt(n, key, t + 0.01);
      if (now === was) continue;
      stops.push(`${tint[was]} ${(from / cycle) * 100}% ${(t / cycle) * 100}%`);
      from = t;
      was = now!;
    }
    bar.style.background = `linear-gradient(90deg, ${stops.join(", ")})`;
    const open = net.timesOf(n, key);
    const text = document.createElement("span");
    text.textContent = `abre ${open.verde} s, fecha ${open.vermelho + open.amarelo} s`;
    line.append(name, bar, text);
    box.append(line);
  }
  return box;
}

for (const b of all("[data-aba]")) b.onclick = () => {
  view.sheet = { tab: b.dataset.aba as Tab, lane: null, phase: 0, hover: null };
  reshape(false);
};
$("fechar").onclick = () => pick(null);

// ---- Comandos ----
type Road = Extract<View["tool"], { kind: "via" }>;
let last = view.tool as Road;
function pickTool(change: Partial<Road>) {
  last = { ...last, ...change };
  // Com a troca ligada, escolher outro tipo só muda para qual via trocar.
  const swapping = view.tool.kind === "trocar" && change.cls && Object.keys(change).length === 1;
  view.tool = swapping ? { kind: "trocar", cls: last.cls } : last;
  if (change.draw) view.cancel();
  draw();
}
function tool(text: string, icon: string, run: () => void) {
  const b = button("", run);
  b.innerHTML = icon;
  const name = document.createElement("span");
  name.textContent = text;
  b.append(name);
  return b;
}
const shapes: Record<Draw, HTMLButtonElement> = {
  reta: tool("Reta", ICON.reta, () => pickTool({ draw: "reta" })),
  curva: tool("Curva", ICON.curva, () => pickTool({ draw: "curva" })),
  arco: tool("Arco", ICON.arco, () => pickTool({ draw: "arco" })),
  rotatoria: tool("Rotatória", ICON.rotatoria, () => pickTool({ draw: "rotatoria" })),
};
const swap = tool("Trocar", ICON.trocar, () => {
  view.cancel();
  view.tool = view.tool.kind === "trocar" ? last : { kind: "trocar", cls: last.cls };
  draw();
});
const wreck = tool("Demolir", ICON.demolir, () => {
  view.cancel();
  view.tool = view.tool.kind === "demolir" ? last : { kind: "demolir", whole: false };
  draw();
});
const undoer = tool("Desfazer", ICON.desfazer, () => {});
undoer.id = "desfazer";
$("tracos").append(...Object.values(shapes), swap, wreck, undoer);
const AIDS = { ligar: "Ligar", guias: "Guias", angulo: "Ângulo", grade: "Grade", emendar: "Emendar" } as const;
const AID_USE: Record<keyof typeof AIDS, string> = {
  ligar: "Ligar: o ponto gruda nas pontas e nas vias próximas, e as vias se conectam.",
  guias: "Guias: uma linha laranja mostra quando o ponto está alinhado com outra via.",
  angulo: "Ângulo: a reta gira de 15 em 15 graus e chega às vias em ângulo reto; a curva vira de 15 em 15 graus.",
  grade: "Grade: longe das vias, o ponto cai de 10 em 10 metros.",
  emendar: "Emendar: depois de construir, a próxima via já sai da ponta.",
};
let hint = "";
const aids = (Object.keys(AIDS) as (keyof typeof AIDS)[]).map((k) => {
  const b = tool(AIDS[k], ICON[k], () => {
    view.aids[k] = !view.aids[k];
    // Grade e ângulo disputam o mesmo ponto; liga um por vez.
    if (k === "grade" && view.aids.grade) view.aids.angulo = false;
    if (k === "angulo" && view.aids.angulo) view.aids.grade = false;
    draw();
  });
  b.onpointerenter = (e) => { if (e.pointerType === "mouse") { hint = AID_USE[k]; draw(); } };
  b.onpointerleave = () => { if (hint) { hint = ""; draw(); } };
  return { k, b };
});
$("encaixes").append(...aids.map((a) => a.b));
let peek: Cls | null = null;
const USE: Record<string, string> = {
  Rua: "barata e faz curva fechada. Serve para pouco movimento.",
  Avenida: "aguenta bem cruzamento e semáforo. Serve onde muita gente vira.",
  Rodovia: "é a que mais rende sem parada, mas trava se alguém cruzar no chão. Ligue com alça e elevado.",
  "Alça": "entra e sai da rodovia pela direita, sem parar ninguém.",
};
const purpose = (c: Cls) => `${c === "alca" ? "Alça" : SPEC[c].group}: ${USE[c === "alca" ? "Alça" : SPEC[c].group]} ${money(SPEC[c].rate * 100)} a cada 100 m.`;
const roadsUi: { cls: Cls; b: HTMLButtonElement }[] = [];
for (const group of ["Rua", "Avenida", "Rodovia"] as const) {
  const box = document.createElement("div");
  box.className = "familia";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", group);
  const title = document.createElement("b");
  title.textContent = group;
  const list = document.createElement("div");
  for (const cls of (Object.keys(SPEC) as Cls[]).filter((c) => SPEC[c].group === group)) {
    const b = tool(SPEC[cls].name, roadIcon(cls), () => pickTool({ cls }));
    // Com o mouse em cima, diz para que serve antes de escolher.
    b.onpointerenter = (e) => { if (e.pointerType === "mouse") { peek = cls; draw(); } };
    b.onpointerleave = () => { if (peek) { peek = null; draw(); } };
    roadsUi.push({ cls, b });
    list.append(b);
  }
  box.append(title, list);
  $("vias").append(box);
}
const heightsUi = ([-3, -2, -1, 0, 1, 2, 3] as Height[]).map((h) => {
  const b = tool(h ? `${TIMES[h].toFixed(1).replace(".", ",").replace(",0", "")}×` : "Chão", heightIcon(h), () => pickTool({ level: h }));
  b.setAttribute("aria-label", h > 0 ? `Elevado, nível ${h}` : h < 0 ? `Túnel, nível ${-h}` : "No chão");
  $("alturas").append(b);
  return { h, b };
});
for (const b of all("[data-carta-de]")) b.onclick = () => {
  // Tocar de novo na aba aberta recolhe o painel e deixa o mapa livre.
  const open = $("obra").dataset.carta === b.dataset.cartaDe;
  $("obra").dataset.carta = open ? "" : b.dataset.cartaDe;
  draw();
};
view.onSwap = (id) => {
  const before = net.save();
  const why = net.swap(id, last.cls);
  if (why) return note(why);
  undo.push(before);
  changed();
  note(oneWay(last.cls) ? "Via trocada. Toque de novo para inverter o sentido." : `A via virou ${SPEC[last.cls].group.toLowerCase()}.`);
};
$("desfazer").onclick = () => {
  if (view.from) view.cancel();
  else if (undo.length) {
    net.load(undo.pop()!);
    changed();
  }
  draw();
};
const chosen = () => (view.selected === null ? undefined : net.nodes.get(view.selected));
for (const d of level.days) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.dia = d.id;
  b.onclick = () => {
    game.day = d;
    draw();
  };
  $("dias").append(b);
}
for (const b of all("[data-vel]")) b.onclick = () => {
  speed = Number(b.dataset.vel);
  draw();
};
$("camera").onclick = () => view.home();
$("soltar").onclick = () => {
  if (game.phase === "obra") {
    view.cancel();
    const miss = game.missing();
    if (miss) return note(`Falta caminho de ${cityName(miss[0])} para ${cityName(miss[1])}.`);
    game.start();
    note("Trânsito solto. Não deixe a fila chegar à placa de nenhuma cidade.");
  } else game.togglePause();
  draw();
  sheet();
};
const back = () => {
  game.clear();
  $("fim").hidden = true;
  draw();
  sheet();
};
$("parar").onclick = $("de-novo").onclick = back;
$("seguinte").onclick = () => {
  const won = game.phase === "venceu";
  const next = level.days[level.days.indexOf(game.day) + 1];
  back();
  if (won && next) game.day = next;
  $("soltar").click();
};
/** Volta um passo: nada pronto é apagado nem cobrado. Devolve o que faria, sem fazer, com `dry`. */
function goBack(dry = false): boolean {
  const building = game.phase === "obra";
  const steps: [boolean, () => void][] = [
    [!$("fim").hidden, () => {}],
    [!!chosen() && !!view.sheet.lane, () => { view.sheet.lane = view.sheet.hover = null; reshape(false); }],
    [!!chosen(), () => pick(null)],
    [building && !!view.bend, () => view.unbend()],
    [building && !!view.from, () => view.cancel()],
    [building && view.tool.kind !== "nada", () => { view.tool = { kind: "nada" }; view.cancel(); draw(); }],
  ];
  const step = steps.find(([on]) => on);
  if (step && !dry) step[1]();
  return !!step;
}
// Botão direito parado volta um passo; arrastando, continua girando a câmera.
let rightAt: { x: number; y: number } | null = null;
addEventListener("pointerdown", (e) => { if (e.button === 2) rightAt = { x: e.clientX, y: e.clientY }; }, true);
addEventListener("pointerup", (e) => {
  if (e.button !== 2 || !rightAt) return;
  const still = Math.hypot(e.clientX - rightAt.x, e.clientY - rightAt.y) < 6;
  rightAt = null;
  if (still) goBack();
}, true);
addEventListener("contextmenu", (e) => e.preventDefault());

// ---- Linha até o mouse e dica ao lado dele ----
const mouse = { x: 0, y: 0, on: false, el: null as Element | null };
addEventListener("pointermove", (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY, on: e.pointerType === "mouse", el: e.target as Element }), true);
document.documentElement.addEventListener("pointerleave", () => (mouse.on = false));

function swapText() {
  const p = view.planned;
  if (!p) return "";
  if (!p.ok) return p.why;
  return p.cost < 0 ? `Trocar e receber ${money(-p.cost)}` : p.cost ? `Trocar por mais ${money(p.cost)}` : "Inverter o sentido";
}

/** O que o clique faz onde o mouse está; vazio quando não faz nada. */
function leftAction(): string {
  const el = mouse.el?.closest<HTMLElement>("button, #mapa");
  const n = chosen();
  const building = game.phase === "obra";
  if (!el) return "";
  if (el.classList.contains("no")) return "Editar cruzamento";
  if (el.classList.contains("poste")) return "Arrastar o poste";
  if (n && el.classList.contains("saida")) return el.dataset.ligada === "true" ? "Desconectar" : "Conectar";
  if (n && el.classList.contains("faixa")) {
    if (view.sheet.tab === "sinal" && n.mode === "semaforo") return el.getAttribute("aria-pressed") === "true" ? "Fechar nesta fase" : "Abrir nesta fase";
    return el.getAttribute("aria-pressed") === "true" ? "Soltar faixa" : "Escolher faixa";
  }
  if (el.id !== "mapa") return "";
  if (view.over === "cruzamento") return "Editar cruzamento";
  if (n) return view.sheet.tab === "rotas" && view.sheet.lane && building ? "Escolha uma saída" : "";
  if (!building) return "";
  const { tool } = view;
  if (tool.kind === "trocar" || tool.kind === "demolir") return view.over === "via" ? (tool.kind === "demolir" ? (view.hand?.tip ?? "") : swapText()) : "";
  if (tool.kind !== "via") return "";
  if (tool.draw === "rotatoria" && !view.from) return "Marcar o centro";
  if (!view.from) return view.snapped ? `Começar ${view.snapped}` : "";
  if (tool.draw === "arco" && !view.bend) return "Marcar o canto";
  const p = view.planned;
  return p ? (p.ok ? `${p.ring ? `Raio ${p.ring.r} m. ` : ""}Construir por ${money(p.cost)}${view.snapped ? `, ${view.snapped}` : ""}` : p.why) : "";
}

function pointerAids() {
  const tip = $("dica");
  const inMap = mouse.on && !!mouse.el?.closest("#mapa, #faixas, #nos") && $("fim").hidden;
  const left = inMap ? leftAction() : "";
  const right = inMap && goBack(true);
  tip.hidden = !inMap || (!left && !(right && (chosen() || view.from)));
  if (!tip.hidden) {
    const [l, r] = [$("dica-clique"), $("dica-voltar")];
    l.hidden = !left;
    r.hidden = !right;
    if (l.lastElementChild!.textContent !== left) l.lastElementChild!.textContent = left;
    const x = Math.min(innerWidth - tip.offsetWidth - 8, mouse.x + 18);
    const y = mouse.y + 60 > innerHeight - $("mesa").offsetHeight ? mouse.y - 50 : mouse.y + 22;
    tip.style.transform = `translate(${x}px, ${y}px)`;
  }

  // Linha tracejada da faixa escolhida até o mouse.
  const thread = $("fio");
  const n = chosen();
  const key = view.sheet.lane;
  const from = n && key && view.sheet.tab === "rotas" && game.phase === "obra" && inMap && !view.sheet.hover ? net.lanesIn(n).find((x) => x.key === key) : undefined;
  thread.toggleAttribute("hidden", !from);
  if (!n || !from) return;
  const a = view.lanePoint(n, from.arm, from.lane, false);
  const c = view.laneAhead(n, from.arm, from.lane);
  const d = `M${a.x} ${a.y}Q${c.x} ${c.y} ${mouse.x} ${mouse.y}`;
  for (const path of thread.children) path.setAttribute("d", d);
  (thread.lastElementChild as SVGElement).style.stroke = ARM_TINT[net.armsOf(n.id).indexOf(from.arm)];
}

addEventListener("keydown", (e) => {
  if (e.code === "PageUp" || e.code === "PageDown") {
    e.preventDefault();
    pickTool({ level: Math.max(-3, Math.min(3, last.level + (e.code === "PageUp" ? 1 : -1))) as Height });
  }
  if (e.key === "Escape") goBack();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") $("desfazer").click();
});

// ---- Tela ----
let held = "";
/** Liga no mapa a ferramenta escolhida no menu. */
function grip() {
  const { tool } = view;
  const key = JSON.stringify(tool.kind === "via" || tool.kind === "trocar" ? 0 : tool);
  if (key === held) return;
  held = key;
  const was = view.hand;
  view.hand = tool.kind === "demolir" ? new StretchHand(view, net, hooks, "demolir", tool.whole) : null;
  was?.cancel();
}
const press = (b: HTMLElement, on: boolean) => b.setAttribute("aria-pressed", String(on));
function draw() {
  const p = game.phase;
  const building = p === "obra";
  grip();
  const n = chosen();
  const left = Math.max(0, Math.ceil(level.peak - game.clock));
  $("relogio").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("passaram").textContent = String(game.served);
  $("espera").textContent = `${Math.round(game.meanWait)} s`;
  $("gasto").textContent = money(net.spent);
  $("teto").textContent = money(level.budget);
  $("painel").classList.toggle("estourou", net.spent > level.budget);
  $("painel").classList.toggle("emobra", building);

  $("obra").hidden = !building || !!n;
  $("sinal").hidden = !n;
  $("rodape").hidden = building && !!n;
  const tool = view.tool;
  for (const { cls, b } of roadsUi) press(b, (tool.kind === "via" || tool.kind === "trocar") && cls === last.cls);
  for (const { h, b } of heightsUi) press(b, tool.kind === "via" && h === last.level);
  for (const k of Object.keys(shapes) as Draw[]) press(shapes[k], tool.kind === "via" && k === last.draw);
  press(swap, tool.kind === "trocar");
  press(wreck, tool.kind === "demolir");
  for (const { k, b } of aids) press(b, view.aids[k]);
  for (const b of all("[data-carta-de]")) press(b, b.dataset.cartaDe === $("obra").dataset.carta);
  $<HTMLButtonElement>("desfazer").disabled = !undo.length && !view.from;
  if (!n) $("ajuda").textContent = building && hint
    ? hint
    : building && peek
    ? purpose(peek)
    : !building
    ? "Clique num cruzamento para mexer na preferência e no semáforo sem parar o trânsito."
    : tool.kind === "nada"
      ? "Nada na mão. Escolha uma via para construir ou clique num cruzamento para editar."
    : tool.kind === "demolir"
      ? "Clique num pedaço da via para demolir só ele, ou arraste para pegar mais. Com Shift, vai a via inteira."
      : tool.kind === "trocar"
        ? `Escolha o novo tipo aqui em cima e clique na via. Agora ela vira ${SPEC[tool.cls].group.toLowerCase()} (${SPEC[tool.cls].name.toLowerCase()}). Repetir na mão única inverte o sentido.`
      : last.draw === "rotatoria"
        ? view.from ? pricing || "Afaste o mouse do centro para aumentar o raio e clique para construir." : "Clique onde fica o centro. Ela terá as faixas da via escolhida, sempre no chão."
      : view.from && last.draw === "arco" && !view.bend
        ? "Marque o canto do arco, depois o fim."
      : view.from
        ? pricing || (oneWay(last.cls) ? "Agora escolha o fim: os carros andam do começo para o fim." : "Agora escolha onde a via termina.")
        : net.spent ? purpose(last.cls) : `Toque num círculo laranja ou numa via para começar. ${HOW}`;

  routeStats();
  $("rotas").hidden = !!n;
  // Sem isto, a etiqueta taparia o centro do cruzamento que vira rotatória.
  $("nos").hidden = building && tool.kind === "via" && tool.draw === "rotatoria";
  $("dias").hidden = !building;
  for (const b of all("[data-dia]")) {
    const d = level.days.find((x) => x.id === b.dataset.dia)!;
    const s = saved.stars[d.id] ?? 0;
    b.textContent = s ? `${d.name} ${"★".repeat(s)}` : d.name;
    press(b, d === game.day);
  }
  $("parar").hidden = building;
  $("velocidade").hidden = building;
  for (const b of all("[data-vel]")) press(b, Number(b.dataset.vel) === speed);
  $("soltar").textContent = p === "pico" ? "Pausar" : p === "pausa" ? "Continuar" : "Soltar trânsito";
}

/** Etiqueta do cruzamento: o modo na obra; no pico, quantos esperam e quanto falta para a luz mudar. */
function label(n: NonNullable<ReturnType<typeof chosen>>) {
  if (game.phase === "obra") {
    const soft = kinds.get(n.id) ?? "";
    if (soft !== CROSSED && net.armsOf(n.id).some((a) => a.edge.ring)) return "Rotatória";
    if (soft !== CROSSED && n.mode !== "livre") return MODE[n.mode];
    return soft || MODE.livre;
  }
  const k = game.waiting(n);
  const wait = k === 1 ? "1 parado" : `${k} parados`;
  if (n.mode !== "semaforo") return wait;
  const left = net.lanesIn(n).filter((l) => game.light(n, l.key) === "verde").map((l) => game.countdown(n, l.key) ?? 99);
  return left.length ? `${wait}, verde ${Math.min(...left)} s` : wait;
}

function finish() {
  const won = game.phase === "venceu";
  const stars = game.stars(level.budget);
  const { day } = game;
  const next = level.days[level.days.indexOf(day) + 1];
  $("fim-titulo").textContent = won ? `${day.name}: a cidade andou` : `A fila chegou a ${cityName(game.lostAt!)}`;
  $("fim-texto").textContent = won
    ? `Passaram ${game.served} veículos.`
    : `Travou aos ${Math.round(game.clock)} s. Veja qual cruzamento segurou a fila: pode faltar faixa, outro caminho ou uma sinalização melhor.`;
  const goals: [string, boolean][] = [
    ["Segurar o pico inteiro", won],
    [`Obra até ${money(level.budget)} (foi ${money(net.spent)})`, won && net.spent <= level.budget],
    [`Espera média até ${day.wait} s (foi ${game.meanWait.toFixed(1).replace(".", ",")} s)`, won && game.meanWait <= day.wait],
  ];
  $("fim-metas").replaceChildren(...goals.map(([text, ok]) => {
    const li = document.createElement("li");
    li.textContent = text;
    li.className = ok ? "feita" : "";
    return li;
  }));
  $("seguinte").hidden = won && !next;
  $("seguinte").textContent = won ? `Testar: ${next?.name}` : "Soltar de novo";
  if (stars > (saved.stars[day.id] ?? 0)) {
    saved.stars[day.id] = stars;
    keep();
  }
  $("fim").hidden = false;
}

let then = performance.now();
let frames = 0;
let since = then;
let acc = 0;
function loop(now: number) {
  const dt = Math.min(0.1, (now - then) / 1000);
  then = now;
  if (game.phase === "pico") {
    acc += dt * speed;
    // Passo fixo: a mesma malha dá sempre o mesmo resultado.
    while (acc >= 1 / 30) {
      game.step(1 / 30);
      acc -= 1 / 30;
    }
    if (frames % 6 === 0) draw();
  }
  if ((game.phase === "venceu" || game.phase === "perdeu") && $("fim").hidden) {
    draw();
    finish();
  }
  const desk = $("mesa").offsetHeight;
  view.render(now);
  for (const { id, el, fill, spot } of tags) {
    el.hidden = view.selected !== null;
    const at = view.project(spot.x, 15, spot.z);
    const pad = el.offsetWidth / 2 + 8;
    const px = Math.max(pad, Math.min(innerWidth - pad, at.x));
    const py = Math.max(innerWidth < 720 ? 190 : 112, Math.min(innerHeight - desk - 20, at.y));
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    const q = game.queue(id);
    fill.style.width = `${Math.round(q * 100)}%`;
    el.dataset.nivel = game.spill[id] > 0 || q > 0.85 ? "cheio" : q > 0.5 ? "medio" : "bom";
  }
  for (const { id, el } of nodes) {
    const n = net.nodes.get(id);
    if (!n) continue;
    const at = view.project(n.x, 4, n.z);
    el.style.transform = `translate(${at.x}px, ${at.y - 14}px) translate(-50%, -100%)`;
    const text = label(n);
    if (el.textContent !== text) el.textContent = text;
    el.dataset.modo = n.mode;
    el.dataset.alerta = String(kinds.get(id) === CROSSED);
    el.hidden = id === view.selected;
  }
  for (const t of tokens) {
    const at = t.place();
    t.el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
    if (frames % 6 === 0) t.tick?.();
  }
  pointerAids();
  $("nota").classList.toggle("visivel", now < noteUntil);
  frames++;
  if (now - since > 1000) {
    $("fps").textContent = `${Math.round((frames * 1000) / (now - since))} quadros/s`;
    frames = 0;
    since = now;
  }
  requestAnimationFrame(loop);
}
chips();
routes();
draw();
note(level.brief, 14);
view.cover($("mesa").offsetHeight + 12);
view.home();
new ResizeObserver(() => view.cover($("mesa").offsetHeight + 12)).observe($("mesa"));
requestAnimationFrame(loop);

/** Usado só pelas conferências automáticas. */
Object.assign(window, { highway: { game, net, view } });
