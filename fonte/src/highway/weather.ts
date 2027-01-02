import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, SphereGeometry, Vector3,
} from "three";
import type { Traffic } from "./traffic";

const DROPS = 2200;
/** Meia largura e altura da caixa de chuva em volta de onde a câmera olha. */
const HALF = 230;
const TALL = 150;
const CLOUDY = new Color("#8d9aa3");
const WHITE = new Color("#ffffff");

/** O que se vê dos imprevistos: a chuva, o pisca-alerta e o guincho. */
export class Weather {
  private drops: LineSegments;
  private seeds = Float32Array.from({ length: DROPS * 3 }, () => Math.random());
  private lights = new Group();
  private blink = new MeshBasicMaterial({ color: "#ffa51f", toneMapped: false });
  private tow = new Group();
  private sunny = 0;
  /** Cor do sol sem chuva; debaixo dela ele perde o tom. */
  private warm = new Color();
  /** Cor do fundo e das nuvens num dia limpo. */
  private sky = new Color();

  constructor(private scene: Scene, private sun: DirectionalLight) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(DROPS * 6), 3));
    this.drops = new LineSegments(geometry, new LineBasicMaterial({ color: "#dcebf5", transparent: true, depthWrite: false }));
    this.drops.frustumCulled = false;

    const bulb = new SphereGeometry(0.42, 8, 6);
    for (let i = 0; i < 4; i++) this.lights.add(new Mesh(bulb, this.blink));

    const part = (w: number, h: number, l: number, x: number, y: number, color: string) => {
      const m = new Mesh(new BoxGeometry(w, h, l), new MeshStandardMaterial({ color, roughness: 0.6 }));
      m.position.set(x, y, 0);
      m.castShadow = true;
      this.tow.add(m);
    };
    // A frente olha para +x, como os carros.
    part(2, 2, 2.4, 2.6, 1.6, "#f2b21b");
    part(5, 0.6, 2.4, -0.9, 1, "#3a4142");
    part(0.4, 2.6, 0.4, -0.4, 2.4, "#f2b21b");
    part(3, 0.3, 0.3, -1.7, 3.6, "#f2b21b");
    part(1, 0.4, 1.6, 2.6, 2.8, "#e8580f");
    this.tow.scale.setScalar(1.1);

    for (const o of [this.drops, this.lights, this.tow]) {
      o.visible = false;
      scene.add(o);
    }
  }

  /** A força do sol e o tom das nuvens sem chuva. */
  base(sunny: number, sky: string) {
    this.warm.copy(this.sun.color);
    this.sunny = sunny;
    this.sky.set(sky);
  }

  update(now: number, game: Traffic, look: Vector3) {
    const wet = game.wet;
    // O fundo e as nuvens da beira do mapa escurecem juntos, para não aparecer emenda.
    const back = this.scene.background as Color;
    back.copy(this.sky).lerp(CLOUDY, wet);
    this.scene.fog?.color.copy(back);
    this.sun.intensity = this.sunny * (1 - 0.4 * wet);
    this.sun.color.copy(this.warm).lerp(WHITE, 0.75 * wet);
    this.drops.visible = wet > 0;
    if (wet > 0) this.fall(now, wet, look);

    const b = game.broken;
    this.lights.visible = this.tow.visible = false;
    if (!b) return;
    const c = b.car;
    const head = game.spot(c, 0);
    const tail = game.spot(c, c.len);
    if (head.hidden && tail.hidden) return;
    const along = new Vector3(head.p.x - tail.p.x, 0, head.p.z - tail.p.z).normalize();
    this.lights.visible = Math.floor(now / 420) % 2 === 0;
    const side = new Vector3(-along.z, 0, along.x).multiplyScalar(0.9);
    [head, head, tail, tail].forEach((end, i) => this.lights.children[i].position.set(end.p.x, end.y + 1.7, end.p.z).addScaledVector(side, i % 2 ? 1 : -1));
    // O guincho encosta na frente do carro nos últimos segundos.
    this.tow.visible = b.left < 8;
    this.tow.position.set(head.p.x, head.y + 0.1, head.p.z).addScaledVector(along, 4.6 + Math.max(0, b.left - 4) * 6);
    this.tow.rotation.y = Math.atan2(-along.z, along.x);
  }

  private fall(now: number, wet: number, look: Vector3) {
    const at = this.drops.geometry.getAttribute("position") as BufferAttribute;
    const p = at.array as Float32Array;
    for (let i = 0; i < DROPS; i++) {
      const [a, b, c] = [this.seeds[i * 3], this.seeds[i * 3 + 1], this.seeds[i * 3 + 2]];
      const y = TALL * (1 - ((b + now / 900) % 1));
      const x = look.x + (a - 0.5) * 2 * HALF;
      const z = look.z + (c - 0.5) * 2 * HALF;
      p.set([x, y, z, x + 1.2, y + 6, z], i * 6);
    }
    at.needsUpdate = true;
    (this.drops.material as LineBasicMaterial).opacity = 0.55 * wet;
  }
}
