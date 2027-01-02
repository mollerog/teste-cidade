import type { V } from "./geo";

export type Base = "rua" | "rua-unica" | "avenida" | "avenida-canteiro" | "avenida-unica" | "avenida-tripla" | "rodovia" | "alca" | "rodovia-unica" | "rodovia-tripla";
/**
 * O tipo da via ou uma variação dele com outras faixas: "avenida~3-2" tem 3 num sentido e 2 no outro.
 * O terceiro número, só na mão única, diz quantas faixas saíram pela esquerda: as que ficaram não mudam de lugar.
 */
export type Cls = Base | `${Base}~${number}-${number}` | `${Base}~${number}-${number}-${number}`;
/** 0 é o chão; 1 a 3, elevados; -1 a -3, túneis. */
export type Height = -3 | -2 | -1 | 0 | 1 | 2 | 3;

export type Place = {
  id: string;
  name: string;
  /** Aparece na placa, abaixo do nome. */
  road: string;
  tint: string;
  cls: Cls;
  /** Rodovia que chega de fora do mapa livre, sem cidade. */
  gate?: boolean;
  /** Da origem dos carros, fora da área de obra, até a ponta solta dentro dela. */
  line: V[];
};

export type Day = { id: string; name: string; load: number; wait: number };
/** Rua de bairro do cenário: só desenho, sem trânsito. */
export type Street = { from: V; to: V; cls?: Cls };
export type Level = {
  /** Mapa livre: sem orçamento, sem derrota e sem hora para acabar. */
  free?: boolean;
  trees?: import("./town").Tree[];
  /** Serras dentro da obra: rua e elevado não passam, só túnel com as bocas do lado de fora. */
  ridges?: { line: V[]; width: number; height: number }[];
  /** Quantas vias podem atravessar a água; sem valor, quantas couberem. */
  crossings?: number;
  /** Dali para o sul é mar. */
  sea?: number;
  /** Cenário em volta da obra; sem valor, o da Grande São Paulo. */
  theme?: "serra" | "litoral";
  id: string;
  title: string;
  brief: string;
  /** Em milhares de reais. */
  budget: number;
  /** Segundos de pico. */
  peak: number;
  places: Place[];
  river: { name: string; line: V[]; width: number };
  /** Viagens por minuto no auge de um dia útil. */
  demand: [string, string, number][];
  days: Day[];
  /** Bairros dentro da área de obra, que a rua precisa contornar. */
  blocks: { x: number; z: number; r: number; look: "casas" | "campo" | "porto" }[];
  streets: Street[];
  seed: number;
};

/** Cada dificuldade é um mapa próprio, com a obra salva à parte. */
export type Difficulty = "facil" | "medio" | "dificil";
export const DIFFICULTIES: Difficulty[] = ["facil", "medio", "dificil"];
export type Play = "" | "sandbox" | Difficulty;

/** Modo escolhido no menu inicial; o endereço (#facil, #medio, #dificil, #sandbox) vale mais. */
export const MODE_KEY = "highway:modo";
const chosenMode = (): Play => {
  // "carreira" é o nome antigo da campanha, que só tinha o mapa de hoje.
  const known = (s: string | null): Play => (s === "carreira" || s === "campanha" ? "facil" : s === "sandbox" || DIFFICULTIES.includes(s as Difficulty) ? (s as Play) : "");
  if (typeof location === "undefined") return "";
  const asked = known(location.hash.slice(1).split("/")[0]);
  if (asked) return asked;
  try {
    return known(sessionStorage.getItem(MODE_KEY));
  } catch {
    return "";
  }
};
export const PLAY = chosenMode();
const FREE = PLAY === "sandbox";
export const HARDNESS: Difficulty = PLAY === "" || PLAY === "sandbox" ? "facil" : PLAY;

/** Metade da área de obra, em metros: o médio tem o dobro da área do fácil; o difícil, 4 vezes, igual ao sandbox. */
const SIZES: Record<Difficulty, V> = { facil: { x: 160, z: 115 }, medio: { x: 230, z: 160 }, dificil: { x: 320, z: 230 } };

/** Metade da área onde se pode construir e metade do cenário, em metros. */
export const BUILD = SIZES[FREE ? "dificil" : HARDNESS];
export const WORLD = FREE ? { x: 335, z: 245 } : { x: BUILD.x + 180, z: BUILD.z + 145 };
/** Quanto a divisa da obra andou em relação ao mapa fácil: o cenário em volta anda junto. */
export const PUSH = { x: BUILD.x - SIZES.facil.x, z: BUILD.z - SIZES.facil.z };
/** Quanto o miolo do mapa esticou. */
export const K = { x: BUILD.x / SIZES.facil.x, z: BUILD.z / SIZES.facil.z };

/**
 * Via comprida guarda mais fila: com os mesmos carros, o mapa grande ficaria mais fácil que o pequeno.
 * Por isso o movimento cresce junto com a dificuldade.
 */
export const CROWD: Record<Difficulty, number> = { facil: 1, medio: 1.2, dificil: 1.4 };

/** Onde a obra de cada dificuldade fica salva. O fácil guarda o nome antigo, para ninguém perder a obra. */
export const levelId = (d: Difficulty, mission = "grande-sao-paulo") => (d === "facil" ? mission : `${mission}-${d}`);
export const saveKey = (id: string) => `highway:${id}:1`;

