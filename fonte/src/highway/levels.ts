import { add, right, unit, type V } from "./geo";
import type { RailLine } from "./rails";

export type Base = "rua" | "rua-unica" | "avenida" | "avenida-canteiro" | "avenida-unica" | "avenida-tripla" | "rodovia" | "alca" | "rodovia-unica" | "rodovia-tripla" | "rodovia-larga" | "rodovia-quadrupla";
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
  /** Com ela, o lugar chega em duas pistas separadas de mão única: `cls` é a de quem vem e esta, a de quem volta. */
  back?: Cls;
  /** Rodovia que chega de fora do mapa, sem cidade. */
  gate?: boolean;
  /** Da origem dos carros, fora da área de obra, até a ponta solta dentro dela. */
  line: V[];
};

/** Do meio do caminho ao eixo de cada pista, quando o lugar chega em duas. */
const APART = 7;
/** As pistas de um lugar, cada uma desenhada no sentido dos carros (a de mão dupla, de fora para a obra). */
export function waysOf({ line, cls, back }: Place): { line: V[]; cls: Cls }[] {
  if (!back) return [{ line, cls }];
  // Mão direita: cada pista fica à direita de quem anda nela.
  const side = right(unit(line[0], line[line.length - 1]));
  return [
    { line: line.map((p) => add(p, side, APART)), cls },
    { line: line.map((p) => add(p, side, -APART)).reverse(), cls: back },
  ];
}

/** `crash`: um carro quebra no meio do pico; `rain`: chove por um minuto. */
export type Day = { id: string; name: string; load: number; wait: number; crash?: boolean; rain?: boolean };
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
  /** Linhas de trem no chão. */
  rails?: RailLine[];
  /** Cidade tombada: nada de elevado, só chão e túnel. */
  noViaducts?: boolean;
  /** Cenário em volta da obra; sem valor, o da Grande São Paulo. */
  theme?: "serra" | "litoral" | "cerrado" | "pantanal" | "amazonia" | "interior" | "ouro" | "rio";
  /** Áreas alagadas: só viaduto passa por cima; rua, túnel e rotatória não entram. */
  reserves?: { x: number; z: number; r: number }[];
  /** Cruzamentos sem semáforo: só preferência, pare, rotatória e trevo. */
  noSignals?: boolean;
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
  /** Parte de caminhões e de ônibus, de 0 a 1, no trânsito que sai de cada lugar; sem isto, 5% de cada. */
  mix?: Record<string, { truck: number; bus: number }>;
  days: Day[];
  /** Bairros dentro da área de obra, que a rua precisa contornar. */
  blocks: { x: number; z: number; r: number; look: "casas" | "campo" | "porto" }[];
  /** O que só existe nos mapas maiores, já nas medidas deles: mais cidades, rodovias de fora e bairros. */
  more?: Partial<Record<Difficulty, Pick<Level, "brief" | "budget" | "places" | "demand" | "blocks" | "streets">>>;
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
/** No tutorial joga-se uma cópia de treino do mapa fácil, sem salvar nada. */
export const TUTORIAL = (() => {
  if (typeof location === "undefined") return false;
  if (location.hash) return location.hash === "#tutorial";
  try {
    return sessionStorage.getItem(MODE_KEY) === "tutorial";
  } catch {
    return false;
  }
})();
export const PLAY: Play = TUTORIAL ? "facil" : chosenMode();
const FREE = PLAY === "sandbox";
export const HARDNESS: Difficulty = PLAY === "" || PLAY === "sandbox" ? "facil" : PLAY;

/** Metade da área de obra, em metros: o médio tem o dobro da área do fácil; o difícil, 4 vezes, igual ao sandbox. */
const SIZES: Record<Difficulty, V> = { facil: { x: 160, z: 115 }, medio: { x: 230, z: 160 }, dificil: { x: 320, z: 230 } };

/** Metade da área onde se pode construir e metade do cenário, em metros. */
export const BUILD = SIZES[FREE ? "dificil" : HARDNESS];
export const WORLD = FREE ? { x: 335, z: 245 } : { x: BUILD.x + 180, z: BUILD.z + 145 };
/** Quanto a divisa da obra andou em relação ao mapa fácil: o cenário em volta anda junto. */
export const PUSH = { x: BUILD.x - SIZES.facil.x, z: BUILD.z - SIZES.facil.z };
/**
 * Leva um ponto do mapa fácil para o tamanho escolhido: o miolo estica e o que fica
 * na beira ou fora da obra só se afasta, para a cidade em volta manter as proporções.
 */
