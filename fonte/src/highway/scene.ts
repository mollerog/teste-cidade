import {
  ACESFilmicToneMapping, CanvasTexture, PMREMGenerator, type Texture, CircleGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, MOUSE, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, Quaternion, Raycaster, Scene, SRGBColorSpace, TOUCH, Vector2, Vector3,
  WebGLRenderer, type Material,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import { Path, rng, type V } from "./geo";
import { addClouds, EDGE } from "./clouds";
import { BUILD, waysOf, WORLD, type Cls, type Height, type Place } from "./levels";
import { HeatMap } from "./heat";
import { lightFor } from "./light";
import { groundTexture, textured } from "./look";
import { Mesher } from "./mesher";
import { cutOf, flips, gapOf, halfOf, laneKey, lanesIn, lanesOut, LANE, laneAt, Net, oneWay, SPEC, type Arm, type Node, type Plan, type Route, type Snap, type Turn } from "./net";
import { movements, type Movement } from "./tools/links";
import { routePath, shapeOf } from "./junction";
import { finalGeometry, ghostGeometry, poleSpot, roadGeometry, routeGeometry, tripGeometry, Y } from "./roads";
import type { Brush } from "./sandbox";
import { signAt, type Car, type Traffic } from "./traffic";
import { Ambient } from "./ambient";
import { Trains } from "./trains";
import { Weather } from "./weather";
import { settings } from "./settings";
import { plantTrees, townGeometry, treeGeometry, vehicleGeometry, type BodyKind, type Tree, type TreeKind } from "./town";

const PAINTS = ["#f4f1ea", "#d8dadb", "#3b4046", "#b83227", "#2e5f94", "#e3b23a", "#5f7f5a", "#8a8f94"];
const LAMP = { verde: "#35e07a", amarelo: "#ffc531", vermelho: "#ff4433" } as const;
const MAX = 220;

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

/** Largura da setinha de ligação, em metros de perto e no mínimo em pixels de longe. */
const CHEVRON = 2.6;
const CHEVRON_PX = 11;
const LINKS = 600;

/** Setinha azul vazada, apontando para x, com um contorno escuro para aparecer na grama e no asfalto. */
function chevrons() {
  const m = new Mesher();
  const line = [{ x: -0.6, z: -1.1 }, { x: 0.6, z: 0 }, { x: -0.6, z: 1.1 }];
  m.ribbon(line, -0.55, 0.55, 0, "#10233f");
  m.ribbon(line, -0.3, 0.3, 0.02, "#3d9bff");
  const mesh = new InstancedMesh(m.build(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false, depthTest: false, transparent: true }), LINKS);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** Placa branca com a seta do movimento; com "LIVRE" embaixo quando ele não espera a luz. */
function turnTexture(turn: Turn, free: boolean) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = free ? 256 : 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, 256, c.height);
  x.strokeStyle = "#1a2022";
  x.lineWidth = 10;
  x.strokeRect(9, 9, 238, c.height - 18);
  x.save();
  x.translate(128, free ? 90 : 64);
  if (turn === "esquerda") x.scale(-1, 1);
  x.lineWidth = free ? 24 : 18;
  x.lineJoin = "round";
  const k = free ? 1 : 0.68;
  x.beginPath();
  if (turn === "reto") {
    x.moveTo(0, 62 * k); x.lineTo(0, -48 * k);
    x.moveTo(-36 * k, -16 * k); x.lineTo(0, -52 * k); x.lineTo(36 * k, -16 * k);
  } else {
    x.moveTo(-50 * k, 62 * k); x.lineTo(-50 * k, 0); x.quadraticCurveTo(-50 * k, -22 * k, -28 * k, -22 * k); x.lineTo(56 * k, -22 * k);
    x.moveTo(26 * k, -58 * k); x.lineTo(62 * k, -22 * k); x.lineTo(26 * k, 14 * k);
  }
  x.stroke();
  x.restore();
  if (free) {
    x.fillStyle = "#14613a";
    x.fillRect(14, 172, 228, 70);
    x.fillStyle = "#fff";
    x.font = "800 58px Arial, sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("LIVRE", 128, 210, 210);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Placa verde de rodovia com o nome da cidade. */
function plateTexture(p: Place) {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = "#0f6b43";
  x.fillRect(0, 0, 768, 256);
  x.strokeStyle = "#ffffff";
  x.lineWidth = 10;
  x.strokeRect(14, 14, 740, 228);
  x.fillStyle = "#ffffff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "700 104px Outfit, Arial, sans-serif";
  x.fillText(p.name, 384, 104, 690);
  x.font = "600 52px Outfit, Arial, sans-serif";
  x.fillText(p.road, 384, 196, 690);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Vizinhas das árvores de fora da obra, longe das ruas do cenário e da água. */
function thicken(trees: Tree[], net: Net): Tree[] {
  const r = rng(812);
  const roads = [...net.edges.values()].map((e) => ({ path: net.path(e), pad: halfOf(e.cls) + 5 }));
  return trees.flatMap((t) => {
    if (Math.abs(t.x) < BUILD.x + 14 && Math.abs(t.z) < BUILD.z + 14) return [];
    const kind = t.kind === "palmeira" ? "mata" as const : t.kind;
    // Onde já é mata, o bosque fecha de vez.
    return Array.from({ length: t.kind === "mata" ? 2 : 1 }, () => {
      const a = r() * Math.PI * 2;
      const d = 2.8 + r() * 2.2;
      return { x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d, size: t.size * (0.6 + r() * 0.35), turn: r() * 7, kind };
    }).filter((n) => !net.inWater(n, 5) && !roads.some((e) => e.path.nearest(n).d < e.pad));
  });
}

/** Teclas da câmera: direita, frente e giro. */
const MOVE: Record<string, [number, number, number]> = {
  KeyW: [0, 1, 0], KeyS: [0, -1, 0], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1],
  ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0],
};

/** Passo da grade, em metros, e do encaixe de ângulo. */
const GRID = 10;
/** Até onde o centro da câmera vai. */
const REACH = { x: Math.max(230, BUILD.x), z: Math.max(170, BUILD.z) };
const STEP = Math.PI / 12;

export type Draw = "reta" | "curva" | "arco" | "rotatoria";
export type Tool = { kind: "via"; cls: Cls; level: Height; draw: Draw } | { kind: "trocar"; cls: Cls } | { kind: "demolir"; whole: boolean; /** Uma faixa de cada vez, como com o Shift apertado. */ single?: boolean } | { kind: "faixa"; by: 1 | -1 } | { kind: "copiar" } | { kind: "cena"; brush: Brush } | { kind: "nada" };
/** Ferramenta que trata o próprio mouse no mapa. */
export interface Hand {
  /** O que o clique faria agora. */
  readonly tip: string;
  /** O que o clique faria com o Shift apertado. */
  readonly more?: string;
  /** Há um passo a desfazer com o botão direito. */
  readonly busy: boolean;
  /** Arrastar é da ferramenta, não da câmera. */
  readonly grabs?: boolean;
  down?(e: PointerEvent, p: V | null): void;
  /** Devolve se há algo para clicar ali. */
  move(p: V, e: PointerEvent): boolean;
  click(p: V, e: PointerEvent): void;
  up?(p: V | null): void;
  cancel(): void;
}

export type Tab = "rotas" | "regras" | "sinal";
export const ARM_TINT = ["#ff8a1f", "#3fa7ff", "#3ddc84", "#ff6fae"];
const RULE_TINT = { luz: "#8fd0ff", segue: "#3ddc84", cede: "#ffc531", para: "#ff5b47" } as const;

