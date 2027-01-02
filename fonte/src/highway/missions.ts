import { both, BUILD, grid, HARDNESS, LEVELS, PUSH, sized, WORLD, type Level } from "./levels";

/** Missão escolhida no menu, pelo nome dela sem a dificuldade; o endereço (#facil/serra-do-mar) vale mais. */
export const MISSION_KEY = "highway:missao";

const K = { x: BUILD.x / 160, z: BUILD.z / 115 };

// ---- Serra do Mar ----
/** A garganta entre os dois lados da serra tem a mesma largura em qualquer mapa: cabe uma via de 2 + 2. */
const PASS = { x: -22 * K.x, half: 9 };
const RIDGE = 30 * Math.sqrt(K.z);
const ridges: Level["ridges"] = [
  { line: [{ x: -WORLD.x - 40, z: 14 * K.z }, { x: -110 * K.x, z: 6 * K.z }, { x: PASS.x - PASS.half - RIDGE, z: 0 }], width: RIDGE * 2, height: 34 },
  { line: [{ x: PASS.x + PASS.half + RIDGE, z: 0 }, { x: 100 * K.x, z: -6 * K.z }, { x: WORLD.x + 40, z: -14 * K.z }], width: RIDGE * 2, height: 38 },
];

const serra: Level = {
  ...sized({
    id: "serra-do-mar",
    title: "Serra do Mar",
    brief: "A serra separa o planalto do litoral. Na garganta só cabe uma via de 2 + 2; no resto, só túnel. Ligue São Bernardo, Mogi, Cubatão e Bertioga.",
    budget: 9000,
    peak: 180,
    places: [
      { id: "saobernardo", name: "São Bernardo", road: "Via Anchieta", tint: "#8a4fa3", cls: "rodovia", line: [{ x: -292, z: -88 }, { x: -136, z: -76 }] },
      { id: "mogi", name: "Mogi das Cruzes", road: "Rod. Mogi-Bertioga", tint: "#1d5fa8", cls: "avenida", line: [{ x: 292, z: -90 }, { x: 136, z: -78 }] },
      { id: "cubatao", name: "Cubatão", road: "Rod. Cônego Rangoni", tint: "#b3261e", cls: "rodovia", line: [{ x: -292, z: 92 }, { x: -136, z: 78 }] },
      { id: "bertioga", name: "Bertioga", road: "Rio-Santos", tint: "#00838f", cls: "avenida", line: [{ x: 292, z: 90 }, { x: 136, z: 76 }] },
    ],
    // Sem rio, a linha fica longe de tudo.
    river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: [...both("saobernardo", "cubatao", 11), ...both("mogi", "bertioga", 7), ...both("saobernardo", "bertioga", 5), ...both("mogi", "cubatao", 5)],
    days: [
      { id: "comum", name: "Dia comum", load: 0.8, wait: 12 },
      { id: "sexta", name: "Sexta de sol", load: 1.3, wait: 20 },
      { id: "feriadao", name: "Descida do feriadão", load: 1.7, wait: 22 },
    ],
    blocks: [{ x: 20, z: -94, r: 20, look: "casas" }, { x: 24, z: 95, r: 19, look: "campo" }],
    streets: [
      ...grid([-140, -100, -60, -20, 20, 100], -246, -134, [-246, -210, -172, -134], -140, 100),
      ...grid([-100, -60, 20, 60, 100], 134, 212, [134, 172, 212], -100, 100),
    ],
    more: {
      medio: {
        brief: "A serra separa o planalto do litoral. Na garganta só cabe uma via de 2 + 2; no resto, só túnel. Agora a Imigrantes traz mais gente de fora para a praia.",
        budget: 16000,
        places: [{ id: "imigrantes", name: "Imigrantes", road: "Rodovia", tint: "#7d3c4f", cls: "rodovia", gate: true, line: [{ x: 86, z: -281 }, { x: 86, z: -137 }] }],
        demand: [...both("imigrantes", "cubatao", 5), ...both("imigrantes", "bertioga", 6)],
        blocks: [{ x: -110, z: 125, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "A serra separa o planalto do litoral. Na garganta só cabe uma via de 2 + 2; no resto, só túnel. São cinco cidades, mais a Imigrantes e a Ayrton Senna chegando de fora.",
        budget: 30000,
        places: [
          { id: "imigrantes", name: "Imigrantes", road: "Rodovia", tint: "#7d3c4f", cls: "rodovia", gate: true, line: [{ x: 120, z: -351 }, { x: 120, z: -207 }] },
          { id: "santos", name: "Santos", road: "Av. Nossa Sra. de Fátima", tint: "#c77700", cls: "avenida", line: [{ x: -120, z: 351 }, { x: -120, z: 207 }] },
          { id: "ayrton", name: "Ayrton Senna", road: "Rodovia", tint: "#39656b", cls: "rodovia", gate: true, line: [{ x: -160, z: -351 }, { x: -160, z: -207 }] },
        ],
        demand: [
          ...both("imigrantes", "cubatao", 3), ...both("imigrantes", "bertioga", 4), ...both("santos", "imigrantes", 6), ...both("santos", "saobernardo", 3),
          ...both("ayrton", "mogi", 5), ...both("ayrton", "cubatao", 2),
        ],
        blocks: [{ x: -230, z: -190, r: 20, look: "casas" }, { x: 130, z: 190, r: 20, look: "casas" }, { x: -200, z: 200, r: 21, look: "campo" }, { x: 230, z: -195, r: 20, look: "casas" }],
        streets: [],
      },
    },
    seed: 23,
  }),
  ridges,
  theme: "serra",
};

// ---- Baixada Santista ----
const santista: Level = {
  ...sized({
    id: "baixada-santista",
    title: "Baixada Santista",
    brief: "O canal do porto corta a Baixada no meio, e só uma travessia é permitida: ponte ou túnel. Ligue São Paulo, Santos, Guarujá e Bertioga por ela.",
    budget: 6000,
    peak: 180,
    places: [
      { id: "saopaulo", name: "São Paulo", road: "Via Anchieta", tint: "#b3261e", cls: "rodovia", line: [{ x: -90, z: -236 }, { x: -90, z: -92 }] },
      { id: "santos", name: "Santos", road: "Av. Portuária", tint: "#1f7a4d", cls: "avenida", line: [{ x: -292, z: 62 }, { x: -136, z: 54 }] },
      { id: "guaruja", name: "Guarujá", road: "Rod. Cônego Rangoni", tint: "#c77700", cls: "avenida", line: [{ x: 292, z: 64 }, { x: 136, z: 56 }] },
      { id: "bertioga", name: "Bertioga", road: "Rio-Santos", tint: "#00838f", cls: "rodovia", line: [{ x: 292, z: -72 }, { x: 136, z: -62 }] },
    ],
    river: {
      name: "Canal do Porto", width: 40,
      line: [{ x: 50, z: -300 }, { x: 34, z: -150 }, { x: 10, z: -70 }, { x: 18, z: 10 }, { x: 4, z: 80 }, { x: 14, z: 177 }, { x: 14, z: 300 }],
    },
    demand: [...both("saopaulo", "guaruja", 7), ...both("santos", "guaruja", 6), ...both("saopaulo", "santos", 8), ...both("santos", "bertioga", 4), ...both("bertioga", "guaruja", 6)],
    days: [
      { id: "inverno", name: "Baixa temporada", load: 0.8, wait: 14 },
      { id: "verao", name: "Fim de semana de verão", load: 1.3, wait: 19 },
      { id: "reveillon", name: "Réveillon", load: 1.7, wait: 21 },
    ],
    blocks: [{ x: -40, z: 84, r: 19, look: "porto" }, { x: 62, z: -44, r: 20, look: "casas" }, { x: -128, z: -20, r: 18, look: "casas" }],
    streets: [
      ...grid([-180, -140, -100, -60], 128, 164, [128, 164], -180, -60),
      ...grid([80, 120, 160, 200], 128, 164, [128, 164], 80, 200),
      ...grid([-300, -262, -224], 84, 128, [84, 128], -300, -224),
    ],
    more: {
      medio: {
        brief: "O canal do porto corta a Baixada no meio, e só uma travessia é permitida: ponte ou túnel. Agora a Manoel da Nóbrega traz mais gente de fora.",
        budget: 10000,
        places: [{ id: "nobrega", name: "Manoel da Nóbrega", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -362, z: -66 }, { x: -206, z: -60 }] }],
        demand: [...both("nobrega", "guaruja", 3), ...both("nobrega", "santos", 5)],
        blocks: [{ x: 176, z: 0, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "O canal do porto corta a Baixada no meio, e só duas travessias são permitidas: pontes ou túneis. São cinco cidades, mais a Imigrantes e a Mogi-Bertioga chegando de fora.",
        budget: 20000,
        places: [
          { id: "praiagrande", name: "Praia Grande", road: "Rod. Pe. Manoel da Nóbrega", tint: "#8a4fa3", cls: "avenida", line: [{ x: -452, z: -102 }, { x: -296, z: -96 }] },
          { id: "mogi", name: "Mogi-Bertioga", road: "Rodovia", tint: "#39656b", cls: "rodovia", gate: true, line: [{ x: 210, z: -351 }, { x: 210, z: -207 }] },
          { id: "imigrantes", name: "Imigrantes", road: "Rodovia", tint: "#7d3c4f", cls: "rodovia", gate: true, line: [{ x: -60, z: -351 }, { x: -60, z: -207 }] },
        ],
        demand: [
          ...both("praiagrande", "guaruja", 3), ...both("praiagrande", "santos", 5), ...both("mogi", "guaruja", 5), ...both("mogi", "santos", 3),
          ...both("imigrantes", "santos", 5), ...both("imigrantes", "guaruja", 3),
        ],
        blocks: [{ x: 250, z: 0, r: 20, look: "casas" }, { x: 130, z: -130, r: 20, look: "casas" }, { x: 130, z: 180, r: 21, look: "campo" }, { x: -210, z: 185, r: 20, look: "casas" }],
        streets: [],
      },
    },
    seed: 31,
  }),
  crossings: HARDNESS === "dificil" ? 2 : 1,
  // A praia acompanha a divisa da obra: daqui para o sul é mar.
  sea: 177 + PUSH.z,
  theme: "litoral",
};

/**
 * As missões da campanha, na ordem do menu. A dificuldade sobe em faixas de umas dez missões.
 * Nesta primeira faixa: 3 ou 4 cidades no fácil, 4 e uma rodovia de fora no médio, 5 e duas no difícil.
 * A faixa seguinte começa acima disso nos três tamanhos.
 */
export const MISSIONS: { id: string; challenge: string; level: Level }[] = [
  { id: "grande-sao-paulo", challenge: "Três cidades e o Tietê no meio", level: LEVELS[0] },
  { id: "serra-do-mar", challenge: "A serra só se atravessa por túnel", level: serra },
  { id: "baixada-santista", challenge: "Poucas travessias no canal do porto", level: santista },
];

/** Número da missão escolhida; sem escolha, ou com uma que não existe mais, vale a primeira. */
export function missionIndex() {
  const at = (id: string | null | undefined) => MISSIONS.findIndex((m) => m.id === id);
  let i = typeof location === "undefined" ? -1 : at(location.hash.split("/")[1]);
  try {
    if (i < 0) i = at(sessionStorage.getItem(MISSION_KEY));
  } catch {
    // Sem armazenamento: começa da primeira.
  }
  return Math.max(0, i);
}
