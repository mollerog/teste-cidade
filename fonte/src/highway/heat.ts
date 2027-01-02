import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { offset } from "./geo";
import type { Strip } from "./jam";
import { LANE } from "./net";

/** As mesmas cores da legenda em style.css. */
const SCALE = (["#1fae5f", "#f6c31c", "#e0281b"] as const).map((c) => new Color(c));
const HALF = LANE / 2 - 0.3;

/** Tapete colorido sobre as faixas: verde anda, amarelo está lento, vermelho parou. */
export class HeatMap {
  readonly mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, side: DoubleSide, depthWrite: false, toneMapped: false }));
  private strips: Strip[] = [];
  /** De cada vértice: a faixa, o pedaço dela e quanto já pertence ao pedaço seguinte. */
  private at: [number, number, number][] = [];
  private tint = new BufferAttribute(new Float32Array(), 3);

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  load(strips: Strip[]) {
    this.strips = strips;
    this.at = [];
    const pos: number[] = [];
    strips.forEach(({ seg, heat }, k) => {
      const { path } = seg;
      const n = Math.max(1, Math.ceil(path.length / 4));
      const line = Array.from({ length: n + 1 }, (_, i) => path.at((path.length * i) / n));
      const sides = [offset(line, -HALF), offset(line, HALF)];
      const put = (i: number, side: number) => {
        const s = (path.length * i) / n;
        const p = sides[side][i];
        // O trecho em túnel aparece no chão, logo acima dele.
        pos.push(p.x, (seg.hidden(s) ? 0 : seg.rise(s)) + 0.27, p.z);
        const f = Math.max(0, Math.min(heat.length - 1, (s / path.length) * heat.length - 0.5));
        this.at.push([k, Math.floor(f), f % 1]);
      };
      for (let i = 0; i < n; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) put(i + a, b);
    });
    this.tint = new BufferAttribute(new Float32Array(pos.length), 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    geometry.setAttribute("color", this.tint);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.paint();
  }

  paint() {
    const c = new Color();
    this.at.forEach(([k, i, f], v) => {
      const { heat } = this.strips[k];
      const h = heat[i] + ((heat[i + 1] ?? heat[i]) - heat[i]) * f;
      // Perder até um quarto da velocidade é normal; com três quartos perdidos já é fila.
      const x = Math.max(0, Math.min(1, (h - 0.25) / 0.5)) * 2;
      c.copy(SCALE[x < 1 ? 0 : 1]).lerp(SCALE[x < 1 ? 1 : 2], x % 1 || +(x === 2));
      this.tint.setXYZ(v, c.r, c.g, c.b);
    });
    this.tint.needsUpdate = true;
  }
}
