/** O sol de cada fase: cor, altura e lado, a luz que vem do céu e o tom das nuvens. */
export type Light = {
  sun: string;
  power: number;
  /** De onde o sol bate, em metros, no mapa pequeno: x para leste, y para cima, z para sul. */
  from: [number, number, number];
  sky: string;
  ground: string;
  fill: number;
  clouds: string;
  exposure: number;
};

/** Sol nascendo do leste, rosado, com um leve véu frio. */
const MANHA: Light = { sun: "#ffd3b5", power: 3, from: [330, 205, -125], sky: "#d3e2f6", ground: "#676650", fill: 1.9, clouds: "#e4eaf0", exposure: 0.97 };
/** Sol alto e quase branco, sombras curtas. */
const MEIO_DIA: Light = { sun: "#fff6e8", power: 3.3, from: [-170, 370, -110], sky: "#cfe4fb", ground: "#6f6d4c", fill: 1.85, clouds: "#eceeec", exposure: 0.97 };
/** Meio da tarde, dourado. */
const TARDE: Light = { sun: "#ffe6bd", power: 3.2, from: [-260, 265, -165], sky: "#cfe2f5", ground: "#6f6a48", fill: 1.75, clouds: "#e9ebe8", exposure: 0.95 };
/** Fim de tarde: sol baixo e alaranjado, sombras compridas e azuladas. */
const LARANJA: Light = { sun: "#ffa659", power: 4.5, from: [-340, 210, -115], sky: "#c3c4e8", ground: "#8a6a52", fill: 2.1, clouds: "#f3dcc6", exposure: 1.08 };

/** Cada dia de pico tem o seu sol; o mais pesado de cada missão cai quase sempre no fim da tarde. */
const DAYS: Record<string, Light> = {
  // Grande São Paulo
  domingo: MEIO_DIA, util: MANHA, feriado: LARANJA,
  // Serra do Mar
  comum: MANHA, sexta: MEIO_DIA, feriadao: LARANJA,
  // Baixada Santista
  inverno: TARDE, verao: MEIO_DIA, reveillon: LARANJA,
  // Brasília
  recesso: MEIO_DIA, expediente: MANHA, posse: LARANJA,
  // Pantanal
  vazante: MANHA, safra: TARDE, pesca: LARANJA,
};

export const lightFor = (day: string) => DAYS[day] ?? TARDE;
