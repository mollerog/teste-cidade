import { Color, Fog, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderChunk, type Scene } from "three";
import { BUILD, WORLD } from "./levels";

/** Cor das nuvens e do fundo: as duas têm de ser iguais para não aparecer emenda. */
const CLOUD = "#e9ebe8";
/** Faixa em que o terreno some, em metros, e o quanto o contorno avança para dentro do mapa. */
const SOFT = 40;
const RAGGED = 45;
/** Folga mínima entre o limite da obra e a primeira nuvem, em metros. */
const GAP = 35;
/** Onde a nuvem fecha de vez. Fica sempre longe da obra, que nunca é coberta: no sandbox, o chão segue um pouco além do cenário. */
export const EDGE = { x: Math.max(WORLD.x, BUILD.x + GAP + SOFT + RAGGED), z: Math.max(WORLD.z, BUILD.z + GAP + SOFT + RAGGED) };

/**
 * Nuvens onde o mapa acaba. A conta é feita em todo material que aceita neblina, pela
 * posição no chão, então cobre grama, árvores, prédios, serra e carros sem camadas
 * soltas que mudam de lugar quando a câmera gira. Vale para qualquer tamanho de mapa.
 */
function patch() {
  ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec2 vCloudAt;
#endif`;
  ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vec4 cloudAt = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    cloudAt = batchingMatrix * cloudAt;
  #endif
  #ifdef USE_INSTANCING
    cloudAt = instanceMatrix * cloudAt;
  #endif
  vCloudAt = (modelMatrix * cloudAt).xz;
#endif`;
  ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying vec2 vCloudAt;

  float cloudHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float cloudNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x),
      mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), f.x),
      f.y);
  }
  float cloudPuffs(vec2 p) {
    return cloudNoise(p) * 0.57 + cloudNoise(p * 2.3 + 17.0) * 0.29 + cloudNoise(p * 5.1 + 41.0) * 0.14;
  }
#endif`;
  ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  // Distância para dentro da beira do mapa, com os cantos arredondados.
  vec2 cloudGap = vec2(${EDGE.x.toFixed(1)}, ${EDGE.z.toFixed(1)}) - abs(vCloudAt);
  vec2 cloudQ = vec2(90.0) - cloudGap;
  float cloudIn = 90.0 - length(max(cloudQ, 0.0)) - min(max(cloudQ.x, cloudQ.y), 0.0);
  if (cloudIn < ${(SOFT + RAGGED).toFixed(1)}) {
    float lump = smoothstep(0.2, 0.8, cloudPuffs(vCloudAt / 62.0));
    float cover = 1.0 - smoothstep(0.0, ${SOFT.toFixed(1)}, cloudIn - lump * ${RAGGED.toFixed(1)});
    // Relevo leve, em redemoinho, para a nuvem não virar um branco chapado.
    vec2 swirl = vec2(cloudPuffs(vCloudAt / 150.0), cloudPuffs(vCloudAt / 150.0 + 8.0));
    float shade = smoothstep(0.35, 0.75, cloudPuffs(vCloudAt / 95.0 + swirl * 2.6));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * (1.0 - 0.085 * shade), cover);
  }
#endif`;
}

/** Liga as nuvens na cena: pinta o fundo e estende um chão branco além do mapa. */
export function addClouds(scene: Scene) {
  patch();
  const color = new Color(CLOUD);
  scene.background = color;
  scene.fog = new Fog(color);
  const sea = new Mesh(new PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color }));
  sea.position.y = -0.3;
  scene.add(sea);
  return sea;
}
