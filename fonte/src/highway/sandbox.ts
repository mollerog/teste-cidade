import { dist, Path, rng, unit, type V } from "./geo";
import { BUILD, LEVELS, WORLD, type Level, type Place } from "./levels";
import type { Net } from "./net";
import type { Hand, View } from "./scene";
import type { Tree, TreeKind } from "./town";

/** O que o jogador pôs no mapa livre, fora as vias. */
type Scenery = { cities: { name: number; p: V }[]; river: V[]; trees: Tree[] };
export type Brush = "cidade" | "rio" | "arvores" | "apagar";

const KEY = "highway:sandbox:cena";
const NAMES = ["São Paulo", "Guarulhos", "Osasco", "Campinas", "Santos", "Sorocaba", "Jundiaí", "São José dos Campos"];
const ROADS = ["Av. Tiradentes", "Via Dutra", "Rod. Castello Branco", "Via Anhanguera", "Via Anchieta", "Rod. Raposo Tavares", "Via Bandeirantes", "Rod. dos Tamoios"];
const TINTS = ["#b3261e", "#1d5fa8", "#1f7a4d", "#8a4fa3", "#c77700", "#00838f", "#7a5230", "#c2377a"];
/** Raio do bairro e comprimento da avenida que sai dele. */
export const TOWN = 44;
const EXIT = 130;
const MAX_TREES = 1500;

let scenery: Scenery = { cities: [], river: [], trees: [] };
try {
  scenery = { ...scenery, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
} catch {
  // Sem armazenamento: mapa vazio.
}

/** A avenida sai da cidade em direção ao meio do mapa. */
function exit(p: V): V[] {
  const d = Math.hypot(p.x, p.z) < 20 ? { x: 1, z: 0 } : unit(p, { x: 0, z: 0 });
  return [p, { x: p.x + d.x * EXIT, z: p.z + d.z * EXIT }];
}

/** Leva a ponta do rio até a beira mais próxima do mapa. */
function toEdge(p: V): V {
  const [dx, dz] = [WORLD.x - Math.abs(p.x), WORLD.z - Math.abs(p.z)];
  return dx < dz ? { x: Math.sign(p.x || 1) * WORLD.x, z: p.z } : { x: p.x, z: Math.sign(p.z || 1) * WORLD.z };
}

export function sandboxLevel(): Level {
  const { cities, river, trees } = scenery;
  const places: Place[] = cities.map(({ name, p }) => ({ id: `c${name}`, name: NAMES[name], road: ROADS[name], tint: TINTS[name], cls: "avenida", line: exit(p) }));
  return {
    id: "sandbox", title: "Sandbox", free: true, trees,
    brief: "Mapa livre. Abra Cenário para colocar cidades, rio e árvores.",
    budget: Infinity, peak: 180, places,
    // Sem rio, a linha fica longe de tudo.
    river: river.length > 1
      ? { name: "Rio", width: 30, line: [toEdge(river[0]), ...river, toEdge(river[river.length - 1])] }
      : { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: places.flatMap((a) => places.filter((b) => b !== a).map((b): [string, string, number] => [a.id, b.id, 24 / (places.length - 1)])),
    days: LEVELS[0].days,
    blocks: cities.map(({ p }) => ({ ...p, r: TOWN, look: "casas" })),
    streets: [], seed: 11,
  };
}

/** Coloca e tira cidades, rio e árvores. Cidade e rio mudam o chão, então o mapa recarrega. */
export class SceneryHand implements Hand {
  private points: V[] = [];
  constructor(readonly view: View, readonly net: Net, readonly brush: Brush, readonly note: (text: string) => void, readonly reload: () => void) {}

  get tip() {
    return { cidade: "Colocar cidade", rio: "Marcar ponto do rio", arvores: "Plantar árvores", apagar: "Apagar o que está aqui" }[this.brush];
  }
  get busy() {
    return this.points.length > 0;
  }
  move() {
    return true;
  }
  cancel() {
    this.points = [];
    this.view.marks([]);
  }

  private store(reload = true) {
    try {
      localStorage.setItem(KEY, JSON.stringify(scenery));
    } catch {
      return this.note("O navegador não deixou salvar o mapa.");
    }
    if (reload) this.reload();
  }

  click(p: V) {
    if (Math.abs(p.x) > BUILD.x || Math.abs(p.z) > BUILD.z) return this.note("Coloque dentro da linha tracejada.");
    if (this.brush === "cidade") return this.city(p);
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
    const hit = scenery.cities.some(({ p }) => path.nearest(p).d < TOWN + 22 || path.nearest(exit(p)[1]).d < 34);
    const wet = [...this.net.nodes.values()].some((n) => !n.place && path.nearest(n).d < 30);
    if (hit || wet) {
      scenery.river = old;
      this.cancel();
      return this.note(hit ? "O rio passa em cima de uma cidade ou da saída dela." : "O rio passa em cima de um cruzamento ou ponta de via.");
    }
    scenery.trees = scenery.trees.filter((t) => path.nearest(t).d > 20);
    this.store();
  }

  private city(p: V) {
    const { cities } = scenery;
    const name = NAMES.findIndex((_, i) => !cities.some((c) => c.name === i));
    if (name < 0) return this.note("O mapa aceita até 8 cidades.");
    if (Math.abs(p.x) > BUILD.x - TOWN || Math.abs(p.z) > BUILD.z - TOWN) return this.note("Perto demais da beira do mapa.");
    const line = exit(p);
    const path = new Path(line);
    if (this.net.inWater(p, TOWN + 4) || this.net.inWater(line[1], 16)) return this.note("A cidade ou a saída dela cairia na água.");
    if (cities.some((c) => path.nearest(c.p).d < TOWN + 16)) return this.note("Perto demais de outra cidade.");
    for (const e of this.net.edges.values()) {
      const road = this.net.path(e);
      for (let s = 0; s <= EXIT; s += 5) if (road.nearest(path.at(s)).d < 24) return this.note("A saída desta cidade bateria numa via. Escolha outro lugar.");
      if (road.nearest(p).d < TOWN + 12) return this.note("Há uma via passando aqui.");
    }
    cities.push({ name, p });
    scenery.trees = scenery.trees.filter((t) => dist(t, p) > TOWN + 4 && path.nearest(t).d > 12);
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