export const grid = (xs: number[], z0: number, z1: number, zs: number[], x0: number, x1: number): Street[] => [
  ...xs.map((x) => ({ from: { x, z: z0 }, to: { x, z: z1 } })),
  ...zs.map((z) => ({ from: { x: x0, z }, to: { x: x1, z } })),
];

/** De "from" a "to", de passo em passo. */
const every = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** Quarteirões a mais para cada lado de São Paulo nos mapas maiores. */
const wide = 40 * Math.round(PUSH.x / 40);
const spX = every(-150 - wide, 130 + wide, 40).filter((x) => x !== -30);
const spZ = [134, 172, 210, 246].map((z) => z + PUSH.z);
const gruX = [184, 222, 260].map((x) => x + PUSH.x);
const gruZ = [-196, -154, -112].map((z) => z - PUSH.z);
const dutra = [{ x: 292 + PUSH.x, z: -74 * K.z }, { x: 136 + PUSH.x, z: -62 * K.z }];
const dutraAt = (x: number) => dutra[0].z + ((x - dutra[0].x) / (dutra[1].x - dutra[0].x)) * (dutra[1].z - dutra[0].z);

/** Bairros a mais no miolo dos mapas maiores, para a área nova não ficar vazia. */
const MORE: Record<Difficulty, Level["blocks"]> = {
  facil: [],
  medio: [{ x: -130, z: -112, r: 20, look: "casas" }, { x: 176, z: 84, r: 20, look: "casas" }],
  dificil: [
    { x: -180, z: -40, r: 20, look: "casas" }, { x: 130, z: -24, r: 20, look: "casas" }, { x: 120, z: -185, r: 21, look: "campo" },
    { x: 250, z: 110, r: 20, look: "casas" }, { x: -90, z: 120, r: 21, look: "campo" }, { x: -120, z: -180, r: 20, look: "casas" },
  ],
};

export const LEVELS: Level[] = [
  {
    id: levelId(HARDNESS),
    title: "Grande São Paulo",
    brief: "São Paulo, Guarulhos e Osasco param no mesmo lugar: no meio do nada. Ligue as três, atravesse o Tietê e segure o horário de pico.",
    // As distâncias crescem com o lado do mapa, e o dinheiro cresce junto.
    budget: { facil: 5200, medio: 7400, dificil: 10400 }[HARDNESS],
    peak: 180,
    places: [
      {
        id: "sp", name: "São Paulo", road: "Av. Tiradentes", tint: "#b3261e", cls: "avenida",
        line: [{ x: -30, z: 236 + PUSH.z }, { x: -30, z: 92 + PUSH.z }],
      },
      {
        id: "guarulhos", name: "Guarulhos", road: "Via Dutra", tint: "#1d5fa8", cls: "rodovia",
        line: dutra,
      },
      {
        id: "osasco", name: "Osasco", road: "Rod. Castello Branco", tint: "#1f7a4d", cls: "rodovia",
        line: [{ x: -292 - PUSH.x, z: -66 * K.z }, { x: -136 - PUSH.x, z: -50 * K.z }],
      },
    ],
    river: {
      name: "Rio Tietê",
      width: 30,
      line: [
        { x: -360, z: 74 }, { x: -270, z: 58 }, { x: -190, z: 34 }, { x: -110, z: 30 }, { x: -40, z: 16 },
        { x: 30, z: 24 }, { x: 100, z: 8 }, { x: 180, z: 16 }, { x: 270, z: 2 }, { x: 360, z: 10 },
      ].map((p) => ({ x: p.x * K.x, z: p.z * K.z })),
    },
    demand: [
      ["sp", "guarulhos", 13], ["guarulhos", "sp", 13],
      ["sp", "osasco", 11], ["osasco", "sp", 11],
      ["osasco", "guarulhos", 10], ["guarulhos", "osasco", 10],
    ].map(([from, to, rate]) => [from, to, (rate as number) * CROWD[HARDNESS]] as [string, string, number]),
    days: [
      { id: "domingo", name: "Domingo", load: 0.8, wait: 10 },
      { id: "util", name: "Dia útil", load: 1.3, wait: 14 },
      { id: "feriado", name: "Véspera de feriado", load: 1.7, wait: 17 },
    ],
    blocks: [
      { x: 2, z: -76, r: 20, look: "casas" },
      { x: 78, z: 66, r: 21, look: "campo" },
      { x: -104, z: 74, r: 20, look: "casas" },
    ].map((b) => ({ ...b, x: b.x * K.x, z: b.z * K.z }) as Level["blocks"][number]).concat(MORE[HARDNESS]),
    streets: [
      // São Paulo, ao sul.
      ...grid(spX, spZ[0], spZ[3], spZ, spX[0], spX[spX.length - 1]),
      // Guarulhos, a nordeste.
      ...grid(gruX, gruZ[0], gruZ[2], gruZ, gruX[0], gruX[2]),
      { from: { x: gruX[1], z: gruZ[2] }, to: { x: gruX[1], z: Math.round(dutraAt(gruX[1])) } },
    ],
    seed: 11,
  },
];
