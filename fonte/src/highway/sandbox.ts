import { Mesher } from "./mesher";
import { district } from "./town";
import { dist, Path, rng, unit, type V } from "./geo";
import { BUILD, LEVELS, WORLD, type Level, type Place } from "./levels";
import { KEYS } from "./maps";
import { halfOf, type Net } from "./net";
import type { Hand, View } from "./scene";
import type { Tree, TreeKind } from "./town";

/** Trânsito que sai de um lugar: viagens por minuto num dia de carga 1, e a parte de caminhões e de ônibus, de 0 a 1. */
export type Flow = { flow: number; truck: number; bus: number };
export const NORMAL: Flow = { flow: 24, truck: 0.05, bus: 0.05 };

/** O que o jogador pôs no mapa livre, fora as vias. */
type Scenery = { cities: { name: number; p: V; /** Rumo da avenida, em radianos. */ a?: number; flow?: Flow }[]; gates: { name: number; p: V; a: number; flow?: Flow }[]; river: V[]; trees: Tree[] };
export type Brush = "cidade" | "rodovia" | "rio" | "arvores" | "apagar";

const NAMES = ["São Paulo", "Guarulhos", "Osasco", "Campinas", "Santos", "Sorocaba", "Jundiaí", "São José dos Campos"];
const ROADS = ["Av. Tiradentes", "Via Dutra", "Rod. Castello Branco", "Via Anhanguera", "Via Anchieta", "Rod. Raposo Tavares", "Via Bandeirantes", "Rod. dos Tamoios"];
export const TINTS = ["#b3261e", "#1d5fa8", "#1f7a4d", "#8a4fa3", "#c77700", "#00838f", "#7a5230", "#c2377a"];
const GATES = ["Fernão Dias", "Régis Bittencourt", "Ayrton Senna", "Imigrantes", "Rodoanel", "Rio-Santos"];
const GATE_TINTS = ["#4b5d67", "#6b4f3a", "#39656b", "#7d3c4f", "#55603a", "#4a4a78"];
/** Raio do bairro e comprimento da avenida que sai dele. */
export const TOWN = 44;
const EXIT = { city: 73, gate: 43 };
const STEP = Math.PI / 12;
const MAX_TREES = 1500;

let scenery: Scenery = { cities: [], gates: [], river: [], trees: [] };
try {
  scenery = { ...scenery, ...JSON.parse(localStorage.getItem(KEYS.scene) ?? "{}") };
} catch {
  // Sem armazenamento: mapa vazio.
}

// Mapas salvos quando a moldura era maior: a rodovia passa a nascer na beira de agora.
for (const g of scenery.gates) {
  for (const k of ["x", "z"] as const) {
    const over = Math.abs(g.p[k]) - WORLD[k];
    if (over <= 0) continue;
    const go = { x: Math.cos(g.a), z: Math.sin(g.a) };
    const t = over / Math.abs(go[k]);
    g.p = { x: g.p.x + go.x * t, z: g.p.z + go.z * t };
    g.p[k] = Math.sign(g.p[k]) * WORLD[k];
  }
}

/** A avenida sai da cidade em direção ao meio do mapa. */
function exit(p: V, a?: number, l = Math.abs(p.x) === WORLD.x || Math.abs(p.z) === WORLD.z ? EXIT.gate : EXIT.city): V[] {
  if (a !== undefined) return [p, { x: p.x + Math.cos(a) * l, z: p.z + Math.sin(a) * l }];
  const d = Math.hypot(p.x, p.z) < 20 ? { x: 1, z: 0 } : unit(p, { x: 0, z: 0 });
  return [p, { x: p.x + d.x * l, z: p.z + d.z * l }];
}

/** Rumo reto para dentro do mapa, a partir de um ponto na beira. */
const inwardAt = (p: V) => (Math.abs(p.x) === WORLD.x ? (p.x > 0 ? Math.PI : 0) : p.z > 0 ? -Math.PI / 2 : Math.PI / 2);

/** Leva a ponta do rio até a beira mais próxima do mapa. */
function toEdge(p: V): V {
  const [dx, dz] = [WORLD.x - Math.abs(p.x), WORLD.z - Math.abs(p.z)];
  return dx < dz ? { x: Math.sign(p.x || 1) * WORLD.x, z: p.z } : { x: p.x, z: Math.sign(p.z || 1) * WORLD.z };
}

const placed = (id: string) => (id[0] === "g" ? scenery.gates : scenery.cities).find((c) => c.name === Number(id.slice(1)));
export const trafficOf = (id: string): Flow => ({ ...NORMAL, ...placed(id)?.flow });