export function grow<P extends V>(p: P): P {
  const axis = (k: "x" | "z") => (Math.abs(p[k]) > SIZES.facil[k] * 0.9 ? p[k] + Math.sign(p[k]) * PUSH[k] : (p[k] * BUILD[k]) / SIZES.facil[k]);
  return { ...p, x: axis("x"), z: axis("z") };
}

/** Onde a obra de cada dificuldade fica salva. O fácil guarda o nome antigo, para ninguém perder a obra. */
export const levelId = (mission: string, d: Difficulty) => (d === "facil" ? mission : `${mission}-${d}`);
export const saveKey = (id: string) => `highway:${id}:1`;

export const grid = (xs: number[], z0: number, z1: number, zs: number[], x0: number, x1: number): Street[] => [
  ...xs.map((x) => ({ from: { x, z: z0 }, to: { x, z: z1 } })),
  ...zs.map((z) => ({ from: { x: x0, z }, to: { x: x1, z } })),
];

/**
 * Os imprevistos do segundo e do terceiro dia de qualquer missão. Entram carros a menos no lugar deles,
 * para o dia mudar de desafio sem ficar bem mais difícil. No Sandbox, quem chama é o jogador.
 */
const surprising = (days: Day[]): Day[] => days.map((d, i) => {
  if (i === 0) return d;
  const load = Math.round(d.load * (i === 1 ? 0.95 : 0.86) * 100) / 100;
  return { ...d, load, crash: true, rain: i > 1 };
});

/** Passa uma missão, escrita no tamanho fácil, para o tamanho da dificuldade escolhida. */
export function sized(level: Level): Level {
  const l = FREE ? level : { ...level, days: surprising(level.days) };
  if (HARDNESS === "facil") return l;
  const more = l.more?.[HARDNESS];
  return {
    ...l,
    id: levelId(l.id, HARDNESS),
    brief: more?.brief ?? l.brief,
    budget: more?.budget ?? l.budget,
    places: [...l.places.map((p) => ({ ...p, line: p.line.map(grow) })), ...(more?.places ?? [])],
    river: { ...l.river, line: l.river.line.map((p) => ({ x: (p.x * BUILD.x) / SIZES.facil.x, z: (p.z * BUILD.z) / SIZES.facil.z })) },
    demand: [...l.demand, ...(more?.demand ?? [])],
    blocks: [...l.blocks.map(grow), ...(more?.blocks ?? [])],
    streets: [...l.streets.map((s) => ({ ...s, from: grow(s.from), to: grow(s.to) })), ...(more?.streets ?? [])],
  };
}

/** Viagens por minuto nos dois sentidos. */
export const both = (a: string, b: string, rate: number): Level["demand"] => [[a, b, rate], [b, a, rate]];
const campinas = (x: number, z0: number, z1: number): Place => ({ id: "campinas", name: "Campinas", road: "Estr. Velha de Campinas", tint: "#8a4fa3", cls: "rua", line: [{ x, z: z0 }, { x, z: z1 }] });
const fernao = (x: number, z0: number, z1: number): Place => ({ id: "fernao", name: "Fernão Dias", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x, z: z0 }, { x, z: z1 }] });

