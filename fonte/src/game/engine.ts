import {
  closestOnPoly,
  crossesCreek,
  keyOf,
  len,
  polyCrossings,
  polyLen,
  quadPoints,
  slicePoly,
  splitLandAndWater,
  type Pt,
} from "./geom";
import {
  CLASS_INFO,
  HEIGHTS,
  LEVEL,
  type PlaceId,
  type RoadClass,
} from "./level";

export type { PlaceId, RoadClass };
export { CLASS_INFO, HEIGHTS, LEVEL };

export type Tool = "draw" | "curve" | "erase";
export type Phase = "brief" | "build" | "run" | "pause" | "won" | "lost";
export type MeterBand = "green" | "yellow" | "red";

export type Road = {
  id: number;
  cls: RoadClass;
  elev: number;
  pts: Pt[];
  fixed?: boolean;
  cost: number;
  placeEnd?: { end: "start" | "end"; placeId: PlaceId };
};

type Dir = 1 | -1;

type Car = {
  id: number;
  roadId: number;
  dir: Dir;
  s: number;
  v: number;
  origin: PlaceId;
  dest: PlaceId;
  color: string;
  stuck: number;
};

type Arrival = { place: PlaceId; at: number };

const PAIRS: [PlaceId, PlaceId][] = [
  ["ipe", "olaria"],
  ["ipe", "enseada"],
  ["olaria", "enseada"],
];

const SPAWN_RATE = 0.34;
const NEED = 3.2;
const WINDOW = 10;
const NODE_HIT = 52;
const ON_ROAD = 26;
const END_GRAB = 78;

const COLORS: Record<PlaceId, string[]> = {
  ipe: ["#d4654a", "#e08a55", "#f0d2c4"],
  olaria: ["#d4a03a", "#c47a28", "#f0e0b4"],
  enseada: ["#3d7a86", "#6aa4ae", "#d4e6ea"],
};

function elevMult(elev: number) {
  return HEIGHTS.find((h) => h.elev === elev)?.mult ?? 1;
}

function priceOf(pts: Pt[], cls: RoadClass, elev: number) {
  return polyLen(pts) * CLASS_INFO[cls].rate * elevMult(elev);
}

export function bandOf(load: number): MeterBand {
  if (load >= 0.68) return "green";
  if (load >= 0.34) return "yellow";
  return "red";
}

export type Hud = {
  spent: number;
  budget: number;
  overBudget: boolean;
  phase: Phase;
  speed: number;
  peakLeft: number;
  peakSeconds: number;
  tool: Tool;
  cls: RoadClass;
  elev: number;
  note: string;
  preview: string;
  cars: number;
  arrived: number;
  places: {
    id: PlaceId;
    name: string;
    load: number;
    band: MeterBand;
    pressure: number;
    tint: string;
  }[];
};

export class Sim {
  roads: Road[] = [];
  cars: Car[] = [];
  arrivals: Arrival[] = [];
  spent = 0;
  phase: Phase = "brief";
  speed = 1;
  peakElapsed = 0;
  time = 0;
  tool: Tool = "draw";
  cls: RoadClass = "street";
  elev = 0;
  pointer: Pt = { x: 0, y: 0 };
  hover: { x: number; y: number; kind: "node" | "branch" } | null = null;
  magnet: Pt | null = null;
  cursor = "default";
  draft: Pt[] = [];
  curveBend: Pt | null = null;
  note = LEVEL.brief;
  noteLeft = 0;
  failName = "";
  private nextRoad = 10;
  private nextCar = 1;
  private spawn: Record<string, number> = {};
  private hold = new Map<string, number>();
  private pressure: Record<PlaceId, number> = { ipe: 0, olaria: 0, enseada: 0 };
  private arrived = 0;

  constructor() {
    this.seed();
  }

  private seed() {
    for (const stub of LEVEL.stubs) {
      this.roads.push({
        id: this.nextRoad++,
        cls: stub.cls,
        elev: 0,
        pts: stub.pts.map((p) => ({ ...p })),
        fixed: true,
        cost: 0,
        placeEnd: { end: "start", placeId: stub.placeId },
      });
    }
  }

  reset() {
    this.roads = [];
    this.cars = [];
    this.arrivals = [];
    this.spent = 0;
    this.phase = "brief";
    this.speed = 1;
    this.peakElapsed = 0;
    this.time = 0;
    this.draft = [];
    this.curveBend = null;
    this.failName = "";
    this.arrived = 0;
    this.spawn = {};
    this.hold.clear();
    this.pressure = { ipe: 0, olaria: 0, enseada: 0 };
    this.note = LEVEL.brief;
    this.noteLeft = 0;
    this.seed();
  }

