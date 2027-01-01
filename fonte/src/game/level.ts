import type { Pt } from "./geom";

export type PlaceId = "ipe" | "olaria" | "enseada";
export type RoadClass = "street" | "avenue";

export type Place = {
  id: PlaceId;
  name: string;
  x: number;
  y: number;
  tint: string;
  roof: string;
};

export type Stub = {
  placeId: PlaceId;
  cls: RoadClass;
  pts: Pt[];
};

export type Level = {
  id: string;
  title: string;
  brief: string;
  budget: number;
  peakSeconds: number;
  graceSeconds: number;
  failHold: number;
  places: Place[];
  stubs: Stub[];
};

export const LEVEL: Level = {
  id: "vao-do-riacho",
  title: "Vão do riacho",
  brief:
    "Ipê, Olaria e Enseada já têm um pedaço de via. O riacho corta o caminho até Enseada. Leia o pedido, desenhe a malha e só então solte o trânsito. Ligue as três pontas e atravesse a água.",
  budget: 2800,
  peakSeconds: 80,
  graceSeconds: 16,
  failHold: 18,
  places: [
    { id: "ipe", name: "Ipê", x: 148, y: 168, tint: "#c46a45", roof: "#8d3f2c" },
    { id: "olaria", name: "Olaria", x: 168, y: 592, tint: "#c4923a", roof: "#8a6230" },
    { id: "enseada", name: "Enseada", x: 1048, y: 358, tint: "#3d7a86", roof: "#2a5560" },
  ],
  stubs: [
    {
      placeId: "ipe",
      cls: "avenue",
      pts: [
        { x: 208, y: 188 },
        { x: 302, y: 208 },
        { x: 392, y: 226 },
      ],
    },
    {
      placeId: "olaria",
      cls: "street",
      pts: [
        { x: 228, y: 558 },
        { x: 322, y: 542 },
        { x: 414, y: 530 },
      ],
    },
    {
      placeId: "enseada",
      cls: "avenue",
      pts: [
        { x: 988, y: 370 },
        { x: 904, y: 366 },
        { x: 818, y: 362 },
      ],
    },
  ],
};

export const CLASS_INFO: Record<
  RoadClass,
  { label: string; rate: number; speed: number; lanes: number; width: number }
> = {
  street: { label: "Rua", rate: 3.2, speed: 70, lanes: 1, width: 22 },
  avenue: { label: "Avenida", rate: 6.4, speed: 102, lanes: 2, width: 34 },
};

export const HEIGHTS = [
  { elev: -1, label: "Túnel", mult: 2.7 },
  { elev: 0, label: "Solo", mult: 1 },
  { elev: 1, label: "Ponte", mult: 2.15 },
] as const;
