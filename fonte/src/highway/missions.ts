import { BUILD, grid, HARDNESS, K, LEVELS, levelId, PUSH, WORLD, type Difficulty, type Level, type Place } from "./levels";
import type { V } from "./geo";

/** Missão escolhida no menu, pelo nome dela sem a dificuldade; o endereço (#facil/serra-do-mar) vale mais. */
export const MISSION_KEY = "highway:missao";

const sized = <T>(facil: T, medio: T, dificil: T) => ({ facil, medio, dificil })[HARDNESS];
/** Mapa maior tem mais cidades: estas só existem do médio, ou só no difícil, em diante. */
const from = (d: "medio" | "dificil", ...places: Place[]) => (HARDNESS === "dificil" || HARDNESS === d ? places : []);
/** Só as viagens entre cidades que existem nesta dificuldade, nos dois sentidos. */
const both = (places: Place[], rows: [string, string, number][]) => {
  const here = (id: string) => places.some((p) => p.id === id);
  return rows.filter(([a, b]) => here(a) && here(b)).flatMap(([a, b, rate]): [string, string, number][] => [[a, b, rate], [b, a, rate]]);
};
/** Colunas de rua sem a que cairia em cima de uma entrada de cidade. */
const apart = (xs: number[], ...roads: number[]) => xs.filter((x) => roads.every((r) => Math.abs(x - r) > 16));
/** Ponto do miolo, que estica com o mapa. */
const mid = (x: number, z: number): V => ({ x: x * K.x, z: z * K.z });
/** Via que entra pelo lado: a ponta acompanha a divisa da obra. */
const side = (from: V, to: V): V[] => [from, to].map((p) => ({ x: p.x + Math.sign(p.x) * PUSH.x, z: p.z * K.z }));
const block = (x: number, z: number, r: number, look: Level["blocks"][number]["look"]) => ({ ...mid(x, z), r, look });

/** Meia largura da serra na obra; a garganta entre os dois lados tem sempre a largura de uma avenida. */
const RIDGE = { half: 30 * Math.sqrt(K.z), pass: 18 };
const pass = mid(-22, 0).x;

/** Entradas a mais pelo norte e pelo sul nos mapas maiores. */
const north = (x: number): V[] => [{ x: x * K.x, z: -236 - PUSH.z }, { x: x * K.x, z: -92 - PUSH.z }];
const south = (x: number): V[] => [{ x: x * K.x, z: 236 + PUSH.z }, { x: x * K.x, z: 92 + PUSH.z }];

const serraPlaces: Place[] = [
  { id: "saobernardo", name: "São Bernardo", road: "Via Anchieta", tint: "#8a4fa3", cls: "rodovia", line: side({ x: -292, z: -88 }, { x: -136, z: -76 }) },
  { id: "mogi", name: "Mogi das Cruzes", road: "Rod. Mogi-Bertioga", tint: "#1d5fa8", cls: "avenida", line: side({ x: 292, z: -90 }, { x: 136, z: -78 }) },
  { id: "cubatao", name: "Cubatão", road: "Rod. Cônego Rangoni", tint: "#b3261e", cls: "rodovia", line: side({ x: -292, z: 92 }, { x: -136, z: 78 }) },
  { id: "bertioga", name: "Bertioga", road: "Rio-Santos", tint: "#00838f", cls: "avenida", line: side({ x: 292, z: 90 }, { x: 136, z: 76 }) },
  ...from("medio", { id: "saopaulo", name: "São Paulo", road: "Rod. dos Imigrantes", tint: "#1f7a4d", cls: "rodovia", line: north(56) }),
  ...from("dificil", { id: "santos", name: "Santos", road: "Via Anchieta", tint: "#c77700", cls: "avenida", line: south(-40) }),
];
const serra: Level = {
  id: levelId(HARDNESS, "serra-do-mar"),
  title: "Serra do Mar",
  brief: "A serra separa o planalto do litoral. Na garganta só cabe uma avenida; no resto, só túnel. Ligue São Bernardo, Mogi, Cubatão e Bertioga.",
  budget: sized(9000, 13000, 18000),
  peak: 180,
  places: serraPlaces,
  river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
  ridges: [
    { line: [{ x: -WORLD.x - 40, z: 14 * K.z }, mid(-110, 6), { x: pass - RIDGE.pass / 2 - RIDGE.half, z: 0 }], width: RIDGE.half * 2, height: 34 },
    { line: [{ x: pass + RIDGE.pass / 2 + RIDGE.half, z: 0 }, mid(100, -6), { x: WORLD.x + 40, z: -14 * K.z }], width: RIDGE.half * 2, height: 38 },
  ],
  demand: both(serraPlaces, [
    ["saobernardo", "cubatao", 11], ["mogi", "bertioga", 7], ["saobernardo", "bertioga", 5], ["mogi", "cubatao", 5],
    ["saopaulo", "cubatao", 6], ["saopaulo", "bertioga", 5], ["santos", "saopaulo", 6], ["santos", "saobernardo", 4],
  ]),
  days: [
    { id: "comum", name: "Dia comum", load: 0.8, wait: 10 },
    { id: "sexta", name: "Sexta de sol", load: 1.3, wait: 14 },
    { id: "feriadao", name: "Descida do feriadão", load: 1.7, wait: 17 },
  ],
  blocks: [block(20, -94, 20, "casas"), block(24, 95, 19, "campo")],
  streets: [
    ...grid(apart([-140, -100, -60, -20, 20, 60, 100], ...serraPlaces.slice(4).map((p) => p.line[0].x)), -246 - PUSH.z, -134 - PUSH.z, [-246, -210, -172, -134].map((z) => z - PUSH.z), -140, 100),
    ...grid(apart([-100, -60, -20, 20, 60, 100], ...serraPlaces.slice(5).map((p) => p.line[0].x)), 134 + PUSH.z, 212 + PUSH.z, [134, 172, 212].map((z) => z + PUSH.z), -100, 100),
  ],
  theme: "serra",
  seed: 23,
};