  dismissBrief() {
    if (this.phase !== "brief") return;
    this.phase = "build";
    this.note = "Ligue as pontas, atravesse o riacho e só então solte o trânsito.";
    this.noteLeft = 6;
  }

  get playing() {
    return this.phase === "run";
  }

  get canBuild() {
    return this.phase === "build" || this.phase === "pause";
  }

  tryStart() {
    if (this.phase === "brief") {
      this.note = "Leia o briefing e comece a desenhar.";
      this.noteLeft = 3;
      return false;
    }
    if (this.phase === "won" || this.phase === "lost") return false;
    if (this.phase === "run") {
      this.phase = "pause";
      this.note = "Pico pausado. Dá para ajustar a malha.";
      this.noteLeft = 3;
      return true;
    }
    if (this.phase === "pause") {
      this.phase = "run";
      this.note = "Pico retomado.";
      this.noteLeft = 2.4;
      return true;
    }
    const missing = this.disconnectedPlaces();
    if (missing.length) {
      this.note =
        missing.length === 1
          ? `${missing[0]} ainda está sem ligação.`
          : "As entradas ainda não estão ligadas.";
      this.noteLeft = 4;
      return false;
    }
    this.phase = "run";
    this.peakElapsed = 0;
    this.note = "Trânsito solto. Segure o pico até o fim.";
    this.noteLeft = 3.2;
    return true;
  }

