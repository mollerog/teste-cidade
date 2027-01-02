// As conferências das regras foram desenhadas sobre a Grande São Paulo de três vias de mão dupla.
import { LEVELS, type Level } from "../src/highway/levels";

const OLD = { sp: "avenida", guarulhos: "rodovia", osasco: "rodovia" } as const;
export const oldMap: Level = {
  ...LEVELS[0],
  places: LEVELS[0].places.map(({ back, ...p }) => ({ ...p, cls: OLD[p.id as keyof typeof OLD] ?? p.cls })),
  demand: LEVELS[0].demand.map(([a, b]) => {
    const pair = [a, b].sort().join();
    return [a, b, pair === "guarulhos,sp" ? 13 : pair === "osasco,sp" ? 11 : 10];
  }),
};
