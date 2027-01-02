import { both, BUILD, grid, HARDNESS, LEVELS, PUSH, sized, TUTORIAL, WORLD, type Level } from "./levels";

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
    budget: 9500,
    peak: 180,
    places: [
      { id: "saobernardo", name: "São Bernardo", road: "Via Anchieta", tint: "#8a4fa3", cls: "rodovia", line: [{ x: -292, z: -88 }, { x: -136, z: -76 }] },
      { id: "mogi", name: "Mogi das Cruzes", road: "Estr. das Varinhas", tint: "#1d5fa8", cls: "rua", line: [{ x: 292, z: -90 }, { x: 136, z: -78 }] },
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
    budget: 7200,
    peak: 180,
    places: [
      { id: "saopaulo", name: "São Paulo", road: "Via Anchieta", tint: "#b3261e", cls: "rodovia-unica", back: "rodovia-unica", line: [{ x: -90, z: -236 }, { x: -90, z: -92 }] },
      { id: "santos", name: "Santos", road: "Av. Portuária", tint: "#1f7a4d", cls: "avenida", line: [{ x: -292, z: 62 }, { x: -136, z: 54 }] },
      { id: "guaruja", name: "Guarujá", road: "Rod. Cônego Rangoni", tint: "#c77700", cls: "avenida", line: [{ x: 292, z: 64 }, { x: 136, z: 56 }] },
      { id: "bertioga", name: "Bertioga", road: "Estr. da Praia", tint: "#00838f", cls: "rua", line: [{ x: 292, z: -72 }, { x: 136, z: -62 }] },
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
          { id: "praiagrande", name: "Praia Grande", road: "Av. do Trabalhador", tint: "#8a4fa3", cls: "rua", line: [{ x: -452, z: -102 }, { x: -296, z: -96 }] },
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

// ---- Brasília ----
const brasilia: Level = {
  ...sized({
    id: "brasilia",
    title: "Brasília",
    brief: "Na capital não há semáforo: só preferência, pare, rotatória e trevo. O Lago Paranoá separa o Lago Sul. Ligue Taguatinga, Sobradinho, Gama e Lago Sul.",
    budget: 6000,
    peak: 180,
    places: [
      { id: "taguatinga", name: "Taguatinga", road: "Estrada Parque", tint: "#b3261e", cls: "rodovia", line: [{ x: -292, z: -40 }, { x: -136, z: -34 }] },
      { id: "sobradinho", name: "Sobradinho", road: "BR-020", tint: "#1d5fa8", cls: "avenida", line: [{ x: -40, z: -236 }, { x: -40, z: -92 }] },
      { id: "gama", name: "Gama", road: "BR-060", tint: "#1f7a4d", cls: "rodovia", line: [{ x: -40, z: 236 }, { x: -40, z: 92 }] },
      { id: "lagosul", name: "Lago Sul", road: "Estr. Dom Bosco", tint: "#8a4fa3", cls: "rua", line: [{ x: 292, z: 30 }, { x: 136, z: 28 }] },
    ],
    river: {
      name: "Lago Paranoá", width: 44,
      line: [{ x: 90, z: -300 }, { x: 78, z: -140 }, { x: 56, z: -50 }, { x: 72, z: 40 }, { x: 60, z: 130 }, { x: 76, z: 300 }],
    },
    demand: [...both("taguatinga", "gama", 6), ...both("taguatinga", "sobradinho", 5), ...both("sobradinho", "gama", 6), ...both("taguatinga", "lagosul", 5), ...both("sobradinho", "lagosul", 4), ...both("gama", "lagosul", 4)],
    days: [
      { id: "recesso", name: "Recesso", load: 0.8, wait: 16 },
      { id: "expediente", name: "Dia de expediente", load: 1.25, wait: 28 },
      { id: "posse", name: "Dia de posse", load: 1.6, wait: 30 },
    ],
    blocks: [{ x: -104, z: -78, r: 20, look: "casas" }, { x: -104, z: 70, r: 20, look: "casas" }, { x: 20, z: 88, r: 19, look: "campo" }],
    streets: [
      ...grid([-250, -210, -170, -130], 96, 168, [96, 132, 168], -250, -130),
      ...grid([-250, -210, -170, -130], -192, -120, [-192, -156, -120], -250, -130),
      ...grid([150, 190, 230, 270], 84, 156, [84, 120, 156], 150, 270),
    ],
    more: {
      medio: {
        brief: "Na capital não há semáforo: só preferência, pare, rotatória e trevo. Agora a BR-040 traz mais gente de fora.",
        budget: 10000,
        places: [{ id: "br040", name: "BR-040", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: -362, z: 74 }, { x: -206, z: 68 }] }],
        demand: [...both("br040", "sobradinho", 4), ...both("br040", "lagosul", 4), ...both("br040", "gama", 3)],
        blocks: [{ x: 160, z: -80, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "Na capital não há semáforo. São cinco cidades, com Planaltina, mais a BR-040 e a BR-050 chegando de fora.",
        budget: 18000,
        places: [
          { id: "planaltina", name: "Planaltina", road: "Estr. do Pipiripau", tint: "#c77700", cls: "rua", line: [{ x: 452, z: -110 }, { x: 296, z: -104 }] },
          { id: "br040", name: "BR-040", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: -452, z: 110 }, { x: -296, z: 104 }] },
          { id: "br050", name: "BR-050", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: 230, z: 351 }, { x: 230, z: 207 }] },
        ],
        demand: [...both("planaltina", "taguatinga", 3), ...both("planaltina", "gama", 3), ...both("br040", "sobradinho", 3), ...both("br040", "lagosul", 3), ...both("br050", "lagosul", 3), ...both("br050", "sobradinho", 3)],
        blocks: [{ x: -230, z: -150, r: 20, look: "casas" }, { x: 150, z: 150, r: 20, look: "casas" }, { x: 190, z: -180, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 41,
  }),
  noSignals: true,
  theme: "cerrado",
};

// ---- Pantanal ----
/** As áreas alagadas ficam no miolo e crescem com o mapa. */
const wet = [{ x: -52, z: -14, r: 40 }, { x: 58, z: -42, r: 34 }, { x: 44, z: 54, r: 32 }];
const grown = Math.sqrt(K.x * K.z);

const pantanal: Level = {
  ...sized({
    id: "pantanal",
    title: "Pantanal",
    brief: "A área alagada só se atravessa por viaduto: dê a volta em terra firme ou pague para passar por cima. Ligue Cuiabá, Corumbá, Campo Grande e Poconé.",
    budget: 7000,
    peak: 180,
    places: [
      { id: "cuiaba", name: "Cuiabá", road: "BR-163", tint: "#b3261e", cls: "rodovia", line: [{ x: -20, z: -236 }, { x: -20, z: -92 }] },
      { id: "corumba", name: "Corumbá", road: "BR-262", tint: "#1f7a4d", cls: "rodovia", line: [{ x: -292, z: 52 }, { x: -136, z: 48 }] },
      { id: "campogrande", name: "Campo Grande", road: "Av. Afonso Pena", tint: "#1d5fa8", cls: "avenida", line: [{ x: -30, z: 236 }, { x: -30, z: 92 }] },
      { id: "pocone", name: "Poconé", road: "Transpantaneira", tint: "#c77700", cls: "rua", line: [{ x: 292, z: 10 }, { x: 136, z: 10 }] },
    ],
    // Sem rio, a linha fica longe de tudo.
    river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: [...both("cuiaba", "campogrande", 8), ...both("corumba", "pocone", 5), ...both("cuiaba", "corumba", 5), ...both("campogrande", "pocone", 4), ...both("cuiaba", "pocone", 4), ...both("corumba", "campogrande", 4)],
    days: [
      { id: "vazante", name: "Vazante", load: 0.8, wait: 16 },
      { id: "safra", name: "Safra de soja", load: 1.25, wait: 22 },
      { id: "pesca", name: "Temporada de pesca", load: 1.6, wait: 24 },
    ],
    blocks: [{ x: -108, z: -72, r: 19, look: "campo" }, { x: 108, z: 80, r: 19, look: "casas" }],
    streets: [
      ...grid([-220, -180, -140], -180, -108, [-180, -144, -108], -220, -140),
      ...grid([60, 100, 140], 134, 206, [134, 170, 206], 60, 140),
    ],
    more: {
      medio: {
        brief: "A área alagada só se atravessa por viaduto. Agora a BR-070 traz mais gente de fora.",
        budget: 10000,
        places: [{ id: "br070", name: "BR-070", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -362, z: -80 }, { x: -206, z: -74 }] }],
        demand: [...both("br070", "pocone", 4), ...both("br070", "campogrande", 4), ...both("br070", "cuiaba", 3)],
        blocks: [{ x: 160, z: -100, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "A área alagada só se atravessa por viaduto. São cinco cidades, com Miranda, mais a BR-070 e a BR-158 chegando de fora.",
        budget: 18000,
        places: [
          { id: "miranda", name: "Miranda", road: "BR-262", tint: "#8a4fa3", cls: "avenida", line: [{ x: -140, z: 351 }, { x: -140, z: 207 }] },
          { id: "br070", name: "BR-070", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -452, z: -110 }, { x: -296, z: -104 }] },
          { id: "br158", name: "BR-158", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: 452, z: -130 }, { x: 296, z: -124 }] },
        ],
        demand: [...both("miranda", "cuiaba", 4), ...both("miranda", "pocone", 3), ...both("br070", "pocone", 3), ...both("br070", "campogrande", 3), ...both("br158", "corumba", 3), ...both("br158", "campogrande", 3)],
        blocks: [{ x: -180, z: -130, r: 20, look: "casas" }, { x: 220, z: 110, r: 20, look: "casas" }, { x: -220, z: 150, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 53,
  }),
  reserves: wet.map((a) => ({ x: a.x * K.x, z: a.z * K.z, r: a.r * grown })),
  theme: "pantanal",
};

// ---- Paranaguá ----
const paranagua: Level = {
  ...sized({
    id: "paranagua",
    title: "Porto de Paranaguá",
    brief: "É safra: do porto e da serra só vêm carretas, compridas e lentas. Ligue Curitiba, Morretes, Pontal do Paraná e o Porto.",
    budget: 6500,
    peak: 180,
    places: [
      { id: "curitiba", name: "Curitiba", road: "BR-277", tint: "#b3261e", cls: "rodovia-unica", back: "rodovia-unica", line: [{ x: -292, z: -20 }, { x: -136, z: -18 }] },
      { id: "morretes", name: "Morretes", road: "Estrada da Graciosa", tint: "#1f7a4d", cls: "rua", line: [{ x: -20, z: -236 }, { x: -20, z: -92 }] },
      { id: "pontal", name: "Pontal do Paraná", road: "PR-407", tint: "#00838f", cls: "avenida", line: [{ x: 292, z: -50 }, { x: 136, z: -44 }] },
      { id: "porto", name: "Porto", road: "Av. Portuária", tint: "#c77700", cls: "rodovia", line: [{ x: 292, z: 70 }, { x: 136, z: 62 }] },
    ],
    // Sem rio, a linha fica longe de tudo.
    river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: [...both("curitiba", "porto", 9), ...both("morretes", "porto", 5), ...both("curitiba", "pontal", 5), ...both("morretes", "pontal", 4), ...both("curitiba", "morretes", 4)],
    mix: { curitiba: { truck: 0.4, bus: 0.05 }, porto: { truck: 0.5, bus: 0.02 }, morretes: { truck: 0.2, bus: 0.08 } },
    days: [
      { id: "entressafra", name: "Entressafra", load: 0.8, wait: 22 },
      { id: "soja", name: "Safra de soja", load: 1.25, wait: 28 },
      { id: "recorde", name: "Recorde de embarques", load: 1.55, wait: 32 },
    ],
    blocks: [{ x: 96, z: 80, r: 19, look: "porto" }, { x: -96, z: -74, r: 20, look: "casas" }, { x: -70, z: 68, r: 19, look: "campo" }],
    streets: [
      ...grid([90, 130, 170, 210], -192, -120, [-192, -156, -120], 90, 210),
      ...grid([-240, -200, -160, -120], 84, 156, [84, 120, 156], -240, -120),
    ],
    more: {
      medio: {
        brief: "É safra: do porto e da serra só vêm carretas. Agora a BR-376 traz mais caminhões de fora.",
        budget: 11000,
        places: [{ id: "br376", name: "BR-376", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: -362, z: 88 }, { x: -206, z: 82 }] }],
        demand: [...both("br376", "porto", 5), ...both("br376", "pontal", 3)],
        blocks: [{ x: 60, z: -112, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "É safra. São cinco cidades, com Guaratuba, mais a BR-376 e a BR-116 chegando de fora, cheias de carretas.",
        budget: 22000,
        places: [
          { id: "guaratuba", name: "Guaratuba", road: "Estr. de Guaratuba", tint: "#8a4fa3", cls: "rua", line: [{ x: -130, z: 351 }, { x: -130, z: 207 }] },
          { id: "br376", name: "BR-376", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: -452, z: 110 }, { x: -296, z: 104 }] },
          { id: "br116", name: "BR-116", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: -200, z: -351 }, { x: -200, z: -207 }] },
        ],
        demand: [...both("guaratuba", "curitiba", 4), ...both("guaratuba", "pontal", 3), ...both("br376", "porto", 4), ...both("br376", "pontal", 2), ...both("br116", "porto", 4), ...both("br116", "morretes", 2)],
        blocks: [{ x: -200, z: -110, r: 20, look: "casas" }, { x: 120, z: 175, r: 20, look: "porto" }, { x: 10, z: 140, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 61,
  }),
  sea: 177 + PUSH.z,
  theme: "litoral",
};

// ---- Manaus ----
const manaus: Level = {
  ...sized({
    id: "manaus",
    title: "Manaus",
    brief: "O Rio Negro é largo: cada ponte ou túnel sai caro, então escolha bem onde atravessar. Ligue Manaus, Itacoatiara, Iranduba e Manacapuru.",
    budget: 7000,
    peak: 180,
    places: [
      { id: "manaus", name: "Manaus", road: "Av. Torquato Tapajós", tint: "#b3261e", cls: "rodovia", line: [{ x: -50, z: -236 }, { x: -50, z: -92 }] },
      { id: "itacoatiara", name: "Itacoatiara", road: "AM-010", tint: "#1d5fa8", cls: "avenida", line: [{ x: 292, z: -70 }, { x: 136, z: -64 }] },
      { id: "iranduba", name: "Iranduba", road: "Estr. do Iranduba", tint: "#1f7a4d", cls: "rua", line: [{ x: 20, z: 236 }, { x: 20, z: 92 }] },
      { id: "manacapuru", name: "Manacapuru", road: "AM-070", tint: "#c77700", cls: "avenida", line: [{ x: -292, z: 74 }, { x: -136, z: 70 }] },
    ],
    river: {
      name: "Rio Negro", width: 56,
      line: [{ x: -360, z: 8 }, { x: -200, z: -6 }, { x: -60, z: 2 }, { x: 60, z: -8 }, { x: 200, z: 4 }, { x: 360, z: -4 }],
    },
    demand: [...both("manaus", "iranduba", 6), ...both("manaus", "manacapuru", 5), ...both("manaus", "itacoatiara", 6), ...both("itacoatiara", "iranduba", 3), ...both("iranduba", "manacapuru", 3)],
    days: [
      { id: "praia", name: "Sábado de praia", load: 0.8, wait: 16 },
      { id: "zonafranca", name: "Dia de Zona Franca", load: 1.25, wait: 22 },
      { id: "festival", name: "Festival de Parintins", load: 1.6, wait: 24 },
    ],
    blocks: [{ x: -108, z: -70, r: 20, look: "casas" }, { x: -90, z: 96, r: 17, look: "campo" }, { x: 50, z: -100, r: 19, look: "casas" }],
    streets: [
      ...grid([-250, -210, -170, -130], -192, -120, [-192, -156, -120], -250, -130),
      ...grid([80, 120, 160, 200], -192, -120, [-192, -156, -120], 80, 200),
      ...grid([110, 150, 190], 96, 168, [96, 132, 168], 110, 190),
    ],
    more: {
      medio: {
        brief: "O Rio Negro é largo e cada travessia sai caro. Agora a BR-319 traz mais gente de fora pelo sul.",
        budget: 12000,
        places: [{ id: "br319", name: "BR-319", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: 120, z: 281 }, { x: 120, z: 137 }] }],
        demand: [...both("br319", "manaus", 5), ...both("br319", "itacoatiara", 3)],
        blocks: [{ x: 210, z: 70, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "O Rio Negro é largo e cada travessia sai caro. São cinco cidades, com Presidente Figueiredo, mais a BR-174 e a BR-319 chegando de fora.",
        budget: 22000,
        places: [
          { id: "figueiredo", name: "Presidente Figueiredo", road: "Estr. da Cachoeira", tint: "#8a4fa3", cls: "rua", line: [{ x: 150, z: -351 }, { x: 150, z: -207 }] },
          { id: "br174", name: "BR-174", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: -220, z: -351 }, { x: -220, z: -207 }] },
          { id: "br319", name: "BR-319", road: "Rodovia", tint: "#4b5d67", cls: "rodovia-unica~1-0", back: "rodovia-unica~1-0", gate: true, line: [{ x: 150, z: 351 }, { x: 150, z: 207 }] },
        ],
        demand: [...both("figueiredo", "manaus", 2), ...both("figueiredo", "iranduba", 3), ...both("br174", "manaus", 2), ...both("br174", "manacapuru", 2), ...both("br319", "manaus", 2), ...both("br319", "itacoatiara", 3)],
        blocks: [{ x: -230, z: -130, r: 20, look: "casas" }, { x: 230, z: 130, r: 20, look: "casas" }, { x: -80, z: 160, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 67,
  }),
  theme: "amazonia",
};

// ---- Campinas ----
/** A linha de trem corta o mapa de oeste a leste; no difícil, um ramal desce pelo leste. */
const railWest = [{ x: -WORLD.x - 40, z: 2 * K.z }, { x: -110 * K.x, z: -4 * K.z }, { x: 60 * K.x, z: 6 * K.z }, { x: WORLD.x + 40, z: 0 }];
const branch = [{ x: 184, z: -WORLD.z - 40 }, { x: 172, z: -90 }, { x: 166, z: 60 }, { x: 178, z: WORLD.z + 40 }];

const campinas: Level = {
  ...sized({
    id: "campinas",
    title: "Campinas",
    brief: "O trem de carga corta a cidade. Onde a via cruza o trilho no chão há cancela, e os carros esperam; por cima ou por baixo, ninguém para. Ligue Sumaré, Valinhos, Hortolândia e Paulínia.",
    budget: 6500,
    peak: 180,
    places: [
      { id: "sumare", name: "Sumaré", road: "Via Anhanguera", tint: "#b3261e", cls: "rodovia", line: [{ x: -50, z: -236 }, { x: -50, z: -92 }] },
      { id: "valinhos", name: "Valinhos", road: "Estr. dos Andradas", tint: "#1d5fa8", cls: "avenida", line: [{ x: -20, z: 236 }, { x: -20, z: 92 }] },
      { id: "hortolandia", name: "Hortolândia", road: "SP-101", tint: "#1f7a4d", cls: "avenida", line: [{ x: -292, z: -56 }, { x: -136, z: -50 }] },
      { id: "paulinia", name: "Paulínia", road: "Estr. da Rhodia", tint: "#c77700", cls: "avenida", line: [{ x: 292, z: 52 }, { x: 136, z: 48 }] },
    ],
    // Sem rio, a linha fica longe de tudo.
    river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: [...both("sumare", "valinhos", 9), ...both("hortolandia", "valinhos", 5), ...both("sumare", "paulinia", 5), ...both("hortolandia", "sumare", 4), ...both("valinhos", "paulinia", 4), ...both("hortolandia", "paulinia", 3)],
    days: [
      { id: "ferias", name: "Semana de férias", load: 0.8, wait: 18 },
      { id: "expediente", name: "Saída das fábricas", load: 1.2, wait: 24 },
      { id: "safra", name: "Trem atrás de trem", load: 1.55, wait: 28 },
    ],
    blocks: [{ x: -104, z: -82, r: 20, look: "casas" }, { x: 68, z: 88, r: 19, look: "campo" }, { x: -108, z: 70, r: 20, look: "casas" }],
    streets: [
      ...grid([-250, -210, -170, -130], 96, 168, [96, 132, 168], -250, -130),
      ...grid([90, 130, 170, 210], -192, -120, [-192, -156, -120], 90, 210),
    ],
    more: {
      medio: {
        brief: "O trem de carga corta a cidade, com cancela onde a via cruza no chão. Agora a Bandeirantes traz mais gente de fora.",
        budget: 11000,
        places: [{ id: "bandeirantes", name: "Bandeirantes", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -362, z: 74 }, { x: -206, z: 68 }] }],
        demand: [...both("bandeirantes", "sumare", 4), ...both("bandeirantes", "paulinia", 4), ...both("bandeirantes", "valinhos", 3)],
        blocks: [{ x: 150, z: -84, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "Duas linhas de trem cortam a cidade. São cinco cidades, com Indaiatuba, mais a Bandeirantes e a Dom Pedro chegando de fora.",
        budget: 24000,
        places: [
          { id: "indaiatuba", name: "Indaiatuba", road: "Estr. do Açúcar", tint: "#8a4fa3", cls: "rua", line: [{ x: 452, z: -110 }, { x: 296, z: -104 }] },
          { id: "bandeirantes", name: "Bandeirantes", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -452, z: 110 }, { x: -296, z: 104 }] },
          { id: "dompedro", name: "Dom Pedro", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: 240, z: 351 }, { x: 240, z: 207 }] },
        ],
        demand: [...both("indaiatuba", "sumare", 3), ...both("indaiatuba", "hortolandia", 3), ...both("bandeirantes", "sumare", 3), ...both("bandeirantes", "paulinia", 3), ...both("dompedro", "paulinia", 3), ...both("dompedro", "valinhos", 3)],
        blocks: [{ x: -230, z: -150, r: 20, look: "casas" }, { x: 60, z: -150, r: 20, look: "casas" }, { x: 100, z: 180, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 71,
  }),
  rails: [{ line: railWest, every: 40, first: 8 }, ...(HARDNESS === "dificil" ? [{ line: branch, every: 52, first: 26 }] : [])],
  theme: "interior",
};

// ---- Ouro Preto ----
const ouroPreto: Level = {
  ...sized({
    id: "ouro-preto",
    title: "Ouro Preto",
    brief: "A cidade é tombada: nada de viaduto, e o casario do centro fica onde está. Só vale chão e túnel. Ligue Belo Horizonte, Mariana, Itabirito e Ouro Branco.",
    budget: 5500,
    peak: 180,
    places: [
      { id: "bh", name: "Belo Horizonte", road: "BR-356", tint: "#b3261e", cls: "rodovia", line: [{ x: -40, z: -236 }, { x: -40, z: -92 }] },
      { id: "mariana", name: "Mariana", road: "Estrada Real", tint: "#1d5fa8", cls: "avenida", line: [{ x: 292, z: 16 }, { x: 136, z: 14 }] },
      { id: "itabirito", name: "Itabirito", road: "Estr. da Mina", tint: "#1f7a4d", cls: "avenida", line: [{ x: -292, z: -30 }, { x: -136, z: -26 }] },
      { id: "ourobranco", name: "Ouro Branco", road: "MG-129", tint: "#c77700", cls: "rua", line: [{ x: -40, z: 236 }, { x: -40, z: 92 }] },
    ],
    // Sem rio, a linha fica longe de tudo.
    river: { name: "", width: 0, line: [{ x: -1e5, z: 1e5 }, { x: 1e5, z: 1e5 }] },
    demand: [...both("bh", "mariana", 8), ...both("bh", "ourobranco", 6), ...both("itabirito", "mariana", 6), ...both("itabirito", "ourobranco", 4), ...both("mariana", "ourobranco", 4), ...both("bh", "itabirito", 3)],
    mix: { bh: { truck: 0.04, bus: 0.16 }, mariana: { truck: 0.06, bus: 0.14 } },
    days: [
      { id: "baixa", name: "Semana comum", load: 0.8, wait: 26 },
      { id: "inverno", name: "Festival de Inverno", load: 1.2, wait: 30 },
      { id: "santa", name: "Semana Santa", load: 1.5, wait: 34 },
    ],
    blocks: [{ x: -38, z: -2, r: 20, look: "casas" }, { x: 8, z: 14, r: 20, look: "casas" }, { x: 40, z: -20, r: 20, look: "casas" }, { x: 78, z: 84, r: 19, look: "campo" }],
    streets: [
      ...grid([-250, -210, -170, -130], 96, 168, [96, 132, 168], -250, -130),
      ...grid([90, 130, 170, 210], -192, -120, [-192, -156, -120], 90, 210),
      ...grid([80, 120, 160], 96, 168, [96, 132, 168], 80, 160),
    ],
    more: {
      medio: {
        brief: "A cidade é tombada: nada de viaduto. Agora a BR-040 traz mais gente de fora.",
        budget: 10000,
        places: [{ id: "br040", name: "BR-040", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -362, z: 74 }, { x: -206, z: 68 }] }],
        demand: [...both("br040", "mariana", 4), ...both("br040", "ourobranco", 3), ...both("br040", "bh", 3)],
        blocks: [{ x: -190, z: -96, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "A cidade é tombada: nada de viaduto. São cinco cidades, com Ponte Nova, mais a BR-040 e a BR-262 chegando de fora.",
        budget: 20000,
        places: [
          { id: "pontenova", name: "Ponte Nova", road: "MG-262", tint: "#8a4fa3", cls: "rua", line: [{ x: 452, z: -120 }, { x: 296, z: -114 }] },
          { id: "br040", name: "BR-040", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -452, z: 110 }, { x: -296, z: 104 }] },
          { id: "br262", name: "BR-262", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: 230, z: -351 }, { x: 230, z: -207 }] },
        ],
        demand: [...both("pontenova", "mariana", 3), ...both("pontenova", "itabirito", 3), ...both("br040", "bh", 3), ...both("br040", "ourobranco", 3), ...both("br262", "mariana", 3), ...both("br262", "bh", 3)],
        blocks: [{ x: -110, z: 40, r: 20, look: "casas" }, { x: 130, z: 50, r: 20, look: "casas" }, { x: -200, z: -150, r: 20, look: "casas" }, { x: 10, z: 130, r: 21, look: "campo" }],
        streets: [],
      },
    },
    seed: 79,
  }),
  noViaducts: true,
  theme: "ouro",
};