export class View {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(30, 1, 10, 2400);
  readonly controls: MapControls;
  tool: Tool = { kind: "via", cls: "avenida", level: 0, draw: "curva" };
  hand: Hand | null = null;
  /** Ferramenta emprestada pelo Construir quando o mouse está na beira de uma via: ela ganha uma faixa. */
  widener: (Hand & { beside(p: V): boolean }) | null = null;
  private shift = false;
  /** Último movimento do mouse no mapa, para o Shift valer sem precisar mexer nele. */
  private moved: PointerEvent | null = null;
  /** Ajudas de encaixe. */
  aids = { ligar: true, guias: true, angulo: false, grade: false, emendar: true };
  /** Em que o ponto sob o mouse encaixou, em palavras; vazio quando está solto. */
  snapped = "";
  /** Canto do arco, escolhido antes do fim. */
  bend: V | null = null;
  /** De onde sai a via que o jogador está puxando. */
  from: Snap | null = null;
  selected: number | null = null;
  /** O que o painel do cruzamento mostra no asfalto. */
  sheet: { tab: Tab; lane: string | null; phase: number; hover: string | null } = { tab: "rotas", lane: null, phase: 0, hover: null };
  /** O que está embaixo do mouse no mapa. */
  over: "cruzamento" | "via" | "ponto" | "chao" | null = null;
  onBuild: (plan: Plan) => void = () => {};
  onPick: (node: number) => void = () => {};
  onSwap: (edge: number) => void = () => {};
  onPlan: (plan: Plan | null) => void = () => {};
  onNote: (text: string) => void = () => {};
  private scene = new Scene();
  private sun = new DirectionalLight();
  private sky = new HemisphereLight();
  /** Dia de pico cujo sol está aceso. */
  private lit = "";
  private paint = textured("obra", { vertexColors: true, roughness: 0.92 });
  private roads = new Mesh(undefined, this.paint);
  private ghost = new Mesh(undefined, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, side: DoubleSide }));
  /** Destaque das ferramentas por cima das vias. */
  private over3 = new Mesh(undefined, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, side: DoubleSide, depthTest: false }));
  private model = new Mesh(undefined, new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.8, side: DoubleSide }));
  private hasModel = false;
  /** A prévia fica no lugar mesmo com o mouse fora do mapa. */
  modelHeld = false;
  private spot = new Group();
  private grid = new Group();
  private trees: Tree[];
  private treeMesh = new Map<TreeKind, InstancedMesh>();
  private bodies = new Map<BodyKind, InstancedMesh>();
  private weather: Weather;
  /** Setinhas de onde dá para ligar: uma por faixa de cada ponta solta. */
  private links: { node: number; x: number; z: number; dx: number; dz: number; turn: number }[] = [];
  private chevrons = chevrons();
  private control = new Group();
  private lamps: { node: Node; key: string; mats: Record<"verde" | "amarelo" | "vermelho", MeshBasicMaterial>; bar: MeshBasicMaterial }[] = [];
  private ray = new Raycaster();
  private ground = new Plane(new Vector3(0, 1, 0), 0);
  private down: { x: number; y: number; touch: boolean } | null = null;
  private plan: Plan | null = null;
  private covered = 0;
  private signs = { pare: signTexture("pare"), preferencia: signTexture("preferencia") };
  private plates = {
    livre: { esquerda: turnTexture("esquerda", true), reto: turnTexture("reto", true), direita: turnTexture("direita", true) },
    seta: { esquerda: turnTexture("esquerda", false), reto: turnTexture("reto", false), direita: turnTexture("direita", false) },
  };
  /** O chão de nuvens além do mapa. */
  readonly clouds: Mesh;
  private tmp = new Matrix4();
  private quat = new Quaternion();
  private routes = new Mesh(undefined, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, side: DoubleSide, toneMapped: false }));
  private trail = new Mesh(undefined, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false, depthTest: false }));
  private rail = new Mesh(undefined, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false, depthTest: false }));
  /** Cores da lentidão por cima das faixas. */
  readonly heat = new HeatMap();
  private keys = new Set<string>();
  private fly: { target: Vector3; at: Vector3 } | null = null;
  private home0: { target: Vector3; at: Vector3 } | null = null;
  private then = 0;
  private painted = "";

  /** Enfeite da obra: veículos passando devagar, fora das contas do jogo. */
  readonly ambient: Ambient;
  private trains: Trains;

  constructor(readonly canvas: HTMLCanvasElement, readonly net: Net, readonly game: Traffic) {
    this.ambient = new Ambient(game);
    this.trains = new Trains(net);
    const touch = matchMedia("(pointer: coarse)").matches;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    const light = settings.grafico === "leve";
    this.renderer.setPixelRatio(Math.min(light ? 1 : touch ? 1.75 : 2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = !light;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
        this.clouds = addClouds(this.scene);

    this.scene.add(this.sky);
    // A sombra cobre a maquete inteira, também nos mapas maiores.
    const big = Math.max(1, WORLD.x / 340, WORLD.z / 260);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(touch ? 2048 : 4096);
    const sc = this.sun.shadow.camera;
    sc.left = -370 * big; sc.right = 370 * big; sc.top = 300 * big; sc.bottom = -300 * big; sc.near = 20; sc.far = 800 * big;
    this.sun.shadow.normalBias = 0.5;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun);
    this.weather = new Weather(this.scene, this.sun);
    this.daylight();

    const lawn = new Mesh(
      new PlaneGeometry(EDGE.x * 2, EDGE.z * 2).rotateX(-Math.PI / 2),
      textured("chao", { map: groundTexture(EDGE.x * 2, EDGE.z * 2), roughness: 1 }),
    );
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    const around = new Net(net.level, true);
    const town = townGeometry(net.level, around);
    const buildings = new Mesh(town.geometry, this.paint);
    const streets = new Mesh(roadGeometry(around), this.paint);
    buildings.castShadow = buildings.receiveShadow = streets.receiveShadow = true;
    this.scene.add(buildings, streets);
    for (const p of net.level.places) this.gantry(p);

    this.trees = plantTrees(town.taken, around);
    const foliage = textured("folha", { vertexColors: true, roughness: 1 });
    // Fora da obra a mata fecha: cada árvore ganha uma vizinha menor.
    if (!net.level.free) this.trees = this.trees.concat(thicken(this.trees, around));
    for (const kind of ["mangueira", "ipe", "palmeira", "mata"] as TreeKind[]) {
      const mesh = new InstancedMesh(treeGeometry(kind), foliage, net.level.free ? 1500 : this.trees.filter((t) => t.kind === kind).length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.treeMesh.set(kind, mesh);
      this.scene.add(mesh);
    }
    // A lataria reflete um céu de estúdio, e só ela, para o resto não pagar por isso.
    const sky = new PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    const shell = new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15, envMap: sky, envMapIntensity: 0.55 });
    for (const kind of ["hatch", "sedan", "picape", "moto", "onibus", "caminhao"] as BodyKind[]) {
      const mesh = new InstancedMesh(vehicleGeometry(kind), shell, MAX);
      for (let i = 0; i < MAX; i++) mesh.setColorAt(i, new Color("#fff"));
      mesh.castShadow = true;
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.bodies.set(kind, mesh);
      this.scene.add(mesh);
    }

    this.roads.receiveShadow = this.roads.castShadow = true;
    this.ghost.visible = this.spot.visible = false;
    this.ghost.renderOrder = 2;
    const dot = new Mesher();
    dot.poly([{ x: 1.4, z: 0 }, { x: 0, z: 1.4 }, { x: -1.4, z: 0 }, { x: 0, z: -1.4 }], 0.1, "#1fa37a");
    this.spot.add(this.marker(dot));
    this.routes.visible = false;
    const mesh = new Mesher();
    for (let x = -BUILD.x; x <= BUILD.x; x += GRID) mesh.ribbon([{ x, z: -BUILD.z }, { x, z: BUILD.z }], -0.1, 0.1, 0.12, "#fffaf0");
    for (let z = -Math.floor(BUILD.z / GRID) * GRID; z <= BUILD.z; z += GRID) mesh.ribbon([{ x: -BUILD.x, z }, { x: BUILD.x, z }], -0.1, 0.1, 0.12, "#fffaf0");
    this.grid.add(new Mesh(mesh.build(), new MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide })));
    this.grid.visible = false;
    this.scene.add(this.grid);
    this.routes.frustumCulled = false;
    this.scene.add(this.trains.group, this.roads, this.ghost, this.spot, this.control, this.routes, this.trail, this.rail, this.over3, this.model, this.heat.mesh, this.chevrons);
    this.model.visible = this.model.frustumCulled = false;
    this.rail.visible = this.rail.frustumCulled = false;
    this.rail.renderOrder = 2;
    this.over3.visible = this.over3.frustumCulled = false;
    this.over3.renderOrder = 2;
    this.trail.visible = this.trail.frustumCulled = false;
    this.trail.renderOrder = 2;

    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomSpeed = settings.camera / 100;
    this.controls.minDistance = 60;
    this.controls.minPolarAngle = 0.1;
    this.controls.maxPolarAngle = 1.25;
    this.controls.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
    this.controls.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
    this.home();

    canvas.addEventListener("pointerdown", (e) => {
      this.fly = null;
      if (e.isPrimary && e.button === 0) this.down = { x: e.clientX, y: e.clientY, touch: e.pointerType === "touch" };
      // Com dois dedos é câmera, não obra.
      if (!e.isPrimary) this.down = null;
      if (e.isPrimary && e.button === 0) this.lend(this.at(e), e);
      if (this.down && this.handy) {
        this.hand!.down?.(e, this.at(e));
        // Vale já no primeiro movimento: com Shift, arrastar giraria a câmera no meio da obra.
        this.controls.enablePan = this.controls.enableRotate = !this.hand!.grabs;
      }
      else if (!e.isPrimary && this.hand?.grabs) this.hand.cancel();
    });
    canvas.addEventListener("pointermove", (e) => this.move((this.moved = e)));
    for (const type of ["keydown", "keyup"] as const) addEventListener(type, (k) => {
      const e = this.moved;
      if (k.key !== "Shift" || k.repeat || !e || e.pointerType === "touch" || !this.handy) return;
      this.move(new PointerEvent("pointermove", { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType, buttons: e.buttons, shiftKey: type === "keydown" }));
    });
    canvas.addEventListener("pointerup", (e) => {
      if (!this.down || !e.isPrimary) return;
      const still = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 8;
      const drawn = this.down.touch && this.from;
      this.down = null;
      if (!still && this.handy) return this.hand!.up?.(this.at(e));
      if (still || drawn) this.click(e);
    });
    canvas.addEventListener("pointercancel", () => {
      this.down = null;
      if (this.hand?.grabs) this.hand.cancel();
    });
    canvas.addEventListener("pointerleave", () => {
      this.moved = null;
      this.over = null;
      // Sem centro marcado, a prévia da rotatória só existe debaixo do mouse.
      if (!this.from && this.plan?.ring) this.cancel();
    });
    canvas.addEventListener("wheel", () => (this.fly = null), { passive: true });
    addEventListener("keydown", (e) => {
      // O foco num controle deslizante usa as setas; letras valem sempre.
      if (e.ctrlKey || e.metaKey || e.altKey || (e.code.startsWith("Arrow") && e.target instanceof HTMLInputElement)) return;
      if (!MOVE[e.code]) return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      this.keys.add(e.code);
      this.fly = null;
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());
    new ResizeObserver(() => this.fit()).observe(canvas.parentElement!);
    this.fit();
    this.refresh();
  }

  /** Acende o sol do dia de pico escolhido; a chuva escurece a partir dele. */
  private daylight() {
    const { day } = this.game;
    const l = lightFor(day.id);
    this.lit = day.id;
    // A sombra cobre a maquete inteira, também nos mapas maiores.
    const big = Math.max(1, WORLD.x / 340, WORLD.z / 260);
    this.sun.color.set(l.sun);
    this.sun.position.set(...l.from).multiplyScalar(big);
    this.sky.color.set(l.sky);
    this.sky.groundColor.set(l.ground);
    this.sky.intensity = l.fill;
    this.renderer.toneMappingExposure = l.exposure;
    (this.clouds.material as MeshBasicMaterial).color.set(l.clouds);
    this.weather.base(l.power, l.clouds);
  }

  /** A ferramenta atual cuida do mouse? */
  private get handy() {
    return !!this.hand && this.game.phase === "obra" && this.selected === null;
  }

  /** No Construir, a beira de uma via pronta põe faixa nela. No toque não há prévia, então lá isso fica só na ferramenta Faixas. */
  private lend(p: V | null, e: PointerEvent) {
    const w = this.widener;
    if (!w || this.tool.kind !== "via" || w.busy) return;
    const free = this.game.phase === "obra" && this.selected === null && !this.from && this.tool.draw !== "rotatoria" && this.tool.level === 0;
    const on = !!p && free && this.aids.ligar && e.pointerType !== "touch" && !e.shiftKey && (e.type === "pointerdown" || !e.buttons) && !this.junctionAt(p) && w.beside(p);
    if (on === (this.hand === w)) return;
    if (!on) w.cancel();
    this.hand = on ? w : null;
  }

  paintOver(m: Mesher | null) {
    this.over3.visible = !!m;
    if (!m) return;
    this.over3.geometry.dispose();
    this.over3.geometry = m.build();
  }

  /** Pontos marcados no chão, ligados por uma linha. */
  marks(points: V[]) {
    const m = new Mesher();
    if (points.length > 1) m.ribbon(points, -3, 3, 0.5, "#3b8690");
    for (const p of points) m.rod(p.x, 0.5, p.z, 5, 5, 0.4, "#2f7fe0", 16);
    this.paintOver(points.length ? m : null);
  }

  /** Prévia de um pedaço de cenário, montada em volta do zero e posta em `at`. */
  showModel(m: Mesher | null) {
    this.hasModel = !!m;
    if (!m) return;
    this.model.geometry.dispose();
    this.model.geometry = m.build();
  }
  moveModel(at: V, ok: boolean) {
    this.model.position.set(at.x, 0, at.z);
    this.model.material.color.set(ok ? "#ffffff" : "#ff6a5a");
  }

  private marker(m: Mesher) {
    const mesh = new Mesh(m.build(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, depthTest: false }));
    mesh.renderOrder = 3;
    return mesh;
  }

  /** Pórtico com a placa, no ponto em que a fila faz perder. */
  private gantry(p: Place) {
    const path = new Path(p.line);
    const at = path.at(signAt(p.line));
    const d = path.dir(signAt(p.line));
    // Em duas pistas, o pórtico passa por cima das duas.
    const half = Math.max(...waysOf(p).map(({ line, cls }) => new Path(line).nearest(at).d + halfOf(cls))) + 1.6;
    const g = new Group();
    g.position.set(at.x, 0, at.z);
    g.rotation.y = Math.atan2(d.x, d.z);
    const m = new Mesher();
    for (const k of [-half, half]) m.rod(k, 0, 0, 0.35, 0.3, 11.5, "#8c8f8c", 8);
    m.box(0, 11, 0, half * 2, 0.45, 0.45, "#8c8f8c");
    m.box(0, 7.1, 0, 15.6, 5.3, 0.3, "#0c5334");
    const frame = new Mesh(m.build(), this.paint);
    frame.castShadow = true;
    g.add(frame);
    const mat = new MeshBasicMaterial({ map: plateTexture(p) });
    for (const s of [1, -1]) {
      const plate = new Mesh(new PlaneGeometry(15.3, 5.1), mat);
      plate.position.set(0, 9.75, s * 0.18);
      if (s < 0) plate.rotation.y = Math.PI;
      g.add(plate);
    }
    this.scene.add(g);
  }

  /** Abre o painel de um cruzamento e chega perto dele; null fecha e volta a câmera. */
  open(id: number | null) {
    if (id === this.selected) return this.signal();
    const now = { target: this.controls.target.clone(), at: this.camera.position.clone() };
    if (this.selected === null) this.home0 = now;
    this.selected = id;
    this.fit();
    this.sheet = { ...this.sheet, lane: null, phase: 0, hover: null };
    if (id === null) this.fly = this.home0;
    else {
      const n = this.net.nodes.get(id)!;
      const target = new Vector3(n.x, 0, n.z);
      const tall = this.canvas.clientWidth < this.canvas.clientHeight;
      this.fly = { target, at: target.clone().add(new Vector3(-12, 92, 62).multiplyScalar(tall ? 2 : 1.15)) };
    }
    this.signal();
  }

  /** WASD ou setas: anda para onde a câmera aponta, mais rápido quando ela está longe. */
  private steer(dt: number) {
    const v = [0, 0, 0];
    for (const k of this.keys) MOVE[k].forEach((x, i) => (v[i] += x));
    if (!v.some(Boolean)) return;
    const { target } = this.controls;
    const arm = this.camera.position.clone().sub(target);
    const flat = Math.hypot(arm.x, arm.z) || 1;
    const ahead = { x: -arm.x / flat, z: -arm.z / flat };
    const size = Math.hypot(v[0], v[1]) || 1;
    const step = (arm.length() * 0.75 * (settings.camera / 100) * dt) / size;
    const dx = (ahead.x * v[1] - ahead.z * v[0]) * step;
    const dz = (ahead.z * v[1] + ahead.x * v[0]) * step;
    const x = Math.max(-REACH.x, Math.min(REACH.x, target.x + dx)) - target.x;
    const z = Math.max(-REACH.z, Math.min(REACH.z, target.z + dz)) - target.z;
    target.x += x;
    target.z += z;
    arm.applyAxisAngle(new Vector3(0, 1, 0), v[2] * dt * 1.4 * (settings.camera / 100));
    this.camera.position.copy(target).add(arm);
  }

  /** Rotas do cruzamento aberto, com a cor do que está sendo editado. */
  paintRoutes() {
    const n = this.selected === null ? undefined : this.net.nodes.get(this.selected);
    this.routes.visible = !!n;
    if (!n) return;
    const { tab, lane, phase } = this.sheet;
    const arms = this.net.armsOf(n.id);
    // Durante o pico valem as luzes do momento; na obra, a fase que está sendo editada.
    const live = this.game.phase !== "obra";
    const open = live ? this.greens(n) : (this.net.phasesOf(n)[phase]?.open ?? []);
    this.painted = live ? open.join() : "";
    const rule = (r: Route) => this.net.ruleFor(n, r.from, r.lane, r.turn);
    const list = shapeOf(this.net, n).routes
      .filter((r) => !(tab === "sinal" && n.mode === "semaforo") || open.includes(r.key) || rule(r) !== "luz")
      .map((r) => ({
        path: r.path,
        color: tab === "regras" ? RULE_TINT[rule(r)] : tab === "sinal" ? (n.mode === "semaforo" && rule(r) !== "luz" ? RULE_TINT[rule(r)] : "#3ddc84") : ARM_TINT[arms.indexOf(r.from)],
        strong: lane === r.key,
      }));
    // Com o mouse numa saída ainda desligada, mostra o caminho novo, na cor da própria faixa.
    const aim = lane && tab === "rotas" && this.sheet.hover ? this.net.routeBetween(n, lane, this.sheet.hover) : null;
    if (aim) list.push({ path: routePath(this.net, n, aim), color: ARM_TINT[arms.indexOf(aim.from)], strong: true });
    this.routes.geometry.dispose();
    this.routes.geometry = routeGeometry(list);
  }

  /** Destaca uma viagem no mapa; null apaga. */
  showTrip(from: Place | null, to: Place | null) {
    this.trail.visible = !!from && !!to;
    if (!from || !to) return;
    const tip = (p: Place) => p.line[p.line.length - 1];
    this.trail.geometry.dispose();
    this.trail.geometry = tripGeometry(this.game.trip(from.id, to.id), [tip(from), tip(to)], from.tint);
  }

  private greens(n: Node) {
    return this.net.lanesIn(n).map((l) => l.key).filter((k) => this.game.light(n, k) === "verde");
  }

  /** Onde fica cada faixa do cruzamento aberto, na tela. */
  lanePoint(n: Node, arm: Arm, lane: number, out: boolean) {
    const stop = this.net.stopOf(n.id, arm);
    const d = Math.min(arm.out.length, out ? cutOf(arm, false) + 2 : cutOf(arm) + gapOf(arm) + stop.back + 3.2);
    const p = arm.out.at(d);
    const t = arm.out.dir(d);
    const spot = (l: number) => {
      const k = laneAt(arm.edge.cls, l) * (out ? 1 : -1);
      return this.project(p.x - t.z * k, 0.4, p.z + t.x * k);
    };
    const here = spot(lane);
    const count = out ? 1 : lanesIn(arm);
    if (count < 2) return here;
    // Lado a lado; de longe, abre a fileira até as etiquetas não se cobrirem.
    const [a, b] = [spot(0), spot(count - 1)];
    const gap = Math.hypot(b.x - a.x, b.y - a.y) / (count - 1);
    const grow = Math.max(1, 36 / Math.max(1, gap));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return { x: mid.x + (here.x - mid.x) * grow, y: mid.y + (here.y - mid.y) * grow };
  }

  /** Um ponto à frente da faixa, para a linha até o mouse sair no sentido dela. */
  laneAhead(n: Node, arm: Arm, lane: number) {
    const d = cutOf(arm) + gapOf(arm) + this.net.stopOf(n.id, arm).back;
    const p = arm.out.at(d);
    const t = arm.out.dir(d);
    const k = -laneAt(arm.edge.cls, lane);
    return this.project(p.x - t.z * k - t.x * 14, 0.4, p.z + t.x * k - t.z * 14);
  }

  /** Lugar da placa clicável: atrás dos botões das faixas que chegam. */
  signPoint(n: Node, arm: Arm) {
    const lanes = lanesIn(arm);
    if (this.canvas.clientWidth < 720) {
      // Na tela estreita ela fica ao lado da via, para não sair da tela.
      const s = arm.setback + 6;
      const [c, u] = [arm.out.at(s), arm.out.dir(s)];
      return this.project(c.x - u.z * (arm.right + 5), 0.4, c.z + u.x * (arm.right + 5));
    }
    const d = Math.min(arm.out.length, cutOf(arm) + gapOf(arm) + this.net.stopOf(n.id, arm).back + 7 + lanes * 3.4);
    const p = arm.out.at(d);
    const t = arm.out.dir(d);
    const k = -laneAt(arm.edge.cls, (lanes - 1) / 2);
    return this.project(p.x - t.z * k, 0.4, p.z + t.x * k);
  }

  polePoint(n: Node, arm: Arm) {
    const { p, t, left } = poleSpot(this.net, n, arm);
    const k = left ? -arm.right - 1.6 : arm.left + 1.6;
    return this.project(p.x + t.z * k, 1, p.z - t.x * k);
  }

  /** O jogador arrasta o poste: volta a distância e o lado que aquele ponto pede. */
  dragPole(n: Node, arm: Arm, e: PointerEvent) {
    const p = this.at(e);
    if (!p) return;
    const { s } = arm.out.nearest(p);
    const c = arm.out.at(s);
    const t = arm.out.dir(s);
    const side = (p.x - c.x) * t.z - (p.z - c.z) * t.x;
    this.net.moveStop(n, arm, s - cutOf(arm) - gapOf(arm), side < 0);
    this.signal();
  }

  home() {
    this.fly = null;
    // Afasta a câmera até a área de obra caber na parte da tela que os painéis não cobrem.
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const tall = w < h;
    const top = tall ? 150 : 74;
    const points = [-1, 1].flatMap((x) => [-1, 1].map((z) => [x * (BUILD.x + 6), z * (BUILD.z + 4)]));
    for (let d = 0.7; d < 4; d += 0.04) {
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(tall ? -20 * d : -46 * d, 250 * d, 178 * d);
      this.controls.update();
      this.camera.updateMatrixWorld();
      const fits = points.every(([x, z]) => {
        const p = this.project(x, 0, z);
        return p.x > 8 && p.x < w - 8 && p.y > top && p.y < h - this.covered - 6;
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
    // Até onde a câmera se afasta, por tamanho de mapa: mais longe que isso o jogo fica lento. Em pé a tela é
    // estreita e mostra bem menos chão, então pode ir um pouco além.
    const far = BUILD.x > 230 ? 950 : BUILD.x > 160 ? 900 : 750;
    this.controls.maxDistance = w < h ? far * 1.25 : far;
    this.camera.setViewOffset(w, h, 0, this.covered / 2 - (w < h ? 60 : this.selected === null ? 36 : -12), w, h);
  }

  private at(e: PointerEvent): V | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    const p = this.ray.ray.intersectPlane(this.ground, new Vector3());
    // Apontando para a serra, vale o ponto da encosta que se vê, e não o que está atrás dela.
    const { origin: o, direction: d } = this.ray.ray;
    if (!this.net.relief.flat && d.y < 0) for (let y = 48; y > 0; y -= 0.5) {
      const t = (y - o.y) / d.y;
      const q = { x: o.x + d.x * t, z: o.z + d.z * t };
      if (this.net.relief.at(q) >= y) return q;
    }
    return p && { x: p.x, z: p.z };
  }

  private junctionAt(p: V) {
    for (const n of this.net.nodes.values()) {
      if (!this.net.isJunction(n) || n.id === this.selected) continue;
      if (Math.hypot(n.x - p.x, n.z - p.z) < (this.net.spurAt(n) ? 4 : Math.max(...this.net.armsOf(n.id).map((a) => a.setback)))) return n;
    }
    return null;
  }

  private move(e: PointerEvent) {
    const p = this.at(e);
    this.shift = e.shiftKey;
    this.lend(p, e);
    this.over = null;
    this.snapped = "";
    this.rail.visible = false;
    if (!p) return;
    const ringing = this.tool.kind === "via" && this.tool.draw === "rotatoria" && this.game.phase === "obra" && this.selected === null;
    const edits = !this.from && !ringing && (this.tool.kind === "via" || this.tool.kind === "nada" || this.game.phase !== "obra");
    if (edits && this.junctionAt(p)) {
      this.over = "cruzamento";
      this.canvas.style.cursor = "pointer";
      this.spot.visible = false;
      return;
    }
    if (this.game.phase !== "obra" || this.selected !== null || this.tool.kind === "nada") {
      this.canvas.style.cursor = "grab";
      return;
    }
    this.controls.enablePan = !(this.down?.touch && this.from) && !this.hand?.grabs;
    this.controls.enableRotate = !this.hand?.grabs;
    if (this.hand) {
      this.spot.visible = false;
      this.over = this.hand.move(p, e) ? "via" : null;
      this.canvas.style.cursor = this.hand.grabs ? "crosshair" : this.over ? "pointer" : "grab";
      return;
    }
    if (this.tool.kind !== "via") {
      const swapping = this.tool.kind === "trocar";
      const edge = this.net.edgeAt(p, swapping);
      this.over = edge ? "via" : null;
      // Mostra como a via fica antes do clique: verde se dá, vermelho se não dá.
      this.ghost.visible = !!edge && swapping;
      this.plan = edge && this.tool.kind === "trocar" ? this.net.planSwap(edge.id, this.tool.cls) : null;
      if (this.plan) {
        this.ghost.geometry.dispose();
        this.ghost.geometry = ghostGeometry(this.net, this.plan);
      }
      this.canvas.style.cursor = this.over ? "pointer" : "grab";
      return;
    }
    this.gated = 0;
    const s = this.aim(p);
    this.canvas.style.cursor = s.kind === "free" && !this.from ? "grab" : "crosshair";
    this.over = s.kind === "free" ? "chao" : "ponto";
    this.spot.visible = !!this.snapped && !this.rail.visible;
    this.spot.position.set(s.p.x, 0.6, s.p.z);
    if (this.from) this.sketch(s);
    else if (ringing) {
      // A rotatória já aparece no mouse, no menor tamanho que cabe ali.
      this.plan = this.net.planRing(s.p, 0, this.tool.cls);
      this.show(this.plan);
    }
  }

  /** Prévia ainda por desenhar; sai uma vez por quadro, por mais que o mouse ande. */
  private stale: Plan | null = null;
  private trace() {
    const plan = this.stale;
    this.stale = null;
    if (!plan || !this.ghost.visible || plan !== this.plan) return;
    // A obra pronta aparece quando ela forma um cruzamento, ou na via de mão única que sai de outra
    // ou chega nela; nos outros casos, a prévia simples.
    const side = !plan.ring && !plan.wider && [plan.from, plan.to].some((s) => s.kind !== "free" && (s.side || (s.kind === "edge" && oneWay(plan.cls) && !this.net.edges.get(s.id)?.ring)));
    const done = plan.ok ? finalGeometry(this.net, plan) : null;
    const whole = !!done && (done.joins || side);
    if (done && !whole) done.geometry.dispose();
    this.ghost.geometry.dispose();
    this.ghost.geometry = whole ? done!.geometry : ghostGeometry(this.net, plan);
    (this.ghost.material as MeshBasicMaterial).opacity = whole ? 0.88 : 0.72;
  }

  private show(plan: Plan) {
    this.stale = plan;
    this.ghost.visible = true;
    this.onPlan(plan);
  }

  /** Ponto da obra para onde o jogador aponta, com os encaixes ligados. */
  private aim(p: V): Snap {
    const from = this.from ?? undefined;
    // O raio da rotatória é livre; só o centro procura um cruzamento para trocar.
    if (this.from && this.tool.kind === "via" && this.tool.draw === "rotatoria") return { kind: "free", p };
    const draw = this.tool.kind === "via" ? this.tool.draw : "reta";
    const origin = draw === "arco" && this.bend ? this.bend : from?.p;
    let s = this.net.snap(p, from, this.aids.ligar);
    // Com Shift a via nova não gruda na que já existe: fica solta, logo ao lado dela.
    if (this.shift && this.tool.kind === "via" && !(s.kind === "node" && !this.net.spurAt(this.net.nodes.get(s.id)!)) && !(s.kind === "edge" && this.net.edges.get(s.id)!.ring)) {
      const q = this.net.aside(p, this.tool.cls);
      if (q !== p || s.kind !== "free") return this.hold({ kind: "free", p: q }, "sem encaixar na via");
    }
    if (s.kind === "node" && this.tool.kind === "via" && this.net.spurAt(this.net.nodes.get(s.id)!)) {
      const on = this.net.sided(s, p, this.tool.cls, !this.from || flips(this.from));
      if (on.kind === "edge") s = { kind: "edge", id: on.id, s: on.s, p: on.p };
    }
    if (s.kind === "node") {
      const cls = this.tool.kind === "via" ? this.tool.cls : null;
      const gates = cls ? this.net.gates(s.id, cls, this.from ? flips(this.from) : undefined) : [];
      if (!cls || !gates.length) return this.hold(s, "na ponta da via");
      const on = this.shift ? s : this.net.sided(s, p, cls, flips(this.from), !this.from);
      const side = on.kind === "node" ? on.side : undefined;
      this.gates(s.p, gates, side);
      this.gated = s.id;
      return this.hold(on, side ? (gates.filter((g) => g.side.k === side.k).length > 1 ? `na faixa ${side.lane ? "de fora" : "de dentro"}` : "na ponta") + (side.k > 0 ? ", saindo dela" : ", chegando nela") : "no centro da ponta");
    }
    if (s.kind === "edge") {
      const cls = this.tool.kind === "via" ? this.tool.cls : null;
      if (cls && oneWay(cls) && !this.net.edges.get(s.id)!.ring) {
        const on = this.net.sided(s, p, cls, !this.from || flips(this.from));
        this.choices(on, cls);
        if (on.kind === "edge" && on.side) {
          const n = SPEC[this.net.edges.get(on.id)!.cls].lanes[on.side.k > 0 ? 0 : 1];
          const wide = this.from && !flips(this.from) ? 1 : SPEC[cls].lanes[0];
          const which = n < 2 ? "" : wide > 1 && on.side.lane && on.side.lane + wide === n ? `nas ${wide} faixas de fora, ` : on.side.lane === n - 1 ? "na faixa de fora, " : on.side.lane ? "na faixa do meio, " : "na faixa de dentro, ";
          return this.hold(on, `${which}só deste sentido${matchMedia("(pointer: coarse)").matches ? "" : " (Shift: não encaixar)"}`);
        }
        return this.hold(on, "no centro, com cruzamento completo");
      }
      // Com o ângulo ligado, a reta procura a chegada em ângulo reto.
      const flat = this.aids.angulo && origin && draw !== "curva" ? this.net.square(origin, s) : null;
      return flat ? this.hold(flat, "em ângulo reto com a via") : this.hold(s, "na via");
    }
    const line = this.aids.guias ? this.net.guide(p, from) : null;
    if (line) {
      const m = new Mesher();
      for (const root of line.roots) {
        const path = new Path([root, line.p]);
        for (let a = 0; a < path.length; a += 7) m.ribbon(path.cut(a, Math.min(path.length, a + 4.5)), -0.45, 0.45, 0.7, "#ffb02e");
      }
      this.rail.geometry.dispose();
      this.rail.geometry = m.build();
      this.rail.visible = true;
      return this.hold({ kind: "free", p: line.p }, line.roots.length > 1 ? "alinhado com duas vias" : "alinhado com a via");
    }
    if (this.aids.grade) return this.hold({ kind: "free", p: { x: Math.round(p.x / GRID) * GRID, z: Math.round(p.z / GRID) * GRID } }, "na grade");
    if (this.aids.angulo && from && origin) {
      const d = Math.hypot(p.x - origin.x, p.z - origin.z);
      // O ângulo conta do sentido em que a via sai; sem via, conta do leste.
      const t = (origin === from.p && this.net.leave(from, p)) || { x: 1, z: 0 };
      // Na curva, a chegada vira o dobro: meio passo aqui dá um passo inteiro lá.
      const curve = draw === "curva" && from.kind !== "free";
      const step = curve ? STEP / 2 : STEP;
      const base = Math.atan2(t.z, t.x);
      const k = Math.round((Math.atan2(p.z - origin.z, p.x - origin.x) - base) / step);
      const a = base + k * step;
      const turn = Math.round(Math.abs(((k * step * 180) / Math.PI + 540) % 360 - 180) * (curve ? 2 : 1));
      return this.hold({ kind: "free", p: { x: origin.x + Math.cos(a) * d, z: origin.z + Math.sin(a) * d } }, turn ? `${curve ? "curva" : "ângulo"} de ${turn}°` : "em linha reta");
    }
    return s;
  }

  /** Uma seta por faixa em que a via pode encaixar e um losango no centro; a escolhida fica cheia. */
  private choices(s: Snap, cls: Cls) {
    if (s.kind !== "edge") return;
    const e = this.net.edges.get(s.id)!;
    const t = this.net.path(e).dir(s.s);
    const r = { x: -t.z, z: t.x };
    const m = new Mesher();
    const at = (lat: number, fw: number, side: number) => ({ x: s.p.x + r.x * (lat + side) + t.x * fw, z: s.p.z + r.z * (lat + side) + t.z * fw });
    const round = (lat: number, rad: number, y: number, color: string) => m.poly(Array.from({ length: 20 }, (_, i) => at(lat, Math.cos((i / 10) * Math.PI) * rad, Math.sin((i / 10) * Math.PI) * rad)), y, color);
    const { lanes } = SPEC[e.cls];
    for (const k of [1, -1] as const) {
      if (!lanes[k > 0 ? 0 : 1]) continue;
      const [first, last] = this.net.exits(e.cls, k, cls, !this.from || flips(this.from));
      for (let l = first; l <= last; l++) {
        const lat = k * laneAt(e.cls, l);
        const on = s.side?.k === k && s.side.lane === l;
        round(lat, on ? 2 : 1.45, 0.66, on ? "#1fa37a" : "#14201f");
        const big = on ? 1.1 : 0.8;
        for (const w of [-1, 1]) m.ribbon([at(lat, -0.5 * big * k, w * big), at(lat, 0.6 * big * k, 0)], -0.24, 0.24, 0.7, "#ffffff");
      }
    }
    if (lanes[1]) {
      const on = !s.side;
      const d = on ? 1.9 : 1.1;
      m.poly([at(0, d, 0), at(0, 0, d), at(0, -d, 0), at(0, 0, -d)], 0.72, on ? "#1fa37a" : "#14201f");
      m.poly([at(0, d * 0.5, 0), at(0, 0, d * 0.5), at(0, -d * 0.5, 0), at(0, 0, -d * 0.5)], 0.74, "#ffffff");
    }
    this.rail.geometry.dispose();
    this.rail.geometry = m.build();
    this.rail.visible = true;
  }

  /** Ponta com os lugares à mostra: o anel dela some para não cobrir. */
  private gated = 0;
  /** O mesmo na ponta da via: um ponto por faixa e o losango no centro. */
  private gates(c: V, list: { side: { k: number; lane: number }; p: V; d: V }[], on?: { k: number; lane: number }) {
    const m = new Mesher();
    const round = (o: V, rad: number, y: number, color: string, n = 20) => m.poly(Array.from({ length: n }, (_, i) => ({ x: o.x + Math.cos((i / n) * Math.PI * 2) * rad, z: o.z + Math.sin((i / n) * Math.PI * 2) * rad })), y, color);
    round(c, on === undefined ? 1.9 : 1.1, 0.66, on === undefined ? "#1fa37a" : "#14201f", 4);
    for (const g of list) if (Math.hypot(g.p.x - c.x, g.p.z - c.z) > 0.5) {
      const now = g.side.lane === on?.lane && g.side.k === on.k;
      round(g.p, now ? 2 : 1.45, 0.66, now ? "#1fa37a" : "#14201f");
      const [z, r] = [now ? 1.1 : 0.8, { x: -g.d.z, z: g.d.x }];
      const spot = (f: number, w: number) => ({ x: g.p.x + g.d.x * f * z + r.x * w * z, z: g.p.z + g.d.z * f * z + r.z * w * z });
      for (const w of [-1, 1]) m.ribbon([spot(-0.5, w), spot(0.6, 0)], -0.24, 0.24, 0.7, "#ffffff");
    }
    this.rail.geometry.dispose();
    this.rail.geometry = m.build();
    this.rail.visible = true;
  }

  private hold(s: Snap, name: string) {
    this.snapped = name;
    return s;
  }

  /** Mostra ou esconde a grade da área de obra. */
  showGrid() {
    this.grid.visible = this.aids.grade && this.game.phase === "obra";
  }

  private sketch(to: Snap) {
    if (this.tool.kind !== "via" || !this.from) return;
    const { cls, level, draw } = this.tool;
    // No arco, o primeiro toque depois do começo marca o canto.
    if (draw === "rotatoria") this.plan = this.net.planRing(this.from.p, Math.hypot(to.p.x - this.from.p.x, to.p.z - this.from.p.z), cls);
    else this.plan = this.net.plan(this.from, to, cls, level, draw === "arco" ? (this.bend ?? "reta") : draw, this.aids.angulo);
    this.show(this.plan);
  }

  private click(e: PointerEvent) {
    this.controls.enablePan = !this.hand?.grabs;
    const p = this.at(e);
    if (!p) return;
    this.shift = e.shiftKey;
    // Clicar num cruzamento abre a edição, a não ser que uma via esteja sendo puxada.
    const ringing = this.tool.kind === "via" && this.tool.draw === "rotatoria" && this.game.phase === "obra" && this.selected === null;
    if (!this.from && !ringing && (this.tool.kind === "via" || this.tool.kind === "nada" || this.game.phase !== "obra")) {
      const n = this.junctionAt(p);
      if (n) return this.onPick(n.id);
      if (this.selected !== null) return;
    }
    if (this.game.phase !== "obra" || this.tool.kind === "nada") return;
    if (this.tool.kind === "trocar") {
      const edge = this.net.edgeAt(p, true);
      if (edge) this.onSwap(edge.id);
      else this.onNote("Toque em cima da via que você quer trocar.");
      this.plan = null;
      this.ghost.visible = false;
      return;
    }
    if (this.hand) return this.hand.click(p, e);
    if (this.tool.kind !== "via") return;
    const s = this.aim(p);
    if (!this.from) {
      if (Math.abs(p.x) > BUILD.x || Math.abs(p.z) > BUILD.z) return this.onNote("Só dá para construir dentro da linha tracejada.");
      if (!ringing && s.kind === "free" && this.net.inWater(p, 13)) return this.onNote("Comece em terra firme, longe da água.");
      this.from = s;
      this.onPlan(null);
      return;
    }
    if (this.tool.draw === "arco" && !this.bend) {
      if (s.kind === "node" && this.from.kind === "node" && s.id === this.from.id) return;
      this.bend = s.p;
      this.onPlan(null);
      return;
    }
    this.sketch(s);
    const plan = this.plan!;
    if (!plan.ok) return this.onNote(plan.why);
    this.cancel();
    this.onBuild(plan);
    // Ponta solta: continua a mesma via dali.
    if (!ringing && s.kind === "free" && this.aids.emendar) {
      this.from = this.net.snap(s.p);
      this.onPlan(null);
    }
  }

  /** Desfaz só o canto do arco. */
  unbend() {
    this.bend = null;
    this.ghost.visible = false;
    this.onPlan(null);
  }

  /** O traçado atual, para a dica ao lado do mouse. */
  get planned() {
    return this.plan;
  }

  cancel() {
    this.from = null;
    this.bend = null;
    this.plan = null;
    this.ghost.visible = this.spot.visible = this.rail.visible = false;
    this.onPlan(null);
  }

  /** Refaz vias, árvores e sinalização depois de uma mudança na obra. */
  refresh() {
    this.roads.geometry.dispose();
    this.roads.geometry = roadGeometry(this.net);
    this.trains.refresh();
    const lines = [...this.net.edges.values()].map((e) => ({ e, path: this.net.path(e), pad: halfOf(e.cls) + 5 }));
    const up = new Vector3(0, 1, 0);
    for (const [kind, mesh] of this.treeMesh) {
      let n = 0;
      for (const t of this.trees) {
        if (t.kind !== kind) continue;
        const inside = Math.abs(t.x) < BUILD.x + 12 && Math.abs(t.z) < BUILD.z + 12;
        if (inside && lines.some(({ e, path, pad }) => {
          const hit = path.nearest(t);
          const hidden = this.net.hidden(path, e.level, hit.s);
          // Na serra, a mata abre uma picada onde passa o túnel, para a marca dele aparecer.
          return hit.d < (hidden ? 4 : pad) && (!hidden || this.net.relief.at(t) > 0);
        })) continue;
        this.quat.setFromAxisAngle(up, t.turn);
        mesh.setMatrixAt(n++, this.tmp.compose(new Vector3(t.x, this.net.relief.at(t), t.z), this.quat, new Vector3(t.size, t.size, t.size)));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.links = [];
    for (const n of this.net.nodes.values()) {
      if (n.place || n.deco || this.net.degree(n.id) !== 1) continue;
      const arm = this.net.armsOf(n.id)[0];
      // No sentido de quem anda em cada faixa: umas chegam à ponta, outras saem dela.
      for (const [count, d] of [[lanesIn(arm), { x: -arm.dir.x, z: -arm.dir.z }], [lanesOut(arm), arm.dir]] as const)
        for (let l = 0; l < count; l++) {
          const lat = laneAt(arm.edge.cls, l);
          this.links.push({ node: n.id, x: n.x, z: n.z, dx: -d.z * lat, dz: d.x * lat, turn: -Math.atan2(d.z, d.x) });
        }
    }
    this.signal();
  }

  /** Postes, placas e a marca do cruzamento escolhido. */
  signal() {
    const shared = new Set<Material>([this.paint]);
    this.control.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      if (!shared.has(o.material as Material)) (o.material as Material).dispose();
    });
    this.control.clear();
    this.lamps = [];
    for (const n of this.net.nodes.values()) {
      if (!this.net.isJunction(n)) continue;
      if (n.mode === "livre") continue;
      const { busy } = shapeOf(this.net, n);
      const all = movements(this.net, n);
      // Entrada com regra por movimento: cada placa ganha a seta de quem ela manda.
      const own = all.filter((m) => m.own || (n.mode === "semaforo" ? m.clear : all.some((o) => o.arm === m.arm && o.own)));
      for (const arm of this.net.armsOf(n.id)) {
        const lanes = Array.from({ length: lanesIn(arm) }, (_, l) => l);
        const rules = lanes.filter((l) => busy.has(laneKey(arm, l))).map((l) => this.net.ruleOf(n, arm, l)).filter((x) => x !== "segue");
        const moves = own.filter((m) => m.arm === arm);
        if (n.mode === "semaforo" || rules.length || moves.length) this.post(n, arm, [...new Set(rules)], moves);
      }
    }
    this.paintRoutes();
  }

  private post(n: Node, arm: Arm, rules: string[], moves: Movement[]) {
    const { p, t, d, left } = poleSpot(this.net, n, arm);
    const side = left ? -1 : 1;
    const base = left ? -arm.right - 1.3 : arm.left + 1.3;
    // x local cresce para a direita de quem chega; o poste olha para quem chega.
    const post = new Group();
    post.position.set(p.x + t.z * base, 0, p.z - t.x * base);
    post.rotation.y = Math.atan2(t.x, t.z);
    const light = n.mode === "semaforo";
    const lanes = Array.from({ length: lanesIn(arm) }, (_, l) => laneAt(arm.edge.cls, l));
    // Afastamento de cada faixa medido a partir do poste.
    const over = lanes.map((l) => l - base);
    const lit = over.map((_, l) => !light || this.net.litLane(n, laneKey(arm, l)));
    type Plate = { map: Texture; w: number; h: number };
    const plate = (map: Texture, w: number, h: number): Plate => ({ map, w, h });
    const sign = (rule: string) => plate(this.signs[rule === "para" ? "pare" : "preferencia"], 3.6, 3.6);
    const open = (v: Movement) => light && (v.rule === "cede" || v.clear);
    const moving = moves.filter((v) => open(v) || v.rule === "cede" || v.rule === "para").map((v) => ({
      lanes: v.lanes,
      plates: open(v) ? [plate(this.plates.livre[v.turn], 3, 3)] : [sign(v.rule), plate(this.plates.seta[v.turn], 3, 1.5)],
    }));
    // Pilha de placas de cima para baixo.
    const stack = (x: number, top: number, plates: Plate[]) => {
      for (const { map, w, h } of plates) {
        const face = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.4, side: DoubleSide }));
        face.position.set(x, top - h / 2, 0.45);
        post.add(face);
        top -= h + 0.1;
      }
      return top;
    };
    const signs = moves.length ? moving.flatMap((v) => v.plates) : rules.map(sign);
    const tall = 1.2 + signs.reduce((s, p) => s + p.h + 0.1, 0) + 0.4;
    const m = new Mesher();
    if (light) {
      const far = left ? Math.max(...over) : Math.min(...over);
      m.rod(0, 0.1, 0, 0.24, 0.18, 8.4, "#3c4344", 7);
      m.box(far / 2, 8.1, 0, Math.abs(far) + 0.6, 0.24, 0.24, "#3c4344");
      over.forEach((x, l) => { if (lit[l]) m.box(x, 4.6, 0, 1.7, 4.4, 0.8, "#23292a"); });
    } else if (signs.length) m.rod(0, 0.1, 0, 0.15, 0.15, tall, "#8c8f8c", 6);
    const frame = new Mesh(m.build(), this.paint);
    frame.castShadow = true;
    post.add(frame);
    this.control.add(post);
    if (!light) {
      stack(0, tall + 0.2, signs);
      return;
    }
    // A placa fica em cima da faixa quando a faixa não tem lâmpada; senão, no próprio poste.
    const tops = new Map<number, number>();
    for (const { lanes: mine, plates } of moving) {
      const free = mine.find((l) => !lit[l]);
      const spot = free ?? -1;
      tops.set(spot, stack(free === undefined ? 0 : over[free], tops.get(spot) ?? 7.9, plates));
    }
    const mid = arm.out.at(d + 0.3);
    over.forEach((x, lane) => {
      if (!lit[lane]) return;
      const lamp = (y: number) => {
        const mat = new MeshBasicMaterial({ toneMapped: false });
        const mesh = new Mesh(new CircleGeometry(0.62, 16), mat);
        mesh.position.set(x, y, 0.42);
        post.add(mesh);
        return mat;
      };
      const mats = { vermelho: lamp(8.2), amarelo: lamp(6.8), verde: lamp(5.4) };
      const bar = new MeshBasicMaterial({ toneMapped: false });
      const strip = new Mesh(new PlaneGeometry(LANE - 0.5, 1.2).rotateX(-Math.PI / 2), bar);
      strip.position.set(mid.x + t.z * lanes[lane], Y.mark + 0.05, mid.z - t.x * lanes[lane]);
      strip.rotation.y = Math.atan2(t.x, t.z);
      this.control.add(strip);
      this.lamps.push({ node: n, key: laneKey(arm, lane), mats, bar });
    });
  }

  /** Posição na tela de um ponto do mapa. */
  project(x: number, y: number, z: number) {
    const v = new Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight, behind: v.z > 1 };
  }

  private putCars(cars: (Car & { grow?: number })[]) {
    for (const mesh of this.bodies.values()) mesh.count = 0;
    const dir = new Vector3();
    const east = new Vector3(1, 0, 0);
    const color = new Color();
    for (const c of cars) {
      if (c.seg.from && !c.conn && c.s < 0.5) continue;
      const a = this.game.spot(c, 0);
      const b = this.game.spot(c, c.len);
      if (a.hidden && b.hidden) continue;
      const body: BodyKind = c.kind !== "carro" ? c.kind : c.tint < 0.4 ? "hatch" : c.tint < 0.78 ? "sedan" : "picape";
      const mesh = this.bodies.get(body)!;
      if (mesh.count >= MAX) continue;
      // Cresce ao entrar e some ao sair da maquete.
      const edge = c.seg.from && !c.conn ? c.s / 9 : c.seg.to && !c.conn ? (c.seg.path.length - c.s) / 5 : 1;
      const k = Math.max(0.01, Math.min(1, edge, c.grow ?? 1));
      const i = mesh.count++;
      dir.set(a.p.x - b.p.x, a.y - b.y, a.p.z - b.p.z);
      if (dir.lengthSq() < 1e-6) dir.copy(east);
      const flat = Math.hypot(dir.x, dir.z);
      // Primeiro vira, depois inclina, para o carro nunca tombar de lado.
      this.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-dir.z, dir.x));
      this.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.atan2(dir.y, flat)));
      mesh.setMatrixAt(i, this.tmp.compose(new Vector3((a.p.x + b.p.x) / 2, 0.24 + (a.y + b.y) / 2, (a.p.z + b.p.z) / 2), this.quat, new Vector3(k, k, k)));
      mesh.setColorAt(i, color.set(PAINTS[Math.floor(((c.tint * 97) % 1) * PAINTS.length)]));
    }
    for (const mesh of this.bodies.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** As setinhas aparecem no Construir com o Ligar aceso e têm um tamanho mínimo na tela, para dar para ver de longe. */
  private showLinks(building: boolean) {
    const on = building && this.tool.kind === "via" && this.aids.ligar && this.selected === null;
    this.chevrons.visible = on;
    if (!on) return;
    // Metros que um pixel cobre a um metro de distância.
    const pixel = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / (this.canvas.clientHeight || 1);
    const up = new Vector3(0, 1, 0);
    const at = new Vector3();
    const size = new Vector3();
    let n = 0;
    for (const l of this.links) {
      // Some na ponta de onde a via está saindo e onde os lugares por faixa estão à mostra.
      if ((this.from?.kind === "node" && this.from.id === l.node) || (l.node === this.gated && this.rail.visible)) continue;
      at.set(l.x + l.dx, 0.7, l.z + l.dz);
      const grow = Math.max(1, (CHEVRON_PX * pixel * this.camera.position.distanceTo(at)) / CHEVRON);
      size.setScalar(grow);
      // De longe as faixas se afastam um pouco, para as setinhas não virarem um borrão.
      const spread = Math.max(1, grow * 0.65);
      at.set(l.x + l.dx * spread, 0.7, l.z + l.dz * spread);
      this.quat.setFromAxisAngle(up, l.turn);
      this.chevrons.setMatrixAt(n++, this.tmp.compose(at, this.quat, size));
      if (n === LINKS) break;
    }
    this.chevrons.count = n;
    this.chevrons.instanceMatrix.needsUpdate = true;
  }

  render(now: number) {
    this.trace();
    const g = this.game;
    const building = g.phase === "obra";
    this.showGrid();
    this.model.visible = this.hasModel && building && this.selected === null && (this.over !== null || this.modelHeld);
    this.over3.visible &&= building && this.selected === null;
    this.controls.enablePan = !(this.down?.touch && this.from) && !(this.handy && this.hand!.grabs);
    this.controls.enableRotate = !(this.handy && this.hand!.grabs);
    if (!building) this.spot.visible = this.ghost.visible = false;
    // Na obra, com a aba Semáforo aberta, as luzes mostram a fase que está sendo editada.
    const shown = building && this.selected !== null && this.sheet.tab === "sinal" ? this.net.nodes.get(this.selected) : undefined;
    const open = shown?.mode === "semaforo" ? this.net.phasesOf(shown)[this.sheet.phase]?.open : undefined;
    for (const l of this.lamps) {
      const on = open && l.node === shown ? (open.includes(l.key) ? "verde" : "vermelho") : g.light(l.node, l.key);
      for (const k of ["verde", "amarelo", "vermelho"] as const) l.mats[k].color.set(on === k ? LAMP[k] : "#3a4142");
      l.bar.color.set(LAMP[on]);
    }
    const n = this.selected === null ? undefined : this.net.nodes.get(this.selected);
    if (n && !building && n.mode === "semaforo" && this.sheet.tab === "sinal" && this.greens(n).join() !== this.painted) this.paintRoutes();
    const dt = Math.min(0.1, (now - this.then) / 1000);
    this.then = now;
    // Na obra passeiam alguns veículos; com o trânsito solto, só os do jogo.
    if (building) this.ambient.step(dt);
    else this.ambient.clear();
    this.putCars(building ? this.ambient.cars : g.cars);
    this.trains.update(g.trainTime, dt, now);
    this.steer(dt);
    if (this.fly) {
      const k = 1 - Math.exp(-dt * 7);
      this.controls.target.lerp(this.fly.target, k);
      this.camera.position.lerp(this.fly.at, k);
      if (this.camera.position.distanceTo(this.fly.at) < 0.3) this.fly = null;
    }
    this.controls.update();
    this.showLinks(building);
    const t = this.controls.target;
    t.x = Math.max(-REACH.x, Math.min(REACH.x, t.x));
    t.z = Math.max(-REACH.z, Math.min(REACH.z, t.z));
    if (g.day.id !== this.lit) this.daylight();
    this.weather.update(now, g, t);
    this.renderer.render(this.scene, this.camera);
  }
}
