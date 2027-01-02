/** Mapas salvos do Sandbox. Cada um tem as próprias chaves; o primeiro usa as de quando só havia um. */
export type MapInfo = { id: string; name: string };

const LIST = "highway:sandbox:mapas";
/** Mapa desta aba: outra aba pode estar com outro aberto. */
const OPEN = "highway:sandbox:aberto";
const FIRST: MapInfo = { id: "1", name: "Mapa 1" };

const keysOf = (id: string) => {
  const base = id === FIRST.id ? "highway:sandbox" : `highway:sandbox:${id}`;
  return { scene: `${base}:cena`, roads: `${base}:1` };
};

function read(): { open: string; maps: MapInfo[] } {
  try {
    const list = JSON.parse(localStorage.getItem(LIST) ?? "null");
    if (list?.maps?.length) return list;
  } catch {
    // Sem armazenamento: só o mapa da tela.
  }
  return { open: FIRST.id, maps: [FIRST] };
}
const write = (list: { open: string; maps: MapInfo[] }) => localStorage.setItem(LIST, JSON.stringify(list));

function findOpen() {
  const { open, maps } = read();
  let id = open;
  try {
    id = sessionStorage.getItem(OPEN) ?? open;
  } catch {
    // Vale o último aberto.
  }
  if (!maps.some((m) => m.id === id)) id = maps[0].id;
  try {
    sessionStorage.setItem(OPEN, id);
  } catch {
    // Idem.
  }
  return id;
}
/** O mapa aberto nesta aba, do carregamento da página até o próximo. */
export const OPEN_MAP = findOpen();
export const KEYS = keysOf(OPEN_MAP);

export const listMaps = () => read().maps;
/** O que está gravado de um mapa: o cenário e as vias. */
export const readMap = (id: string) => {
  const k = keysOf(id);
  return { scene: JSON.parse(localStorage.getItem(k.scene) ?? "{}"), roads: JSON.parse(localStorage.getItem(k.roads) ?? "{}") };
};

// As funções abaixo lançam erro se o navegador não deixar gravar, sem deixar nada pela metade.

/** Vale a partir do próximo carregamento da página. */
export function openMap(id: string) {
  sessionStorage.setItem(OPEN, id);
  write({ ...read(), open: id });
}

/** Cria um mapa vazio ou, com `from`, uma cópia de outro; devolve o que criou. */
export function addMap(from?: MapInfo): MapInfo {
  const list = read();
  const taken = (name: string) => list.maps.some((m) => m.name === name);
  const numbered = (name: (i: number) => string, i: number): string => (taken(name(i)) ? numbered(name, i + 1) : name(i));
  const made: MapInfo = {
    id: Date.now().toString(36),
    name: from ? numbered((i) => `${from.name} (cópia${i > 1 ? ` ${i}` : ""})`, 1) : numbered((i) => `Mapa ${i}`, 1),
  };
  const to = keysOf(made.id);
  try {
    if (from) {
      const old = keysOf(from.id);
      for (const k of ["scene", "roads"] as const) {
        const data = localStorage.getItem(old[k]);
        if (data !== null) localStorage.setItem(to[k], data);
      }
    }
    write({ ...list, maps: [...list.maps, made] });
  } catch (error) {
    for (const k of Object.values(to)) localStorage.removeItem(k);
    throw error;
  }
  return made;
}

export function renameMap(id: string, name: string) {
  const list = read();
  write({ ...list, maps: list.maps.map((m) => (m.id === id ? { ...m, name } : m)) });
}

export function removeMap(id: string) {
  const list = read();
  write({ ...list, maps: list.maps.filter((m) => m.id !== id) });
  for (const k of Object.values(keysOf(id))) localStorage.removeItem(k);
}