/** Praia: daqui para o sul é mar. */
const SHORE = BUILD.z + 62;
const santistaPlaces: Place[] = [
  { id: "saopaulo", name: "São Paulo", road: "Via Anchieta", tint: "#b3261e", cls: "rodovia", line: [{ x: -90 * K.x, z: -236 - PUSH.z }, { x: -90 * K.x, z: -92 - PUSH.z }] },
  { id: "santos", name: "Santos", road: "Av. Portuária", tint: "#1f7a4d", cls: "avenida", line: side({ x: -292, z: 62 }, { x: -136, z: 54 }) },
  { id: "guaruja", name: "Guarujá", road: "Rod. Cônego Rangoni", tint: "#c77700", cls: "avenida", line: side({ x: 292, z: 64 }, { x: 136, z: 56 }) },
  { id: "bertioga", name: "Bertioga", road: "Rio-Santos", tint: "#00838f", cls: "rodovia", line: side({ x: 292, z: -72 }, { x: 136, z: -62 }) },
  ...from("medio", { id: "praiagrande", name: "Praia Grande", road: "Rod. Pe. Manoel da Nóbrega", tint: "#8a4fa3", cls: "avenida", line: side({ x: -292, z: -50 }, { x: -136, z: -44 }) }),
  ...from("dificil", { id: "mogi", name: "Mogi das Cruzes", road: "Rod. Mogi-Bertioga", tint: "#1d5fa8", cls: "avenida", line: north(112) }),
];
const santista: Level = {
  id: levelId(HARDNESS, "baixada-santista"),
  title: "Baixada Santista",
  brief: "O canal do porto divide a Baixada, e a autoridade portuária só libera uma travessia: ponte ou túnel. Ligue Santos, Guarujá, São Paulo e Bertioga por ela.",
  budget: sized(7000, 10000, 14000),
  peak: 180,
  places: santistaPlaces,
  river: {
    name: "Canal do Porto", width: 40,
    line: [{ x: 50 * K.x, z: -WORLD.z - 40 }, mid(34, -150), mid(10, -70), mid(18, 10), mid(4, 80), { x: 14 * K.x, z: SHORE }, { x: 14 * K.x, z: WORLD.z + 40 }],
  },
  sea: SHORE,
  crossings: 1,
  demand: both(santistaPlaces, [
    ["saopaulo", "guaruja", 7], ["santos", "guaruja", 6], ["saopaulo", "santos", 8], ["santos", "bertioga", 4], ["bertioga", "guaruja", 6],
    ["praiagrande", "guaruja", 4], ["praiagrande", "santos", 5], ["mogi", "guaruja", 5], ["mogi", "santos", 3],
  ]),
  days: [
    { id: "inverno", name: "Baixa temporada", load: 0.8, wait: 10 },
    { id: "verao", name: "Fim de semana de verão", load: 1.3, wait: 14 },
    { id: "reveillon", name: "Réveillon", load: 1.7, wait: 17 },
  ],
  blocks: [block(-40, 84, 19, "porto"), block(62, -44, 20, "casas"), block(-128, -20, 18, "casas")],
  streets: [
    ...grid([-170, -130, -90, -50].map((x) => x - 10), 128 + PUSH.z, 164 + PUSH.z, [128, 164].map((z) => z + PUSH.z), -180, -60),
    ...grid([80, 120, 160, 200], 128 + PUSH.z, 164 + PUSH.z, [128, 164].map((z) => z + PUSH.z), 80, 200),
    ...grid([-300, -262, -224].map((x) => x - PUSH.x), 84 + PUSH.z, 128 + PUSH.z, [84, 128].map((z) => z + PUSH.z), -300 - PUSH.x, -224 - PUSH.x),
  ],
  theme: "litoral",
  seed: 31,
};

/** As missões da campanha, na ordem do menu. */
export const MISSIONS: { id: string; level: Level }[] = [
  { id: "grande-sao-paulo", level: LEVELS[0] },
  { id: "serra-do-mar", level: serra },
  { id: "baixada-santista", level: santista },
];

/** Onde ficam salvas a obra e as estrelas de uma missão numa dificuldade. */
export const missionLevelId = (mission: string, d: Difficulty) => levelId(d, mission);

/** Número da missão escolhida; sem escolha, ou com uma que não existe mais, vale a primeira. */
export function missionIndex() {
  const at = (id: string | null | undefined) => MISSIONS.findIndex((m) => m.id === id);
  let i = -1;
  if (typeof location !== "undefined") i = at(location.hash.split("/")[1]);
  try {
    if (i < 0) i = at(sessionStorage.getItem(MISSION_KEY));
  } catch {
    // Sem armazenamento: começa da primeira.
  }
  return Math.max(0, i);
}