// ---- Rio de Janeiro ----
/** A baía fica a leste; o maciço vem do oeste e para antes dela, deixando uma faixa plana de largura fixa. */
const BAY = { x: 62 * K.x, width: 52 };
const HILL = 30 * Math.sqrt(K.z);
const hillEnd = BAY.x - BAY.width / 2 - 34 - HILL;
const macico: Level["ridges"] = [
  { line: [{ x: -WORLD.x - 40, z: -6 * K.z }, { x: -170 * K.x, z: 10 * K.z }, { x: -90 * K.x, z: 2 * K.z }, { x: hillEnd, z: 10 * K.z }], width: HILL * 2, height: 36 },
];

const rio: Level = {
  ...sized({
    id: "rio-de-janeiro",
    title: "Rio de Janeiro",
    brief: "O maciço separa a Barra da Zona Norte, e a baía separa Niterói, com uma só travessia: ponte ou túnel. Dê a volta pela orla do morro ou fure um túnel.",
    budget: 8500,
    peak: 180,
    places: [
      { id: "barra", name: "Barra da Tijuca", road: "Av. das Américas", tint: "#00838f", cls: "avenida", line: [{ x: -292, z: 88 }, { x: -136, z: 80 }] },
      { id: "santacruz", name: "Santa Cruz", road: "Av. Brasil", tint: "#b3261e", cls: "rodovia", line: [{ x: -292, z: -72 }, { x: -136, z: -66 }] },
      { id: "caxias", name: "Duque de Caxias", road: "Linha Vermelha", tint: "#8a4fa3", cls: "rodovia", line: [{ x: -30, z: -236 }, { x: -30, z: -92 }] },
      { id: "niteroi", name: "Niterói", road: "Alameda São Boaventura", tint: "#1d5fa8", cls: "avenida", line: [{ x: 292, z: 34 }, { x: 136, z: 30 }] },
    ],
    river: {
      name: "Baía de Guanabara", width: BAY.width,
      line: [{ x: 74, z: -300 }, { x: 66, z: -150 }, { x: 80, z: -60 }, { x: 62, z: 20 }, { x: 66, z: 90 }, { x: 84, z: 177 }, { x: 98, z: 300 }],
    },
    demand: [...both("barra", "caxias", 6), ...both("barra", "niteroi", 5), ...both("santacruz", "barra", 4), ...both("santacruz", "niteroi", 6), ...both("caxias", "niteroi", 7), ...both("santacruz", "caxias", 4)],
    days: [
      { id: "praia", name: "Domingo de praia", load: 0.8, wait: 16 },
      { id: "carnaval", name: "Sexta de Carnaval", load: 1.25, wait: 22 },
      { id: "apuracao", name: "Desfile das campeãs", load: 1.6, wait: 24 },
    ],
    blocks: [{ x: -92, z: -92, r: 19, look: "casas" }, { x: -42, z: 96, r: 18, look: "campo" }, { x: 122, z: -40, r: 19, look: "casas" }],
    streets: [
      ...grid([-220, -180, -140], -180, -108, [-180, -144, -108], -220, -140),
      ...grid([-260, -220, -180], 128, 164, [128, 164], -260, -180),
      ...grid([-100, -60, -20], 134, 164, [134, 164], -100, -20),
      ...grid([170, 210, 250], -96, -24, [-96, -60, -24], 170, 250),
    ],
    more: {
      medio: {
        brief: "O maciço separa a Barra da Zona Norte e a baía só aceita uma travessia. Agora a Washington Luís traz mais gente de fora.",
        budget: 14000,
        places: [{ id: "washington", name: "Washington Luís", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -96, z: -281 }, { x: -96, z: -137 }] }],
        demand: [...both("washington", "barra", 4), ...both("washington", "niteroi", 5)],
        blocks: [{ x: 180, z: 110, r: 20, look: "casas" }],
        streets: [],
      },
      dificil: {
        brief: "O maciço só se atravessa por túnel ou pela beira da baía, que aceita duas travessias. São cinco cidades, com São Gonçalo, mais a Washington Luís e a Rio-Santos chegando de fora.",
        budget: 26000,
        places: [
          { id: "saogoncalo", name: "São Gonçalo", road: "Estr. do Alcântara", tint: "#c77700", cls: "rua", line: [{ x: 452, z: -120 }, { x: 296, z: -112 }] },
          { id: "washington", name: "Washington Luís", road: "Rodovia", tint: "#4b5d67", cls: "rodovia", gate: true, line: [{ x: -130, z: -351 }, { x: -130, z: -207 }] },
          { id: "riosantos", name: "Rio-Santos", road: "Rodovia", tint: "#6b4f3a", cls: "rodovia", gate: true, line: [{ x: -452, z: 96 }, { x: -296, z: 90 }] },
        ],
        demand: [
          ...both("saogoncalo", "caxias", 3), ...both("saogoncalo", "barra", 3), ...both("washington", "niteroi", 3), ...both("washington", "barra", 3),
          ...both("riosantos", "caxias", 3), ...both("riosantos", "niteroi", 3),
        ],
        blocks: [{ x: -250, z: -190, r: 20, look: "casas" }, { x: 240, z: 130, r: 20, look: "casas" }, { x: -240, z: 204, r: 21, look: "campo" }, { x: 190, z: -180, r: 20, look: "casas" }],
        streets: [],
      },
    },
    seed: 73,
  }),
  ridges: macico,
  crossings: HARDNESS === "dificil" ? 2 : 1,
  sea: 177 + PUSH.z,
  theme: "rio",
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
  { id: "brasilia", challenge: "Nenhum semáforo: só rotatória, preferência e trevo", level: brasilia },
  { id: "pantanal", challenge: "A área alagada só se atravessa por viaduto", level: pantanal },
  { id: "paranagua", challenge: "Safra no porto: a estrada cheia de carretas", level: paranagua },
  { id: "manaus", challenge: "O Rio Negro é largo e cada travessia pesa no orçamento", level: manaus },
  { id: "campinas", challenge: "O trem corta a cidade: cancela, viaduto ou túnel", level: campinas },
  { id: "ouro-preto", challenge: "Cidade tombada: viaduto é proibido", level: ouroPreto },
  { id: "rio-de-janeiro", challenge: "Morro e baía juntos: túnel e uma ponte só", level: rio },
];

/** Número da missão escolhida; sem escolha, ou com uma que não existe mais, vale a primeira. */
export function missionIndex() {
  // O tutorial é sempre na primeira.
  if (TUTORIAL) return 0;
  const at = (id: string | null | undefined) => MISSIONS.findIndex((m) => m.id === id);
  let i = typeof location === "undefined" ? -1 : at(location.hash.split("/")[1]);
  try {
    if (i < 0) i = at(sessionStorage.getItem(MISSION_KEY));
  } catch {
    // Sem armazenamento: começa da primeira.
  }
  return Math.max(0, i);
}
