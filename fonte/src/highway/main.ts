import "./style.css";
import { studio } from "./thumbs";
import { ICON, sceneIcon, heightIcon, profileIcon, roadIcon, SIGNS, TURN_ICON } from "./icons";
import { BUILD, LEVELS, MODE_KEY, PLAY, saveKey, TUTORIAL, type Cls, type Day, type Height } from "./levels";
import { Jam, type Culprit } from "./jam";
import { buildInterchange } from "./interchange";
import { readLast, writeLast } from "./last";
import { openMenu } from "./menu";
import { closeClouds, openClouds } from "./passage";
import { atGrade, laneNames, shapeOf } from "./junction";
import { lanesIn, lanesOut, laneKey, rampOf, RISE, spanOf, TIMES, MAX_PHASES, Net, oneWay, SPEC, type Arm, type Mode, type Node, type Rule, type State } from "./net";
import { MISSIONS, missionIndex } from "./missions";
import { KEYS, OPEN_MAP } from "./maps";
import { sandboxPanels } from "./panels";
import { sandboxLevel, SceneryHand, type Brush } from "./sandbox";
import { ARM_TINT, View, type Draw, type Tab } from "./scene";
import { CopyHand, StretchHand } from "./tools/hands";
import { allowReturns, canReturn, choices, cutRoutes, jammed, keepLanes, movements, NEXT, reserve, resetRoutes, returns, sameForAll, setMovement, signOf, turnMovement, turnSign, type Movement } from "./tools/links";
import { Traffic } from "./traffic";
import { startTutorial } from "./tutorial";
import { ambient, play, soundControls } from "./sound";
import solution from "./tutorial-obra.json";
import { Path, type V } from "./geo";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const all = (q: string) => [...document.querySelectorAll<HTMLButtonElement>(q)];
const level = PLAY === "sandbox" ? sandboxLevel() : MISSIONS[missionIndex()].level;
const net = new Net(level);
const game = new Traffic(net, level);
const jam = new Jam(net, game);
const cityName = (id: string) => level.places.find((p) => p.id === id)!.name;
const money = (k: number) => (k >= 1000 ? `R$ ${(k / 1000).toFixed(2).replace(".", ",")} mi` : `R$ ${k} mil`);

const MODE: Record<Mode, string> = { livre: "Sem placa", preferencia: "Preferência", pare: "Pare", semaforo: "Semáforo" };
const TOUCH = matchMedia("(pointer: coarse)").matches;
const HOW = TOUCH ? "" : "WASD move a câmera, a roda aproxima e o botão direito volta.";
const SIGN_NAME = { livre: "sem placa", segue: "preferencial", cede: "dê a preferência", para: "pare", misto: "regra por faixa" };
const MOVE_NAME = { esquerda: "à esquerda", reto: "em frente", direita: "à direita" };
const WHICH = "Dê a preferência: só espera se vier alguém. Pare: para todas as vezes, mesmo com a via vazia.";
/** Com semáforo, "cede" é a conversão livre: não espera o verde, mas espera quem vem. */
const CLEAR = "Livre: quem não cruza ninguém passa direto.";
const moveName = (n: { mode: Mode }, r: Movement["rule"]) => r === "livre" && n.mode !== "livre" ? "livre" : r === "luz" ? "no semáforo" : r === "cede" && n.mode === "semaforo" ? "livre" : SIGN_NAME[r];
const moveIcon = (n: { mode: Mode }, r: Movement["rule"]) => (r === "cede" && n.mode === "semaforo") || (r === "livre" && n.mode !== "livre") ? SIGNS.solto : SIGNS[r];
const RULE: Record<Rule, string> = { segue: "passa direto", cede: "cede a vez", para: "para todas as vezes" };

// ---- Obra salva no navegador ----
type Saved = { net?: State; stars: Record<string, number> };
const KEY = level.free ? KEYS.roads : saveKey(level.id);
let saved: Saved = { stars: {} };
try {
  saved = { stars: {}, ...JSON.parse((!TUTORIAL && localStorage.getItem(KEY)) || "{}") };
  // Na Campanha, obra feita sobre as vias antigas de uma cidade recomeça; as estrelas ficam.
  if (saved.net && (level.free || net.fits(saved.net))) {
    net.load(saved.net);
    if (level.free) net.syncPlaces();
  }
} catch {
  // Sem armazenamento, ou obra de uma versão antiga: começa do zero.
}
const undo: State[] = [];
let redo: State[] = [];
/** A obra logo depois de Desfazer ou Refazer: qualquer mudança além dela descarta o que dava para refazer. */
let settled = "";
const keep = () => {
  const now = net.save();
  if (redo.length && JSON.stringify(now) !== settled) redo = [];
  if (TUTORIAL) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved, net: now }));
  } catch {
    // Navegador sem armazenamento: o jogo segue, só não guarda.
  }
};

let view: View;
try {
  view = new View($<HTMLCanvasElement>("mapa"), net, game);
} catch (error) {
  $("falha").hidden = false;
  delete document.documentElement.dataset.nuvens;
  throw error;
}

const RESUME = "highway:volta";
/** Lê, grava ou apaga (null) um valor que dura até fechar a aba. */
function session(key: string, value?: string | null) {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Sem armazenamento, o menu aparece de novo.
  }
  return null;
}
function restart(brush: Brush) {
  keep();
  session(MODE_KEY, "sandbox");
  session(RESUME, JSON.stringify({ at: view.camera.position.toArray(), target: view.controls.target.toArray(), brush }));
  location.reload();
}
const SCENERY: Record<Brush, string> = {
  cidade: "Clique onde fica a cidade. R gira a saída, Shift+R gira ao contrário. Clique numa cidade pronta para girar ela.",
  rodovia: "Aponte para uma beira do mapa: a rodovia entra por ali e traz trânsito de fora. R inclina, Shift+R inclina ao contrário. Clique numa pronta para girar ela.",
  rio: "Clique nos pontos por onde o rio passa e depois em Terminar rio. Um rio novo troca o antigo.",
  arvores: "Cada clique planta um grupo de árvores.",
  apagar: "Clique numa cidade, rodovia de fora, árvores ou rio para apagar.",
};

let speed = 1;
let noteUntil = 0;
let pricing = "";
const note = (text: string, seconds = 5) => {
  $("nota").textContent = text;
  noteUntil = performance.now() + seconds * 1000;
};

/** Emenda em que as faixas mudam: também dá para escolher quem vai para onde. */
function isSeam(n: Node) {
  const arms = net.armsOf(n.id);
  return arms.length === 2 && !n.deco && !n.place && !arms.some((a) => a.edge.ring) && (!!n.custom || arms[0].edge.cls !== arms[1].edge.cls);
}