/** Viagens entre todos os lugares: cada um manda mais para onde há mais trânsito. Sempre na mesma ordem, mesmo com zero. */
export function spread(flows: [string, number][]): Level["demand"] {
  return flows.flatMap(([a, mine]) => {
    const others = flows.filter(([b]) => b !== a);
    const sum = others.reduce((s, [, f]) => s + f, 0);
    return others.map(([b, f]): [string, string, number] => [a, b, sum ? (mine * f) / sum : 0]);
  });
}
const demandOf = (places: Place[]) => spread(places.map((p) => [p.id, trafficOf(p.id).flow]));
const mixOf = (places: Place[]) => Object.fromEntries(places.map((p) => [p.id, trafficOf(p.id)]));

/** Muda o trânsito de um lugar sem recarregar o mapa, nem parar quem já está andando. */
export function setTraffic(level: Level, id: string, change: Partial<Flow>) {
  const at = placed(id);
  if (!at) return;
  at.flow = { ...trafficOf(id), ...change };
  level.mix = mixOf(level.places);
  demandOf(level.places).forEach(([, , rate], i) => (level.demand[i][2] = rate));
}

export function saveScenery() {
  try {
    localStorage.setItem(KEYS.scene, JSON.stringify(scenery));
    return true;
  } catch {
    return false;
  }
}

