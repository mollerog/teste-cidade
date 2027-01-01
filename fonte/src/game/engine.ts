import {
  closestOnPoly,
  crossesRiver,
  keyOf,
  len,
  pointAlong,
  polyLen,
  quadPoints,
  slicePoly,
  type Pt,
} from "./geom";

export type RoadClass = "street" | "avenue" | "highway";
export type Tool = "draw" | "curve" | "erase";

export const CLASS_INFO: Record<
  RoadClass,
  { label: string; rate: number; speed: number; lanes: number; width: number }
> = {
  street: { label: "Rua", rate: 2, speed: 72, lanes: 1, width: 16 },
  avenue: { label: "Avenida", rate: 6, speed: 104, lanes: 2, width: 28 },
  highway: { label: "Rodovia", rate: 9, speed: 148, lanes: 2, width: 40 },
};

export const HEIGHTS = [
  { elev: -1, label: "Túnel", mult: 2.6 },
  { elev: 0, label: "Solo", mult: 1 },
  { elev: 1, label: "Ponte", mult: 2.2 },
  { elev: 2, label: "Viaduto", mult: 2.8 },
] as const;

export type TownId = "aurora" | "bruma" | "cais";

export type Town = {
  id: TownId;
  name: string;
  x: number;
  y: number;
  tint: string;
};

export const TOWNS: Town[] = [
  { id: "aurora", name: "Aurora", x: 168, y: 150, tint: "#c4654a" },
  { id: "bruma", name: "Bruma", x: 188, y: 608, tint: "#c48a3a" },
  { id: "cais", name: "Cais", x: 1040, y: 368, tint: "#3d7ea6" },
];

export type Road = {
  id: number;
  cls: RoadClass;
  elev: number;
  pts: Pt[];
  fixed?: boolean;
  cost: number;
  townEnd?: { end: "start" | "end"; townId: TownId };
};

type Dir = 1 | -1;

type Car = {
  id: number;
  roadId: number;
  dir: Dir;
  s: number;
  v: number;
  origin: TownId;
  dest: TownId;
  color: string;
  stuck: number;
};

type Arrival = { town: TownId; at: number };

const PAIRS: [TownId, TownId][] = [
  ["aurora", "bruma"],
  ["aurora", "cais"],
  ["bruma", "cais"],
];

const SPAWN_RATE = 0.26;
const NEED = 5;
const WINDOW = 12;
const NODE_HIT = 52;
const ON_ROAD = 26;
const END_GRAB = 78;

const COLORS: Record<TownId, string[]> = {
  aurora: ["#d85a4a", "#e07a45", "#f0d0c4"],
  bruma: ["#e0a030", "#c47a28", "#f2e2b8"],
  cais: ["#3d7ea6", "#6aa4c4", "#d5e6f0"],
};

function elevMult(elev: number) {
  return HEIGHTS.find((h) => h.elev === elev)?.mult ?? 1;
}

function priceOf(pts: Pt[], cls: RoadClass, elev: number) {
  return polyLen(pts) * CLASS_INFO[cls].rate * elevMult(elev);
}

export type Hud = {
  budget: number;
  playing: boolean;
  won: boolean;
  tool: Tool;
  cls: RoadClass;
  elev: number;
  note: string;
  preview: string;
  towns: { id: TownId; name: string; meter: number; tint: string }[];
};

export class Sim {
  roads: Road[] = [];
  cars: Car[] = [];
  arrivals: Arrival[] = [];
  budget = 14000;
  playing = false;
  won = false;
  time = 0;
  tool: Tool = "draw";
  cls: RoadClass = "avenue";
  elev = 0;
  pointer: Pt = { x: 0, y: 0 };
  hover: { x: number; y: number; kind: "node" | "branch" } | null = null;
  magnet: Pt | null = null;
  cursor = "default";
  draft: Pt[] = [];
  curveBend: Pt | null = null;
  note = "Clique num pontinho branco e ligue no outro.";
  noteUntil = 8;
  greenFor = 0;
  private nextRoad = 10;
  private nextCar = 1;
  private spawn: Record<string, number> = {};
  private hold = new Map<string, number>();

