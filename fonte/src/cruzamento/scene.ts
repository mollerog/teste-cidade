import {
  ACESFilmicToneMapping, CanvasTexture, CircleGeometry, Color, ConeGeometry, DirectionalLight, DoubleSide, Group,
  HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, MOUSE,
  PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster, RepeatWrapping, RingGeometry,
  Scene, SRGBColorSpace, TOUCH, Vector2, Vector3, WebGLRenderer,
} from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import { Mesher, rng } from "./mesher";
import { armOut, ghostGeometry, roadGeometry, setbackOf } from "./roads";
import {
  AVE_HALF, BOARD, Crossing, J_RANGE, linkCurve, Path, SIDE_HALF, sideCentre, STOP_GAP, STUBS,
  type ArmId, type Car, type Side,
} from "./sim";
import { plantTrees, townGeometry, treeGeometry, vehicleGeometry, type BodyKind, type Tree, type TreeKind } from "./town";

const PAINTS = ["#f4f1ea", "#d8dadb", "#3b4046", "#b83227", "#2e5f94", "#e3b23a", "#5f7f5a", "#8a8f94"];
const LAMP = { verde: "#35e07a", amarelo: "#ffc531", vermelho: "#ff4433" } as const;
const ARMS: ArmId[] = ["oeste", "leste", "norte", "sul"];

function grassTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const x = c.getContext("2d")!;
  const r = rng(5);
  x.fillStyle = "#8a9f58";
  x.fillRect(0, 0, 1024, 1024);
  // Desenha também nas bordas opostas, para a textura repetir sem emenda.
  const spot = (px: number, py: number, rad: number, tone: string, a: number) => {
    for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
      if (px + dx < -rad || px + dx > 1024 + rad || py + dy < -rad || py + dy > 1024 + rad) continue;
      const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, rad);
      g.addColorStop(0, tone);
      g.addColorStop(1, `${tone}00`);
      x.globalAlpha = a;
      x.fillStyle = g;
      x.fillRect(px + dx - rad, py + dy - rad, rad * 2, rad * 2);
    }
  };
  for (let i = 0; i < 90; i++) spot(r() * 1024, r() * 1024, 50 + r() * 150, ["#748c48", "#9dab62", "#a9a264", "#7b9250"][i % 4], 0.5);
  for (let i = 0; i < 16; i++) spot(r() * 1024, r() * 1024, 22 + r() * 46, "#bd8a58", 0.42);
  x.globalAlpha = 0.5;
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = r() < 0.5 ? "#71893f" : "#a8b56b";
    x.fillRect(r() * 1024, r() * 1024, 1.5, 2 + r() * 3);
  }
  x.globalAlpha = 0.9;
  for (let i = 0; i < 260; i++) {
    x.fillStyle = r() < 0.6 ? "#fff6da" : "#f0cf4a";
    x.fillRect(r() * 1024, r() * 1024, 2.4, 2.4);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(3, 2.2);
  t.anisotropy = 8;
  return t;
}

