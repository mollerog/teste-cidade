// pages/cdn-main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// src/components/malha-game.tsx
import { useEffect, useRef, useState } from "react";

// node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement2 } from "react";

// node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var toCamelCase = (string) => string.replace(
  /^([A-Z])|[\s-_]+(\w)/g,
  (match, p1, p2) => p2 ? p2.toUpperCase() : p1.toLowerCase()
);
var toPascalCase = (string) => {
  const camelCase = toCamelCase(string);
  return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
};
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();
var hasA11yProp = (props) => {
  for (const prop in props) {
    if (prop.startsWith("aria-") || prop === "role" || prop === "title") {
      return true;
    }
  }
};

// node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement } from "react";

// node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// node_modules/lucide-react/dist/esm/Icon.js
var Icon = forwardRef(
  ({
    color = "currentColor",
    size = 24,
    strokeWidth = 2,
    absoluteStrokeWidth,
    className = "",
    children,
    iconNode,
    ...rest
  }, ref) => createElement(
    "svg",
    {
      ref,
      ...defaultAttributes,
      width: size,
      height: size,
      stroke: color,
      strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
      className: mergeClasses("lucide", className),
      ...!children && !hasA11yProp(rest) && { "aria-hidden": "true" },
      ...rest
    },
    [
      ...iconNode.map(([tag, attrs]) => createElement(tag, attrs)),
      ...Array.isArray(children) ? children : [children]
    ]
  )
);

// node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement2(Icon, {
      ref,
      iconNode,
      className: mergeClasses(
        `lucide-${toKebabCase(toPascalCase(iconName))}`,
        `lucide-${iconName}`,
        className
      ),
      ...props
    })
  );
  Component.displayName = toPascalCase(iconName);
  return Component;
};

// node_modules/lucide-react/dist/esm/icons/check.js
var __iconNode = [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]];
var Check = createLucideIcon("check", __iconNode);

// node_modules/lucide-react/dist/esm/icons/eraser.js
var __iconNode2 = [
  [
    "path",
    {
      d: "m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21",
      key: "182aya"
    }
  ],
  ["path", { d: "M22 21H7", key: "t4ddhn" }],
  ["path", { d: "m5 11 9 9", key: "1mo9qw" }]
];
var Eraser = createLucideIcon("eraser", __iconNode2);

// node_modules/lucide-react/dist/esm/icons/pause.js
var __iconNode3 = [
  ["rect", { x: "14", y: "4", width: "4", height: "16", rx: "1", key: "zuxfzm" }],
  ["rect", { x: "6", y: "4", width: "4", height: "16", rx: "1", key: "1okwgv" }]
];
var Pause = createLucideIcon("pause", __iconNode3);

// node_modules/lucide-react/dist/esm/icons/pencil.js
var __iconNode4 = [
  [
    "path",
    {
      d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      key: "1a8usu"
    }
  ],
  ["path", { d: "m15 5 4 4", key: "1mk7zo" }]
];
var Pencil = createLucideIcon("pencil", __iconNode4);

// node_modules/lucide-react/dist/esm/icons/play.js
var __iconNode5 = [["polygon", { points: "6 3 20 12 6 21 6 3", key: "1oa8hb" }]];
var Play = createLucideIcon("play", __iconNode5);

// node_modules/lucide-react/dist/esm/icons/rotate-ccw.js
var __iconNode6 = [
  ["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", key: "1357e3" }],
  ["path", { d: "M3 3v5h5", key: "1xhq8a" }]
];
var RotateCcw = createLucideIcon("rotate-ccw", __iconNode6);

// node_modules/lucide-react/dist/esm/icons/spline.js
var __iconNode7 = [
  ["circle", { cx: "19", cy: "5", r: "2", key: "mhkx31" }],
  ["circle", { cx: "5", cy: "19", r: "2", key: "v8kfzx" }],
  ["path", { d: "M5 17A12 12 0 0 1 17 5", key: "1okkup" }]
];
var Spline = createLucideIcon("spline", __iconNode7);

// node_modules/lucide-react/dist/esm/icons/x.js
var __iconNode8 = [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
];
var X = createLucideIcon("x", __iconNode8);

