import type { Cls, Height } from "./levels";
import { isFast, SPEC } from "./net";

const svg = (w: number, h: number, body: string) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;

/** A via vista de cima, com as faixas e os sentidos de verdade. */
export function roadIcon(cls: Cls) {
  const { lanes: [go, back], median } = SPEC[cls];
  const mid = median ? 5 : 0;
  // Via larga aperta as faixas para caber no mesmo desenho.
  const lane = Math.min(8, (34 - mid) / (go + back));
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

const SKY = "#cfeaf0", SOIL = "#c29468", DEEP = "#a87a52", GRASS = "#84a952", DECK = "#2b3536", PILLAR = "#a8a294";

/** Corte do terreno com a via na altura escolhida. */
export function heightIcon(h: Height) {
  const ground = 24;
  const y = ground - h * 6;
  let s = `<path d="M0 7a7 7 0 0 1 7-7h20a7 7 0 0 1 7 7v17H0z" fill="${SKY}"/><path d="M0 ${ground}h34v13a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="${SOIL}"/><path d="M0 36h34v1a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="${DEEP}"/><path d="M0 ${ground}h34v3H0z" fill="${GRASS}"/>`;
  if (h > 0) s += [8, 23].map((x) => `<rect x="${x}" y="${y}" width="3" height="${h * 6 + 1}" rx="1" fill="${PILLAR}"/>`).join("");
  if (h < 0) s += `<path d="M8 ${y + 3}v-4a9 7 0 0 1 18 0v4z" fill="#33271f" stroke="#e9dcc6" stroke-width="1.4"/>`;
  const [x, w] = h < 0 ? [10, 14] : [3, 28];
  const top = h < 0 ? y : y - 2.5;
  s += `<rect x="${x}" y="${top}" width="${w}" height="4" rx="2" fill="${DECK}"/><path d="M${x + 3} ${top + 2}h${w - 6}" stroke="#ffd45c" stroke-width="1" stroke-dasharray="3 2.5"/>`;
  return svg(34, 44, s);
}

/** Perfil da menor via do nível, na mesma escala de comprimento em todos eles. */
export function profileIcon(h: Height, ramp: number, span: number, rise: number) {
  const height = 92;
  // A ponte mais comprida não cabe no desenho: encolhe só na horizontal.
  const fit = Math.min(1, 276 / span);
  [ramp, span] = [ramp * fit, span * fit];
  const ground = h < 0 ? 30 : 66;
  const [x0, x1] = [150 - span / 2, 150 + span / 2];
  const y = ground - rise * h * 2.4;
  const slope = (a: number, b: number, from: number, to: number) => `C${a + (b - a) * 0.5} ${from} ${a + (b - a) * 0.5} ${to} ${b} ${to}`;
  const road = `M${x0} ${ground}${slope(x0, x0 + ramp, ground, y)}H${x1 - ramp}${slope(x1 - ramp, x1, y, ground)}`;
  let s = `<path d="M0 0h300v${ground}H0z" fill="${SKY}"/><path d="M0 ${ground}h300v${height - ground}H0z" fill="${SOIL}"/><path d="M0 ${height - 12}h300v12H0z" fill="${DEEP}"/><path d="M0 ${ground}h300v4H0z" fill="${GRASS}"/>`;
  if (h > 0) for (const x of [x0 + ramp * 0.75, 150, x1 - ramp * 0.75]) {
    const top = x === 150 ? y : y + (ground - y) * 0.2;
    s += `<rect x="${x - 2.5}" y="${top}" width="5" height="${ground - top}" rx="1.5" fill="${PILLAR}"/>`;
  }
  if (h < 0) s += `<path d="${road}" fill="none" stroke="#4a372a" stroke-width="13" stroke-linecap="round"/>`;
  s += `<path d="${road}" fill="none" stroke="${DECK}" stroke-width="6" stroke-linecap="round"/><path d="${road}" fill="none" stroke="#ffd45c" stroke-width="1.2" stroke-dasharray="5 5"/>`;
  // Cota da altura, no meio do trecho.
  s += `<path d="M150 ${ground}V${y}M146 ${ground}h8" stroke="#e85d1a" stroke-width="1.6" stroke-dasharray="3 2"/>`;
  s += [x0 + ramp, x1 - ramp].map((x) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#e85d1a" stroke="#fff" stroke-width="1.5"/>`).join("");
  return svg(300, height, s);
}

/** Ladrilho do Cenário: um pedaço de chão com o que o pincel põe nele. */
export function sceneIcon(brush: "cidade" | "rodovia" | "rio" | "arvores" | "apagar") {
  const ground = `<rect width="44" height="32" rx="7" fill="${SKY}"/><path d="M0 20h44v5a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="${GRASS}"/>`;
  const tower = (x: number, y: number, w: number, tint: string) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${24 - y}" rx="1" fill="${tint}"/><path d="M${x + 2} ${y + 3}h${w - 4}M${x + 2} ${y + 7}h${w - 4}" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 1.5"/>`;
  const tree = (x: number, y: number, r: number, tint: string) => `<path d="M${x} ${y}v${r + 3}" stroke="#6b4a2f" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r}" fill="${tint}"/>`;
  const art = {
    cidade: tower(8, 11, 9, "#b9603f") + tower(18, 5, 10, "#4f7090") + tower(29, 14, 8, "#d79a3c"),
    rodovia: `<path d="M19 14h6l11 18H8z" fill="${DECK}"/><path d="M22 16v3M22 22v4M22 29v3" stroke="#ffd45c" stroke-width="1.4"/><rect x="5" y="4" width="16" height="9" rx="1.5" fill="#0c5f3b" stroke="#fff"/><path d="M8 8.500h10M13 13v8" stroke="#fff" stroke-width="1.2"/>`,
    rio: `<path d="M17 20h12c-2 4-12 5-6 12H8c-3-7 11-7 9-12z" fill="#4d9fc0"/><path d="M17 25h6M14 29h6" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`,
    arvores: tree(12, 17, 6, "#3f7d3a") + tree(32, 18, 5, "#4d8a3c") + tree(22, 12, 7.500, "#e2a62c"),
    apagar: `<g opacity="0.45">${tower(16, 8, 12, "#5d665f")}</g><circle cx="22" cy="16" r="10" fill="#b3261e" stroke="#fff" stroke-width="1.6"/><path d="M18 12l8 8M26 12l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
  }[brush];
  return svg(44, 32, ground + art);
}

const line = (d: string, extra = "") => svg(26, 26, `<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</g>${extra}`);
const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`;
export const ICON = {
  reta: line('<path d="M5 21L21 5"/>', dot(5, 21) + dot(21, 5)),
  curva: line('<path d="M5 21C5 10 21 16 21 5"/>', dot(5, 21) + dot(21, 5)),
  arco: line('<path d="M5 21Q5 5 21 5"/><path d="M5 5h.1" stroke-width="4"/>', dot(5, 21) + dot(21, 5)),
  rotatoria: line('<circle cx="13" cy="13" r="7.5"/><path d="M13 5.5l3.5-3M13 5.5l3.5 3" stroke-width="2"/>'),
  trocar: line('<path d="M4 9h15l-4-4M22 17H7l4 4"/>'),
  cena: line('<path d="M3 20l6-10 4 6 3-4 5 8z"/>'),
  cidade: line('<path d="M4 21V9h7v12M11 21V4h8v17M2 21h20M14 8h2M14 12h2M14 16h2"/>'),
  rio: line('<path d="M3 8c4-4 6 4 9 0s6 4 9 0M3 16c4-4 6 4 9 0s6 4 9 0"/>'),
  arvores: line('<path d="M12 21v-7M12 3l6 11H6z"/>'),
  demolir: line('<path d="M6 6l14 14M20 6L6 20"/>'),
  transito: line('<path d="M5 17v-4l2.500-6h11l2.500 6v4zM5 13h16M7 17v3M19 17v3"/>'),
  mapas: line('<path d="M4 7l6-3 6 3 6-3v15l-6 3-6-3-6 3zM10 4v15M16 7v15"/>'),
  desfazer: line('<path d="M5 10h11a5 5 0 0 1 0 10h-5M9 5l-5 5 5 5"/>'),
  refazer: line('<path d="M21 10H10a5 5 0 0 0 0 10h5M17 5l5 5-5 5"/>'),
  ligar: line('<path d="M3 17h20M13 17V5"/>', dot(13, 17)),
  guias: line('<path d="M4 22l7-7"/><path d="M14 12l2-2M19 7l3-3"/>', dot(11, 15)),
  angulo: line('<path d="M5 21h16M5 21L17 6M14 21a10 10 0 0 0-3-7"/>'),
  grade: line('<path d="M9 4v18M17 4v18M4 9h18M4 17h18" stroke-width="1.8"/>'),
  emendar: line('<path d="M4 20L10 9l6 9 6-12"/>'),
  construir: line('<path d="M8 22L11 4M18 22L15 4M13 6v2M13 12v2.5M13 18.5v3"/>'),
  faixas: line('<path d="M5 4v18M13 4v3M13 11.5v3M13 19v3"/><path d="M17.5 13h6M20.5 10v6" stroke-width="2"/>'),
  menosFaixa: line('<path d="M5 4v18M13 4v3M13 11.5v3M13 19v3"/><path d="M17.5 13h6" stroke-width="2"/>'),
  copiar: line('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 10v9a2 2 0 0 1-2 2H9"/>'),
  girarE: line('<path d="M6 10a8 8 0 1 1-1 6M6 4v6h6"/>'),
  girarD: line('<path d="M20 10a8 8 0 1 0 1 6M20 4v6h-6"/>'),
  espelharX: line('<path d="M13 4v18" stroke-dasharray="3 4"/><path d="M9 8l-6 10h6zM17 8l6 10h-6z" stroke-width="2"/>'),
  espelharZ: line('<path d="M4 13h18" stroke-dasharray="3 4"/><path d="M8 9l10-6v6zM8 17l10 6v-6z" stroke-width="2"/>'),
  trecho: line('<path d="M3 13h5M18 13h5"/><path d="M11 10l4 6M15 10l-4 6" stroke-width="2"/>'),
  inteira: line('<path d="M3 13h20" stroke-dasharray="4 4"/><path d="M9 7l8 12M17 7L9 19"/>'),
  manter: line('<path d="M7 22V5M4 8l3-3 3 3M19 22V5M16 8l3-3 3 3"/>'),
  retorno: line('<path d="M8 22V10a5 5 0 0 1 10 0v8M14.5 15l3.500 3.500 3.500-3.500"/>'),
  padrao: line('<path d="M5 9a9 9 0 1 1-1 6M5 4v5h5"/>'),
  cortar: line('<path d="M10 16l-3 3a4 4 0 0 1-5-5l3-3M16 10l3-3a4 4 0 0 1 5 5l-3 3M7 5l2 3M19 21l-2-3"/>'),
  rotas: line('<path d="M13 22v-7M13 15C13 9 6 11 6 4M13 15c0-6 7-4 7-11M3.500 6.500L6 4l2.500 2.500M17.500 6.500L20 4l2.500 2.500" stroke-width="2"/>'),
  regras: line('<path d="M3 5h20L13 22z"/>'),
  sinal: line('<rect x="8" y="3" width="10" height="20" rx="3"/>', dot(13, 7.5).replace('r="3"', 'r="1.9"') + dot(13, 13).replace('r="3"', 'r="1.9"') + dot(13, 18.5).replace('r="3"', 'r="1.9"')),
  principal: line('<path d="M4 8h15l-4-4M22 18H7l4 4"/>'),
  confirmar: line('<path d="M5 14l5.500 5.500L21 7"/>'),
  fechar: line('<path d="M7 7l12 12M19 7L7 19"/>'),
  trevo: line('<path d="M13 3v20M3 13h20"/><path d="M13 6c4 0 7 3 7 7M13 20c-4 0-7-3-7-7" stroke-width="1.8"/>'),
};

export const TURN_ICON = {
  esquerda: line('<path d="M19 22v-8a5 5 0 0 0-5-5H5M9 5L5 9l4 4"/>'),
  reto: line('<path d="M13 22V5M8 10l5-5 5 5"/>'),
  direita: line('<path d="M7 22v-8a5 5 0 0 1 5-5h9M17 5l4 4-4 4"/>'),
};

/** Placas clicáveis do cruzamento. */
export const SIGNS = {
  segue: svg(40, 40, '<circle cx="20" cy="20" r="17" fill="#1f8a5b" stroke="#fff" stroke-width="3"/><path d="M20 29V12M13 18.500l7-7 7 7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'),
  cede: svg(40, 40, '<path d="M3.500 6h33L20 35.500z" fill="#fff" stroke="#c8281e" stroke-width="5" stroke-linejoin="round"/>'),
  para: svg(40, 40, '<path d="M13 3h14l10 10v14L27 37H13L3 27V13z" fill="#c8281e" stroke="#fff" stroke-width="2.500"/><text x="20" y="24" text-anchor="middle" font-size="10.500" font-weight="700" fill="#fff" font-family="Outfit, Arial, sans-serif">PARE</text>'),
  livre: svg(40, 40, '<circle cx="20" cy="20" r="16" fill="#fffaf0" stroke="#5d665f" stroke-width="3" stroke-dasharray="6 4"/><path d="M20 13v14M13 20h14" stroke="#5d665f" stroke-width="3" stroke-linecap="round"/>'),
  luz: svg(40, 40, '<rect x="11" y="2" width="18" height="36" rx="6" fill="#23292a" stroke="#fff" stroke-width="2"/><circle cx="20" cy="10" r="4" fill="#ff5b47"/><circle cx="20" cy="20" r="4" fill="#ffc531"/><circle cx="20" cy="30" r="4" fill="#3ddc84"/>'),
  solto: svg(40, 40, '<rect x="3" y="7" width="34" height="26" rx="4" fill="#fff" stroke="#1c7a52" stroke-width="3"/><text x="20" y="24" text-anchor="middle" font-size="10" font-weight="700" fill="#14613a" font-family="Outfit, Arial, sans-serif">LIVRE</text>'),
  misto: svg(40, 40, '<circle cx="20" cy="20" r="17" fill="#fffaf0" stroke="#23302f" stroke-width="3"/><circle cx="14" cy="20" r="5" fill="#1f8a5b"/><circle cx="26" cy="20" r="5" fill="#c8281e"/>'),
};