export function sandboxLevel(): Level {
  const { cities, river, trees } = scenery;
  const places: Place[] = cities.map(({ name, p, a }) => ({ id: `c${name}`, name: NAMES[name], road: ROADS[name], tint: TINTS[name], cls: "avenida", line: exit(p, a) }));
  places.push(...scenery.gates.map(({ name, p, a }): Place => ({ id: `g${name}`, name: GATES[name], road: "Rodovia", tint: GATE_TINTS[name], cls: "rodovia", gate: true, line: exit(p, a) })));
  return {
    id: "sandbox", title: "Sandbox", free: true, trees,
    brief: "Mapa livre. Abra Cenário para colocar cidades, rio e árvores.",
    budget: Infinity, peak: 180, places,
    // Sem rio, a linha fica longe de tudo.
    river: river.length > 1
      ? { name: "Rio", width: 30, line: [toEdge(river[0]), ...river, toEdge(river[river.length - 1])] }
      : { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: demandOf(places), mix: mixOf(places),
    days: LEVELS[0].days,
    blocks: cities.map(({ p }) => ({ ...p, r: TOWN, look: "casas" })),
    streets: [], seed: 11,
  };
}

/** Coloca e tira cidades, rio e árvores. Cidade e rio mudam o chão, então o mapa recarrega. */
export class SceneryHand implements Hand {
  private points: V[] = [];
  /** Rumo escolhido com o giro; sem ele, a cidade aponta para o meio do mapa. */
  private angle: number | null = null;
  /** Passos de giro da rodovia, a partir de reto para dentro do mapa. */
  private lean = 0;
  /** Cidade ou rodovia já colocada, escolhida para girar. */
  picked: { gate: boolean; name: number; p: V; a: number } | null = null;
  private hover = false;
  private last: V | null = null;
  private shown = "";
  private why = "";
  constructor(readonly view: View, readonly net: Net, readonly brush: Brush, readonly note: (text: string) => void, readonly reload: () => void, readonly redraw: () => void) {}

  private get gate() {
    return this.picked ? this.picked.gate : this.brush === "rodovia";
  }

  /** O que já existe debaixo do mouse. */
  private placedAt(p: V): SceneryHand["picked"] {
    const g = scenery.gates.find((x) => new Path(exit(x.p, x.a)).nearest(p).d < 12);
    if (g) return { gate: true, ...g };
    const c = scenery.cities.find((x) => dist(x.p, p) < TOWN || new Path(exit(x.p, x.a)).nearest(p).d < 10);
    if (!c) return null;
    const tip = exit(c.p, c.a)[1];
    return { gate: false, name: c.name, p: c.p, a: Math.atan2(tip.z - c.p.z, tip.x - c.p.x) };
  }

  /** Troca o rumo do que foi escolhido. */
  apply() {
    const k = this.picked;
    if (!k) return;
    const why = this.refuse(k.p, k.a, k.name);
    if (why) return this.note(why);
    (k.gate ? scenery.gates : scenery.cities).find((c) => c.name === k.name)!.a = k.a;
    const path = new Path(exit(k.p, k.a));
    scenery.trees = scenery.trees.filter((t) => path.nearest(t).d > 14);
    this.store();
  }

  get tip() {
    if (this.picked) return this.why || "Confirmar o giro";
    if (this.hover) return "Selecionar para girar";
    if (this.why) return this.why;
    return { cidade: "Colocar cidade", rodovia: "Colocar rodovia", rio: "Marcar ponto do rio", arvores: "Plantar árvores", apagar: "Apagar o que está aqui" }[this.brush];
  }
  get busy() {
    return this.points.length > 0 || !!this.picked;
  }
  move(p: V) {
    this.last = p;
    if (this.brush !== "cidade" && this.brush !== "rodovia") return true;
    this.hover = !this.picked && !!this.placedAt(p);
    if (this.hover) {
      this.view.showModel(null);
      this.shown = this.why = "";
      return true;
    }
    const { at, a, name } = this.spot(p);
    const key = `${a.toFixed(3)},${name},${!!this.picked}`;
    if (key !== this.shown) {
      this.shown = key;
      const line = exit({ x: 0, z: 0 }, a, this.gate ? EXIT.gate : EXIT.city);
      const { gate } = this;
      const m = new Mesher();
      if (!gate && !this.picked) district(m, line, name);
      const half = halfOf(gate ? "rodovia" : "avenida");
      m.ribbon(line, -half, half, 0.3, "#50545a");
      // Ponta da seta: onde a via do jogador se liga.
      m.place(line[1].x, line[1].z, -a).poly([{ x: 0, z: -half - 4 }, { x: 14, z: 0 }, { x: 0, z: half + 4 }], 0.5, "#ff8a1f");
      this.view.showModel(m);
    }
    this.why = this.refuse(at, a, name);
    this.view.moveModel(at, !this.why);
    return true;
  }

  /** Gira 15 graus por passo. */
  turn(by: 1 | -1) {
    // Passando de 45 graus, a rodovia volta pelo outro lado.
    const wrap = (k: number) => (k > 3 ? -3 : k < -3 ? 3 : k);
    if (this.picked) {
      const { gate, p, a } = this.picked;
      const inward = inwardAt(p);
      this.picked.a = gate ? inward + wrap(Math.round(Math.atan2(Math.sin(a - inward), Math.cos(a - inward)) / STEP) + by) * STEP : a + by * STEP;
      return void this.move(p);
    }
    if (this.brush === "rodovia") this.lean = wrap(this.lean + by);
    else if (this.brush === "cidade") this.angle = (this.angle ?? this.spot(this.last ?? { x: 0, z: 0 }).a) + by * STEP;
    if (this.last) this.move(this.last);
  }

  /** Onde e em que rumo fica o que será colocado. */
  private spot(p: V) {
    if (this.picked) return { at: this.picked.p, a: this.picked.a, name: this.picked.name };
    const free = (names: string[], used: { name: number }[]) => names.findIndex((_, i) => !used.some((c) => c.name === i));
    if (this.brush === "cidade") {
      const [, tip] = exit(p);
      const auto = Math.round(Math.atan2(tip.z - p.z, tip.x - p.x) / STEP) * STEP;
      return { at: p, a: this.angle ?? auto, name: free(NAMES, scenery.cities) };
    }
    // A rodovia nasce sempre na beira do mapa, no lado mais perto do mouse.
    const e = toEdge(p);
    const side = Math.abs(e.x) === WORLD.x;
    const hold = (v: number, max: number) => Math.max(-max, Math.min(max, v));
    const at = side ? { x: e.x, z: hold(e.z, BUILD.z - 20) } : { x: hold(e.x, BUILD.x - 20), z: e.z };
    return { at, a: inwardAt(at) + this.lean * STEP, name: free(GATES, scenery.gates) };
  }
  cancel() {
    this.points = [];
    this.view.marks([]);
    this.view.showModel(null);
    this.shown = this.why = "";
    this.view.modelHeld = false;
    if (!this.picked) return;
    this.picked = null;
    this.redraw();
  }

  private store(reload = true) {
    if (!saveScenery()) return this.note("O navegador não deixou salvar o mapa.");
    if (reload) this.reload();
  }

  click(p: V) {
    if (this.brush === "cidade" || this.brush === "rodovia") {
      if (this.picked) return this.apply();
      const old = this.placedAt(p);
      if (!old) return this.put(p);
      this.picked = old;
      this.view.modelHeld = true;
      this.move(old.p);
      this.note("Gire com R ou com os botões da barra. Clique no mapa para confirmar.");
      return this.redraw();
    }
    if (Math.abs(p.x) > BUILD.x || Math.abs(p.z) > BUILD.z) return this.note("Coloque dentro da linha tracejada.");
    if (this.brush === "arvores") return this.plant(p);
    if (this.brush === "apagar") return this.erase(p);
    this.points.push(p);
    this.view.marks(this.points);
    this.note(this.points.length < 2 ? "Marque os próximos pontos por onde o rio passa." : "Continue marcando ou clique em Terminar rio. As pontas vão até a beira do mapa.");
  }

  finishRiver() {
    if (this.points.length < 2) return this.note("Marque pelo menos dois pontos do rio.");
    const old = scenery.river;
    scenery.river = this.points;
    const river = sandboxLevel().river.line;
    const path = new Path(river);
    const hit = scenery.cities.some(({ p, a }) => path.nearest(p).d < TOWN + 22 || path.nearest(exit(p, a)[1]).d < 34) || scenery.gates.some(({ p, a }) => path.nearest(exit(p, a)[1]).d < 34);
    const wet = [...this.net.nodes.values()].some((n) => !n.place && path.nearest(n).d < 30);
    if (hit || wet) {
      scenery.river = old;
      this.cancel();
      return this.note(hit ? "O rio passa em cima de uma cidade ou da saída dela." : "O rio passa em cima de um cruzamento ou ponta de via.");
    }
    scenery.trees = scenery.trees.filter((t) => path.nearest(t).d > 20);
    this.store();
  }

  /** Por que não cabe ali; vazio quando cabe. */
  private refuse(p: V, a: number, name: number): string {
    const { gate } = this;
    const own = this.picked && this.placedAt(p);
    const before = own && new Path(exit(own.p, own.a));
    const line = exit(p, a);
    const tip = line[1];
    const path = new Path(line);
    if (name < 0) return gate ? "O mapa aceita até 6 rodovias de fora." : "O mapa aceita até 8 cidades.";
    if (!gate && (Math.abs(p.x) > BUILD.x - TOWN || Math.abs(p.z) > BUILD.z - TOWN)) return "Perto demais da beira do mapa.";
    if (Math.abs(tip.x) > BUILD.x - 8 || Math.abs(tip.z) > BUILD.z - 8) return "A via sairia do mapa. Gire para outro lado.";
    if ((!gate && this.net.inWater(p, TOWN + 4)) || this.net.inWater(tip, 16)) return gate ? "A ponta cairia na água." : "A cidade ou a saída dela cairia na água.";
    if (scenery.cities.some((c) => !(own && !gate && c.name === name) && path.nearest(c.p).d < TOWN + 16)) return "Perto demais de outra cidade.";
    for (const e of this.net.edges.values()) {
      const road = this.net.path(e);
      if (before && before.nearest(road.at(road.length / 2)).d < 1) continue;
      for (let s = 0; s <= path.length; s += 5) if (road.nearest(path.at(s)).d < 24) return "Bateria numa via que já existe.";
      if (!gate && road.nearest(p).d < TOWN + 12) return "Há uma via passando aqui.";
    }
    return "";
  }

  private put(p: V) {
    const { at, a, name } = this.spot(p);
    const why = this.refuse(at, a, name);
    if (why) return this.note(why);
    const gate = this.brush === "rodovia";
    (gate ? scenery.gates : scenery.cities).push({ name, p: at, a });
    const path = new Path(exit(at, a));
    scenery.trees = scenery.trees.filter((t) => (gate || dist(t, at) > TOWN + 4) && path.nearest(t).d > 14);
    this.store();
  }

  private plant(p: V) {
    const r = rng(Math.round(p.x * 97 + p.z * 31));
    const kinds: TreeKind[] = ["mangueira", "mangueira", "mangueira", "ipe", "palmeira"];
    for (let i = 0; i < 8 && scenery.trees.length < MAX_TREES; i++) {
      const [a, d] = [r() * 7, 2 + r() * 12];
      const t: Tree = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, size: 0.75 + r() * 0.55, turn: r() * 7, kind: kinds[Math.floor(r() * 5)] };
      if (this.net.inWater(t, 4) || scenery.cities.some((c) => dist(c.p, t) < TOWN) || scenery.trees.some((o) => dist(o, t) < 3.8)) continue;
      scenery.trees.push(t);
    }
    if (scenery.trees.length >= MAX_TREES) this.note("Limite de 1.500 árvores.");
    this.view.refresh();
    this.store(false);
  }

  private erase(p: V) {
    const city = scenery.cities.findIndex((c) => dist(c.p, p) < TOWN);
    if (city >= 0) {
      scenery.cities.splice(city, 1);
      return this.store();
    }
    const gate = scenery.gates.findIndex((g) => new Path(exit(g.p, g.a)).nearest(p).d < 12);
    if (gate >= 0) {
      scenery.gates.splice(gate, 1);
      return this.store();
    }
    const near = scenery.trees.filter((t) => dist(t, p) < 14);
    if (near.length) {
      // A lista é a mesma que o mapa desenha: tira sem trocar de lista.
      for (const t of near) scenery.trees.splice(scenery.trees.indexOf(t), 1);
      this.view.refresh();
      return this.store(false);
    }
    if (!this.net.inWater(p)) return this.note("Clique numa cidade, em árvores ou no rio.");
    scenery.river = [];
    this.store();
  }
}