  setSpeed(speed: number) {
    this.speed = speed === 2 || speed === 3 ? speed : 1;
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
    if (!this.canBuild) return;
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
      this.note = "Comece num pontinho branco da via.";
      this.noteLeft = 2.6;
      return;
    }
    if (this.draft.length === 0) {
      this.draft = [hit.point];
      this.note = "Agora clique no outro pontinho, ou marque um canto no chão.";
      this.noteLeft = 3.2;
      return;
    }
    const prev = this.draft[this.draft.length - 1];
    if (len(prev, hit.point) < 16) return;
    this.draft = [...this.draft, hit.point];
    if (hit.join === "node" || hit.join === "branch") this.commit(this.draft);
    else {
      this.note = "Canto marcado. Clique no pontinho de destino.";
      this.noteLeft = 2.6;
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
        this.noteLeft = 2.6;
        return;
      }
      this.draft = [hit.point];
      this.curveBend = null;
      this.note = "Clique o meio da curva, depois o outro pontinho.";
      this.noteLeft = 3.2;
      return;
    }
    if (!hit) {
      this.note = "Clique no pontinho, ou no chão livre para dobrar.";
      this.noteLeft = 2.4;
      return;
    }
    if (!this.curveBend) {
      if (len(this.draft[0], hit.point) < 16) return;
      this.curveBend = hit.point;
      this.note = "Agora o pontinho de chegada.";
      this.noteLeft = 2.6;
      return;
    }
    this.commit(quadPoints(this.draft[0], this.curveBend, hit.point, 14));
  }

  commit(raw: Pt[]) {
    let pts = raw.map((p) => ({ ...p }));
    if (polyLen(pts) < 24) {
      this.draft = [];
      this.curveBend = null;
      return;
    }
    const attached = this.attach(pts);
    const pieces =
      this.elev === 0
        ? splitLandAndWater(attached).map((piece) => ({
            pts: piece.pts,
            elev: piece.water ? 1 : 0,
          }))
        : [{ pts: attached, elev: this.elev }];
    let bridged = false;
    for (const piece of pieces) {
      if (polyLen(piece.pts) < 8) continue;
      const cost = priceOf(piece.pts, this.cls, piece.elev);
      this.spent += cost;
      const road: Road = {
        id: this.nextRoad++,
        cls: this.cls,
        elev: piece.elev,
        pts: piece.pts,
        cost,
      };
      this.roads.push(road);
      this.joinCrossings(road);
      if (piece.elev === 1 && this.elev === 0) bridged = true;
    }
    this.draft = [];
    this.curveBend = null;
    const over = this.spent > LEVEL.budget;
    if (bridged) this.note = "Cruzou o riacho: só o trecho da água virou ponte.";
    else if (over) this.note = "Via no chão. O gasto passou do orçamento.";
    else this.note = "Via no chão da malha.";
    this.noteLeft = 3.2;
  }

  disconnectedPlaces() {
    const reached = this.reachableFrom(LEVEL.places[0].id);
    return LEVEL.places.filter((p) => !reached.has(p.id)).map((p) => p.name);
  }

  allConnected() {
    return this.disconnectedPlaces().length === 0;
  }

  private reachableFrom(start: PlaceId) {
    const seen = new Set<PlaceId>();
    const startKey = this.placeKey(start);
    if (!startKey) return seen;
    const keys = this.walkKeys(startKey);
    for (const place of LEVEL.places) {
      const key = this.placeKey(place.id);
      if (key && keys.has(key)) seen.add(place.id);
    }
    return seen;
  }

  private walkKeys(startKey: string) {
    const seen = new Set<string>([startKey]);
    const queue = [startKey];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const road of this.roads) {
        const a = keyOf(road.pts[0]);
        const b = keyOf(road.pts[road.pts.length - 1]);
        let other: string | null = null;
        if (a === cur) other = b;
        else if (b === cur) other = a;
        if (!other || seen.has(other)) continue;
        seen.add(other);
        queue.push(other);
      }
    }
    return seen;
  }

  private placeKey(id: PlaceId) {
    const road = this.roads.find((r) => r.placeEnd?.placeId === id);
    if (!road || !road.placeEnd) return null;
    const pt = road.placeEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
    return keyOf(pt);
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
    const node = this.nearestNode(p, 12);
    if (node) return { point: node, split: null };
    const body = this.closestBody(p);
    if (body && body.dist < 16 && body.interior) {
      return { point: body.point, split: { road: body.road, along: body.along } };
    }
    return { point: null, split: null };
  }

  private joinCrossings(road: Road) {
    const others = this.roads.filter((r) => r.id !== road.id && r.elev === road.elev);
    for (const other of others) {
      const current = this.roads.find((r) => r.id === road.id);
      const target = this.roads.find((r) => r.id === other.id);
      if (!current || !target) continue;
      const hits = polyCrossings(current.pts, target.pts);
      for (const hit of hits) {
        const live = this.roads.find((r) => r.id === road.id);
        const mate = this.roads.find((r) => r.id === other.id);
        if (!live || !mate) break;
        const aLen = polyLen(live.pts);
        const bLen = polyLen(mate.pts);
        if (hit.alongA > 18 && hit.alongA < aLen - 18) this.splitRoad(live, hit.alongA, hit.point);
        if (hit.alongB > 18 && hit.alongB < bLen - 18) this.splitRoad(mate, hit.alongB, hit.point);
      }
    }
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
        interior: c.along > 22 && c.along < total - 22,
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
    if (polyLen(head) < 10 || polyLen(tail) < 10) return;
    head[head.length - 1] = { ...at };
    tail[0] = { ...at };
    const ratio = polyLen(head) / (polyLen(road.pts) || 1);
    const a: Road = {
      ...road,
      pts: head,
      cost: road.cost * ratio,
      placeEnd: road.placeEnd?.end === "start" ? road.placeEnd : undefined,
    };
    const b: Road = {
      ...road,
      id: this.nextRoad++,
      pts: tail,
      cost: road.cost * (1 - ratio),
      placeEnd: road.placeEnd?.end === "end" ? road.placeEnd : undefined,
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
    this.spent = Math.max(0, this.spent - best.cost);
    this.cars = this.cars.filter((c) => c.roadId !== best!.id);
    this.roads = this.roads.filter((r) => r !== best);
    this.note = "Via removida. O custo voltou.";
    this.noteLeft = 2.5;
  }

  step(dt: number) {
    this.noteLeft = Math.max(0, this.noteLeft - dt);
    if (this.phase !== "run") return;
    this.time += dt;
    const scaled = dt * this.speed;
    this.peakElapsed += scaled;
    this.spawnCars(scaled);
    this.moveCars(scaled);
    this.score(scaled);
    if (this.phase !== "run") return;
    if (this.peakElapsed >= LEVEL.peakSeconds) {
      this.phase = "won";
      this.note =
        this.spent > LEVEL.budget
          ? "Pico encerrado. Fase concluída fora do orçamento."
          : "Pico encerrado. Fase concluída no orçamento.";
      this.noteLeft = 20;
    }
  }

  private spawnCars(dt: number) {
    if (this.cars.length > 80) return;
    for (const [a, b] of PAIRS) {
      for (const [origin, dest] of [
        [a, b],
        [b, a],
      ] as [PlaceId, PlaceId][]) {
        const k = `${origin}-${dest}`;
        this.spawn[k] = Math.min(1.6, (this.spawn[k] ?? 0) + dt * SPAWN_RATE);
        if (this.spawn[k] < 1) continue;
        const stub = this.roads.find((r) => r.placeEnd?.placeId === origin);
        if (!stub) continue;
        const dir: Dir = stub.placeEnd!.end === "start" ? 1 : -1;
        const crowded = this.cars.some(
          (c) => c.roadId === stub.id && c.dir === dir && c.s < 36,
        );
        if (crowded) continue;
        this.spawn[k] -= 1;
        const palette = COLORS[origin];
        this.cars.push({
          id: this.nextCar++,
          roadId: stub.id,
          dir,
          s: 12,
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
      const free = CLASS_INFO[road.cls].speed * (road.elev < 0 ? 0.74 : 1);
      const gapNeed = 18 + (CLASS_INFO[road.cls].lanes === 1 ? 4 : 0);
      if (ahead < gapNeed) car.v = 0;
      else if (ahead < gapNeed * 2.2) car.v = free * 0.42;
      else car.v = free;
      if (car.v < 2) car.stuck += dt;
      else car.stuck = Math.max(0, car.stuck - dt);
      if (car.stuck > 16) {
        ended.push(car.id);
        continue;
      }
      car.s += car.v * dt;
      if (car.s < L - 6) continue;
      const endPt = this.endPoint(road, car.dir);
      const place = this.placeAt(endPt);
      if (place === car.dest) {
        this.arrivals.push({ place, at: this.time });
        this.arrived += 1;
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
      this.hold.set(node, this.time + 0.28);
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

  private placeAt(p: Pt): PlaceId | null {
    const k = keyOf(p);
    for (const road of this.roads) {
      if (!road.placeEnd) continue;
      const pt = road.placeEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
      if (keyOf(pt) === k) return road.placeEnd.placeId;
    }
    return null;
  }

  private chooseNext(from: Road, dir: Dir, dest: PlaceId) {
    const start = this.endPoint(from, dir);
    const goal = this.placeNode(dest);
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
      if (road.placeEnd && road.placeEnd.placeId !== dest) continue;
      const far = enter === 1 ? b : a;
      const remain = dist.get(keyOf(far));
      if (remain == null) continue;
      const here = dist.get(keyOf(start)) ?? Infinity;
      if (remain >= here) continue;
      const travel = polyLen(road.pts) / CLASS_INFO[road.cls].speed;
      const score = remain + travel;
      if (!best || score < best.score) best = { road, dir: enter, score };
    }
    return best;
  }

  private placeNode(id: PlaceId) {
    const road = this.roads.find((r) => r.placeEnd?.placeId === id);
    if (!road || !road.placeEnd) return null;
    return road.placeEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
  }

  private distances(goalKey: string) {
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
      const pos = this.carPoint(other, oRoad);
      if (len(pos, at) > 26) continue;
      if (oRoad.id === road.id) continue;
      if (other.id < car.id && other.v < 8) return true;
    }
    return false;
  }

  private carPoint(car: Car, road: Road) {
    const L = polyLen(road.pts);
    const along = car.dir === 1 ? car.s : L - car.s;
    let left = Math.max(0, along);
    for (let i = 1; i < road.pts.length; i++) {
      const a = road.pts[i - 1];
      const b = road.pts[i];
      const step = len(a, b) || 0.0001;
      if (left <= step || i === road.pts.length - 1) {
        const t = Math.min(1, left / step);
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      left -= step;
    }
    return road.pts[road.pts.length - 1];
  }

  loadOf(id: PlaceId) {
    const n = this.arrivals.filter((a) => a.place === id && this.time - a.at <= WINDOW).length;
    return Math.min(1.25, n / NEED);
  }

  private score(dt: number) {
    const grace = this.peakElapsed < LEVEL.graceSeconds;
    for (const place of LEVEL.places) {
      const band = bandOf(this.loadOf(place.id));
      if (grace) {
        this.pressure[place.id] = Math.max(0, this.pressure[place.id] - dt * 0.4);
        continue;
      }
      if (band === "red") this.pressure[place.id] += dt;
      else this.pressure[place.id] = Math.max(0, this.pressure[place.id] - dt * 0.55);
      if (this.pressure[place.id] >= LEVEL.failHold) {
        this.phase = "lost";
        this.failName = place.name;
        this.note = `Poucos carros chegaram a ${place.name}.`;
        this.noteLeft = 20;
        return;
      }
    }
  }

  previewLabel() {
    const pts = this.previewPts();
    if (!pts || pts.length < 2) return "";
    let elev = this.elev;
    const bridge = elev === 0 && crossesCreek(pts);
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
      spent: Math.round(this.spent),
      budget: LEVEL.budget,
      overBudget: this.spent > LEVEL.budget,
      phase: this.phase,
      speed: this.speed,
      peakLeft: Math.max(0, LEVEL.peakSeconds - this.peakElapsed),
      peakSeconds: LEVEL.peakSeconds,
      tool: this.tool,
      cls: this.cls,
      elev: this.elev,
      note: this.noteLeft > 0 ? this.note : "",
      preview: this.previewLabel(),
      cars: this.cars.length,
      arrived: this.arrived,
      places: LEVEL.places.map((p) => {
        const waiting = this.phase === "build" || this.phase === "brief";
        const load = waiting ? 0 : this.loadOf(p.id);
        return {
          id: p.id,
          name: p.name,
          load,
          band: waiting ? "yellow" : bandOf(load),
          pressure: this.pressure[p.id],
          tint: p.tint,
        };
      }),
    };
  }
}
