/** Acabamento mais realista: grão nos materiais e o chão em talhões, tudo desenhado na hora, sem arquivos. */
import {
  CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, SRGBColorSpace,
  type MeshStandardMaterialParameters,
} from "three";
import { rng } from "./geo";

/** Ruído que se repete sem emenda: R é grão fino, G são manchas. */
function noiseTexture() {
  const N = 256;
  const r = rng(91);
  const grid = (size: number) => {
    const v = Float32Array.from({ length: size * size }, () => r());
    return (x: number, y: number) => {
      const [fx, fy] = [(x / N) * size, (y / N) * size];
      const [i, j] = [Math.floor(fx), Math.floor(fy)];
      const [u, w] = [fx - i, fy - j];
      const at = (a: number, b: number) => v[(a % size) + (b % size) * size];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
    };
  };
  const [a, b, c, d, e] = [grid(128), grid(64), grid(16), grid(8), grid(32)];
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (x + y * N) * 4;
    data[i] = 255 * (0.5 * a(x, y) + 0.3 * b(x, y) + 0.2 * e(x, y));
    data[i + 1] = 255 * (0.55 * d(x, y) + 0.3 * c(x, y) + 0.15 * e(x, y));
    data[i + 3] = 255;
  }
  const t = new DataTexture(data, N, N, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let noise: DataTexture | null = null;

export type Finish = "obra" | "folha" | "chao";

const COLOR: Record<Finish, string> = {
  // Asfalto e calçada: brita e remendos. Parede: reboco manchado e sombra junto ao chão. Telhado: fiadas.
  obra: `
    float flat_ = smoothstep(0.85, 0.97, abs(vLookN.y));
    float fine = texture2D(uNoise, vLookAt.xz * 0.085).r - 0.5;
    float wide = texture2D(uNoise, vLookAt.xz * 0.0065).g - 0.5;
    float wallGrain = texture2D(uNoise, vec2(vLookAt.x + vLookAt.z, vLookAt.y * 2.0) * 0.035).g - 0.5;
    float grain = mix(wallGrain * 0.34, fine * 0.56 + wide * 0.4, flat_);
    diffuseColor.rgb *= 1.0 + grain;
    diffuseColor.rgb *= mix(mix(0.66, 1.0, smoothstep(0.0, 3.2, vLookAt.y)), 1.0, flat_);
    float slope = smoothstep(0.2, 0.35, abs(vLookN.y)) * (1.0 - flat_);
    diffuseColor.rgb *= 1.0 - slope * 0.22 * step(0.62, fract(vLookAt.y * 2.6));
    // Vidro: cada janela reflete o céu de um jeito, mais claro no alto.
    float glass_ = (1.0 - flat_) * step(diffuseColor.r * 1.5, diffuseColor.b) * step(diffuseColor.b, 0.22);
    float pane = texture2D(uNoise, floor(vec2(vLookAt.x + vLookAt.z, vLookAt.y) * vec2(0.5, 0.66)) * 0.0731).r;
    diffuseColor.rgb += glass_ * vec3(0.5, 0.65, 0.8) * (smoothstep(0.5, 0.85, pane) * 0.2 + smoothstep(3.0, 45.0, vLookAt.y) * 0.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), 0.1);`,
  // Copa: tufos claros e escuros, e o miolo de baixo na sombra.
  folha: `
    float leaf = texture2D(uNoise, (vLookAt.xz + vLookAt.y * vec2(0.6, 0.35)) * 0.11).r;
    float tuft = texture2D(uNoise, (vLookAt.xz - vLookAt.y * vec2(0.3, 0.7)) * 0.045).r;
    diffuseColor.rgb *= 0.45 + 1.1 * smoothstep(0.25, 0.75, leaf * 0.6 + tuft * 0.4);
    diffuseColor.rgb *= mix(0.55, 1.08, smoothstep(1.5, 6.0, vLookLocal));`,
  chao: `
    float blade = texture2D(uNoise, vLookAt.xz * 0.06).r - 0.5;
    float tufts = texture2D(uNoise, vLookAt.xz * 0.019).r - 0.5;
    float damp = texture2D(uNoise, vLookAt.xz * 0.0031).g - 0.5;
    float clump = smoothstep(0.55, 0.75, texture2D(uNoise, vLookAt.xz * 0.037).r);
    diffuseColor.rgb *= 1.0 + blade * 0.6 + tufts * 0.42 + damp * 0.36 - clump * 0.14;`,
};

/** Material padrão com o grão do tipo pedido, medido no mundo para não esticar. */
export function textured(finish: Finish, params: MeshStandardMaterialParameters) {
  const m = new MeshStandardMaterial(params);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: (noise ??= noiseTexture()) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLookAt;\nvarying vec3 vLookN;\nvarying float vLookLocal;")
      .replace("#include <fog_vertex>", `#include <fog_vertex>
        vec4 lookAt_ = vec4(transformed, 1.0);
        vec3 lookN = objectNormal;
        #ifdef USE_INSTANCING
          lookAt_ = instanceMatrix * lookAt_;
          lookN = mat3(instanceMatrix) * lookN;
        #endif
        vLookAt = (modelMatrix * lookAt_).xyz;
        vLookN = normalize(mat3(modelMatrix) * lookN);
        vLookLocal = transformed.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uNoise;\nvarying vec3 vLookAt;\nvarying vec3 vLookN;\nvarying float vLookLocal;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${COLOR[finish]}}`);
  };
  m.customProgramCacheKey = () => finish;
  return m;
}

