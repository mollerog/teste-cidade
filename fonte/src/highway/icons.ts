import type { Cls, Height } from "./levels";
import { isFast, SPEC } from "./net";

const svg = (w: number, h: number, body: string) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;

/** A via vista de cima, com as faixas e os sentidos de verdade. */
export function roadIcon(cls: Cls) {
  const { lanes: [go, back], median } = SPEC[cls];
  const lane = 8;
  const mid = median ? 5 : 0;
  const h = (go + back) * lane + mid;
  const y0 = (40 - h) / 2;
  const at = (i: number) => y0 + i * lane + (i >= back && back ? mid : 0);
  const arrow = (y: number, dir: number) => {
    const x = dir > 0 ? 42 : 22;
    return `<path d="M${x - dir * 15} ${y}h${dir * 10}" stroke="#fff" stroke-width="1.6"/><path d="M${x} ${y}l${-dir * 5} -2.6v5.2z" fill="#fff"/>`;
  };
  let s = `<rect x="2" y="${y0 - 3}" width="60" height="${h + 6}" rx="3" fill="#cbbfa8"/><rect x="2" y="${y0}" width="60" height="${h}" fill="${isFast(cls) ? "#343a42" : "#50545a"}"/>`;
  if (mid) s += `<rect x="2" y="${y0 + back * lane + 0.5}" width="60" height="4" fill="${isFast(cls) ? "#f0e9da" : "#7fb04a"}"/>`;
  for (let i = 0; i < go + back; i++) {
    s += arrow(at(i) + lane / 2, i < back ? -1 : 1);
    if (!i || (i === back && mid)) continue;
    s += i === back
      ? `<path d="M2 ${at(i)}h60" stroke="#f0b62e" stroke-width="1.4"/>`
      : `<path d="M2 ${at(i)}h60" stroke="#fff" stroke-width="1" stroke-dasharray="5 4"/>`;
  }
  return svg(64, 40, s);
}

/** Corte do terreno com a via na altura escolhida. */
export function heightIcon(h: Height) {
  const ground = 22;
  let s = `<path d="M0 ${ground}h34v22H0z" fill="#b98a5e"/><path d="M0 ${ground}h34v3H0z" fill="#7f9a4c"/>`;
  const y = ground - h * 6;
  if (h > 0) s += `<path d="M9 ${y}v${h * 6}M25 ${y}v${h * 6}" stroke="#8d8678" stroke-width="3"/>`;
  if (h < 0) s += `<path d="M9 ${y + 2}v-4a8 6 0 0 1 16 0v4z" fill="#2a2320"/>`;
  s += `<rect x="${h < 0 ? 10 : 4}" y="${y - (h < 0 ? 0 : 2)}" width="${h < 0 ? 14 : 26}" height="3.5" rx="1" fill="#23302f"/>`;
  return svg(34, 44, s);
}

const line = (d: string, extra = "") => svg(26, 26, `<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</g>${extra}`);
const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`;
export const ICON = {
  reta: line('<path d="M5 21L21 5"/>', dot(5, 21) + dot(21, 5)),
  curva: line('<path d="M5 21C5 10 21 16 21 5"/>', dot(5, 21) + dot(21, 5)),
  arco: line('<path d="M5 21Q5 5 21 5"/><path d="M5 5h.1" stroke-width="4"/>', dot(5, 21) + dot(21, 5)),
  rotatoria: line('<circle cx="13" cy="13" r="7.5"/><path d="M13 5.5l3.5-3M13 5.5l3.5 3" stroke-width="2"/>'),
  trocar: line('<path d="M4 9h15l-4-4M22 17H7l4 4"/>'),
  demolir: line('<path d="M6 6l14 14M20 6L6 20"/>'),
  desfazer: line('<path d="M5 10h11a5 5 0 0 1 0 10h-5M9 5l-5 5 5 5"/>'),
  ligar: line('<path d="M3 17h20M13 17V5"/>', dot(13, 17)),
  guias: line('<path d="M4 22l7-7"/><path d="M14 12l2-2M19 7l3-3"/>', dot(11, 15)),
  angulo: line('<path d="M5 21h16M5 21L17 6M14 21a10 10 0 0 0-3-7"/>'),
  grade: line('<path d="M9 4v18M17 4v18M4 9h18M4 17h18" stroke-width="1.8"/>'),
  emendar: line('<path d="M4 20L10 9l6 9 6-12"/>'),
};
