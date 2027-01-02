// Linhas de trem no nível do chão: onde a via cruza o trilho há cancela, e os carros esperam o trem passar.
// A via também pode passar por cima (elevado) ou por baixo (túnel), sem esperar ninguém.
import type { Path } from "./geo";

export const RAIL = {
  /** Meia largura do leito. */
  half: 3,
  /** Comprimento do trem e velocidade dele, em m e m/s. */
  len: 82,
  speed: 17,
  /** Segundos que a cancela fecha antes de o trem chegar. */
  warn: 3.5,
  /** Distância mínima entre o trilho e uma ponta de via ou cruzamento. */
  clear: 28,
  /** Do meio do leito até a linha em que o carro para. */
  stop: 5,
};
/** `every`: segundos entre um trem e o seguinte; `first`: quando o primeiro entra no mapa. */
export type RailLine = { line: { x: number; z: number }[]; every: number; first: number };

/** Onde está a frente de cada trem que ainda toca a linha, ou está para entrar nela. */
export function trainsAt({ every, first }: RailLine, length: number, t: number) {
  const out: number[] = [];
  for (let k = Math.max(0, Math.floor((t - first + RAIL.warn) / every)); k >= 0; k--) {
    const front = (t - first - k * every) * RAIL.speed;
    if (front - RAIL.len > length) break;
    if (front > -RAIL.warn * RAIL.speed) out.push(front);
  }
  return out;
}

/** A cancela do ponto `at` da linha está fechada? */
export function closedAt(rail: RailLine, path: Path, at: number, t: number) {
  return trainsAt(rail, path.length, t).some((front) => front + RAIL.warn * RAIL.speed >= at - RAIL.stop && front - RAIL.len <= at + RAIL.stop);
}