  constructor() {
    this.seed();
  }

  private seed() {
    this.addFixed(
      "aurora",
      "avenue",
      [
        { x: 214, y: 176 },
        { x: 310, y: 198 },
        { x: 430, y: 230 },
      ],
      "start",
    );
    this.addFixed(
      "bruma",
      "street",
      [
        { x: 236, y: 574 },
        { x: 330, y: 548 },
        { x: 450, y: 530 },
      ],
      "start",
    );
    this.addFixed(
      "cais",
      "highway",
      [
        { x: 980, y: 386 },
        { x: 900, y: 392 },
        { x: 820, y: 400 },
      ],
      "start",
    );
  }

  private addFixed(townId: TownId, cls: RoadClass, pts: Pt[], end: "start" | "end") {
    this.roads.push({
      id: this.nextRoad++,
      cls,
      elev: 0,
      pts,
      fixed: true,
      cost: 0,
      townEnd: { end, townId },
    });
  }

  reset() {
    this.roads = [];
    this.cars = [];
    this.arrivals = [];
    this.budget = 14000;
    this.playing = false;
    this.won = false;
    this.time = 0;
    this.draft = [];
    this.curveBend = null;
    this.greenFor = 0;
    this.hold.clear();
    this.note = "Mapa novo. Clique num pontinho branco e ligue no outro.";
    this.noteUntil = this.time + 5;
    this.seed();
  }

  togglePlay() {
    if (this.won) return;
    this.playing = !this.playing;
    this.note = this.playing ? "Tráfego aberto." : "Tráfego parado. Pode refazer a malha.";
    this.noteUntil = this.time + 3;
  }

  setTool(tool: Tool) {
    this.tool = tool;
    this.draft = [];
    this.curveBend = null;
  }

  pointerMove(p: Pt) {
    this.pointer = p;
    this.hover = this.hoverTarget(p);
    if (this.draft.length === 0) this.magnet = null;
    else {
      const end = this.rubberEnd();
      this.magnet = len(end, p) > 0.8 ? end : null;
    }
    if (this.tool === "erase") this.cursor = "cell";
    else if (this.hover) this.cursor = "pointer";
    else if (this.draft.length > 0) this.cursor = "crosshair";
    else this.cursor = "default";
  }

  pointerDown(p: Pt) {
    this.pointer = p;
    if (this.won) return;
    if (this.tool === "erase") {
      this.eraseAt(p);
      return;
    }
    const hit = this.resolveClick(p);
    if (this.tool === "curve") {
      this.curveClick(hit);
      return;
    }
    if (!hit) {
      this.note = "Clique no pontinho branco. Encostar na via não começa a rua.";
      this.noteUntil = this.time + 2.6;
      return;
    }
    if (this.draft.length === 0) {
      this.draft = [hit.point];
      this.note = "Agora clique no outro pontinho.";
      this.noteUntil = this.time + 3.2;
      return;
    }
    const prev = this.draft[this.draft.length - 1];
    if (len(prev, hit.point) < 16) return;
    this.draft = [...this.draft, hit.point];
    if (hit.join === "node" || hit.join === "branch") this.commit(this.draft);
    else {
      this.note = "Canto marcado. Clique no pontinho de destino.";
      this.noteUntil = this.time + 2.6;
    }
  }

  finishDraft() {
    if (this.draft.length >= 2) this.commit(this.draft);
    else {
      this.draft = [];
      this.curveBend = null;
      this.magnet = null;
    }
  }

  cancelDraft() {
    this.draft = [];
    this.curveBend = null;
    this.magnet = null;
  }