// src/game/geom.ts
var WORLD = { w: 1200, h: 760 };
function len(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
function polyLen(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += len(pts[i - 1], pts[i]);
  return total;
}
function pointAlong(pts, dist) {
  let left = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const L = len(a, b) || 1e-4;
    if (left <= L || i === pts.length - 1) {
      const t = Math.min(1, left / L);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        ang: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }
    left -= L;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, ang: 0 };
}
function slicePoly(pts, dist) {
  const cut = pointAlong(pts, dist);
  const mid = { x: cut.x, y: cut.y };
  const head = [pts[0]];
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const step = len(pts[i - 1], pts[i]) || 1e-4;
    if (walked + step >= dist) {
      head.push(mid);
      const tail = [mid, pts[i]];
      for (let j = i + 1; j < pts.length; j++) tail.push(pts[j]);
      return { head, tail };
    }
    walked += step;
    head.push(pts[i]);
  }
  return { head: pts.slice(), tail: [pts[pts.length - 1]] };
}
function closestOnPoly(pts, p) {
  let best = { dist: Infinity, along: 0, point: pts[0] };
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1e-4;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = len(p, q);
    if (d < best.dist) best = { dist: d, along: walked + Math.sqrt(L2) * t, point: q };
    walked += Math.sqrt(L2);
  }
  return best;
}
function riverCenterX(y) {
  return 690 + Math.sin(y * 0.011) * 42 + Math.sin(y * 35e-4) * 18;
}
var RIVER_HALF = 34;
function inRiver(x, y) {
  return Math.abs(x - riverCenterX(y)) < RIVER_HALF;
}
function crossesRiver(pts) {
  for (let i = 1; i < pts.length; i++) {
    const n = 8;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      if (inRiver(x, y)) return true;
    }
  }
  return false;
}
function quadPoints(a, bend, c, n = 12) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      x: u * u * a.x + 2 * u * t * bend.x + t * t * c.x,
      y: u * u * a.y + 2 * u * t * bend.y + t * t * c.y
    });
  }
  return pts;
}
function keyOf(p) {
  return `${Math.round(p.x)}:${Math.round(p.y)}`;
}