function signTexture(kind: "pare" | "preferencia") {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const shape = (n: number, rad: number, turn: number, tone: string, cy = 128) => {
    x.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      x.lineTo(128 + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    x.closePath();
    x.fillStyle = tone;
    x.fill();
  };
  if (kind === "pare") {
    shape(8, 126, Math.PI / 8, "#ffffff");
    shape(8, 114, Math.PI / 8, "#c8281e");
    x.fillStyle = "#fff";
    x.font = "800 82px Arial, sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("PARE", 128, 134, 196);
  } else {
    shape(3, 140, Math.PI / 2, "#c8281e", 100);
    shape(3, 88, Math.PI / 2, "#ffffff", 100);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class View {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(32, 1, 5, 900);
  readonly controls: MapControls;
  /** Rua que o jogador está puxando agora. */
  drawing: Side | null = null;
  onBuild: (side: Side, x: number) => void = () => {};
  onNote: (text: string) => void = () => {};
  private scene = new Scene();
  private sun = new DirectionalLight("#fff0d2", 3.1);
  private paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  private roads = new Mesh(undefined, this.paint);
  private ghostMat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, side: DoubleSide });
  private ghost = new Mesh(undefined, this.ghostMat);
  private trees: Tree[];
  private treeMesh = new Map<TreeKind, InstancedMesh>();
  private bodies = new Map<BodyKind, InstancedMesh>();
  private handles: Record<Side, Group>;
  private target = new Group();
  private control = new Group();
  private lamps: { arm: ArmId; mats: Record<"verde" | "amarelo" | "vermelho", MeshBasicMaterial>; bar: MeshBasicMaterial }[] = [];
  private ray = new Raycaster();
  private ground = new Plane(new Vector3(0, 1, 0), 0);
  private down: { x: number; y: number } | null = null;
  private hoverX = 0;
  private covered = 0;
  private built = "";
  private signs = { pare: signTexture("pare"), preferencia: signTexture("preferencia") };
  private tmp = new Matrix4();
  private quat = new Quaternion();

  constructor(readonly canvas: HTMLCanvasElement, readonly game: Crossing) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.scene.background = new Color("#bfe0e4");

    this.scene.add(new HemisphereLight("#dff1ff", "#a98d5c", 1.7));
    this.sun.position.set(-95, 120, -60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -150; sc.right = 150; sc.top = 125; sc.bottom = -125; sc.near = 20; sc.far = 340;
    this.sun.shadow.normalBias = 0.35;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);

    const lawn = new Mesh(
      new PlaneGeometry(BOARD.x * 2, BOARD.z * 2).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ map: grassTexture(), roughness: 1 }),
    );
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    const town = townGeometry();
    const buildings = new Mesh(town.geometry, this.paint);
    buildings.castShadow = buildings.receiveShadow = true;
    this.scene.add(buildings);

    this.trees = plantTrees(town.taken);
    for (const kind of ["mangueira", "ipe", "palmeira"] as TreeKind[]) {
      const mesh = new InstancedMesh(treeGeometry(kind), this.paint, this.trees.filter((t) => t.kind === kind).length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.treeMesh.set(kind, mesh);
      this.scene.add(mesh);
    }
    for (const kind of ["hatch", "sedan", "picape", "moto", "onibus"] as BodyKind[]) {
      const mesh = new InstancedMesh(vehicleGeometry(kind), new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), 120);
      for (let i = 0; i < 120; i++) mesh.setColorAt(i, new Color("#fff"));
      mesh.castShadow = true;
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.bodies.set(kind, mesh);
      this.scene.add(mesh);
    }

    this.roads.receiveShadow = true;
    this.ghost.visible = false;
    this.ghost.renderOrder = 2;
    this.scene.add(this.roads, this.ghost, this.control);
    this.handles = { norte: this.makeHandle("norte"), sul: this.makeHandle("sul") };
    const strip = new Mesh(
      new PlaneGeometry(J_RANGE * 2, AVE_HALF * 2).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: "#ffd35a", transparent: true, opacity: 0.38, depthWrite: false }),
    );
    strip.position.y = 0.4;
    this.target.add(strip);
    this.scene.add(this.target);

    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 40;
    this.controls.maxDistance = 420;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = 1.2;
    this.controls.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
    this.controls.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
    this.home();

    canvas.addEventListener("pointerdown", (e) => {
      if (e.isPrimary && e.button === 0) this.down = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener("pointermove", (e) => this.move(e));
    canvas.addEventListener("pointerup", (e) => {
      if (!this.down || !e.isPrimary) return;
      const still = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 8;
      this.down = null;
      if (still) this.click(e);
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    new ResizeObserver(() => this.fit()).observe(canvas.parentElement!);
    this.fit();
    this.refresh();
  }

  home() {
    // Afasta a câmera até as duas pontas de rua caberem na parte da tela que os painéis não cobrem.
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const tall = w < h;
    const top = tall ? 130 : 84;
    const points = [[-13, -64], [-20, -56], [20, 56], [15, 64], [-34, 0], [34, 0]];
    for (let d = 0.8; d < 2.6; d += 0.05) {
      this.controls.target.set(0, 0, 0);
      this.camera.position.set((tall ? -14 : -38) * d, 136 * d, 100 * d);
      this.controls.update();
      this.camera.updateMatrixWorld();
      const fits = points.every(([x, z]) => {
        const p = this.project(x, 0, z);
        return p.x > 14 && p.x < w - 14 && p.y > top && p.y < h - this.covered - 12;
      });
      if (fits) break;
    }
  }

  /** Altura do painel de baixo: o centro do mapa sobe para não ficar atrás dele. */
  cover(px: number) {
    if (px === this.covered) return;
    this.covered = px;
    this.fit();
  }

  private fit() {
    const box = this.canvas.parentElement!;
    const [w, h] = [Math.max(1, box.clientWidth), Math.max(1, box.clientHeight)];
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, this.covered / 2 - (w < h ? 60 : 36), w, h);
  }

  private makeHandle(side: Side) {
    const g = new Group();
    const end = STUBS[side][3];
    const ring = new Mesh(new RingGeometry(3.6, 4.7, 36).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ff8a1f", transparent: true, opacity: 0.95 }));
    const disc = new Mesh(new CircleGeometry(3.6, 36).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#fff3d6", transparent: true, opacity: 0.55 }));
    ring.name = "ring";
    g.add(ring, disc);
    for (const k of [-2.2, 0, 2.2]) {
      const cone = new Mesh(new ConeGeometry(0.55, 1.5, 10), new MeshStandardMaterial({ color: "#ff6a1a" }));
      cone.position.set(k, 0.5, side === "norte" ? 2 : -2);
      cone.castShadow = true;
      g.add(cone);
    }
    g.position.set(end.x, 0.55, end.z);
    this.scene.add(g);
    return g;
  }

  private at(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    return this.ray.ray.intersectPlane(this.ground, new Vector3());
  }

  private near(p: Vector3): Side | null {
    for (const side of ["norte", "sul"] as Side[]) {
      const end = STUBS[side][3];
      if (!this.game.links[side] && Math.hypot(p.x - end.x, p.z - end.z) < 9) return side;
    }
    return null;
  }

  private move(e: PointerEvent) {
    const p = this.at(e);
    if (!p || this.game.phase !== "obra") return;
    this.hoverX = p.x;
    if (this.drawing) this.showGhost();
    this.canvas.style.cursor = this.near(p) || this.drawing ? "pointer" : "grab";
  }

  private click(e: PointerEvent) {
    const p = this.at(e);
    if (!p || this.game.phase !== "obra") return;
    const side = this.near(p);
    if (side) return this.pick(side);
    if (!this.drawing) return;
    if (Math.abs(p.z) > AVE_HALF + 8) return this.onNote("Agora toque na parte amarela da avenida.");
    this.hoverX = p.x;
    const jx = this.game.snap(p.x);
    if (!linkCurve(this.drawing, jx).ok) {
      this.showGhost();
      return this.onNote("Curva fechada demais. Escolha um ponto mais perto da rua.");
    }
    const s = this.drawing;
    this.cancel();
    this.onBuild(s, jx);
  }

  pick(side: Side) {
    this.drawing = side;
    this.hoverX = STUBS[side][3].x;
    this.showGhost();
    this.onNote(this.game.jx === null ? "Toque na avenida, onde a rua deve chegar." : "Toque na avenida para completar o cruzamento.");
  }

  cancel() {
    this.drawing = null;
    this.ghost.visible = false;
  }

  private showGhost() {
    const link = linkCurve(this.drawing!, this.game.snap(this.hoverX));
    const key = `${this.drawing}${this.game.snap(this.hoverX).toFixed(1)}`;
    if (this.ghost.name !== key) {
      this.ghost.geometry.dispose();
      const tip = link.pts[link.pts.length - 1];
      this.ghost.geometry = ghostGeometry([...link.pts, { x: tip.x, z: Math.sign(tip.z) * AVE_HALF }], link.ok ? "#1fa37a" : "#e0392b");
      this.ghost.name = key;
    }
    this.ghost.visible = true;
  }

  /** Refaz ruas, árvores e sinalização depois de uma mudança na obra. */
  refresh() {
    const g = this.game;
    const roadKey = `${g.jx}|${Object.keys(g.links).join()}`;
    if (roadKey !== this.built) {
      this.built = roadKey;
      this.roads.geometry.dispose();
      this.roads.geometry = roadGeometry(g);
      const lines = (["norte", "sul"] as Side[]).filter((s) => g.links[s]).map((s) => sideCentre(s, g.jx!));
      const clear = (t: Tree) => !lines.some((l) => l.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 8.5));
      for (const [kind, mesh] of this.treeMesh) {
        let n = 0;
        for (const t of this.trees) {
          if (t.kind !== kind || !clear(t)) continue;
          this.quat.setFromAxisAngle(new Vector3(0, 1, 0), t.turn);
          mesh.setMatrixAt(n++, this.tmp.compose(new Vector3(t.x, 0, t.z), this.quat, new Vector3(t.size, t.size, t.size)));
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.buildControl();
  }

  private buildControl() {
    this.control.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        if (o.material !== this.paint) o.material.dispose();
      }
    });
    this.control.clear();
    this.lamps = [];
    const g = this.game;
    if (!g.ready || g.mode === "livre") return;
    for (const arm of ARMS) {
      const ave = arm === "oeste" || arm === "leste";
      if (g.mode !== "semaforo" && ave) continue;
      const out = armOut(g, arm);
      const d = setbackOf(arm) + STOP_GAP;
      const a = out.at(d);
      const b = out.at(d + 1);
      const k = Math.hypot(b.x - a.x, b.z - a.z);
      const t = { x: (b.x - a.x) / k, z: (b.z - a.z) / k };
      const half = ave ? AVE_HALF : SIDE_HALF;
      // À direita de quem chega, olhando para quem chega.
      const post = new Group();
      post.position.set(a.x + t.z * (half + 1.3), 0, a.z - t.x * (half + 1.3));
      post.rotation.y = Math.atan2(t.x, t.z);
      const m = new Mesher();
      if (g.mode === "semaforo") {
        m.rod(0, 0.1, 0, 0.2, 0.16, 7, "#3c4344", 7);
        m.box(-1.9, 6.7, 0, 4, 0.2, 0.2, "#3c4344");
        m.box(-3.2, 4.3, 0, 1.5, 4, 0.8, "#23292a");
      } else {
        m.rod(0, 0.1, 0, 0.13, 0.13, 3.4, "#8c8f8c", 6);
      }
      const frame = new Mesh(m.build(), this.paint);
      frame.castShadow = true;
      post.add(frame);
      if (g.mode === "semaforo") {
        const lamp = (y: number) => {
          const mat = new MeshBasicMaterial({ toneMapped: false });
          const mesh = new Mesh(new CircleGeometry(0.55, 20), mat);
          mesh.position.set(-3.2, y, 0.42);
          post.add(mesh);
          return mat;
        };
        const mats = { vermelho: lamp(7.6), amarelo: lamp(6.3), verde: lamp(5) };
        const bar = new MeshBasicMaterial({ toneMapped: false });
        const strip = new Mesh(new PlaneGeometry(half - 0.5, 0.9).rotateX(-Math.PI / 2), bar);
        const mid = out.at(d + 0.3);
        strip.position.set(mid.x + t.z * (half / 2 + 0.1), 0.27, mid.z - t.x * (half / 2 + 0.1));
        strip.rotation.y = Math.atan2(t.x, t.z);
        this.control.add(strip);
        this.lamps.push({ arm, mats, bar });
      } else {
        const face = new Mesh(
          new PlaneGeometry(2.9, 2.9),
          new MeshBasicMaterial({ map: this.signs[g.mode as "pare" | "preferencia"], transparent: true, alphaTest: 0.4, side: DoubleSide }),
        );
        face.position.set(0, 4.3, 0.2);
        post.add(face);
      }
      this.control.add(post);
    }
  }

  /** Posição na tela de um ponto do mapa. */
  project(x: number, y: number, z: number) {
    const v = new Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight };
  }

  private putCars(cars: Car[]) {
    for (const mesh of this.bodies.values()) mesh.count = 0;
    const up = new Vector3(0, 1, 0);
    const color = new Color();
    for (const c of cars) {
      const path: Path = c.move.path;
      const a = path.at(c.s);
      const b = path.at(c.s - c.len);
      const body: BodyKind = c.kind !== "carro" ? c.kind : c.tint < 0.4 ? "hatch" : c.tint < 0.78 ? "sedan" : "picape";
      const mesh = this.bodies.get(body)!;
      if (mesh.count >= 120) continue;
      // Cresce ao entrar e some ao sair da maquete.
      const k = Math.max(0.01, Math.min(1, c.s / 9, (path.length - c.s) / 5));
      if (c.s < 0.3) continue;
      const i = mesh.count++;
      this.quat.setFromAxisAngle(up, Math.atan2(-(a.z - b.z), a.x - b.x));
      mesh.setMatrixAt(i, this.tmp.compose(new Vector3((a.x + b.x) / 2, 0.24, (a.z + b.z) / 2), this.quat, new Vector3(k, k, k)));
      mesh.setColorAt(i, color.set(PAINTS[Math.floor(((c.tint * 97) % 1) * PAINTS.length)]));
    }
    for (const mesh of this.bodies.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  render(now: number) {
    const g = this.game;
    const building = g.phase === "obra";
    const pulse = 1 + Math.sin(now / 260) * 0.09;
    for (const side of ["norte", "sul"] as Side[]) {
      const h = this.handles[side];
      h.visible = building && !g.links[side];
      h.getObjectByName("ring")!.scale.setScalar(this.drawing === side ? 1.15 : pulse);
    }
    this.target.visible = building && !!this.drawing && g.jx === null;
    for (const l of this.lamps) {
      const on = g.light(l.arm);
      for (const k of ["verde", "amarelo", "vermelho"] as const) l.mats[k].color.set(on === k ? LAMP[k] : "#3a4142");
      l.bar.color.set(LAMP[on]);
    }
    this.putCars(g.cars);
    this.controls.update();
    const t = this.controls.target;
    t.x = Math.max(-100, Math.min(100, t.x));
    t.z = Math.max(-75, Math.min(75, t.z));
    this.renderer.render(this.scene, this.camera);
  }
}

