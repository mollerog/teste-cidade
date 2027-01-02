// O tutorial: um passo a passo jogando de verdade, numa cópia de treino da Grande São Paulo.
// Cada passo explica, destaca o botão ou o lugar de que fala e, quando pede uma ação, percebe
// que ela foi feita. Nada aqui entra na obra nem nas estrelas do jogador.
import { MISSIONS } from "./missions";
import { SPILL_LIMIT } from "./traffic";

export type Spot = { x: number; y: number };
/** O que o tutorial precisa do jogo. */
export type Stage = {
  /** Deixa o teste parado, nada aberto nem na mão, e a obra como o capítulo precisa. */
  ready: (work: "vazia" | "atual" | "ligada") => void;
  /** Abre a parte do painel (no celular aparece uma de cada vez). */
  card: (name: "tracado" | "via" | "altura") => void;
  openJunction: (tab: "rotas" | "regras" | "sinal") => void;
  /** Liga o semáforo do cruzamento aberto, se ainda não estiver. */
  signalOn: () => void;
  /** Monta a obra pronta do tutorial; falso se ela não serve mais no mapa. */
  solve: () => boolean;
  startTraffic: () => void;
  /** Pontas soltas das cidades, em pontos da tela. */
  ends: () => Spot[];
  /** Bolinhas dos cruzamentos. */
  junctions: () => Element[];
  /** Retrato do que pode mudar com uma ação do jogador. */
  watch: () => { roads: number; cost: number; camera: string; tool: string; draw: string; level: number; cls: string; tab: string; open: boolean; light: boolean; linked: boolean; phase: string; undos: number };
  leave: () => void;
};

type Watch = ReturnType<Stage["watch"]>;
type Step = {
  title: string;
  text: string[];
  /** Botões ou lugares a destacar. */
  at?: string | (() => (Element | Spot)[]);
  setup?: () => void;
  /** O que o jogador é convidado a fazer, e como saber que fez. */
  task?: string;
  done?: (now: Watch, before: Watch) => boolean;
  /** Botão que faz por ele. */
  help?: [string, () => void];
};
type Chapter = { name: string; setup: () => void; steps: Step[] };

const TOUCH = matchMedia("(pointer: coarse)").matches;
const tap = TOUCH ? "toque" : "clique";
const Tap = TOUCH ? "Toque" : "Clique";
const $ = (id: string) => document.getElementById(id)!;