// src/game/engine.ts
var CLASS_INFO = {
  street: { label: "Rua", rate: 2, speed: 72, lanes: 1, width: 16 },
  avenue: { label: "Avenida", rate: 6, speed: 104, lanes: 2, width: 28 },
  highway: { label: "Rodovia", rate: 9, speed: 148, lanes: 2, width: 40 }
};
var HEIGHTS = [
  { elev: -1, label: "T\xFAnel", mult: 2.6 },
  { elev: 0, label: "Solo", mult: 1 },
  { elev: 1, label: "Ponte", mult: 2.2 },
  { elev: 2, label: "Viaduto", mult: 2.8 }
];
var TOWNS = [
  { id: "aurora", name: "Aurora", x: 168, y: 150, tint: "#c4654a" },
  { id: "bruma", name: "Bruma", x: 188, y: 608, tint: "#c48a3a" },
  { id: "cais", name: "Cais", x: 1040, y: 368, tint: "#3d7ea6" }
];
var PAIRS = [
  ["aurora", "bruma"],
  ["aurora", "cais"],
  ["bruma", "cais"]
];
var SPAWN_RATE = 0.26;
var NEED = 5;
var WINDOW = 12;
var NODE_HIT = 52;
var ON_ROAD = 26;
var END_GRAB = 78;
var COLORS = {
  aurora: ["#d85a4a", "#e07a45", "#f0d0c4"],
  bruma: ["#e0a030", "#c47a28", "#f2e2b8"],
  cais: ["#3d7ea6", "#6aa4c4", "#d5e6f0"]
};
function elevMult(elev) {
  return HEIGHTS.find((h) => h.elev === elev)?.mult ?? 1;
}
function priceOf(pts, cls, elev) {
  return polyLen(pts) * CLASS_INFO[cls].rate * elevMult(elev);
}
var Sim = class {
  roads = [];
  cars = [];
  arrivals = [];
  budget = 14e3;
  playing = false;
  won = false;
  time = 0;
  tool = "draw";
  cls = "avenue";
  elev = 0;
  pointer = { x: 0, y: 0 };
  hover = null;
  magnet = null;
  cursor = "default";
  draft = [];
  curveBend = null;
  note = "Clique num pontinho branco e ligue no outro.";
  noteUntil = 8;
  greenFor = 0;
  nextRoad = 10;
  nextCar = 1;
  spawn = {};
  hold = /* @__PURE__ */ new Map();
  constructor() {
    this.seed();
  }
  seed() {
    this.addFixed(
      "aurora",
      "avenue",
      [
        { x: 214, y: 176 },
        { x: 310, y: 198 },
        { x: 430, y: 230 }
      ],
      "start"
    );
    this.addFixed(
      "bruma",
      "street",
      [
        { x: 236, y: 574 },
        { x: 330, y: 548 },
        { x: 450, y: 530 }
      ],
      "start"
    );
    this.addFixed(
      "cais",
      "highway",
      [
        { x: 980, y: 386 },
        { x: 900, y: 392 },
        { x: 820, y: 400 }
      ],
      "start"
    );
  }
  addFixed(townId, cls, pts, end) {
    this.roads.push({
      id: this.nextRoad++,
      cls,
      elev: 0,
      pts,
      fixed: true,
      cost: 0,
      townEnd: { end, townId }
    });
  }
  reset() {
    this.roads = [];
    this.cars = [];
    this.arrivals = [];
    this.budget = 14e3;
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
    this.note = this.playing ? "Tr\xE1fego aberto." : "Tr\xE1fego parado. Pode refazer a malha.";
    this.noteUntil = this.time + 3;
  }
  setTool(tool) {
    this.tool = tool;
    this.draft = [];
    this.curveBend = null;
  }
  pointerMove(p) {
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
  pointerDown(p) {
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
      this.note = "Clique no pontinho branco. Encostar na via n\xE3o come\xE7a a rua.";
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
  curveClick(hit) {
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
      this.note = "Clique no pontinho, ou no ch\xE3o livre para dobrar.";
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
  commit(raw) {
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
      this.note = "Or\xE7amento curto para essa via.";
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
      cost
    });
    this.draft = [];
    this.curveBend = null;
    this.note = bridged ? "Cruzou o rio: a via subiu sozinha numa ponte." : "Via no ch\xE3o da malha.";
    this.noteUntil = this.time + 3.2;
  }
  attach(pts) {
    const ends = ["start", "end"];
    let next = pts.map((p) => ({ ...p }));
    for (const which of ends) {
      const i = which === "start" ? 0 : next.length - 1;
      const hit = this.snapExisting(next[i]);
      if (hit.point) next[i] = { ...hit.point };
      if (hit.split) this.splitRoad(hit.split.road, hit.split.along, next[i]);
    }
    return next;
  }
  snapExisting(p) {
    const node = this.nearestNode(p, 10);
    if (node) return { point: node, split: null };
    const body = this.closestBody(p);
    if (body && body.dist < 14 && body.interior) {
      return { point: body.point, split: { road: body.road, along: body.along } };
    }
    return { point: null, split: null };
  }
  linkNodes() {
    const map = /* @__PURE__ */ new Map();
    for (const road of this.roads) {
      for (const p of [road.pts[0], road.pts[road.pts.length - 1]]) {
        const cur = map.get(keyOf(p));
        if (cur) cur.n += 1;
        else map.set(keyOf(p), { p, n: 1 });
      }
    }
    return [...map.values()].map((v) => ({ x: v.p.x, y: v.p.y, open: v.n < 2 }));
  }
  nearestNode(p, radius) {
    let best = null;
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
  closestBody(p) {
    let best = null;
    for (const road of this.roads) {
      const c = closestOnPoly(road.pts, p);
      if (best && c.dist >= best.dist) continue;
      const total = polyLen(road.pts);
      best = {
        road,
        along: c.along,
        point: c.point,
        dist: c.dist,
        interior: c.along > 26 && c.along < total - 26
      };
    }
    return best;
  }
  hoverTarget(p) {
    const node = this.nearestNode(p, NODE_HIT);
    if (node) return { ...node, kind: "node" };
    const body = this.closestBody(p);
    if (!body || body.dist > ON_ROAD) return null;
    const end = this.nearestNode(p, END_GRAB);
    if (end) return { ...end, kind: "node" };
    if (body.interior) return { ...body.point, kind: "branch" };
    return null;
  }
  resolveClick(p) {
    const hover = this.hoverTarget(p);
    if (hover) return { point: { x: hover.x, y: hover.y }, join: hover.kind };
    if (this.draft.length === 0) return null;
    const body = this.closestBody(p);
    if (body && body.dist < ON_ROAD) return null;
    return { point: { x: p.x, y: p.y }, join: "free" };
  }
  rubberEnd() {
    const hover = this.hoverTarget(this.pointer);
    const prev = this.draft[this.draft.length - 1];
    if (!hover || prev && len(prev, hover) < 8) return { ...this.pointer };
    return { x: hover.x, y: hover.y };
  }
  splitRoad(road, along, at) {
    if (!this.roads.includes(road)) return;
    const { head, tail } = slicePoly(road.pts, along);
    if (polyLen(head) < 12 || polyLen(tail) < 12) return;
    head[head.length - 1] = { ...at };
    tail[0] = { ...at };
    const ratio = polyLen(head) / (polyLen(road.pts) || 1);
    const a = {
      ...road,
      pts: head,
      cost: road.cost * ratio,
      townEnd: road.townEnd?.end === "start" ? road.townEnd : void 0
    };
    const b = {
      ...road,
      id: this.nextRoad++,
      pts: tail,
      cost: road.cost * (1 - ratio),
      townEnd: road.townEnd?.end === "end" ? road.townEnd : void 0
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
  eraseAt(p) {
    let best = null;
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
    this.cars = this.cars.filter((c) => c.roadId !== best.id);
    this.roads = this.roads.filter((r) => r !== best);
    this.note = "Via removida. Parte do custo voltou.";
    this.noteUntil = this.time + 2.5;
  }
  step(dt) {
    this.time += dt;
    if (this.playing && !this.won) {
      this.spawnCars(dt);
      this.moveCars(dt);
      this.score(dt);
    }
  }
  spawnCars(dt) {
    if (this.cars.length > 90) return;
    for (const [a, b] of PAIRS) {
      for (const [origin, dest] of [
        [a, b],
        [b, a]
      ]) {
        const k = `${origin}-${dest}`;
        this.spawn[k] = Math.min(1.8, (this.spawn[k] ?? 0) + dt * SPAWN_RATE);
        if (this.spawn[k] < 1) continue;
        const stub = this.roads.find((r) => r.townEnd?.townId === origin);
        if (!stub) continue;
        const dir = stub.townEnd.end === "start" ? 1 : -1;
        const crowded = this.cars.some(
          (c) => c.roadId === stub.id && c.dir === dir && c.s < 40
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
          stuck: 0
        });
      }
    }
  }
  moveCars(dt) {
    const ended = [];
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
  gapAhead(car) {
    let best = Infinity;
    for (const other of this.cars) {
      if (other.id === car.id || other.roadId !== car.roadId || other.dir !== car.dir) continue;
      const d = other.s - car.s;
      if (d > 0 && d < best) best = d;
    }
    return best;
  }
  endPoint(road, dir) {
    return dir === 1 ? road.pts[road.pts.length - 1] : road.pts[0];
  }
  townAt(p) {
    const k = keyOf(p);
    for (const road of this.roads) {
      if (!road.townEnd) continue;
      const pt = road.townEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
      if (keyOf(pt) === k) return road.townEnd.townId;
    }
    return null;
  }
  chooseNext(from, dir, dest) {
    const start = this.endPoint(from, dir);
    const goal = this.townNode(dest);
    if (!goal) return null;
    const dist = this.distances(keyOf(goal));
    let best = null;
    for (const road of this.roads) {
      if (road.id === from.id) continue;
      const a = road.pts[0];
      const b = road.pts[road.pts.length - 1];
      let enter = null;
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
  townNode(id) {
    const road = this.roads.find((r) => r.townEnd?.townId === id);
    if (!road || !road.townEnd) return null;
    return road.townEnd.end === "start" ? road.pts[0] : road.pts[road.pts.length - 1];
  }
  distances(goalKey) {
    const nodes = /* @__PURE__ */ new Map();
    for (const road of this.roads) {
      nodes.set(keyOf(road.pts[0]), road.pts[0]);
      nodes.set(keyOf(road.pts[road.pts.length - 1]), road.pts[road.pts.length - 1]);
    }
    const dist = /* @__PURE__ */ new Map();
    dist.set(goalKey, 0);
    const queue = [goalKey];
    while (queue.length) {
      queue.sort((a, b) => (dist.get(a) ?? 0) - (dist.get(b) ?? 0));
      const cur = queue.shift();
      const base = dist.get(cur) ?? 0;
      for (const road of this.roads) {
        const a = keyOf(road.pts[0]);
        const b = keyOf(road.pts[road.pts.length - 1]);
        let other = null;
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
  conflict(at, road, car) {
    for (const other of this.cars) {
      if (other.id === car.id) continue;
      const oRoad = this.roads.find((r) => r.id === other.roadId);
      if (!oRoad || oRoad.elev !== road.elev) continue;
      const pos = pointAlong(
        oRoad.pts,
        other.dir === 1 ? other.s : polyLen(oRoad.pts) - other.s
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
  score(dt) {
    const meters = TOWNS.map((t) => this.meter(t.id));
    if (meters.every((m) => m >= 1)) this.greenFor += dt;
    else this.greenFor = 0;
    if (this.greenFor > 6) {
      this.won = true;
      this.playing = false;
      this.note = "A malha aguenta. Os tr\xEAs lugares ficaram no verde.";
      this.noteUntil = this.time + 12;
    }
  }
  meter(id) {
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
    return `${meters} m \xB7 $${cost.toLocaleString("pt-BR")}${bridge ? " \xB7 ponte" : ""}`;
  }
  previewPts() {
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
  hud() {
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
        tint: t.tint
      }))
    };
  }
};

// src/game/paint.ts
var FIELD = ["#9aaf62", "#b7c56e", "#c6b96a", "#8ea356", "#d3c98a"];
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var terrain = null;
function drawTree(g, x, y, s) {
  g.fillStyle = "rgba(40, 30, 18, 0.35)";
  g.fillRect(x - 1, y + 2, 2, 5);
  g.fillStyle = s > 0.55 ? "#3e6a34" : "#2f552c";
  g.beginPath();
  g.arc(x, y, 5 + s * 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(170, 196, 110, 0.45)";
  g.beginPath();
  g.arc(x - 2, y - 2, 2.2, 0, Math.PI * 2);
  g.fill();
}
function terrainCanvas() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext("2d");
  if (!g) return c;
  const rnd = mulberry(11);
  g.fillStyle = "#a9bc68";
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = FIELD[Math.floor(rnd() * FIELD.length)];
    g.globalAlpha = 0.55;
    g.fillRect(rnd() * WORLD.w, rnd() * WORLD.h, 70 + rnd() * 190, 50 + rnd() * 130);
  }
  g.globalAlpha = 1;
  g.strokeStyle = "rgba(60, 78, 36, 0.13)";
  g.lineWidth = 1;
  for (let x = 0; x <= WORLD.w; x += 40) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, WORLD.h);
    g.stroke();
  }
  for (let y = 0; y <= WORLD.h; y += 40) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(WORLD.w, y);
    g.stroke();
  }
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 6) {
    const x = riverCenterX(y) - RIVER_HALF;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let y = WORLD.h; y >= 0; y -= 6) g.lineTo(riverCenterX(y) + RIVER_HALF, y);
  g.closePath();
  const river = g.createLinearGradient(0, 0, 0, WORLD.h);
  river.addColorStop(0, "#6eb0cc");
  river.addColorStop(1, "#2f6d96");
  g.fillStyle = river;
  g.fill();
  g.strokeStyle = "rgba(226, 214, 170, 0.45)";
  g.lineWidth = 3;
  g.beginPath();
  for (let y = 0; y <= WORLD.h; y += 6) {
    const x = riverCenterX(y) - RIVER_HALF - 2;
    if (y === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 240; i++) {
    const x = rnd() * WORLD.w;
    const y = rnd() * WORLD.h;
    if (inRiver(x, y)) continue;
    if (TOWNS.some((t) => Math.hypot(t.x - x, t.y - y) < 78)) continue;
    drawTree(g, x, y, rnd());
  }
  terrain = c;
  return c;
}
function trace(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}
function strokePts(ctx, pts, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  trace(ctx, pts);
  ctx.stroke();
}
function dashes(ctx, pts, offset, color, dash) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash(dash);
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / L * offset;
    const ny = (b.x - a.x) / L * offset;
    if (i === 1) ctx.moveTo(a.x + nx, a.y + ny);
    ctx.lineTo(b.x + nx, b.y + ny);
  }
  ctx.stroke();
  ctx.restore();
}
function drawPiers(ctx, pts) {
  const total = polyLen(pts);
  for (let d = 28; d < total - 20; d += 54) {
    const p = pointAlong(pts, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.fillStyle = "#8d928c";
    ctx.fillRect(-3, 8, 6, 16);
    ctx.fillRect(-3, -24, 6, 16);
    ctx.restore();
  }
}
function drawPortals(ctx, pts, width) {
  for (const end of [0, polyLen(pts)]) {
    const p = pointAlong(pts, end);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (end === 0 ? Math.PI : 0));
    ctx.fillStyle = "#1a1f27";
    ctx.beginPath();
    ctx.moveTo(-2, -width * 0.55);
    ctx.lineTo(10, -width * 0.7);
    ctx.lineTo(10, width * 0.7);
    ctx.lineTo(-2, width * 0.55);
    ctx.fill();
    ctx.restore();
  }
}
function drawRoad(ctx, road, ghost = false) {
  const pts = road.pts;
  if (pts.length < 2) return;
  const info = CLASS_INFO[road.cls];
  ctx.save();
  ctx.globalAlpha = ghost ? 0.55 : 1;
  if (road.elev > 0) {
    ctx.save();
    ctx.translate(5, 8);
    strokePts(ctx, pts, info.width + 2, "rgba(20, 24, 20, 0.28)");
    ctx.restore();
    drawPiers(ctx, pts);
  }
  if (road.cls === "street") strokePts(ctx, pts, info.width + 8, "#e4dcc8");
  else if (road.cls === "highway") strokePts(ctx, pts, info.width + 6, "#4e493f");
  const asphalt = road.elev < 0 ? "#1c222c" : info.width > 30 ? "#262d38" : "#323a48";
  strokePts(ctx, pts, info.width, asphalt);
  if (road.cls !== "street") {
    dashes(ctx, pts, info.width * 0.42, "rgba(255,255,255,0.8)", []);
    dashes(ctx, pts, -info.width * 0.42, "rgba(255,255,255,0.8)", []);
  }
  if (road.cls === "highway") {
    strokePts(ctx, pts, 3.2, "#d5cfc2");
    dashes(ctx, pts, info.width * 0.22, "rgba(255,255,255,0.75)", [10, 12]);
    dashes(ctx, pts, -info.width * 0.22, "rgba(255,255,255,0.75)", [10, 12]);
  } else if (road.cls === "avenue") {
    dashes(ctx, pts, 0, "rgba(255,255,255,0.85)", [12, 14]);
  } else {
    dashes(ctx, pts, 0, "#e6c85a", [8, 12]);
  }
  if (road.elev < 0) drawPortals(ctx, pts, info.width);
  if (road.elev !== 0 && !ghost) {
    const mid = pointAlong(pts, polyLen(pts) / 2);
    ctx.fillStyle = road.elev > 0 ? "#f4efe4" : "#d5dde6";
    ctx.font = "700 11px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(road.elev > 0 ? `+${road.elev}` : `${road.elev}`, mid.x, mid.y - info.width * 0.7);
  }
  ctx.restore();
}
function drawTown(ctx, index, meter) {
  const town = TOWNS[index];
  const rnd = mulberry(20 + index * 17);
  ctx.save();
  ctx.translate(town.x, town.y);
  ctx.fillStyle = "rgba(90, 110, 50, 0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 54, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const w = 12 + rnd() * 14;
    const h = 10 + rnd() * 16;
    const x = -36 + i % 3 * 24 + rnd() * 4;
    const y = -28 + Math.floor(i / 3) * 18 + rnd() * 3;
    ctx.fillStyle = "rgba(30, 24, 18, 0.25)";
    ctx.fillRect(x + 2, y + 3, w, h);
    ctx.fillStyle = i % 2 ? town.tint : "#efe6d6";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x + 2, y + 2, 3, 3);
  }
  const ring = meter >= 1 ? "#2f6b45" : meter >= 0.55 ? "#c48a3a" : "#a33b32";
  ctx.beginPath();
  ctx.strokeStyle = "rgba(28,36,48,0.25)";
  ctx.lineWidth = 5;
  ctx.arc(46, -30, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 4;
  ctx.arc(46, -30, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, meter));
  ctx.stroke();
  ctx.fillStyle = "#f4efe4";
  ctx.strokeStyle = "#1c2430";
  ctx.lineWidth = 1;
  roundRect(ctx, -28, 34, 78, 18, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c2430";
  ctx.font = "600 12px Fraunces, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(town.name, 11, 43);
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawLinks(ctx, sim) {
  const origin = sim.draft[0];
  for (const n of sim.linkNodes()) {
    const hot = sim.hover?.kind === "node" && len(sim.hover, n) < 1.5;
    const armed = !!origin && len(origin, n) < 1.5;
    const r = (n.open ? 8 : 5.5) + (hot ? 2.5 : 0);
    ctx.beginPath();
    ctx.fillStyle = hot || armed ? "rgba(47,107,69,0.28)" : "rgba(255,255,255,0.45)";
    ctx.arc(n.x, n.y, r + (n.open ? 10 : 7), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#f7f4ec";
    ctx.strokeStyle = armed || hot ? "#2f6b45" : "#1c2430";
    ctx.lineWidth = n.open || hot || armed ? 2.6 : 1.6;
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (sim.hover?.kind === "branch") {
    ctx.beginPath();
    ctx.fillStyle = "rgba(247,244,236,0.9)";
    ctx.strokeStyle = "#2f6b45";
    ctx.lineWidth = 2;
    ctx.arc(sim.hover.x, sim.hover.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (sim.magnet) {
    ctx.beginPath();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.arc(sim.magnet.x, sim.magnet.y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
}
function paint(ctx, sim) {
  ctx.drawImage(terrainCanvas(), 0, 0);
  const ordered = [...sim.roads].sort((a, b) => a.elev - b.elev);
  for (const road of ordered) drawRoad(ctx, road);
  const preview = sim.previewPts();
  if (preview && preview.length >= 2) {
    let elev = sim.elev;
    if (elev === 0) {
      const hit = preview.some((p, i) => i > 0 && inRiver((p.x + preview[i - 1].x) / 2, (p.y + preview[i - 1].y) / 2));
      if (hit) elev = 1;
    }
    drawRoad(ctx, { id: -1, cls: sim.cls, elev, pts: preview, cost: 0 }, true);
  }
  for (let i = 0; i < TOWNS.length; i++) drawTown(ctx, i, sim.meter(TOWNS[i].id));
  for (const car of sim.cars) {
    const road = sim.roads.find((r) => r.id === car.roadId);
    if (!road) continue;
    const L = polyLen(road.pts);
    const along = car.dir === 1 ? car.s : L - car.s;
    const p = pointAlong(road.pts, along);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (car.dir === -1 ? Math.PI : 0));
    ctx.fillStyle = car.color;
    ctx.fillRect(-7, -3.2, 14, 6.4);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(-2, -2.2, 5, 4.4);
    if (road.elev < 0) {
      ctx.fillStyle = "#f4e2a0";
      ctx.fillRect(5, -2.4, 2, 1.4);
      ctx.fillRect(5, 1, 2, 1.4);
    }
    ctx.restore();
  }
  drawLinks(ctx, sim);
}

// src/components/malha-game.tsx
import { jsx, jsxs } from "react/jsx-runtime";
var EMPTY = {
  budget: 14e3,
  playing: false,
  won: false,
  tool: "draw",
  cls: "avenue",
  elev: 0,
  note: "",
  preview: "",
  towns: []
};
function MalhaGame() {
  const canvasRef = useRef(null);
  const simRef = useRef(null);
  const [hud, setHud] = useState(EMPTY);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sim = new Sim();
    simRef.current = sim;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const fit = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    const viewOf = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const scale = Math.min(w / WORLD.w, h / WORLD.h);
      return {
        scale,
        ox: (w - WORLD.w * scale) / 2,
        oy: (h - WORLD.h * scale) / 2
      };
    };
    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const view = viewOf();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#8ea356";
      ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
      paint(ctx, sim);
      canvas.style.cursor = sim.cursor;
    };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1e3);
      last = now;
      acc += dt;
      while (acc >= 1 / 60) {
        sim.step(1 / 60);
        acc -= 1 / 60;
      }
      draw();
      frame++;
      if (frame % 6 === 0) setHud(sim.hud());
      raf = requestAnimationFrame(loop);
    };
    setHud(sim.hud());
    raf = requestAnimationFrame(loop);
    const onKey = (event) => {
      if (event.key === "Escape") {
        sim.cancelDraft();
        setHud(sim.hud());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const worldFromEvent = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const scale = Math.min(w / WORLD.w, h / WORLD.h);
    const ox = (w - WORLD.w * scale) / 2;
    const oy = (h - WORLD.h * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale
    };
  };
  const sync = () => {
    const sim = simRef.current;
    if (sim) setHud(sim.hud());
  };
  const pickClass = (cls) => {
    const sim = simRef.current;
    if (!sim) return;
    sim.cls = cls;
    sim.tool = sim.tool === "erase" ? "draw" : sim.tool;
    sync();
  };
  const pickTool = (tool) => {
    simRef.current?.setTool(tool);
    sync();
  };
  return /* @__PURE__ */ jsxs("main", { className: "flex h-dvh flex-col bg-field text-ink", children: [
    /* @__PURE__ */ jsxs("div", { className: "relative min-h-0 flex-1", children: [
      /* @__PURE__ */ jsx(
        "canvas",
        {
          ref: canvasRef,
          className: "h-full w-full touch-none",
          onContextMenu: (event) => event.preventDefault(),
          onPointerLeave: () => {
            const sim = simRef.current;
            if (!sim) return;
            sim.hover = null;
            if (sim.draft.length === 0) sim.cursor = sim.tool === "erase" ? "cell" : "default";
          },
          onPointerMove: (event) => simRef.current?.pointerMove(worldFromEvent(event)),
          onPointerDown: (event) => {
            if (event.button === 2) {
              simRef.current?.cancelDraft();
              sync();
              return;
            }
            if (event.button !== 0) return;
            simRef.current?.pointerDown(worldFromEvent(event));
            sync();
          }
        }
      ),
      /* @__PURE__ */ jsx("div", { className: "pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3", children: /* @__PURE__ */ jsxs("div", { className: "rounded-full bg-paper px-4 py-2 text-sm font-semibold shadow-md", children: [
        "$",
        hud.budget.toLocaleString("pt-BR"),
        /* @__PURE__ */ jsx("span", { className: "ml-2 font-medium text-muted", children: "de $14.000" })
      ] }) }),
      /* @__PURE__ */ jsx("div", { className: "absolute top-3 right-3 flex gap-2", children: /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          className: "inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-paper shadow-md",
          onClick: () => {
            simRef.current?.togglePlay();
            sync();
          },
          children: [
            hud.playing ? /* @__PURE__ */ jsx(Pause, { size: 16 }) : /* @__PURE__ */ jsx(Play, { size: 16 }),
            hud.playing ? "Parar" : "Abrir tr\xE1fego"
          ]
        }
      ) }),
      hud.note ? /* @__PURE__ */ jsx("p", { className: "pointer-events-none absolute top-16 left-1/2 max-w-md -translate-x-1/2 rounded-full bg-ink/80 px-4 py-2 text-center text-sm text-paper", children: hud.note }) : null,
      hud.preview ? /* @__PURE__ */ jsx("p", { className: "pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-paper px-3 py-1 text-xs font-medium shadow", children: hud.preview }) : null,
      hud.won ? /* @__PURE__ */ jsx("div", { className: "absolute inset-0 flex items-center justify-center bg-ink/35 p-6", children: /* @__PURE__ */ jsxs("div", { className: "max-w-sm rounded-2xl bg-paper p-6 text-center shadow-xl", children: [
        /* @__PURE__ */ jsx("h2", { className: "font-display text-3xl text-ink", children: "A malha aguenta" }),
        /* @__PURE__ */ jsx("p", { className: "mt-2 text-sm text-muted", children: "Aurora, Bruma e Cais ficaram no verde ao mesmo tempo. D\xE1 para gastar menos na pr\xF3xima." }),
        /* @__PURE__ */ jsxs(
          "button",
          {
            type: "button",
            className: "mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-paper",
            onClick: () => {
              simRef.current?.reset();
              sync();
            },
            children: [
              /* @__PURE__ */ jsx(RotateCcw, { size: 16 }),
              "Recome\xE7ar"
            ]
          }
        )
      ] }) }) : null
    ] }),
    /* @__PURE__ */ jsxs("footer", { className: "shrink-0 border-t border-line bg-paper px-3 py-3", children: [
      /* @__PURE__ */ jsxs("div", { className: "mx-auto flex max-w-5xl flex-col gap-3 lg:flex-row lg:items-end", children: [
        /* @__PURE__ */ jsxs("div", { className: "flex gap-2", children: [
          /* @__PURE__ */ jsx(ToolButton, { active: hud.tool === "draw", label: "Reta", onClick: () => pickTool("draw"), children: /* @__PURE__ */ jsx(Pencil, { size: 16 }) }),
          /* @__PURE__ */ jsx(ToolButton, { active: hud.tool === "curve", label: "Curva", onClick: () => pickTool("curve"), children: /* @__PURE__ */ jsx(Spline, { size: 16 }) }),
          /* @__PURE__ */ jsx(ToolButton, { active: hud.tool === "erase", label: "Apagar", onClick: () => pickTool("erase"), children: /* @__PURE__ */ jsx(Eraser, { size: 16 }) })
        ] }),
        /* @__PURE__ */ jsx("div", { className: "grid flex-1 grid-cols-3 gap-2", children: ["street", "avenue", "highway"].map((cls) => {
          const info = CLASS_INFO[cls];
          return /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              onClick: () => pickClass(cls),
              className: `rounded-xl border px-2 py-2 text-left ${hud.cls === cls && hud.tool !== "erase" ? "border-accent bg-white" : "border-line bg-paper-2"}`,
              children: [
                /* @__PURE__ */ jsx(RoadSwatch, { cls }),
                /* @__PURE__ */ jsx("span", { className: "mt-1 block text-sm font-semibold", children: info.label }),
                /* @__PURE__ */ jsxs("span", { className: "block text-xs text-muted", children: [
                  "$",
                  info.rate,
                  "/m \xB7 ",
                  info.lanes,
                  "+",
                  info.lanes
                ] })
              ]
            },
            cls
          );
        }) }),
        /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
          HEIGHTS.map((h) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              onClick: () => {
                const sim = simRef.current;
                if (!sim) return;
                sim.elev = h.elev;
                sync();
              },
              className: `h-11 rounded-lg border px-3 text-sm font-semibold ${hud.elev === h.elev ? "border-accent bg-white text-accent" : "border-line bg-paper-2"}`,
              children: h.label
            },
            h.elev
          )),
          /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: "inline-flex h-11 items-center gap-1 rounded-lg border border-line bg-paper-2 px-3 text-sm font-semibold",
              onClick: () => {
                simRef.current?.finishDraft();
                sync();
              },
              children: [
                /* @__PURE__ */ jsx(Check, { size: 15 }),
                "Fechar"
              ]
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "inline-flex h-11 items-center gap-1 rounded-lg border border-line bg-paper-2 px-3 text-sm font-semibold",
              onClick: () => {
                simRef.current?.cancelDraft();
                sync();
              },
              children: /* @__PURE__ */ jsx(X, { size: 15 })
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "inline-flex h-11 items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold",
              onClick: () => {
                simRef.current?.reset();
                sync();
              },
              children: /* @__PURE__ */ jsx(RotateCcw, { size: 15 })
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mx-auto mt-2 max-w-5xl text-xs text-muted", children: "Clique num pontinho branco e depois no outro. Um clique no ch\xE3o, no meio, marca um canto. Bot\xE3o direito ou Esc cancela." }),
      /* @__PURE__ */ jsx("div", { className: "mx-auto mt-2 flex max-w-5xl gap-3 text-xs text-muted", children: hud.towns.map((town) => /* @__PURE__ */ jsxs("span", { children: [
        /* @__PURE__ */ jsx(
          "i",
          {
            className: "mr-1 inline-block size-2 rounded-full",
            style: { background: town.meter >= 1 ? "#2f6b45" : town.meter >= 0.55 ? "#c48a3a" : "#a33b32" }
          }
        ),
        town.name,
        " ",
        Math.round(Math.min(1, town.meter) * 100),
        "%"
      ] }, town.id)) })
    ] })
  ] });
}
function ToolButton({
  active,
  label,
  onClick,
  children
}) {
  return /* @__PURE__ */ jsxs(
    "button",
    {
      type: "button",
      onClick,
      className: `inline-flex h-11 items-center gap-1 rounded-lg border px-3 text-sm font-semibold ${active ? "border-accent bg-white text-accent" : "border-line bg-paper-2"}`,
      children: [
        children,
        label
      ]
    }
  );
}
function RoadSwatch({ cls }) {
  const bar = cls === "street" ? "h-2 bg-asphalt shadow-[0_0_0_3px_#e4dcc8]" : cls === "avenue" ? "h-3 bg-asphalt" : "h-4 bg-asphalt";
  return /* @__PURE__ */ jsx("span", { className: "flex h-6 items-center", children: /* @__PURE__ */ jsx("span", { className: `block w-full rounded-sm ${bar}` }) });
}

// pages/cdn-main.tsx
import { jsx as jsx2 } from "react/jsx-runtime";
var root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    /* @__PURE__ */ jsx2(StrictMode, { children: /* @__PURE__ */ jsx2(MalhaGame, {}) })
  );
}
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/check.js:
lucide-react/dist/esm/icons/eraser.js:
lucide-react/dist/esm/icons/pause.js:
lucide-react/dist/esm/icons/pencil.js:
lucide-react/dist/esm/icons/play.js:
lucide-react/dist/esm/icons/rotate-ccw.js:
lucide-react/dist/esm/icons/spline.js:
lucide-react/dist/esm/icons/x.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.510.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