function changed() {
  if (view.selected !== null && !(net.nodes.has(view.selected) && (net.isJunction(net.nodes.get(view.selected)!) || isSeam(net.nodes.get(view.selected)!)))) view.open(null);
  view.refresh();
  // As cores são da malha de antes; os cruzamentos marcados continuam valendo.
  painted = false;
  chips();
  routes();
  keep();
  draw();
}
view.onNote = (text) => note(text);
view.onPlan = (p) => {
  pricing = p ? (p.ok ? `${p.ring ? `Raio de ${p.ring.r} m, ` : ""}${p.meters} m, ${money(p.cost)}${p.wider ? `. A rotatória abre para ${p.wider.r} m de raio` : ""}` : p.why) : "";
  draw();
};
view.onBuild = (plan) => {
  undo.push(net.save());
  const before = [...net.nodes.values()].filter((n) => net.isJunction(n)).length;
  net.build(plan);
  play("construir");
  const fresh = [...net.nodes.values()].filter((n) => net.isJunction(n)).length > before;
  changed();
  if (fresh && worst()) note("Essa via cruza a rodovia no chão, e a rodovia trava ali. Clique no aviso e monte um trevo.", 9);
  else if (trips.length && !game.missing()) note("As cidades estão ligadas. Escolha a sinalização e solte o trânsito.", 7);
  else if (plan.ring) note("Rotatória pronta. Quem já está nela passa primeiro. Ligue as vias pela borda: ela abre sozinha se precisar.", 7);
  else if (plan.wider) note(`A rotatória abriu para ${plan.wider.r} m de raio para caber essa via.${plan.wider.tuned ? " Refaça os ajustes dela: eles voltaram ao padrão." : ""}`, 7);
  else if (fresh) note("Cruzamento novo. Clique nele para editar rotas, preferência e semáforo.", 7);
};
const hooks = {
  money, note,
  redraw: () => draw(),
  done: (before: State, text: string) => {
    undo.push(before);
    changed();
    play(/demolid|retirada/i.test(text) ? "demolir" : "construir");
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
  // Presa na estrada do lugar, já do lado de fora da área de obra. "fora" é o lado para onde a plaqueta cresce.
  const path = new Path(p.line);
  const outside = (q: V) => Math.abs(q.x) >= BUILD.x + 6 || Math.abs(q.z) >= BUILD.z + 6;
  let s = path.length;
  while (s > 0 && !outside(path.at(s))) s -= 2;
  const spot = path.at(s);
  const fora = Math.abs(spot.x) - BUILD.x > Math.abs(spot.z) - BUILD.z ? { x: Math.sign(spot.x), z: 0 } : { x: 0, z: Math.sign(spot.z) };
  return { id: p.id, el, fill, spot, fora };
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
  nodes = [...net.nodes.values()].filter((n) => net.isJunction(n) || isSeam(n)).map((n) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = net.isJunction(n) ? "no" : "no emenda";
    // Onde as faixas não mudam, a bolinha fica discreta.
    const [a, b] = net.armsOf(n.id);
    el.dataset.igual = String(!n.custom && lanesIn(a) === lanesOut(b) && lanesOut(a) === lanesIn(b));
    if (!net.isJunction(n)) el.setAttribute("aria-label", "Escolher as faixas desta emenda");
    el.onclick = () => {
      pick(view.selected === n.id ? null : n.id);
    };
    $("nos").append(el);
    return { id: n.id, el };
  });
}