function chapters(s: Stage): Chapter[] {
  const bar = (name: string) => () => [...document.querySelectorAll("#ferramentas button, #opcoes button")].filter((b) => b.textContent === name);
  const junction = () => s.junctions().slice(0, 1);
  const build = (card: "tracado" | "via" | "altura" = "via") => () => {
    s.card(card);
  };
  return [
    {
      name: "Objetivo do jogo",
      setup: () => s.ready("vazia"),
      steps: [
        { title: "Bem-vindo ao Highway Labs", text: [
          "Você é quem planeja as vias. As cidades precisam mandar carros umas para as outras, e no começo não há caminho entre elas.",
          "Seu trabalho tem três partes: construir as vias, ajustar os cruzamentos e soltar o trânsito para ver se a cidade aguenta o horário de pico.",
          "Este tutorial usa um mapa de treino. Nada do que você fizer aqui mexe na sua campanha.",
        ] },
        { title: "Como se ganha", text: [
          "Você ganha o dia se o trânsito aguentar o pico inteiro, que dura 3 minutos, sem nenhuma fila tampar uma cidade.",
          "Cada dia vale até três estrelas:",
          "★ aguentar o pico;",
          "★ gastar na obra no máximo o orçamento;",
          "★ manter a espera média dentro da meta do dia.",
        ] },
        { title: "Como se perde", at: () => [...document.querySelectorAll(".lugar")], text: [
          "Cada cidade tem uma plaqueta com uma barra. A barra é a fila de carros esperando para sair dela: verde é tranquilo, amarela é atenção, vermelha é perigo.",
          `Se a fila chegar até a placa da cidade e ficar assim por uns ${SPILL_LIMIT} segundos, você perde o dia. A obra continua salva: é só consertar e soltar o trânsito de novo.`,
        ] },
      ],
    },
    {
      name: "A tela e os menus",
      setup: () => s.ready("atual"),
      steps: [
        { title: "O painel de cima", at: "#painel", text: [
          "Obra: quanto você já gastou e qual é o orçamento. Passar do orçamento não impede de jogar, mas custa uma estrela.",
          "Durante o teste aparecem também: Pico (o tempo que falta), Passaram (quantos veículos chegaram) e Espera média (quanto cada um ficou parado).",
        ] },
        { title: "O dia do teste", at: "#dia", text: [
          `${Tap} no nome do dia para escolher outro. Cada dia é mais cheio que o anterior e guarda as próprias estrelas.`,
          "O segundo dia tem um carro quebrado no meio do pico. O terceiro tem chuva e carro quebrado. A lista avisa antes.",
        ] },
        { title: "Os botões do canto", at: "#direita", text: [
          "Menu volta para a tela de início (a obra fica salva). Centralizar traz a câmera de volta ao começo. Numa partida normal há também o botão Tutorial, que abre este guia.",
          "O número de quadros por segundo só mostra se o computador ou celular está dando conta dos gráficos.",
        ] },
        { title: "As rotas que faltam", at: "#rotas", text: [
          "Esta lista mostra de onde para onde os carros querem ir, quantos por minuto, e o que ainda falta ligar.",
          `${TOUCH ? "Toque" : "Passe o mouse"} numa rota para ver no mapa o caminho que ela faz. ${Tap} no título para recolher a lista.`,
          "O trânsito só pode ser solto quando todas as rotas tiverem caminho.",
        ] },
        { title: "O painel de obra", at: "#mesa", text: [
          "Embaixo fica tudo o que constrói: o traçado, o tipo de via, a altura, as ferramentas e o botão Soltar trânsito.",
          "A linha de texto do painel sempre diz o que fazer em seguida. Quando ficar em dúvida, leia ali.",
          ...(TOUCH ? ["No celular, as abas Traçado, Via e Altura trocam a parte do painel. Tocar na aba aberta recolhe e libera o mapa."] : ["Parar o mouse em cima de um botão abre uma explicação com preço e atalho."]),
        ] },
      ],
    },
    {
      name: "Mexer na câmera",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Olhar o mapa", text: TOUCH
          ? ["Arraste com um dedo para andar pelo mapa.", "Com dois dedos, afaste ou junte para aproximar e gire para rodar."]
          : ["Arraste com o botão esquerdo ou use WASD (ou as setas) para andar.", "A roda do mouse aproxima. Q e E giram. Arrastar com o botão direito gira e inclina."],
          task: "Mova a câmera.", done: (now, before) => now.camera !== before.camera },
        { title: "Voltar ao começo", at: "#camera", text: ["Se você se perder no mapa, o botão Centralizar volta a vista inicial."] },
        { title: "Voltar um passo", text: TOUCH
          ? ["Para desistir de algo, toque de novo na ferramenta ligada, feche o cruzamento no X ou use Desfazer."]
          : ["Esc ou um clique com o botão direito volta um passo: solta o traçado começado, fecha o cruzamento, larga a ferramenta. Nada pronto é apagado."] },
      ],
    },
    {
      name: "Construir a primeira via",
      setup: () => s.ready("vazia"),
      steps: [
        { title: "Onde construir", at: () => s.ends(), text: [
          "A linha tracejada marca a área de obra. Só dá para construir dentro dela.",
          "Cada cidade entra nessa área com uma ponta de via, marcada com uma seta. É dali que a sua obra começa. As vias que já vêm com a cidade não podem ser mudadas.",
        ] },
        { title: "Desenhe uma via", at: () => s.ends(), setup: build(), text: [
          `Com a ferramenta Construir ligada, ${tap} numa seta de uma cidade, mova até a seta de outra e ${tap} de novo.`,
          "Antes do segundo clique a prévia mostra o comprimento e o preço. Se estiver vermelha, o texto diz por quê: curva fechada demais, em cima de um bairro, fora da área…",
          "A via passa por cima do rio. Já os bairros que existem precisam ser contornados.",
        ], task: "Construa uma via.", done: (now, before) => now.roads > before.roads },
        { title: "Errou? Desfaça", at: () => [$("desfazer"), $("refazer")], setup: build(), text: [
          `Desfazer volta a última mudança e Refazer traz de volta.${TOUCH ? "" : " Os atalhos são Ctrl+Z e Ctrl+Shift+Z (ou Ctrl+Y)."}`,
          "Você nunca perde dinheiro ao desfazer.",
        ], task: "Use o Desfazer.", done: (now, before) => now.roads < before.roads || now.undos < before.undos },
        { title: "Cruzamentos nascem sozinhos", text: [
          "Quando uma via encosta ou cruza outra no chão, o jogo abre um cruzamento com uma bolinha em cima.",
          "Você pode começar uma via no meio de outra que já construiu, não só nas pontas.",
        ] },
      ],
    },
    {
      name: "Tipos de via",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Rua, avenida e rodovia", at: "#vias", setup: build(), text: [
          "Rua: barata e faz curva fechada. Serve para pouco movimento.",
          "Avenida: aguenta bem cruzamento e semáforo. Serve onde muita gente vira.",
          "Rodovia: é a que mais rende sem parada, mas trava se alguém cruzar no chão.",
        ], task: "Escolha outro tipo de via.", done: (now, before) => now.cls !== before.cls },
        { title: "Mão única, faixas e alça", at: "#vias", setup: build(), text: [
          "Cada família tem opções de mão dupla e de mão única, com uma ou mais faixas. Mais faixas levam mais carros e custam mais.",
          "Na mão única, os carros andam do ponto onde você começou para onde terminou.",
          "A Alça é a via de entrar e sair de rodovia pela direita sem parar ninguém.",
        ] },
      ],
    },
    {
      name: "Traçados e encaixes",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Como desenhar", at: "#tracos", setup: build("tracado"), text: [
          "Reta: do começo ao fim em linha reta.",
          "Curva: sai alinhada com a via de onde começa.",
          "Arco: três marcações, o começo, o canto e o fim.",
          "Rotatória: marque o centro e afaste para escolher o tamanho. Quem já está nela passa primeiro, e ela cresce sozinha se precisar receber mais vias.",
        ], task: "Escolha outro traçado.", done: (now, before) => now.draw !== before.draw },
        { title: "Encaixes", at: "#encaixes", setup: build("tracado"), text: [
          "Ligar: o ponto gruda nas pontas e vias próximas, e elas se conectam.",
          "Guias: uma linha laranja avisa quando você está alinhado com outra via.",
          "Ângulo: a via gira de 15 em 15 graus. Grade: longe das vias, o ponto anda de 10 em 10 metros.",
          "Emendar: terminada uma via, a próxima já começa na ponta dela.",
          ...(TOUCH ? [] : ["Segure Shift para a via não encaixar e ficar solta ao lado de outra."]),
        ] },
      ],
    },
    {
      name: "Pontes e túneis",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Altura", at: "#alturas", setup: build("altura"), text: [
          "Há o chão, três níveis de elevado e três de túnel. Em níveis diferentes, as vias passam uma pela outra sem cruzamento.",
          `Cada nível custa mais: elevado de 2 a 4 vezes o chão, túnel de 3 a 7 vezes.${TOUCH ? "" : " PageUp e PageDown mudam o nível."}`,
        ], task: "Escolha um nível diferente.", done: (now, before) => now.level !== before.level },
        { title: "Rampas precisam de espaço", at: "#alturas", setup: build("altura"), text: [
          "A subida e a descida ocupam comprimento, então a ponte ou o túnel tem um tamanho mínimo. Quanto mais alto ou fundo, mais comprido.",
          `${TOUCH ? "Toque" : "Pare o mouse"} num nível para ver a rampa, o comprimento mínimo e o preço.`,
        ] },
      ],
    },
    {
      name: "As outras ferramentas",
      setup: () => s.ready("ligada"),
      steps: [
        { title: "Trocar", at: bar("Trocar"), text: [
          "Muda o tipo de uma via pronta sem demolir: escolha o novo tipo e " + tap + " na via. Você paga ou recebe a diferença.",
          "Numa mão única do mesmo tipo, clicar de novo inverte o sentido.",
        ], task: "Ligue a ferramenta Trocar.", done: (now) => now.tool === "trocar" },
        { title: "Faixas", at: bar("Faixas"), text: [
          "Põe ou tira uma faixa do lado que você escolher, num pedaço ou, arrastando, num trecho maior.",
          "O limite é de 3 faixas por sentido, e 4 na rodovia de mão única.",
          "Onde a quantidade de faixas muda aparece uma bolinha: nela você escolhe quem entra em qual faixa.",
        ], task: "Ligue a ferramenta Faixas.", done: (now) => now.tool === "faixa" },
        { title: "Copiar", at: bar("Copiar"), text: [
          "Arraste por cima de um pedaço da sua obra (ou " + tap + " numa via) e depois " + tap + " onde colar.",
          `A cópia pode ser girada e espelhada pelos botões ao lado${TOUCH ? "" : " ou pelas teclas [ ] F G"}.`,
        ], task: "Ligue a ferramenta Copiar.", done: (now) => now.tool === "copiar" },
        { title: "Demolir", at: bar("Demolir"), text: [
          "Tira um trecho, a via inteira ou só uma faixa, e devolve o dinheiro.",
          `${Tap} num pedaço para tirar só ele, ou arraste para pegar mais.${TOUCH ? "" : " Segure Shift para tirar só a faixa debaixo do mouse."}`,
        ], task: "Ligue a ferramenta Demolir.", done: (now) => now.tool === "demolir" },
      ],
    },
    {
      name: "Ligar as cidades",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Agora ligue as três", at: "#rotas", text: [
          "Faça São Paulo, Guarulhos e Osasco terem caminho entre si, nos dois sentidos. Guarulhos chega em duas pistas de mão única: uma vem, a outra volta.",
          "Se quiser ir direto ao assunto, o botão abaixo monta uma obra pronta, que serve de exemplo.",
        ], task: "Ligue todas as rotas.", done: (now) => now.linked, help: ["Montar para mim", () => { s.solve(); }] },
        { title: "Olhe o orçamento", at: "#painel", text: [
          "Compare o gasto com o teto. Para economizar: trajetos curtos, vias mais simples onde passa pouca gente, e pontes e túneis só quando valem a pena.",
        ] },
      ],
    },
    {
      name: "Cruzamentos: rotas e placas",
      setup: () => s.ready("ligada"),
      steps: [
        { title: "Abra um cruzamento", at: junction, text: [
          `${Tap} na bolinha em cima de um cruzamento. A câmera chega perto e o painel mostra três abas: Rotas, Preferência e Semáforo.`,
        ], task: "Abra um cruzamento.", done: (now) => now.open },
        { title: "Rotas", at: "#abas [data-aba=rotas]", setup: () => s.openJunction("rotas"), text: [
          `${Tap} numa faixa que chega e depois nos círculos das saídas para ligar ou cortar caminhos.`,
          "Manter na faixa evita trocas dentro do cruzamento. Permitir retorno libera a volta. Remover conexões fecha tudo, e Voltar ao padrão desfaz os ajustes.",
          "Se ninguém mais atravessa ninguém, o cruzamento some e a via passa direto.",
          "Quando uma rodovia é cruzada no chão, aparece Montar trevo, que passa uma via por cima e liga as duas com alças.",
        ] },
        { title: "Preferência", at: "#abas [data-aba=regras]", setup: () => s.openJunction("rotas"), text: [
          "Aqui você decide quem passa primeiro: Sem placa (passa quem vem da direita), Preferência, ou Pare (para sempre, mesmo com a via vazia).",
          `${Tap} na placa de uma via para mudar só ela, ou numa faixa para mudar um movimento: em frente, à direita ou à esquerda. Trocar a principal inverte quem manda.`,
        ], task: "Abra a aba Preferência.", done: (now) => now.tab === "regras" },
        { title: "Semáforo", at: "#abas [data-aba=sinal]", setup: () => s.openJunction("regras"), text: [
          "O semáforo reveza quem passa. Abra a aba e " + tap + " em Ligar o semáforo.",
        ], task: "Ligue o semáforo.", done: (now) => now.light },
        { title: "Fases e tempos", at: "#sinal", setup: () => { s.openJunction("sinal"); s.signalOn(); }, text: [
          "Cada fase é um grupo de faixas que fica verde ao mesmo tempo. Escolha a fase e " + tap + " nas faixas do mapa para abrir ou fechar.",
          "Dá para criar fases (+ Fase), mudar a ordem (Antes e Depois), apagar e desligar o semáforo.",
          "Verde da fase: quantos segundos ela fica aberta. Atraso do ciclo: faz este semáforo começar depois, para combinar com o vizinho.",
          "O gráfico mostra quando cada faixa abre e fecha. O poste pode ser arrastado, o que muda onde os carros param.",
        ] },
        { title: "Fechar o cruzamento", at: "#fechar", setup: () => s.openJunction("sinal"), text: [
          `Feche no X para voltar ao mapa.${TOUCH ? "" : " Esc também serve."}`,
        ], task: "Feche o cruzamento.", done: (now) => !now.open },
      ],
    },
    {
      name: "Soltar o trânsito",
      setup: () => s.ready("ligada"),
      steps: [
        { title: "Hora do teste", at: "#soltar", text: [
          "Com tudo ligado, solte o trânsito. Os carros saem das cidades, escolhem o caminho, trocam de faixa e fogem das filas sozinhos.",
        ], task: `${Tap} em Soltar trânsito.`, done: (now) => now.phase !== "obra" },
        { title: "Velocidade e pausa", at: () => [$("velocidade"), $("soltar"), $("parar")], setup: () => s.startTraffic(), text: [
          "1×, 2× e 4× aceleram o tempo. O botão principal pausa e continua.",
          "Voltar à obra para o teste para você consertar. Com o trânsito rodando não dá para construir, mas dá para mexer na preferência e no semáforo dos cruzamentos.",
        ] },
        { title: "Acompanhe as filas", at: () => [...document.querySelectorAll(".lugar")], setup: () => s.startTraffic(), text: [
          "Vigie as barras das cidades. Nos cruzamentos, o número diz quantos estão parados e quanto falta para o verde.",
        ] },
        { title: "Onde a fila trava", at: "#piores", setup: () => s.startTraffic(), text: [
          "As vias ficam verdes, amarelas ou vermelhas conforme a lentidão.",
          `Esta lista numera os cruzamentos que mais seguram o trânsito. ${Tap} num deles para ir até lá. As cores continuam no mapa quando você volta à obra.`,
        ] },
        { title: "O fim do teste", text: [
          "Quando os 3 minutos acabam, ou uma fila tampa uma cidade, aparece o resultado com as três estrelas.",
          "Se ganhou, dá para testar o dia seguinte. Se perdeu, o jogo diz quem segurou a fila e sugere o que tentar: semáforo, mais faixa, outro caminho ou um trevo.",
        ] },
      ],
    },
    {
      name: "Campanha e missões",
      setup: () => s.ready("atual"),
      steps: [
        { title: "Missões", text: [
          "Na tela de início, Campanha mostra as missões. Cada uma tem um desafio próprio:",
          ...MISSIONS.map((m, i) => `${i + 1}. ${m.level.title}: ${m.challenge.toLowerCase()}.`),
        ] },
        { title: "Trem e cidade tombada", text: [
          "Em Campinas passa trem. Onde a via cruza o trilho no chão há cancela, e os carros esperam. Com elevado ou túnel ninguém para. Perto do trilho não cabe cruzamento nem ponta de via.",
          "Em Ouro Preto não se constrói viaduto: só chão e túnel.",
        ] },
        { title: "Fácil, Médio e Difícil", text: [
          "São três tamanhos do mapa da missão. O Médio tem o dobro da área e o Difícil quatro vezes, com mais cidades ou rodovias de fora. Cada um guarda a própria obra.",
          "O Médio abre com 2 estrelas no Fácil. O Difícil abre com 4 estrelas somando Fácil e Médio.",
          "Continuar partida, na tela de início, volta para onde você parou.",
        ] },
      ],
    },
    {
      name: "Sandbox",
      setup: () => s.ready("atual"),
      steps: [
        { title: "O mapa livre", text: [
          "No Sandbox não há orçamento, derrota nem hora para acabar. Você monta o mapa e as vias como quiser.",
          `A ferramenta Cenário coloca cidades (até 8), rodovias de fora (até 6), rio e árvores, e também apaga.${TOUCH ? " Toque numa cidade pronta para girar." : " R e [ ] giram a saída."}`,
        ] },
        { title: "Trânsito, mapas e imprevistos", text: [
          "Trânsito: escolha quantos veículos saem de cada lugar por minuto e quantos são caminhões e ônibus. Dá para mudar com os carros andando.",
          "Mapas: crie, abra, renomeie, duplique e apague mapas. O mapa aberto se salva sozinho neste navegador.",
          "Com o trânsito solto, aparecem os botões Quebrar um carro e Fazer chover.",
        ] },
      ],
    },
    {
      name: "Pronto para jogar",
      setup: () => s.ready("atual"),
      steps: [
        { title: "O resumo", text: [
          "1. Ligue todas as cidades sem passar do orçamento.",
          "2. Ajuste os cruzamentos.",
          "3. Solte o trânsito e olhe onde a fila trava.",
          "4. Conserte e teste de novo, até ganhar as três estrelas.",
          "O botão Tutorial, no canto de cima de cada partida, reabre este guia. Bom jogo!",
        ] },
      ],
    },
  ];
}

