import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { add, crossings, right, type Path } from "./geo";
import { WORLD } from "./levels";
import { Mesher } from "./mesher";
import { halfOf, oneWay, type Net } from "./net";
import { RAIL, closedAt, trainsAt } from "./rails";

const CAR = 13;
const GAP = 0.8;

/** Vagão ou locomotiva, com a frente em +x e o meio na origem. */
function car(engine: boolean, tone: string) {
  const m = new Mesher();
  for (const x of [-4.4, -3, 3, 4.4]) for (const z of [-0.9, 0.9]) m.box(x, 0.35, z, 1.1, 0.75, 0.35, "#2b2f31");
  m.box(0, 1, 0, CAR - 0.4, 0.45, 2.7, "#3a4142");
  if (engine) {
    m.box(-1.4, 1.45, 0, 9, 2.4, 2.4, "#c8402c", "#8f2c1f");
    m.box(4.4, 1.45, 0, 2.8, 3.1, 2.8, "#c8402c", "#8f2c1f");
    m.box(5.82, 3.1, 0, 0.1, 0.9, 2.2, "#bfe0ee");
    m.box(-1.4, 2.4, 0, 9.05, 0.35, 2.45, "#f2c230");
    for (const x of [-4, -1.4, 1.2]) m.rod(x, 3.85, 0, 0.6, 0.6, 0.35, "#3a4142", 8);
  } else {
    m.box(0, 1.45, 0, CAR - 0.9, 2.5, 2.7, tone, "#4b5356");
    for (let x = -4.8; x <= 4.8; x += 2.4) m.box(x, 1.45, 0, 0.25, 2.55, 2.8, "#3a4142");
  }
  return m.build();
}

type Gate = { rail: number; at: number; arm: Group; lamps: Mesh[]; lift: number };

/** Os trens e as cancelas de onde as vias do jogador cruzam o trilho no chão. */
export class Trains {
  readonly group = new Group();
  private paths: Path[];
  private pool: Mesh[][] = [];
  private gates: Gate[] = [];
  private posts = new Group();
  private body = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  private dim = new MeshBasicMaterial({ color: "#4a1c18" });
  private red = new MeshBasicMaterial({ color: "#ff3a28" });
  private kinds = [car(true, ""), car(false, "#7a4a32"), car(false, "#3f6b5a"), car(false, "#5d6a73")];

  constructor(private readonly net: Net) {
    this.paths = net.rails;
    this.group.add(this.posts);
    this.refresh();
  }

  /** As vias mudaram: as cancelas vão para os cruzamentos de agora. */
  refresh() {
    this.posts.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
    this.posts.clear();
    this.gates = [];
    const pole = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) => {
      const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color, roughness: 0.7 }));
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    };
    for (const e of this.net.edges.values()) {
      if (e.level !== 0 || e.deco) continue;
      const road = this.net.path(e);
      this.paths.forEach((rail, i) => {
        for (const hit of crossings(road, rail)) {
          const u = road.dir(hit.sa);
          const half = halfOf(e.cls);
          // Uma cancela em cada chegada; na mão única, só na de quem vem.
          for (const k of oneWay(e.cls) ? [1] : [1, -1]) {
            const way = { x: u.x * k, z: u.z * k };
            const side = right(way);
            const long = (oneWay(e.cls) ? 2 * half : half) + 0.8;
            const p = add(add(hit.p, way, -(RAIL.stop - 0.6)), side, half + 0.9);
            this.posts.add(pole(p.x, 1, p.z, 0.45, 2, 0.45, "#e8e4da"));
            const arm = new Group();
            arm.position.set(p.x, 1.6, p.z);
            // O braço aponta para dentro da pista.
            arm.rotation.order = "YZX";
            arm.rotation.y = Math.atan2(side.z, -side.x);
            for (let j = 0, x = 0; x < long; j++, x += 1.4) arm.add(pole(x + 0.7, 0, 0, 1.4, 0.3, 0.22, j % 2 ? "#f6f2e8" : "#d6402c"));
            const lamps = [-0.45, 0.45].map((dx) => {
              const lamp = new Mesh(new BoxGeometry(0.5, 0.5, 0.5), this.dim);
              lamp.position.set(p.x + side.x * dx, 2.35, p.z + side.z * dx);
              this.posts.add(lamp);
              return lamp;
            });
            this.posts.add(arm);
            this.gates.push({ rail: i, at: hit.sb, arm, lamps, lift: 1.4 });
          }
        }
      });
    }
  }

  update(t: number, dt: number, now: number) {
    const lines = this.net.level.rails ?? [];
    this.paths.forEach((path, i) => {
      const pool = (this.pool[i] ??= []);
      let used = 0;
      for (const front of trainsAt(lines[i], path.length, t)) {
        for (let k = 0; (k + 1) * CAR <= RAIL.len + GAP; k++) {
          const s = front - k * CAR - CAR / 2;
          if (s < 0 || s > path.length) continue;
          const p = path.at(s);
          if (Math.abs(p.x) > WORLD.x - 6 || Math.abs(p.z) > WORLD.z - 6) continue;
          let m = pool[used];
          if (!m) {
            m = pool[used] = new Mesh(this.kinds[0], this.body);
            m.castShadow = true;
            this.group.add(m);
          }
          used++;
          const d = path.dir(s);
          m.geometry = this.kinds[k ? 1 + ((k - 1) % 3) : 0];
          m.position.set(p.x, 0.3, p.z);
          m.rotation.y = Math.atan2(-d.z, d.x);
          m.visible = true;
        }
      }
      for (let k = used; k < pool.length; k++) pool[k].visible = false;
    });
    for (const g of this.gates) {
      const shut = closedAt(lines[g.rail], this.paths[g.rail], g.at, t);
      g.lift += Math.max(-dt * 1.8, Math.min(dt * 1.8, (shut ? 0 : 1.4) - g.lift));
      g.arm.rotation.z = g.lift;
      const blink = Math.floor(now / 380) % 2;
      g.lamps.forEach((l, i) => (l.material = shut && i === blink ? this.red : this.dim));
    }
  }
}