  private curveClick(hit: { point: Pt; join: "node" | "branch" | "free" } | null) {
    if (this.draft.length === 0) {
      if (!hit) {
        this.note = "Comece a curva num pontinho branco.";
        this.noteUntil = this.time + 2.6;
        return;
      }
      this.draft = [hit.point];
      this.curveBend = null;
      this.note = "Clique o meio da curva, depois o outro pontinho.";
      this.noteUntil = this.time + 3.2;
      return;
    }
    if (!hit) {
      this.note = "Clique no pontinho, ou no chão livre para dobrar.";
      this.noteUntil = this.time + 2.4;
      return;
    }
    if (!this.curveBend) {
      if (len(this.draft[0], hit.point) < 16) return;
      this.curveBend = hit.point;
      this.note = "Agora o pontinho de chegada.";
      this.noteUntil = this.time + 2.6;
      return;
    }
    this.commit(quadPoints(this.draft[0], this.curveBend, hit.point, 14));
  }

  private commit(raw: Pt[]) {
    let pts = raw.map((p) => ({ ...p }));
    if (polyLen(pts) < 24) {
      this.draft = [];
      this.curveBend = null;
      return;
    }
    let elev = this.elev;
    let bridged = false;
    if (elev === 0 && crossesRiver(pts)) {
      elev = 1;
      bridged = true;
    }
    const cost = priceOf(pts, this.cls, elev);
    if (cost > this.budget + 0.5) {
      this.note = "Orçamento curto para essa via.";
      this.noteUntil = this.time + 3;
      this.draft = [];
      this.curveBend = null;
      return;
    }
    pts = this.attach(pts);
    this.budget -= cost;
    this.roads.push({
      id: this.nextRoad++,
      cls: this.cls,
      elev,
      pts,
      cost,
    });
    this.draft = [];
    this.curveBend = null;
    this.note = bridged ? "Cruzou o rio: a via subiu sozinha numa ponte." : "Via no chão da malha.";
    this.noteUntil = this.time + 3.2;
  }

  private attach(pts: Pt[]) {
    const ends: Array<"start" | "end"> = ["start", "end"];
    let next = pts.map((p) => ({ ...p }));
    for (const which of ends) {
      const i = which === "start" ? 0 : next.length - 1;
      const hit = this.snapExisting(next[i]);
      if (hit.point) next[i] = { ...hit.point };
      if (hit.split) this.splitRoad(hit.split.road, hit.split.along, next[i]);
    }
    return next;
  }

  private snapExisting(p: Pt): {
    point: Pt | null;
    split: { road: Road; along: number } | null;
  } {
    const node = this.nearestNode(p, 10);
    if (node) return { point: node, split: null };
    const body = this.closestBody(p);
    if (body && body.dist < 14 && body.interior) {
      return { point: body.point, split: { road: body.road, along: body.along } };
    }
    return { point: null, split: null };
  }

  linkNodes(): { x: number; y: number; open: boolean }[] {
    const map = new Map<string, { p: Pt; n: number }>();
    for (const road of this.roads) {
      for (const p of [road.pts[0], road.pts[road.pts.length - 1]]) {
        const cur = map.get(keyOf(p));
        if (cur) cur.n += 1;
        else map.set(keyOf(p), { p, n: 1 });
      }
    }
    return [...map.values()].map((v) => ({ x: v.p.x, y: v.p.y, open: v.n < 2 }));
  }