export function startTutorial(stage: Stage) {
  const list = chapters(stage);
  const total = list.reduce((n, c) => n + c.steps.length, 0);
  let chapter = 0;
  let step = 0;
  let index = false;
  /** Só o título, a tarefa e os botões, para sobrar mapa. */
  let small = false;
  let before = stage.watch();
  let solved = false;

  const card = document.createElement("section");
  card.id = "tutorial";
  card.setAttribute("aria-label", "Tutorial");
  const rings = document.createElement("div");
  rings.id = "tutorial-marcas";
  rings.setAttribute("aria-hidden", "true");
  document.body.append(rings, card);
  document.body.classList.add("no-tutorial");
  // Rolar ou tocar no cartão não mexe no mapa nem nas ferramentas.
  for (const type of ["pointerdown", "pointerup", "wheel"]) card.addEventListener(type, (e) => e.stopPropagation());

  const el = (tag: string, text = "", cls = "") => Object.assign(document.createElement(tag), { textContent: text, className: cls });
  const button = (text: string, run: () => void, cls = "") => {
    const b = el("button", text, cls) as HTMLButtonElement;
    b.type = "button";
    b.onclick = run;
    return b;
  };
  const current = () => list[chapter].steps[step];

  function go(c: number, i: number) {
    const entering = index || c !== chapter;
    index = false;
    chapter = c;
    step = i;
    if (entering) list[c].setup();
    current().setup?.();
    before = stage.watch();
    solved = false;
    render();
    card.querySelector<HTMLElement>(".avancar")?.focus({ preventScroll: true });
  }
  const next = () => {
    if (step + 1 < list[chapter].steps.length) go(chapter, step + 1);
    else if (chapter + 1 < list.length) go(chapter + 1, 0);
    else stage.leave();
  };
  const previous = () => {
    if (step) go(chapter, step - 1);
    else if (chapter) go(chapter - 1, list[chapter - 1].steps.length - 1);
  };

  function render() {
    const head = el("header");
    const toc = button(index ? "Continuar" : "Capítulos", () => {
      index = !index;
      render();
    });
    const fold = button(small ? "Abrir" : "Recolher", () => {
      small = !small;
      render();
    });
    fold.setAttribute("aria-expanded", String(!small));
    fold.hidden = index;
    head.append(el("small", index ? "Tutorial" : `${chapter + 1}. ${list[chapter].name}`), fold, toc, button("Sair", stage.leave));
    card.classList.toggle("recolhido", small && !index);
    const body = el("div", "", "corpo");
    const foot = el("footer");
    if (index) {
      body.append(el("h2", "Capítulos"), ...list.map((c, i) => {
        const b = button(`${i + 1}. ${c.name}`, () => {
          index = true;
          go(i, 0);
        }, "capitulo");
        if (i === chapter) b.setAttribute("aria-current", "step");
        return b;
      }));
    } else {
      const now = current();
      const done = list.slice(0, chapter).reduce((n, c) => n + c.steps.length, 0) + step;
      const meter = el("i", "", "barra");
      meter.style.setProperty("--parte", `${((done + 1) / total) * 100}%`);
      body.append(el("h2", now.title), ...now.text.map((t) => el("p", t)));
      if (now.task) {
        const task = el("p", solved ? `✓ Feito! ${now.task}` : `Sua vez: ${now.task}`, "tarefa");
        task.setAttribute("role", "status");
        task.dataset.feita = String(solved);
        body.append(task);
      }
      if (now.help && !solved) body.append(button(now.help[0], now.help[1], "ajudar"));
      const last = chapter === list.length - 1 && step === list[chapter].steps.length - 1;
      const back = button("Voltar", previous);
      back.disabled = !chapter && !step;
      const forward = button(last ? "Terminar" : now.task && !solved ? "Pular" : "Próximo", next, "avancar");
      if (!now.task || solved) forward.classList.add("forte");
      foot.append(back, el("span", `${done + 1} de ${total}`), forward);
      foot.prepend(meter);
    }
    const scroll = card.querySelector(".corpo")?.scrollTop ?? 0;
    const same = card.dataset.passo === `${chapter}.${step}.${index}`;
    card.dataset.passo = `${chapter}.${step}.${index}`;
    card.replaceChildren(head, body, foot);
    if (same) body.scrollTop = scroll;
  }

  /** Contorna o que o passo aponta e põe o cartão do lado que não o cobre. */
  function mark() {
    const now = current();
    const found = index || !$("fim").hidden ? [] : typeof now.at === "string" ? [...document.querySelectorAll(now.at)] : now.at?.() ?? [];
    const boxes = found.flatMap((x) => {
      if (!(x instanceof Element)) return [new DOMRect(x.x - 24, x.y - 24, 48, 48)];
      const r = x.getBoundingClientRect();
      return r.width && r.height && getComputedStyle(x).visibility !== "hidden" ? [r] : [];
    });
    while (rings.children.length < boxes.length) rings.append(document.createElement("i"));
    [...rings.children].forEach((ring, i) => {
      const r = boxes[i];
      (ring as HTMLElement).hidden = !r;
      if (r) (ring as HTMLElement).style.cssText = `left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px`;
    });
    // O cartão fica do lado em que tapa menos do que aponta; no empate, à esquerda.
    // O painel de baixo é largo demais para contar.
    const aside = boxes.filter((r) => r.width < innerWidth / 2 && r.top < innerHeight - $("mesa").offsetHeight - 12);
    const width = card.offsetWidth + 20;
    const left = aside.filter((r) => r.left < width).length;
    const right = aside.filter((r) => r.right > innerWidth - width).length;
    if (aside.length) card.dataset.lado = left > right ? "direita" : "esquerda";
    // O cartão termina onde o painel de obra começa.
    card.style.setProperty("--mesa", `${$("mesa").offsetHeight + 20}px`);
  }

  function tick() {
    const now = current();
    if (!index && !solved && now.done?.(stage.watch(), before)) {
      solved = true;
      render();
    }
    mark();
    requestAnimationFrame(tick);
  }

  card.dataset.lado = "esquerda";
  go(0, 0);
  list[0].setup();
  requestAnimationFrame(tick);
}