/** As missões, todas escritas no tamanho fácil. */
export const LEVELS: Level[] = ([
  {
    id: "grande-sao-paulo",
    title: "Grande São Paulo",
    brief: "São Paulo, Guarulhos e Osasco param no mesmo lugar: no meio do nada. Ligue as três, atravesse o Tietê e segure o horário de pico.",
    budget: 5200,
    peak: 180,
    places: [
      {
        id: "sp", name: "São Paulo", road: "Av. Tiradentes", tint: "#b3261e", cls: "avenida",
        line: [{ x: -30, z: 236 }, { x: -30, z: 92 }],
      },
      {
        id: "guarulhos", name: "Guarulhos", road: "Via Dutra", tint: "#1d5fa8", cls: "rodovia-unica", back: "rodovia-unica",
        line: [{ x: 292, z: -74 }, { x: 136, z: -62 }],
      },
      {
        id: "osasco", name: "Osasco", road: "Estr. Velha de Osasco", tint: "#1f7a4d", cls: "rua",
        line: [{ x: -292, z: -66 }, { x: -136, z: -50 }],
      },
    ],
    river: {
      name: "Rio Tietê",
      width: 30,
      line: [
        { x: -360, z: 74 }, { x: -270, z: 58 }, { x: -190, z: 34 }, { x: -110, z: 30 }, { x: -40, z: 16 },
        { x: 30, z: 24 }, { x: 100, z: 8 }, { x: 180, z: 16 }, { x: 270, z: 2 }, { x: 360, z: 10 },
      ],
    },
    demand: [
      ["sp", "guarulhos", 14], ["guarulhos", "sp", 14],
      ["sp", "osasco", 9], ["osasco", "sp", 9],
      ["osasco", "guarulhos", 8], ["guarulhos", "osasco", 8],
    ],
    days: [
      { id: "domingo", name: "Domingo", load: 0.8, wait: 10 },
      { id: "util", name: "Dia útil", load: 1.35, wait: 14 },
      { id: "feriado", name: "Véspera de feriado", load: 1.75, wait: 17 },
    ],
    blocks: [
      { x: 2, z: -76, r: 20, look: "casas" },
      { x: 78, z: 66, r: 21, look: "campo" },
      { x: -104, z: 74, r: 20, look: "casas" },
    ],
    more: {
      medio: {
        brief: "Agora são quatro cidades, mais a Fernão Dias chegando de fora. Ligue todas, atravesse o Tietê e segure o horário de pico.",
        budget: 10500,
        places: [campinas(-60, -281, -137), fernao(110, -281, -137)],
        demand: [...both("campinas", "sp", 8), ...both("campinas", "guarulhos", 5), ...both("campinas", "osasco", 5), ...both("fernao", "sp", 6), ...both("fernao", "guarulhos", 4)],
        blocks: [{ x: -130, z: -95, r: 20, look: "casas" }, { x: 176, z: 84, r: 20, look: "casas" }],
        streets: grid([-136, -98, -22, 16], -262, -186, [-186, -224, -262], -136, 16),
      },
      dificil: {
        brief: "Cinco cidades e duas rodovias de fora num mapa 4 vezes maior. Ligue todas, atravesse o Tietê e segure o horário de pico.",
        budget: 22500,
        places: [
          campinas(-140, -351, -207), fernao(150, -351, -207),
          { id: "regis", name: "Régis Bittencourt", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: -452, z: 150 }, { x: -296, z: 150 }] },
          { id: "santos", name: "Santos", road: "Via Anchieta", tint: "#c77700", cls: "avenida", line: [{ x: 452, z: 140 }, { x: 296, z: 140 }] },
        ],
        demand: [
          ...both("campinas", "sp", 8), ...both("campinas", "guarulhos", 5), ...both("campinas", "osasco", 4), ...both("fernao", "sp", 5), ...both("fernao", "guarulhos", 4),
          ...both("santos", "sp", 9), ...both("santos", "guarulhos", 4), ...both("regis", "sp", 5), ...both("regis", "osasco", 4),
        ],
        blocks: [
          { x: -180, z: -40, r: 20, look: "casas" }, { x: 130, z: -24, r: 20, look: "casas" }, { x: 60, z: -190, r: 21, look: "campo" },
          { x: 170, z: 175, r: 20, look: "casas" }, { x: 40, z: 130, r: 21, look: "campo" }, { x: -230, z: -170, r: 20, look: "casas" },
        ],
        streets: [
          ...grid([-216, -178, -102, -64], -332, -256, [-256, -294, -332], -216, -64),
          ...grid([366, 404, 442], 64, 216, [64, 102, 178, 216], 366, 442),
        ],
      },
    },
    streets: [
      // São Paulo, ao sul.
      ...grid([-150, -110, -70, 10, 50, 90, 130], 134, 246, [134, 172, 210, 246], -150, 130),
      // Guarulhos, a nordeste.
      ...grid([184, 222, 260], -196, -112, [-196, -154, -112], 184, 260),
      { from: { x: 222, z: -112 }, to: { x: 222, z: -69 } },
    ],
    seed: 11,
  },
] as Level[]).map(sized);