  private nearestNode(p: Pt, radius: number): Pt | null {
    let best: Pt | null = null;
    let bestD = radius;
    for (const n of this.linkNodes()) {
      const d = len(n, p);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  private closestBody(p: Pt) {
    let best: {
      road: Road;
      along: number;
      point: Pt;
      dist: number;
      interior: boolean;
    } | null = null;
    for (const road of this.roads) {
      const c = closestOnPoly(road.pts, p);
      if (best && c.dist >= best.dist) continue;
      const total = polyLen(road.pts);
      best = {
        road,
        along: c.along,
        point: c.point,
        dist: c.dist,
        interior: c.along > 26 && c.along < total - 26,
      };
    }
    return best;
  }

  private hoverTarget(p: Pt): { x: number; y: number; kind: "node" | "branch" } | null {
    const node = this.nearestNode(p, NODE_HIT);
    if (node) return { ...node, kind: "node" };
    const body = this.closestBody(p);
    if (!body || body.dist > ON_ROAD) return null;
    const end = this.nearestNode(p, END_GRAB);
    if (end) return { ...end, kind: "node" };
    if (body.interior) return { ...body.point, kind: "branch" };
    return null;
  }

  private resolveClick(p: Pt): { point: Pt; join: "node" | "branch" | "free" } | null {
    const hover = this.hoverTarget(p);
    if (hover) return { point: { x: hover.x, y: hover.y }, join: hover.kind };
    if (this.draft.length === 0) return null;
    const body = this.closestBody(p);
    if (body && body.dist < ON_ROAD) return null;
    return { point: { x: p.x, y: p.y }, join: "free" };
  }

  private rubberEnd(): Pt {
    const hover = this.hoverTarget(this.pointer);
    const prev = this.draft[this.draft.length - 1];
    if (!hover || (prev && len(prev, hover) < 8)) return { ...this.pointer };
    return { x: hover.x, y: hover.y };
  }

  private splitRoad(road: Road, along: number, at: Pt) {
    if (!this.roads.includes(road)) return;
    const { head, tail } = slicePoly(road.pts, along);
    if (polyLen(head) < 12 || polyLen(tail) < 12) return;
    head[head.length - 1] = { ...at };
    tail[0] = { ...at };
    const ratio = polyLen(head) / (polyLen(road.pts) || 1);
    const a: Road = {
      ...road,
      pts: head,
      cost: road.cost * ratio,
      townEnd: road.townEnd?.end === "start" ? road.townEnd : undefined,
    };
    const b: Road = {
      ...road,
      id: this.nextRoad++,
      pts: tail,
      cost: road.cost * (1 - ratio),
      townEnd: road.townEnd?.end === "end" ? road.townEnd : undefined,
    };
    this.roads = this.roads.filter((r) => r !== road);
    this.roads.push(a, b);
    for (const car of this.cars) {
      if (car.roadId !== road.id) continue;
      const pos = car.dir === 1 ? car.s : polyLen(road.pts) - car.s;
      if (pos <= along) {
        car.roadId = a.id;
        const L = polyLen(head);
        car.s = car.dir === 1 ? Math.min(pos, L) : Math.max(0, L - pos);
      } else {
        car.roadId = b.id;
        const L = polyLen(tail);
        const local = pos - along;
        car.s = car.dir === 1 ? local : Math.max(0, L - local);
      }
    }
  }

  private eraseAt(p: Pt) {
    let best: Road | null = null;
    let bestD = 24;
    for (const road of this.roads) {
      if (road.fixed) continue;
      const c = closestOnPoly(road.pts, p);
      if (c.dist < bestD) {
        bestD = c.dist;
        best = road;
      }
    }
    if (!best) return;
    this.budget += best.cost * 0.7;
    this.cars = this.cars.filter((c) => c.roadId !== best!.id);
    this.roads = this.roads.filter((r) => r !== best);
    this.note = "Via removida. Parte do custo voltou.";
    this.noteUntil = this.time + 2.5;
  }

  step(dt: number) {
    this.time += dt;
    if (this.playing && !this.won) {
      this.spawnCars(dt);
      this.moveCars(dt);
      this.score(dt);
    }
  }

  private spawnCars(dt: number) {
    if (this.cars.length > 90) return;
    for (const [a, b] of PAIRS) {
      for (const [origin, dest] of [
        [a, b],
        [b, a],
      ] as [TownId, TownId][]) {
        const k = `${origin}-${dest}`;
        this.spawn[k] = Math.min(1.8, (this.spawn[k] ?? 0) + dt * SPAWN_RATE);
        if (this.spawn[k] < 1) continue;
        const stub = this.roads.find((r) => r.townEnd?.townId === origin);
        if (!stub) continue;
        const dir: Dir = stub.townEnd!.end === "start" ? 1 : -1;
        const crowded = this.cars.some(
          (c) => c.roadId === stub.id && c.dir === dir && c.s < 40,
        );
        if (crowded) continue;
        this.spawn[k] -= 1;
        const palette = COLORS[origin];
        this.cars.push({
          id: this.nextCar++,
          roadId: stub.id,
          dir,
          s: 14,
          v: CLASS_INFO[stub.cls].speed,
          origin,
          dest,
          color: palette[this.nextCar % palette.length],
          stuck: 0,
        });
      }
    }
  }

  private moveCars(dt: number) {
    const ended: number[] = [];
    for (const car of this.cars) {
      const road = this.roads.find((r) => r.id === car.roadId);
      if (!road) {
        ended.push(car.id);
        continue;
      }
      const L = polyLen(road.pts);
      const ahead = this.gapAhead(car);
      const free = CLASS_INFO[road.cls].speed * (road.elev < 0 ? 0.72 : 1);
      const gapNeed = 18 + (CLASS_INFO[road.cls].lanes === 1 ? 4 : 0);
      if (ahead < gapNeed) car.v = 0;
      else if (ahead < gapNeed * 2.2) car.v = free * 0.4;
      else car.v = free;
      if (car.v < 2) car.stuck += dt;
      else car.stuck = Math.max(0, car.stuck - dt);
      if (car.stuck > 14) {
        ended.push(car.id);
        continue;
      }
      car.s += car.v * dt;
      if (car.s < L - 6) continue;
      const endPt = this.endPoint(road, car.dir);
      const town = this.townAt(endPt);
      if (town === car.dest) {
        this.arrivals.push({ town, at: this.time });
        ended.push(car.id);
        continue;
      }
      const next = this.chooseNext(road, car.dir, car.dest);
      if (!next) {
        car.s = Math.min(car.s, L - 4);
        car.v = 0;
        continue;
      }
      const node = keyOf(endPt);
      const wait = this.hold.get(node) ?? 0;
      const conflict = this.conflict(endPt, road, car);
      if (conflict || wait > this.time) {
        car.s = L - 5;
        car.v = 0;
        continue;
      }
      this.hold.set(node, this.time + (road.cls === "highway" ? 0.18 : 0.38));
      car.roadId = next.road.id;
      car.dir = next.dir;
      car.s = 8;
    }
    if (ended.length) {
      const drop = new Set(ended);
      this.cars = this.cars.filter((c) => !drop.has(c.id));
    }
  }

  private gapAhead(car: Car) {
    let best = Infinity;
    for (const other of this.cars) {
      if (other.id === car.id || other.roadId !== car.roadId || other.dir !== car.dir) continue;
      const d = other.s - car.s;
      if (d > 0 && d < best) best = d;
    }
    return best;
  }

  private endPoint(road: Road, dir: Dir) {
    return dir === 1 ? road.pts[road.pts.length - 1] : road.pts[0];
  }

  private townAt(p: Pt): TownId | null {
    const k = keyOf(p);
    for (const road of this.roads) {
      if (!road.townEnd) continue;
      const pt = road.townEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
      if (keyOf(pt) === k) return road.townEnd.townId;
    }
    return null;
  }

  private chooseNext(from: Road, dir: Dir, dest: TownId) {
    const start = this.endPoint(from, dir);
    const goal = this.townNode(dest);
    if (!goal) return null;
    const dist = this.distances(keyOf(goal));
    let best: { road: Road; dir: Dir; score: number } | null = null;
    for (const road of this.roads) {
      if (road.id === from.id) continue;
      const a = road.pts[0];
      const b = road.pts[road.pts.length - 1];
      let enter: Dir | null = null;
      if (keyOf(a) === keyOf(start)) enter = 1;
      else if (keyOf(b) === keyOf(start)) enter = -1;
      if (!enter) continue;
      if (road.elev !== from.elev && Math.abs(road.elev - from.elev) > 2) continue;
      const far = enter === 1 ? b : a;
      const remain = dist.get(keyOf(far));
      if (remain == null) continue;
      const travel = polyLen(road.pts) / CLASS_INFO[road.cls].speed;
      const load = this.cars.filter((c) => c.roadId === road.id).length;
      const score = remain + travel * (1 + load * 0.35);
      if (!best || score < best.score) best = { road, dir: enter, score };
    }
    return best;
  }

  private townNode(id: TownId) {
    const road = this.roads.find((r) => r.townEnd?.townId === id);
    if (!road || !road.townEnd) return null;
    return road.townEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
  }

  private distances(goalKey: string) {
    const nodes = new Map<string, Pt>();
    for (const road of this.roads) {
      nodes.set(keyOf(road.pts[0]), road.pts[0]);
      nodes.set(keyOf(road.pts[road.pts.length - 1]), road.pts[road.pts.length - 1]);
    }
    const dist = new Map<string, number>();
    dist.set(goalKey, 0);
    const queue = [goalKey];
    while (queue.length) {
      queue.sort((a, b) => (dist.get(a) ?? 0) - (dist.get(b) ?? 0));
      const cur = queue.shift()!;
      const base = dist.get(cur) ?? 0;
      for (const road of this.roads) {
        const a = keyOf(road.pts[0]);
        const b = keyOf(road.pts[road.pts.length - 1]);
        let other: string | null = null;
        if (a === cur) other = b;
        else if (b === cur) other = a;
        if (!other) continue;
        const w = polyLen(road.pts) / CLASS_INFO[road.cls].speed;
        const next = base + w;
        if (next < (dist.get(other) ?? Infinity)) {
          dist.set(other, next);
          queue.push(other);
        }
      }
    }
    return dist;
  }

  private conflict(at: Pt, road: Road, car: Car) {
    for (const other of this.cars) {
      if (other.id === car.id) continue;
      const oRoad = this.roads.find((r) => r.id === other.roadId);
      if (!oRoad || oRoad.elev !== road.elev) continue;
      const pos = pointAlong(
        oRoad.pts,
        other.dir === 1 ? other.s : polyLen(oRoad.pts) - other.s,
      );
      if (len(pos, at) > 26) continue;
      if (oRoad.id === road.id) continue;
      const otherRank = CLASS_INFO[oRoad.cls].speed;
      const myRank = CLASS_INFO[road.cls].speed;
      if (otherRank > myRank) return true;
      if (otherRank === myRank && other.id < car.id && other.v < 8) return true;
    }
    return false;
  }

  private score(dt: number) {
    const meters = TOWNS.map((t) => this.meter(t.id));
    if (meters.every((m) => m >= 1)) this.greenFor += dt;
    else this.greenFor = 0;
    if (this.greenFor > 6) {
      this.won = true;
      this.playing = false;
      this.note = "A malha aguenta. Os três lugares ficaram no verde.";
      this.noteUntil = this.time + 12;
    }
  }

  meter(id: TownId) {
    const n = this.arrivals.filter((a) => a.town === id && this.time - a.at <= WINDOW).length;
    return Math.min(1.35, n / NEED);
  }

  previewLabel() {
    const pts = this.previewPts();
    if (!pts || pts.length < 2) return "";
    let elev = this.elev;
    const bridge = elev === 0 && crossesRiver(pts);
    if (bridge) elev = 1;
    const meters = Math.round(polyLen(pts));
    const cost = Math.round(priceOf(pts, this.cls, elev));
    return `${meters} m · $${cost.toLocaleString("pt-BR")}${bridge ? " · ponte" : ""}`;
  }

  previewPts(): Pt[] | null {
    if (this.tool === "curve") {
      const end = this.draft.length ? this.rubberEnd() : this.pointer;
      if (this.draft.length === 1 && this.curveBend) {
        return quadPoints(this.draft[0], this.curveBend, end, 14);
      }
      if (this.draft.length === 1) return [this.draft[0], end];
      return null;
    }
    if (this.draft.length === 0) return null;
    return [...this.draft, this.rubberEnd()];
  }

  hud(): Hud {
    return {
      budget: Math.round(this.budget),
      playing: this.playing,
      won: this.won,
      tool: this.tool,
      cls: this.cls,
      elev: this.elev,
      note: this.time < this.noteUntil ? this.note : "",
      preview: this.previewLabel(),
      towns: TOWNS.map((t) => ({
        id: t.id,
        name: t.name,
        meter: this.meter(t.id),
        tint: t.tint,
      })),
    };
  }
}