// ---- Lista de rotas ----
type Trip = { from: string; to: string; rate: number; linked: boolean; row: HTMLButtonElement; stat: HTMLElement };
/** Lugar sem trânsito não pede caminho. */
const wanted = () => trips.filter((t) => t.rate > 0);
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
  const trips = wanted();
  if (pinned && !pinned.rate) traced = pinned = null;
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
  for (const t of wanted()) {
    const { all, still } = game.onRoute(t.from, t.to);
    const live = game.phase !== "obra";
    const text = !live ? `${(t.rate * game.day.load).toFixed(0)}/min` : still ? `${still}/${all} parados` : `${all} andando`;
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

// ---- Onde a fila trava ----
/** Há um mapa de lentidão para mostrar: o do teste em andamento ou o do último. */
let painted = false;
/** Piores cruzamentos, do mais grave para o menos, contando do 1. */
let ranking: Culprit[] = [];
let heatOn = true;
/** Há um teste em andamento ou um resultado que o jogador ainda não fechou. */
let tested = false;
const percent = (x: number) => `${Math.round(x * 100)}%`;
function spotName(id: number) {
  const n = net.nodes.get(id)!;
  if (!net.isJunction(n)) return "Emenda de faixas";
  if (kinds.get(id) === CROSSED) return "Rodovia cruzada no chão";
  if (net.armsOf(id).some((a) => a.edge.ring)) return "Rotatória";
  return n.mode === "livre" ? kinds.get(id) || "Cruzamento sem placa" : `Cruzamento com ${MODE[n.mode].toLowerCase()}`;
}
/** O que tentar ali, conforme o tipo do cruzamento. */
function remedy(id: number) {
  const n = net.nodes.get(id)!;
  if (!net.isJunction(n)) return "As faixas se juntam ali: leve a via larga mais adiante.";
  if (kinds.get(id) === CROSSED) return "Monte um trevo para ninguém cruzar a rodovia no chão.";
  if (net.armsOf(id).some((a) => a.edge.ring)) return "Tente mais uma faixa na rotatória ou outro caminho para parte dos carros.";
  if (n.mode === "semaforo") return "Tente mais verde para a entrada cheia, mais uma faixa ou outro caminho.";
  return "Tente um semáforo, mais uma faixa ou outro caminho.";
}
function culpritRows(run: (id: number) => void) {
  return ranking.map(({ node, share, peak }, i) => {
    const row = document.createElement("button");
    row.type = "button";
    const place = document.createElement("i");
    place.textContent = String(i + 1);
    const name = document.createElement("span");
    name.textContent = spotName(node);
    const stat = document.createElement("small");
    stat.textContent = `${percent(share)} da espera, até ${peak} ${peak === 1 ? "parado" : "parados"}`;
    name.append(stat);
    row.append(place, name);
    row.onclick = () => run(node);
    return row;
  });
}
let listed = "";
/** Refaz a lista; no fim do teste, quem segurou a cidade perdida vem primeiro. */
function rank() {
  // Com a obra parada, vale o resultado do teste, menos o que já foi demolido.
  const known = (id: number) => net.nodes.has(id) && (net.isJunction(net.nodes.get(id)!) || isSeam(net.nodes.get(id)!));
  ranking = (game.phase === "obra" ? ranking : jam.worst(game.phase === "perdeu" ? game.lostAt : null)).filter((c) => known(c.node)).slice(0, 3);
  const key = JSON.stringify(ranking.map((c) => [c.node, percent(c.share), c.peak, spotName(c.node)]));
  if (key === listed) return;
  listed = key;
  $("piores-lista").replaceChildren(...culpritRows((id) => pick(id)));
  $("piores-titulo").firstElementChild!.textContent = ranking.length ? "Onde a fila trava" : "Nenhum cruzamento travado";
}
function foldWorst(open: boolean) {
  $("piores-titulo").setAttribute("aria-expanded", String(open));
  $("piores-corpo").hidden = !open;
}
$("piores-titulo").onclick = () => foldWorst($("piores-corpo").hidden);
foldWorst(innerWidth >= 1116 && !TOUCH);
$("lentidao").onclick = () => {
  heatOn = !heatOn;
  draw();
};

// ---- Painel do cruzamento ----
let tokens: { el: HTMLElement; place: () => { x: number; y: number }; tick?: () => void }[] = [];
function pick(id: number | null) {
  view.cancel();
  if (id !== null) trace((pinned = null));
  view.open(id);
  if (id !== null && !net.isJunction(net.nodes.get(id)!)) view.sheet.tab = "rotas";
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

/** Mudança do painel que o Desfazer sabe voltar. */
const edit = (change: () => void) => () => {
  undo.push(net.save());
  change();
  reshape();
};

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
  const aimed = lane ? net.lanesIn(n).find((l) => l.key === lane)?.arm : undefined;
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
      const loose = n.mode === "semaforo" && !net.litLane(n, key);
      if (!el.hidden) press(el, signal ? phase.open.includes(key) && !loose : lane === key);
      if (signal && loose) {
        el.textContent = `${name} livre`;
        const always = net.routesAt(n).every((r) => r.key !== key || net.isClear(n, r.from, r.turn));
        el.onclick = () => note(always ? `${name} passa direto. ${CLEAR}` : `${name} não espera a luz. Para mudar, abra Preferência e toque nela.`, 6);
      }
      put(el, () => view.lanePoint(n, arm, l, false), n.mode === "semaforo" && !building && !loose ? () => {
        const left = game.countdown(n, key);
        el.textContent = left === null ? name : `${name} ${left}`;
        el.dataset.luz = game.light(n, key);
      } : undefined);

      if (tab !== "rotas" || !lane || !building) continue;
      const source = arms.find((a) => Array.from({ length: lanesIn(a) }, (_, k) => laneKey(a, k)).includes(lane));
      // No próprio braço, só o retorno da faixa de dentro.
      if (l >= lanesOut(arm) || (source === arm && (l > 0 || lane !== key))) continue;
      const linked = net.routesAt(n).some((r) => r.key === lane && r.outKey === key);
      const exit = button(name, () => {
        net.toggleRoute(n, lane, key);
        reshape();
      });
      exit.className = "saida";
      exit.style.setProperty("--cor", ARM_TINT[i]);
      exit.setAttribute("aria-label", source === arm ? `${linked ? "Cortar" : "Permitir"} o retorno de ${name}` : `${linked ? "Cortar" : "Permitir"} a ida de ${names.get(lane)} para ${name}`);
      if (source === arm) exit.innerHTML = ICON.retorno;
      press(exit, linked);
      exit.onpointerenter = () => aimExit(key);
      exit.onpointerleave = () => aimExit(null);
      exit.dataset.ligada = String(linked);
      put(exit, () => view.lanePoint(n, arm, l, true));
    }
    if (building && lanesIn(arm) && tab === "regras" && n.mode !== "semaforo" && !aimed) {
      const now = signOf(net, n, arm) as keyof typeof NEXT;
      const sign = button("", edit(() => turnSign(net, n, arm)));
      sign.className = "placa";
      sign.innerHTML = SIGNS[now];
      sign.dataset.vira = NEXT[now];
      sign.setAttribute("aria-label", `Via ${names.get(laneKey(arm, 0))![0]}: ${SIGN_NAME[now]}. Clique para: ${SIGN_NAME[NEXT[now]]}`);
      put(sign, () => view.signPoint(n, arm));
    }
    if (building && tab === "regras" && aimed === arm) for (const m of movements(net, n).filter((x) => x.arm === arm)) {
      const b = button("", m.clear ? () => note(CLEAR, 5) : edit(() => turnMovement(net, n, m)));
      b.className = "seta";
      b.innerHTML = TURN_ICON[m.turn] + moveIcon(n, m.rule);
      const list = choices(n);
      const next = moveName(n, list[(list.indexOf(m.rule as Rule) + 1) % list.length]);
      if (!m.clear) b.dataset.vira = next;
      b.setAttribute("aria-label", `Seguir ${MOVE_NAME[m.turn]}: ${moveName(n, m.rule)}. ${m.clear ? CLEAR : `Clique para: ${next}`}`);
      // A placa do movimento fica na saída para onde ele leva.
      put(b, () => view.lanePoint(n, m.to, Math.max(0, lanesOut(m.to) - 1) / 2, true));
    }
    if (building && lanesIn(arm) && (signal || (tab === "regras" && n.mode !== "livre" && !aimed))) poleHandle(n, arm, put);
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
  const cross = net.isJunction(n);
  $("ponto-nome").textContent = !cross ? "Emenda" : net.armsOf(n.id).some((a) => a.edge.ring) ? "Rotatória" : "Cruzamento";
  $("abas").hidden = !cross;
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
        tool("Voltar ao padrão", ICON.padrao, edit(() => net.setRoutes(n, lane, null))),
        tool("Cortar saídas", ICON.cortar, edit(() => net.setRoutes(n, lane, []))),
      ));
    } else {
      help = !cross
        ? "Toque numa faixa que chega para escolher em quais ela pode seguir."
        : shape.pairs.length
        ? "Toque numa faixa que chega para escolher para onde ela pode ir."
        : "Nenhuma rota se cruza aqui: o cruzamento deixou de existir e ninguém para.";
      if (cross && shape.pairs.length && shape.soft) help = `Aqui ninguém atravessa: a via principal passa direto e quem entra espera a vez. ${help}`;
      const back = returns(net, n);
      const turn = tool("Permitir retorno", ICON.retorno, edit(() => allowReturns(net, n, !back)));
      press(turn, back);
      turn.hidden = !canReturn(net, n);
      const reset = tool("Voltar ao padrão", ICON.padrao, edit(() => resetRoutes(net, n)));
      reset.disabled = !Object.keys(n.custom?.routes ?? {}).length;
      rows.push(row(tool("Manter na faixa", ICON.manter, edit(() => keepLanes(net, n))), turn, reset, tool("Remover conexões", ICON.cortar, edit(() => cutRoutes(net, n)))));
    }
    if (building && !lane && atGrade(net, n, shape.soft)) {
      help = "Alguém cruza a rodovia no chão: todos freiam e a vantagem dela some. No trevo, a outra via passa por cima e as alças ligam as duas.";
      rows.unshift(row(tool("Montar trevo", ICON.trevo, () => {
        const before = net.save();
        const spent = net.spent;
        const why = buildInterchange(net, n);
        if (why) return note(why, 8);
        undo.push(before);
        pick(null);
        changed();
        play("construir");
        note(`Trevo montado por ${money(net.spent - spent)}. Se não gostar, use Desfazer.`, 8);
      })));
    }
    if (closed.length && !lane) help += ` Fechadas: ${closed.join(", ")}.`;
  }

  if (tab === "regras") {
    rows.push(row(...(["livre", "preferencia", "pare"] as Mode[]).map((m) => button(MODE[m], () => { net.preset(n, m); reshape(false); }, n.mode === m)),
      tool("Trocar a principal", ICON.principal, () => { n.flip = !n.flip; net.preset(n, n.mode === "pare" ? "pare" : "preferencia"); reshape(false); })));
    const at = net.lanesIn(n).find((l) => l.key === lane);
    const ways = at ? movements(net, n).filter((m) => m.arm === at.arm) : [];
    const via = at ? names.get(laneKey(at.arm, 0))![0] : "";
    const own = ways.some((m) => m.own);
    if (at && building) {
      rows.push(row(...ways.map((m) => {
        const box = document.createElement("div");
        box.className = "mov";
        box.innerHTML = TURN_ICON[m.turn];
        if (m.clear) {
          const b = button("", () => note(CLEAR, 5), true);
          b.innerHTML = SIGNS.solto;
          b.title = CLEAR;
          b.setAttribute("aria-label", `Via ${via} ${MOVE_NAME[m.turn]}: livre. ${CLEAR}`);
          box.append(b);
        } else for (const r of choices(n)) {
          const b = button("", edit(() => setMovement(net, n, m, r)), m.rule === r);
          b.innerHTML = moveIcon(n, r);
          b.title = moveName(n, r);
          b.setAttribute("aria-label", `Via ${via} ${MOVE_NAME[m.turn]}: ${moveName(n, r)}`);
          box.append(b);
        }
        return box;
      }), ...(own ? [button("Igualar a entrada", edit(() => sameForAll(net, n, at.arm)))] : [])));
    }
    if (at && n.mode !== "semaforo" && !own && lanesIn(at.arm) > 1 && net.routesAt(n).some((r) => r.key === lane && !net.isClear(n, r.from, r.turn))) {
      const now = net.ruleOf(n, at.arm, at.lane);
      rows.push(row(...(["segue", "cede", "para"] as Rule[]).map((x) => button(`${names.get(lane!)} ${RULE[x]}`, () => { net.setRule(n, lane!, x); reshape(false); }, now === x && n.mode !== "livre"))));
    }
    const stuck = ways.map((m) => ({ m, lanes: jammed(net, n, m) })).find((x) => x.lanes.length);
    if (stuck && building) {
      const { m, lanes } = stuck;
      rows.push(row(button(`Faixa só para virar ${MOVE_NAME[m.turn]}`.replace("virar em frente", "seguir em frente"), edit(() => {
        const why = reserve(net, n, m);
        if (why) note(why, 8);
      }))));
      help = `Atenção: a ${lanes.map((l) => names.get(laneKey(m.arm, l))).join(", ")} é dividida. Quem espera o verde nela tranca quem está livre ${MOVE_NAME[m.turn]}.`;
    } else if (at) {
      help = `Via ${via}: ${ways.map((m) => `${MOVE_NAME[m.turn]} ${moveName(n, m.rule)}`).join(", ")}. ${ways.some((m) => m.clear) ? CLEAR : n.mode === "semaforo" ? "Livre não espera o verde, mas espera quem vem na via." : WHICH}`;
    } else help = n.mode === "semaforo"
      ? "Quem manda é a luz. Toque numa faixa que chega para deixar livre a direita, a esquerda ou o reto dela."
      : n.mode === "livre"
        ? "Sem placa, passa primeiro quem vem da direita. Toque no círculo de uma via para pôr uma placa nela."
        : `Toque na placa para mudar a via, ou numa faixa para mudar só um movimento. ${WHICH}`;
  }

  if (tab === "sinal") {
    if (n.mode !== "semaforo") {
      if (!level.noSignals) rows.push(row(button("Ligar o semáforo", () => { net.preset(n, "semaforo"); reshape(); })));
      help = level.noSignals
        ? "Nesta missão não há semáforo. Use a preferência, o pare, uma rotatória ou um trevo."
        : "Com o semáforo você define as fases, a ordem delas e quanto tempo cada faixa fica aberta.";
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
      const never = net.lanesIn(n).filter((l) => net.litLane(n, l.key) && !list.some((p) => p.open.includes(l.key)) && shape.routes.some((r) => r.key === l.key)).map((l) => names.get(l.key));
      const crossing = shape.pairs.filter(([a, b]) => [a, b].every((r) => net.ruleFor(n, r.from, r.lane, r.turn) === "luz") && a.from !== b.from && !(a.head.x * b.head.x + a.head.z * b.head.z < -0.6) && list[s.phase].open.includes(a.key) && list[s.phase].open.includes(b.key));
      help = never.length
        ? `Atenção: ${never.join(", ")} nunca abre.`
        : crossing.length
          ? `Atenção: ${names.get(crossing[0][0].key)} e ${names.get(crossing[0][1].key)} se cruzam abertas na mesma fase.`
          : building
            ? `Setas, luzes e retângulos verdes no chão: quem anda na fase ${s.phase + 1}. Vermelho: quem espera. Toque nas faixas para trocar. Conversão livre fica na aba Preferência.`
            : "Setas, luzes e retângulos no chão mostram o sinal de agora: verde anda, amarelo está fechando, vermelho espera.";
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
  for (const { key } of net.lanesIn(n).filter((l) => net.litLane(n, l.key))) {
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
/** Fotos em 3D para os botões; sem um segundo 3D, ficam os desenhos. */
const photo = studio();
function tool(text: string, icon: string, run: () => void) {
  const b = button("", run);
  b.innerHTML = icon;
  const name = document.createElement("span");
  name.textContent = text;
  b.append(name);
  return b;
}
const shapes: Record<Draw, HTMLButtonElement> = {
  reta: tool("Reta", photo?.shape("reta") ?? ICON.reta, () => pickTool({ draw: "reta" })),
  curva: tool("Curva", photo?.shape("curva") ?? ICON.curva, () => pickTool({ draw: "curva" })),
  arco: tool("Arco", photo?.shape("arco") ?? ICON.arco, () => pickTool({ draw: "arco" })),
  rotatoria: tool("Rotatória", photo?.shape("rotatoria") ?? ICON.rotatoria, () => pickTool({ draw: "rotatoria" })),
};
/** Troca de ferramenta; tocar de novo na que está ligada volta a construir. */
function choose(next: View["tool"]) {
  const again = view.tool.kind === next.kind && next.kind !== "via";
  view.cancel();
  view.tool = again ? last : next;
  draw();
}
const TOOLS = {
  via: tool("Construir", photo?.action("via") ?? ICON.construir, () => choose(last)),
  trocar: tool("Trocar", photo?.action("trocar") ?? ICON.trocar, () => choose({ kind: "trocar", cls: last.cls })),
  faixa: tool("Faixas", photo?.action("faixa") ?? ICON.faixas, () => choose({ kind: "faixa", by: 1 })),
  copiar: tool("Copiar", photo?.action("copiar") ?? ICON.copiar, () => choose({ kind: "copiar" })),
  demolir: tool("Demolir", photo?.action("demolir") ?? ICON.demolir, () => choose({ kind: "demolir", whole: false })),
  cena: tool("Cenário", photo?.action("cena") ?? ICON.cena, () => choose({ kind: "cena", brush: "cidade" })),
};
TOOLS.cena.hidden = !level.free;
const undoer = tool("Desfazer", ICON.desfazer, () => {});
undoer.id = "desfazer";
const redoer = tool("Refazer", ICON.refazer, () => {});
redoer.id = "refazer";
// No celular só cabe o ícone.
undoer.setAttribute("aria-label", "Desfazer");
redoer.setAttribute("aria-label", "Refazer");
redoer.title = "Ctrl+Shift+Z ou Ctrl+Y";
$("tracos").append(...Object.values(shapes));
$("ferramentas").append(...Object.values(TOOLS), undoer, redoer);
for (const [id, icon] of [["rotas", ICON.rotas], ["regras", ICON.regras], ["sinal", ICON.sinal]]) document.querySelector(`[data-aba="${id}"]`)!.insertAdjacentHTML("afterbegin", icon);
$("fechar").innerHTML = ICON.fechar;

/** Botões da ferramenta ligada, ao lado da barra. */
const setTool = (t: View["tool"]) => () => { view.tool = t; draw(); };
const copier = () => view.hand as CopyHand;
const spin = (b: HTMLButtonElement, key: string) => Object.assign(b, { title: `Tecla ${key}` });
const BRUSHES: [Brush, string][] = [["cidade", "Cidade"], ["rodovia", "Rodovia de fora"], ["rio", "Rio"], ["arvores", "Árvores"], ["apagar", "Apagar"]];
const OPTIONS = {
  faixa: [tool("Pôr faixa", ICON.faixas, setTool({ kind: "faixa", by: 1 })), tool("Tirar faixa", ICON.menosFaixa, setTool({ kind: "faixa", by: -1 }))],
  demolir: [tool("Por trecho", ICON.trecho, setTool({ kind: "demolir", whole: false })), tool("Via inteira", ICON.inteira, setTool({ kind: "demolir", whole: true })), tool("Só uma faixa", ICON.menosFaixa, setTool({ kind: "demolir", whole: false, single: true }))],
  copiar: [
    spin(tool("Girar", ICON.girarE, () => copier().turn(-1)), "["), spin(tool("Girar", ICON.girarD, () => copier().turn(1)), "]"),
    spin(tool("Espelhar", ICON.espelharX, () => copier().flip("x")), "F"), spin(tool("Espelhar", ICON.espelharZ, () => copier().flip("z")), "G"),
  ],
  cena: [
    ...BRUSHES.map(([brush, name]) => tool(name, photo?.brush(brush) ?? sceneIcon(brush), setTool({ kind: "cena", brush }))),
    tool("Terminar rio", ICON.confirmar, () => (view.hand as SceneryHand).finishRiver()),
    spin(tool("Girar", ICON.girarE, () => (view.hand as SceneryHand).turn(-1)), "["), spin(tool("Girar", ICON.girarD, () => (view.hand as SceneryHand).turn(1)), "R"),
    tool("Confirmar", ICON.confirmar, () => (view.hand as SceneryHand).apply()),
  ],
};
OPTIONS.copiar.forEach((b, i) => b.setAttribute("aria-label", ["Girar à esquerda", "Girar à direita", "Espelhar os lados", "Espelhar em cima e embaixo"][i]));
$("opcoes").append(...Object.values(OPTIONS).flat());
function options() {
  const t = view.tool;
  for (const [kind, list] of Object.entries(OPTIONS)) for (const b of list) b.hidden = kind !== t.kind;
  BRUSHES.forEach(([brush], i) => press(OPTIONS.cena[i], t.kind === "cena" && t.brush === brush));
  const brush = t.kind === "cena" ? t.brush : "";
  OPTIONS.cena[5].hidden = brush !== "rio";
  // Girar pela barra só com algo escolhido; antes do clique, é na tecla R.
  for (const b of OPTIONS.cena.slice(6)) b.hidden = !(view.hand instanceof SceneryHand && view.hand.picked);
  press(OPTIONS.faixa[0], t.kind === "faixa" && t.by === 1);
  press(OPTIONS.faixa[1], t.kind === "faixa" && t.by === -1);
  press(OPTIONS.demolir[0], t.kind === "demolir" && !t.whole && !t.single);
  press(OPTIONS.demolir[1], t.kind === "demolir" && t.whole);
  press(OPTIONS.demolir[2], t.kind === "demolir" && !!t.single);
  for (const b of OPTIONS.copiar) b.disabled = !(t.kind === "copiar" && copier()?.clip);
}
const AIDS = { ligar: "Ligar", guias: "Guias", angulo: "Ângulo", grade: "Grade", emendar: "Emendar" } as const;
const AID_USE: Record<keyof typeof AIDS, string> = {
  ligar: "Ligar: o ponto gruda nas pontas e nas vias próximas, e as vias se conectam.",
  guias: "Guias: uma linha laranja mostra quando o ponto está alinhado com outra via.",
  angulo: "Ângulo: a reta gira de 15 em 15 graus e chega às vias em ângulo reto; a curva vira de 15 em 15 graus.",
  grade: "Grade: longe das vias, o ponto cai de 10 em 10 metros.",
  emendar: "Emendar: depois de construir, a próxima via já sai da ponta.",
};
const aids = (Object.keys(AIDS) as (keyof typeof AIDS)[]).map((k) => {
  const b = tool(AIDS[k], ICON[k], () => {
    view.aids[k] = !view.aids[k];
    // Grade e ângulo disputam o mesmo ponto; liga um por vez.
    if (k === "grade" && view.aids.grade) view.aids.angulo = false;
    if (k === "angulo" && view.aids.angulo) view.aids.grade = false;
    draw();
  });
  return { k, b };
});
$("encaixes").append(...aids.map((a) => a.b));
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
    const b = tool(SPEC[cls].name, photo?.road(cls) ?? roadIcon(cls), () => pickTool({ cls }));
    roadsUi.push({ cls, b });
    list.append(b);
  }
  box.append(title, list);
  $("vias").append(box);
}
const sentence = (t: string) => t[0].toUpperCase() + t.slice(1);
const heightsUi = ([-3, -2, -1, 0, 1, 2, 3] as Height[]).map((h) => {
  const b = tool(h ? `${TIMES[h].toFixed(1).replace(".", ",").replace(",0", "")}×` : "Chão", photo?.height(h) ?? heightIcon(h), () => {
    pickTool({ level: h });
    if (TOUCH) showHeight(h, 4000);
  });
  b.setAttribute("aria-label", h > 0 ? `Elevado, nível ${h}` : h < 0 ? `Túnel, nível ${-h}` : "No chão");
  $("alturas").append(b);
  return { h, b };
});
// Os pop-ups de altura e de via ganham uma foto grande, no mesmo estilo dos botões.
const HEIGHTS = [-3, -2, -1, 0, 1, 2, 3] as Height[];
const profiles = new Map(photo ? HEIGHTS.map((h) => [h, photo.profile(h)]) : []);
const wides = new Map(photo ? (Object.keys(SPEC) as Cls[]).map((c) => [c, photo.wide(c)]) : []);
photo?.done();
// ---- Pop-up explicativo, acima do botão ----
let cardTimer = 0;
function hideCard() {
  clearTimeout(cardTimer);
  $("nivel").hidden = true;
}
type Info = {
  /** Etiqueta colorida antes do nome, e a cor dela. */
  tag: string;
  tone: "tunel" | "chao" | "elevado" | "obra";
  name: string;
  text: string;
  keys?: string[];
  art?: string;
  facts?: [string, string][];
};
const el = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
function showCard(b: HTMLElement, info: Info, linger = 0) {
  clearTimeout(cardTimer);
  const card = $("nivel");
  card.hidden = !b.offsetParent;
  if (card.hidden) return;
  card.dataset.tom = info.tone;
  $("nivel-selo").textContent = info.tag;
  $("nivel-nome").textContent = info.name;
  $("nivel-teclas").replaceChildren(...(info.keys ?? []).map((k) => el("kbd", k)));
  $("nivel-perfil").innerHTML = info.art ?? "";
  $("nivel-texto").textContent = info.text;
  $("nivel-dados").replaceChildren(...(info.facts ?? []).map(([term, value]) => {
    const box = document.createElement("div");
    box.append(el("dt", term), el("dd", value));
    return box;
  }));
  const box = b.getBoundingClientRect();
  const w = card.offsetWidth;
  card.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, box.left + box.width / 2 - w / 2))}px`;
  card.style.top = `${Math.max(8, $("mesa").getBoundingClientRect().top - card.offsetHeight - 8)}px`;
  if (linger) cardTimer = window.setTimeout(hideCard, linger);
}
/** Com o mouse em cima ou pelo teclado, o botão se explica. */
function explain(b: HTMLButtonElement, info: () => Info) {
  b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") showCard(b, info()); });
  b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideCard(); });
  b.addEventListener("focus", () => { if (b.matches(":focus-visible")) showCard(b, info()); });
  b.addEventListener("blur", hideCard);
}

/** Quanto sobe ou desce, rampa, comprimento mínimo e preço. */
function heightInfo(h: Height): Info {
  const meters = Math.abs(h) * RISE;
  const price = `${money(SPEC[last.cls].rate * TIMES[h] * 100)} / 100 m`;
  return {
    tag: h ? (h > 0 ? "Elevado" : "Túnel") : "Chão",
    tone: h ? (h > 0 ? "elevado" : "tunel") : "chao",
    name: h ? `Nível ${Math.abs(h)}` : "No chão",
    keys: TOUCH ? [] : ["PgUp", "PgDn"],
    art: profiles.get(h) ?? profileIcon(h, rampOf(h), spanOf(h), RISE),
    text: h
      ? `${h > 0 ? "Sobe" : "Desce"} ${meters} m, com rampa de ${rampOf(h)} m em cada ponta.`
      : "Vias que se cruzam aqui viram cruzamento.",
    facts: h ? [["Custo", `${TIMES[h]}× o chão`], ["Preço", price], ["Via mínima", `${spanOf(h)} m`]] : [["Preço", price]],
  };
}
const showHeight = (h: Height, linger = 0) => showCard(heightsUi.find((x) => x.h === h)!.b, heightInfo(h), linger);
for (const { h, b } of heightsUi) explain(b, () => heightInfo(h));

for (const { cls, b } of roadsUi) explain(b, () => {
  const { group, name, rate } = SPEC[cls];
  const kind = cls === "alca" ? "Alça" : group;
  return { tag: kind, tone: "obra", name, art: wides.get(cls) ?? roadIcon(cls), text: sentence(USE[kind]), facts: [["Preço", `${money(rate * 100)} / 100 m`]] };
});
for (const { k, b } of aids) explain(b, () => ({
  tag: "Encaixe", tone: view.aids[k] ? "chao" : "obra", name: AIDS[k],
  text: sentence(AID_USE[k].slice(AID_USE[k].indexOf(":") + 2)),
  facts: [["Agora", view.aids[k] ? "Ligado" : "Desligado"]],
}));
const SHAPE_USE: Record<Draw, string> = {
  reta: "Do começo ao fim em linha reta.",
  curva: "Curva suave, que sai alinhada com a via de onde começa.",
  arco: "Marque o começo, o canto e o fim.",
  rotatoria: "Marque o centro e afaste o mouse para escolher o raio.",
};
for (const k of Object.keys(shapes) as Draw[]) explain(shapes[k], () => ({ tag: "Traçado", tone: "obra", name: shapes[k].textContent!, text: SHAPE_USE[k] }));
const TOOL_USE: Record<keyof typeof TOOLS, string> = {
  via: "Desenhe vias novas no mapa.",
  trocar: "Muda o tipo de uma via pronta e inverte a mão única.",
  faixa: "Põe ou tira uma faixa do lado que você escolher.",
  copiar: "Copia um pedaço da obra para colar em outro lugar.",
  demolir: "Tira um trecho, a via inteira ou só uma faixa.",
  cena: "Cidades, rodovias de fora, rio e árvores.",
};
for (const [k, b] of Object.entries(TOOLS)) explain(b, () => ({ tag: "Ferramenta", tone: "obra", name: b.textContent!, text: TOOL_USE[k as keyof typeof TOOLS] }));
explain(undoer, () => ({ tag: "Ferramenta", tone: "obra", name: "Desfazer", keys: ["Ctrl", "Z"], text: "Volta a última mudança nas vias e cruzamentos." }));
explain(redoer, () => ({ tag: "Ferramenta", tone: "obra", name: "Refazer", keys: ["Ctrl", "Shift", "Z"], text: "Refaz o que foi desfeito." }));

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
  play("construir");
  note(oneWay(last.cls) ? "Via trocada. Toque de novo para inverter o sentido." : `A via virou ${SPEC[last.cls].group.toLowerCase()}.`);
};
$("desfazer").onclick = () => {
  if (view.from) view.cancel();
  else travel(undo, redo);
  draw();
};
$("refazer").onclick = () => {
  view.cancel();
  travel(redo, undo);
  draw();
};
/** Troca a obra pela última de `from` e guarda a de agora em `to`. Com carros na rua, as vias não mudam. */
function travel(from: State[], to: State[]) {
  if (!from.length || game.phase !== "obra") return;
  to.push(net.save());
  net.load(from.pop()!);
  play("desfazer");
  settled = JSON.stringify(net.save());
  changed();
  sheet();
}
const chosen = () => (view.selected === null ? undefined : net.nodes.get(view.selected));
/** O que o dia promete, para o jogador se preparar; vazio num dia comum e no Sandbox. */
function forecast(d: Day) {
  return level.free ? "" : [d.rain && "chuva", d.crash && "um carro quebrado"].filter(Boolean).join(" e ");
}
game.onEvent = (what) => {
  if (what === "quebrou" || what === "guincho") play(what);
  if (what === "chuva") note("Começou a chover: todos andam mais devagar e mais separados.", 7);
  else if (what === "sol") note("A chuva passou.", 4);
  else if (what === "quebrou") note("Um carro quebrou e fechou a faixa. O guincho está a caminho.", 7);
  else note("O guincho levou o carro. A faixa está livre.", 4);
};
$("quebrar").onclick = () => {
  if (!game.breakdown()) note(game.broken ? "Já há um carro quebrado. Espere o guincho." : "Nenhum carro está num lugar em que dá para parar. Tente de novo em instantes.", 5);
};
$("chover").onclick = () => {
  if (!game.shower()) note("Já está chovendo.", 4);
};
// Lista de dias, no lugar da lista do navegador.
const day = $<HTMLButtonElement>("dia");
const dayList = $("dias-lista");
const dayRows = level.days.map((d) => {
  const row = document.createElement("button");
  row.type = "button";
  row.tabIndex = -1;
  row.setAttribute("role", "option");
  const name = document.createElement("span");
  name.textContent = d.name;
  const what = forecast(d);
  if (what) {
    const warn = document.createElement("em");
    warn.textContent = what;
    name.append(warn);
  }
  row.append(name, document.createElement("small"));
  row.onclick = () => {
    game.day = d;
    panels.refresh();
    foldDays(false);
    draw();
    const what = forecast(d);
    if (what) note(`Previsão para ${d.name.toLowerCase()}: ${what}.`, 6);
  };
  return row;
});
dayList.append(...dayRows);
function foldDays(open: boolean) {
  const inside = dayList.contains(document.activeElement);
  dayList.hidden = !open;
  day.setAttribute("aria-expanded", String(open));
  if (open) dayRows[level.days.indexOf(game.day)].focus({ preventScroll: true });
  else if (inside) day.focus({ preventScroll: true });
}
day.onclick = () => foldDays(dayList.hidden);
// Na captura, porque o mapa segura os próprios cliques.
addEventListener("pointerdown", (e) => {
  if (!dayList.hidden && !$("dias").contains(e.target as HTMLElement)) foldDays(false);
}, true);
$("dias").onkeydown = (e) => {
  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!step && (e.key !== "Escape" || dayList.hidden)) {
    if (e.key === "Tab") foldDays(false);
    return;
  }
  // Aqui as setas andam na lista, e Esc só fecha a lista.
  e.preventDefault();
  e.stopPropagation();
  if (!step) foldDays(false);
  else if (dayList.hidden) foldDays(true);
  else dayRows[(dayRows.indexOf(document.activeElement as HTMLButtonElement) + step + dayRows.length) % dayRows.length].focus();
};
for (const b of all("[data-vel]")) b.onclick = () => {
  speed = Number(b.dataset.vel);
  draw();
};
$("camera").onclick = () => view.home();
$("soltar").onclick = () => {
  if (game.phase === "obra") {
    view.cancel();
    if (!trips.length) return note("Coloque pelo menos duas cidades ou rodovias de fora em Cenário.");
    if (!wanted().length) return note("Nenhum lugar manda carros. Aumente os veículos em Trânsito.");
    const miss = game.missing();
    if (miss) return note(`Falta caminho de ${cityName(miss[0])} para ${cityName(miss[1])}.`);
    game.start();
    jam.begin();
    view.heat.load(jam.strips);
    ranking = [];
    painted = tested = true;
    const what = forecast(game.day);
    note(level.free ? "Trânsito solto. Ele roda até você parar." : `Trânsito solto. Não deixe a fila chegar à placa de nenhuma cidade.${what ? ` Previsão: ${what}.` : ""}`, what ? 7 : undefined);
  } else game.togglePause();
  draw();
  sheet();
};
const back = () => {
  rank();
  view.heat.paint();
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
    [building && !!view.hand?.busy, () => view.hand!.cancel()],
    [building && view.tool.kind !== "nada", () => { view.tool = { kind: "nada" }; view.cancel(); draw(); }],
    [panels.open, () => panels.close()],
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
  if (!still) return;
  // Em cima de uma placa, o botão direito limpa as placas em vez de voltar.
  const n = chosen();
  if (n && n.mode !== "livre" && (e.target as Element).closest?.(".placa")) edit(() => net.preset(n, "livre"))();
  else goBack();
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
  if (el.classList.contains("no")) return el.classList.contains("emenda") ? "Escolher as faixas" : "Editar cruzamento";
  if (el.classList.contains("seta")) return `Trocar para ${el.dataset.vira}`;
  if (el.classList.contains("placa")) return `Trocar para ${SIGN_NAME[el.dataset.vira as Rule]}`;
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
  if (view.hand) return view.over === "via" ? view.hand.tip + (view.hand.tip && !view.hand.tip.endsWith(".") && view.hand === view.widener && !view.hand.busy ? ". Clique e siga rente à via (Shift: não encaixar)" : "") : "";
  if (tool.kind === "trocar") return view.over === "via" ? swapText() : "";
  if (tool.kind !== "via") return "";
  if (tool.draw === "rotatoria" && !view.from) {
    const p = view.planned;
    return !p ? "Colocar o centro" : p.ok ? `Colocar o centro: raio ${p.ring!.r} m, ${money(p.cost)}` : p.why;
  }
  if (!view.from) return view.snapped ? `Começar ${view.snapped}` : "";
  if (tool.draw === "arco" && !view.bend) return "Marcar o canto";
  const p = view.planned;
  return p ? (p.ok ? `${p.ring ? `Raio ${p.ring.r} m. ` : p.wider ? "A rotatória abre. " : ""}Construir ${p.ring ? "" : `${p.meters} m `}por ${money(p.cost)}${p.arc ? `, raio ${p.arc.r} m, curva ${p.arc.deg}°` : ""}${p.strips?.length ? " com a faixa nova" : ""}${view.snapped ? `, ${view.snapped}` : ""}` : p.why) : "";
}

function pointerAids() {
  const tip = $("dica");
  const n0 = chosen();
  const inMap = mouse.on && !!mouse.el?.closest("#mapa, #faixas, #nos") && $("fim").hidden;
  const left = inMap ? leftAction() : "";
  const unsign = !!n0 && n0.mode !== "livre" && !!mouse.el?.closest(".placa");
  const right = inMap && (unsign || goBack(true));
  tip.hidden = !inMap || (!left && !(right && (chosen() || view.from)));
  if (!tip.hidden) {
    const [l, r] = [$("dica-clique"), $("dica-voltar")];
    l.hidden = !left;
    r.hidden = !right;
    const more = left && mouse.el?.id === "mapa" && view.over === "via" ? view.hand?.more ?? "" : "";
    $("dica-shift").hidden = !more;
    if (more) $("dica-shift").lastElementChild!.textContent = more;
    const undoes = unsign ? "Tirar as placas" : "Voltar";
    if (r.lastElementChild!.textContent !== undoes) r.lastElementChild!.textContent = undoes;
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
    showHeight(last.level, 2500);
  }
  if (e.key === "Escape") goBack();
  if (view.hand instanceof SceneryHand && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === "[") view.hand.turn(-1);
    if (e.key === "]") view.hand.turn(1);
    if (e.code === "KeyR") view.hand.turn(e.shiftKey ? -1 : 1);
  }
  if (view.tool.kind === "copiar" && copier()?.clip && !e.ctrlKey && !e.metaKey) {
    if (e.key === "[") copier().turn(-1);
    if (e.key === "]") copier().turn(1);
    if (e.code === "KeyF") copier().flip("x");
    if (e.code === "KeyG") copier().flip("z");
  }
  const key = e.ctrlKey || e.metaKey ? e.key.toLowerCase() : "";
  if (key !== "z" && key !== "y") return;
  e.preventDefault();
  $(key === "y" || e.shiftKey ? "refazer" : "desfazer").click();
});

// ---- Painéis do Sandbox ----
$("livre-botoes").hidden = !level.free;
$("selo").hidden = !level.free;
$("transito").insertAdjacentHTML("afterbegin", ICON.transito);
$("mapas").insertAdjacentHTML("afterbegin", ICON.mapas);
const panels = sandboxPanels($("folha"), { transito: $<HTMLButtonElement>("transito"), mapas: $<HTMLButtonElement>("mapas") }, {
  level, note, keep,
  scenery: () => choose({ kind: "cena", brush: "cidade" }),
  load: () => game.day.load,
  retraffic: (done) => {
    level.demand.forEach(([, , rate], i) => (trips[i].rate = rate));
    if (done) routes();
    draw();
  },
  reload: () => {
    session(MODE_KEY, "sandbox");
    location.reload();
  },
});
// Digitando o nome de um mapa, as letras não mexem na câmera nem nas ferramentas.
$("folha").addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === "text" && e.key !== "Escape") e.stopPropagation();
});

// ---- Tela ----
let held = "";
// O que "Continuar partida" vai reabrir; o dia é regravado quando muda.
const mission = PLAY === "sandbox" ? undefined : MISSIONS[missionIndex()].id;
const map = PLAY === "sandbox" ? OPEN_MAP : undefined;
let kept = "";
/** Liga no mapa a ferramenta escolhida no menu. */
function grip() {
  const { tool } = view;
  const key = JSON.stringify(tool.kind === "via" || tool.kind === "trocar" ? 0 : tool);
  if (key === held) return;
  held = key;
  const was = view.hand;
  view.hand = tool.kind === "demolir" ? new StretchHand(view, net, hooks, "demolir", tool.whole, tool.single)
    : tool.kind === "faixa" ? new StretchHand(view, net, hooks, tool.by)
    : tool.kind === "copiar" ? new CopyHand(view, net, hooks)
    : tool.kind === "cena" ? new SceneryHand(view, net, tool.brush, note, () => restart(tool.brush), () => draw()) : null;
  was?.cancel();
}
view.widener = new StretchHand(view, net, hooks, 1);
const press = (b: HTMLElement, on: boolean) => b.setAttribute("aria-pressed", String(on));
function draw() {
  const p = game.phase;
  const building = p === "obra";
  grip();
  if (PLAY && !TUTORIAL && game.day.id !== kept) writeLast({ mode: PLAY, mission, map, day: (kept = game.day.id) });
  const n = chosen();
  const left = Math.max(0, Math.ceil(level.peak - game.clock));
  $("relogio").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("passaram").textContent = String(game.served);
  $("espera").textContent = `${Math.round(game.meanWait)} s`;
  $("gasto").textContent = money(net.spent);
  $("teto").textContent = level.free ? "" : money(level.budget);
  $("painel").classList.toggle("estourou", net.spent > level.budget);
  $("painel").classList.toggle("emobra", building);

  const editing = building && !!n;
  $("mesa").classList.toggle("ponto", !!n);
  $("mesa").dataset.ferramenta = building && !n ? view.tool.kind : "";
  $("obra").hidden = !building || !!n || (view.tool.kind !== "via" && view.tool.kind !== "trocar");
  $("obra").dataset.so = view.tool.kind;
  $("ferramentas").hidden = !building || !!n;
  $("opcoes").hidden = !building || !!n || !(view.tool.kind in OPTIONS);
  $("acoes").hidden = editing;
  options();
  $("sinal").hidden = !n;
  const tool = view.tool;
  for (const { cls, b } of roadsUi) press(b, (tool.kind === "via" || tool.kind === "trocar") && cls === last.cls);
  for (const { h, b } of heightsUi) press(b, tool.kind === "via" && h === last.level);
  for (const k of Object.keys(shapes) as Draw[]) press(shapes[k], tool.kind === "via" && k === last.draw);
  for (const [kind, b] of Object.entries(TOOLS)) press(b, tool.kind === kind);
  for (const { k, b } of aids) press(b, view.aids[k]);
  for (const b of all("[data-carta-de]")) press(b, b.dataset.cartaDe === $("obra").dataset.carta);
  $<HTMLButtonElement>("desfazer").disabled = !undo.length && !view.from;
  $<HTMLButtonElement>("refazer").disabled = !redo.length;
  if (!n) $("ajuda").textContent = !building
    ? "Clique num cruzamento para mexer na preferência e no semáforo sem parar o trânsito."
    : tool.kind === "cena"
      ? SCENERY[tool.brush]
    : tool.kind === "nada"
      ? "Nada na mão. Escolha uma via para construir ou clique num cruzamento para editar."
    : tool.kind === "demolir"
      ? tool.whole ? "Clique numa via sua para demolir ela inteira, de cruzamento a cruzamento." : tool.single ? `${TOUCH ? "Toque" : "Clique"} na faixa que sai, ou arraste por ela para pegar mais. As outras ficam onde estão.` : `Clique num pedaço da via para demolir só ele, ou arraste para pegar mais.${TOUCH ? "" : " Segure Shift para escolher uma faixa só."}`
    : tool.kind === "faixa"
      ? `${TOUCH ? "Toque no lado" : "Passe o mouse do lado"} da via em que a faixa ${tool.by > 0 ? "entra" : "sai"}${TOUCH ? "" : " e clique"}, ou arraste para pegar mais. Até 3 por sentido, 4 na rodovia de mão única.`
    : tool.kind === "copiar"
      ? copier()?.clip ? (TOUCH ? "Toque onde colar. Para soltar a cópia, toque em Copiar." : "Clique onde colar. Girar e espelhar também funcionam nas teclas [ ] F G.") : "Arraste por cima das vias para copiar, ou clique em uma só."
      : tool.kind === "trocar"
        ? `Escolha o novo tipo aqui em cima e clique na via. Agora ela vira ${SPEC[tool.cls].group.toLowerCase()} (${SPEC[tool.cls].name.toLowerCase()}). Repetir na mão única inverte o sentido.`
      : last.draw === "rotatoria"
        ? view.from ? pricing || "Afaste o mouse do centro para aumentar o raio e clique para construir." : pricing || "Clique onde fica o centro. Ela terá as faixas da via escolhida, sempre no chão."
      : view.from && last.draw === "arco" && !view.bend
        ? "Marque o canto do arco, depois o fim."
      : view.from
        ? pricing || (oneWay(last.cls) ? "Agora escolha o fim: os carros andam do começo para o fim." : "Agora escolha onde a via termina.")
        : net.spent ? purpose(last.cls) : `Toque numa setinha azul ou numa via para começar. ${HOW}`;

  routeStats();
  rank();
  // Com um cruzamento aberto, o chão mostra as rotas dele, que usam as mesmas cores.
  view.heat.mesh.visible = heatOn && painted && !n;
  $("lentidao").hidden = !painted;
  const turn = heatOn ? "Esconder as cores da via" : "Mostrar a lentidão na via";
  if ($("lentidao").textContent !== turn) $("lentidao").textContent = turn;
  $("legenda").hidden = !heatOn || !painted;
  $("piores").hidden = !!n || !tested || (building && !ranking.length && !painted);
  $("rotas").hidden = !!n || !wanted().length;
  // Sem isto, a etiqueta taparia o centro do cruzamento que vira rotatória.
  $("nos").hidden = building && tool.kind === "via" && tool.draw === "rotatoria";
  day.disabled = !building;
  if (!building && !dayList.hidden) foldDays(false);
  if (day.firstElementChild!.textContent !== game.day.name) day.firstElementChild!.textContent = game.day.name;
  level.days.forEach((d, i) => {
    const won = saved.stars[d.id] ?? 0;
    const text = "★".repeat(won) + "☆".repeat(3 - won);
    const stars = dayRows[i].lastElementChild!;
    if (stars.textContent !== text) {
      stars.textContent = text;
      stars.setAttribute("aria-label", `${won} de 3 estrelas`);
    }
    dayRows[i].setAttribute("aria-selected", String(d === game.day));
  });
  $("parar").hidden = building;
  $("velocidade").hidden = building;
  $("imprevistos").hidden = building || !level.free;
  for (const b of all("[data-vel]")) press(b, Number(b.dataset.vel) === speed);
  $("soltar").textContent = p === "pico" ? "Pausar" : p === "pausa" ? "Continuar" : "Soltar trânsito";
}

/** Etiqueta do cruzamento: o modo na obra; no pico, quantos esperam e quanto falta para a luz mudar. */
function label(n: NonNullable<ReturnType<typeof chosen>>) {
  if (!net.isJunction(n)) return "";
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
  view.heat.paint();
  const won = game.phase === "venceu";
  const stars = game.stars(level.budget);
  const { day } = game;
  const next = level.days[level.days.indexOf(day) + 1];
  $("fim-titulo").textContent = won ? `${day.name}: a cidade andou` : `A fila chegou a ${cityName(game.lostAt!)}`;
  $("fim-texto").textContent = won
    ? `Passaram ${game.served} veículos.`
    : `Travou aos ${Math.round(game.clock)} s${game.broken ? ", com um carro quebrado na pista" : game.rain > 0 ? ", debaixo de chuva" : ""}. ${game.railDelay > game.delay * 0.2 ? "A cancela do trem segurou muita gente: passe por cima ou por baixo da linha onde o movimento é maior. " : ""}${ranking.length ? `Quem segurou a fila de ${cityName(game.lostAt!)} foi o número 1. ${remedy(ranking[0].node)}` : "Pode faltar faixa, outro caminho ou uma sinalização melhor."}`;
  $("fim-piores").hidden = !ranking.length;
  $("fim-piores").replaceChildren(...culpritRows((id) => {
    back();
    pick(id);
  }));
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
  play(won ? "venceu" : "perdeu");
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
      jam.watch(1 / 30);
      acc -= 1 / 30;
    }
    if (frames % 6 === 0) draw();
    if (frames % 12 === 0 && view.heat.mesh.visible) view.heat.paint();
  }
  if ((game.phase === "venceu" || game.phase === "perdeu") && $("fim").hidden) {
    draw();
    finish();
  }
  view.render(now);
  // O som do mapa só aparece com a câmera perto.
  ambient(game, view.camera.position.distanceTo(view.controls.target));
  for (const { id, el, fill, spot, fora } of tags) {
    // A plaqueta fica presa ao lugar no mapa: saiu da tela junto com a cidade, some junto.
    const at = view.project(spot.x, 0, spot.z);
    const out = view.project(spot.x + fora.x * 10, 0, spot.z + fora.z * 10);
    el.hidden = view.selected !== null || at.behind;
    // Cresce para longe da área de obra, mesmo com o mapa girado: a plaqueta nunca cobre o lado de dentro.
    const [dx, dy] = [out.x - at.x, out.y - at.y];
    const k = 50 / (Math.max(Math.abs(dx), Math.abs(dy)) || 1);
    el.style.transform = `translate(${at.x}px, ${at.y}px) translate(${dx * k - 50}%, ${dy * k - 50}%)`;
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
    const place = tested ? ranking.findIndex((c) => c.node === id) + 1 : 0;
    if (place) el.dataset.pior = String(place);
    else delete el.dataset.pior;
    el.dataset.alerta = String(kinds.get(id) === CROSSED);
    el.hidden = id === view.selected;
  }
  for (const t of tokens) {
    const at = t.place();
    t.el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
    if (frames % 6 === 0) t.tick?.();
  }
  pointerAids();
  const stalled = game.broken;
  $("quebrado").hidden = !stalled || view.selected !== null;
  if (stalled) {
    const { p, y } = game.spot(stalled.car, stalled.car.len / 2);
    const at = view.project(p.x, y + 6, p.z);
    $("quebrado").style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
    $("quebrado").textContent = `⚠ Carro quebrado · guincho em ${Math.ceil(stalled.left)} s`;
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
// Voltando à mesma partida, o dia de pico escolhido continua o mesmo.
const previous = readLast();
if (PLAY && !TUTORIAL && previous && previous.mode === PLAY && previous.mission === mission && previous.map === map) game.day = level.days.find((d) => d.id === previous.day) ?? game.day;
chips();
routes();
draw();
if (!TUTORIAL) note(level.brief, 14);
view.cover($("mesa").offsetHeight + 12);
view.home();
document.body.classList.toggle("sandbox", !!level.free);
// Depois de mudar o cenário, a página volta no mesmo lugar e com a mesma ferramenta.
const resume = session(RESUME);
session(RESUME, null);
if (level.free && resume) {
  const { at, target, brush } = JSON.parse(resume);
  view.camera.position.fromArray(at);
  view.controls.target.fromArray(target);
  view.tool = { kind: "cena", brush };
  draw();
  note("Cenário atualizado.");
}
$("menu").onclick = () => closeClouds(() => {
  session(MODE_KEY, null);
  if (location.hash) location.hash = "";
  location.reload();
});
new ResizeObserver(() => view.cover($("mesa").offsetHeight + 12)).observe($("mesa"));
/** Recarrega já no modo pedido; sem modo, na tela de início. */
const enter = (mode: string | null) => closeClouds(() => {
  session(MODE_KEY, mode);
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  location.reload();
});
$("tutorial-abrir").hidden = TUTORIAL;
$("tutorial-abrir").onclick = () => {
  keep();
  enter("tutorial");
};
if (TUTORIAL) {
  const empty = net.save();
  const load = (state: State) => {
    net.load(state);
    undo.length = redo.length = 0;
    changed();
  };
  const solve = () => {
    if (!net.fits(solution as unknown as State)) return false;
    undo.push(net.save());
    net.load(solution as unknown as State);
    changed();
    return true;
  };
  const stop = () => {
    if (game.phase !== "obra") back();
    pick(null);
    panels.close();
    view.cancel();
    view.tool = last;
  };
  startTutorial({
    ready: (work) => {
      stop();
      if (work === "vazia") load(empty);
      else if (work === "ligada" && game.missing()) solve();
      foldRoutes(work !== "vazia" && innerWidth >= 1116 && !TOUCH);
      view.home();
      draw();
    },
    card: (name) => {
      if (game.phase !== "obra") back();
      pick(null);
      view.cancel();
      view.tool = last;
      $("obra").dataset.carta = name;
      draw();
    },
    openJunction: (tab) => {
      if (game.phase !== "obra") back();
      const first = chosen() ?? [...net.nodes.values()].find((n) => net.isJunction(n));
      if (!first) return;
      if (view.selected === null) pick(first.id);
      view.sheet = { tab, lane: null, phase: 0, hover: null };
      reshape(false);
    },
    signalOn: () => {
      const n = chosen();
      if (!n || n.mode === "semaforo") return;
      net.preset(n, "semaforo");
      reshape();
    },
    solve,
    startTraffic: () => {
      if (game.phase !== "obra") return;
      pick(null);
      if (game.missing()) solve();
      $("soltar").click();
      foldWorst(innerWidth >= 1116 && !TOUCH);
    },
    ends: () => level.places.map((p) => {
      const q = p.line[p.line.length - 1];
      return view.project(q.x, 0, q.z);
    }),
    junctions: () => nodes.map((n) => n.el).filter((el) => !el.classList.contains("emenda")),
    watch: () => ({
      roads: net.edges.size,
      cost: net.spent,
      camera: view.camera.position.toArray().map((v) => Math.round(v / 4)).join(),
      tool: view.tool.kind,
      draw: last.draw,
      level: last.level,
      cls: last.cls,
      tab: view.sheet.tab,
      open: view.selected !== null,
      light: chosen()?.mode === "semaforo",
      linked: !game.missing(),
      phase: game.phase,
      undos: undo.length,
    }),
    leave: () => enter(null),
  });
}

// Na tela de início o 3D nem se desenha: atrás dela fica a foto. Cada modo tem um mapa, então a página recarrega.
delete document.documentElement.dataset.recarga;
soundControls();
if (PLAY) {
  requestAnimationFrame(loop);
  openClouds();
} else {
  openMenu((mode) => closeClouds(() => {
    session(MODE_KEY, mode);
    location.reload();
  }));
  // Voltando pelo botão Menu: as nuvens só abrem com a foto de fundo pronta.
  void $<HTMLImageElement>("inicio-foto").decode().then(openClouds, openClouds);
}

/** Usado só pelas conferências automáticas. */
Object.assign(window, { highway: { game, net, view, jam } });
