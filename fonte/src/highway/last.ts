// A última partida aberta, guardada para o botão "Continuar partida" da tela de início.
// A obra em si já é salva por mapa; aqui fica só qual era, e o dia de pico escolhido.
export type Last = { mode: string; mission?: string; map?: string; day: string };

const KEY = "highway:ultima";

export function readLast(): Last | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

export function writeLast(last: Last) {
  try {
    localStorage.setItem(KEY, JSON.stringify(last));
  } catch {
    // Sem armazenamento: não há o que continuar depois.
  }
}
