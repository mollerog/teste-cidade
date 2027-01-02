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
  blocks: { x: number; z: number; r: number; look: "casas" | "campo" }[];
  streets: Street[];
  seed: number;
};

/** Modo escolhido no menu inicial; o endereço (#carreira, #sandbox) vale mais. */
export const MODE_KEY = "highway:modo";
const chosenMode = () => {
  if (typeof location === "undefined") return "";
  if (/^#(carreira|sandbox)$/.test(location.hash)) return location.hash.slice(1);
  try {
    return sessionStorage.getItem(MODE_KEY) ?? "";
  } catch {
    return "";
  }
};
export const PLAY = chosenMode();
const FREE = PLAY === "sandbox";

/** Metade da área onde se pode construir e metade do cenário, em metros. */
export const BUILD = FREE ? { x: 320, z: 230 } : { x: 160, z: 115 };
export const WORLD = FREE ? { x: 335, z: 245 } : { x: 340, z: 260 };

const grid = (xs: number[], z0: number, z1: number, zs: number[], x0: number, x1: number): Street[] => [
  ...xs.map((x) => ({ from: { x, z: z0 }, to: { x, z: z1 } })),
  ...zs.map((z) => ({ from: { x: x0, z }, to: { x: x1, z } })),
];

export const LEVELS: Level[] = [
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
        id: "guarulhos", name: "Guarulhos", road: "Via Dutra", tint: "#1d5fa8", cls: "rodovia",
        line: [{ x: 292, z: -74 }, { x: 136, z: -62 }],
      },
      {
        id: "osasco", name: "Osasco", road: "Rod. Castello Branco", tint: "#1f7a4d", cls: "rodovia",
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
      ["sp", "guarulhos", 13], ["guarulhos", "sp", 13],
      ["sp", "osasco", 11], ["osasco", "sp", 11],
      ["osasco", "guarulhos", 10], ["guarulhos", "osasco", 10],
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
    streets: [
      // São Paulo, ao sul.
      ...grid([-150, -110, -70, 10, 50, 90, 130], 134, 246, [134, 172, 210, 246], -150, 130),
      // Guarulhos, a nordeste.
      ...grid([184, 222, 260], -196, -112, [-196, -154, -112], 184, 260),
      { from: { x: 222, z: -112 }, to: { x: 222, z: -69 } },
    ],
    seed: 11,
  },
];