/** O chão inteiro numa imagem só: pasto, lavoura arada, cercas vivas e terra batida. `w` e `d` em metros. */
export function groundTexture(w: number, d: number) {
  const W = 2048;
  const H = Math.round((W * d) / w);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const r = rng(5);
  const px = W / w;
  x.fillStyle = "#6e7a48";
  x.fillRect(0, 0, W, H);

  // Talhões: a área é partida ao meio várias vezes, como sítios vistos de cima.
  const TONES = ["#6a7844", "#747f4b", "#808250", "#5f7040", "#8b8557", "#697a47", "#94895c", "#77804a", "#647542"];
  const plots: [number, number, number, number][] = [];
  const split = (a: number, b: number, sw: number, sh: number) => {
    if (Math.max(sw, sh) < 95 * px || (Math.max(sw, sh) < 170 * px && r() < 0.35)) return void plots.push([a, b, sw, sh]);
    const k = 0.34 + r() * 0.32;
    if (sw > sh) { split(a, b, sw * k, sh); split(a + sw * k, b, sw * (1 - k), sh); }
    else { split(a, b, sw, sh * k); split(a, b + sh * k, sw, sh * (1 - k)); }
  };
  split(0, 0, W, H);
  for (const [a, b, sw, sh] of plots) {
    x.fillStyle = TONES[Math.floor(r() * TONES.length)];
    x.fillRect(a, b, sw, sh);
    if (r() < 0.42) {
      // Sulcos do arado.
      const across = r() < 0.5;
      const gap = (2.2 + r() * 2) * px;
      x.fillStyle = r() < 0.5 ? "rgba(40,45,20,0.16)" : "rgba(190,165,110,0.18)";
      for (let t = gap; t < (across ? sh : sw) - 2; t += gap) {
        if (across) x.fillRect(a + 3, b + t, sw - 6, gap * 0.4);
        else x.fillRect(a + t, b + 3, gap * 0.4, sh - 6);
      }
    }
  }
  const blot = (bx: number, by: number, rad: number, rgb: string, alpha: number) => {
    const g = x.createRadialGradient(bx, by, 0, bx, by, rad);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
  };
  const many = (w * d) / (750 * 590);
  for (let i = 0; i < 520 * many; i++) blot(r() * W, r() * H, (6 + r() * 30) * px, ["72,88,44", "150,140,92", "88,100,52", "126,112,76"][i % 4], 0.3);
  for (let i = 0; i < 45 * many; i++) blot(r() * W, r() * H, (4 + r() * 11) * px, "152,116,82", 0.42);

  // Cercas vivas em parte das divisas, com a sombra para o mesmo lado das outras.
  const bush = (bx: number, by: number, rad: number, tone: string) => {
    x.fillStyle = tone;
    x.beginPath();
    x.arc(bx, by, rad, 0, Math.PI * 2);
    x.fill();
  };
  for (const [a, b, sw, sh] of plots) for (const [x0, y0, x1, y1] of [[a, b, a + sw, b], [a, b, a, b + sh]]) {
    if (r() < 0.5) continue;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const end = len * (0.55 + r() * 0.45);
    for (let t = r() * len * 0.2; t < end; t += (1.1 + r() * 1.3) * px) {
      const bx = x0 + ((x1 - x0) * t) / len + (r() - 0.5) * px;
      const by = y0 + ((y1 - y0) * t) / len + (r() - 0.5) * px;
      const rad = (0.8 + r() * 1.1) * px;
      bush(bx + rad * 0.8, by + rad * 0.6, rad, "rgba(20,28,10,0.35)");
      bush(bx, by, rad, ["#34481f", "#3e5424", "#4a612c"][Math.floor(r() * 3)]);
      bush(bx - rad * 0.3, by - rad * 0.3, rad * 0.5, "rgba(130,155,80,0.45)");
    }
  }
  for (let i = 0; i < 26000 * many; i++) {
    x.fillStyle = r() < 0.6 ? "rgba(38,52,20,0.35)" : "rgba(180,182,120,0.3)";
    x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
