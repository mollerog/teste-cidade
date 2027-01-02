# Highway Labs

Jogo de trânsito em 3D para o navegador: ligue São Paulo, Guarulhos e Osasco, atravesse o Tietê e segure o horário de pico.

Abra o `index.html` da raiz com dois cliques. É um arquivo só e não precisa de servidor.

## Modos

- **Campanha**: sete missões, cada uma em três tamanhos de mapa, com a obra salva à parte. Fácil é o mapa normal; Médio tem o dobro da área e ganha uma rodovia de fora; Difícil tem 4 vezes a área, com 5 cidades e 2 rodovias de fora.
  1. **Grande São Paulo**: atravesse o Tietê.
  2. **Serra do Mar**: a serra só se atravessa por túnel; na garganta cabe uma via.
  3. **Baixada Santista**: o canal do porto aceita uma travessia só (duas no Difícil).
  4. **Brasília**: não há semáforo.
  5. **Pantanal**: a área alagada só se atravessa por viaduto.
- **Sandbox**: mapa livre, do tamanho do difícil.

## Configurações

A engrenagem da tela de início guarda no navegador o volume (o jogo ainda não tem som), tela cheia, gráficos altos ou leves, as nuvens entre as telas e a velocidade da câmera. Fica em `fonte/src/highway/settings.ts`.

## Tutorial

**Como jogar**, na tela de início (ou o botão **Tutorial** durante a partida), abre um passo a passo jogando de verdade numa cópia de treino da Grande São Paulo, sem mexer na obra nem nas estrelas do jogador. Os textos ficam em `fonte/src/highway/tutorial.ts`: **ao mudar uma função, um botão ou uma regra do jogo, atualize o passo correspondente.** A obra pronta do botão "Montar para mim" é `tutorial-obra.json`.

## Como jogar

1. Cada cidade chega com uma ponta de via dentro da linha tracejada, que é a área de obra. Algumas entregam só uma rua de bairro; outras, e uma rodovia de fora em Brasília, chegam em duas pistas separadas de mão única (uma vem, a outra volta). Toque numa seta laranja e depois onde a via termina.
2. Escolha no painel:
   - **Traçado**: reta, curva ou arco. Trocar muda o tipo de uma via pronta e inverte a mão única. Encaixes: ligar, ângulo, grade e emendar trechos.
   - **Via**: rua, avenida e rodovia, de mão dupla ou única, com até três faixas por sentido; a rodovia também tem 3 + 3 e mão única de 4 faixas.
   - **Altura**: chão, três níveis de elevado e três de túnel, com o custo de cada um. PageUp e PageDown mudam o nível.

   Cruzar outra via no chão abre um cruzamento sozinho.
   Uma via de mão única pode sair do centro da outra ou de uma faixa, em qualquer ângulo. Segure Shift para ela não encaixar na via e ficar solta ao lado.
   Com **Demolir**, um clique tira um pedaço da via. Segure Shift, ou escolha **Só uma faixa**, para tirar só a faixa debaixo do mouse.
3. Clique num cruzamento para editar:
   - **Rotas**: para quais faixas cada faixa pode ir. Se ninguém mais atravessa, o cruzamento some e a via passa direto.
   - **Preferência**: qual faixa passa direto, cede a vez ou para sempre.
   - **Semáforo**: fases, ordem, tempo de verde, atraso do ciclo e posição do poste.
4. **Solte o trânsito**. Os carros trocam de faixa no meio da via para pegar a saída, fugir da fila e ultrapassar. Se a fila alcança a placa de uma cidade, o teste acaba.
   Durante o teste, as vias ficam verdes, amarelas ou vermelhas conforme a lentidão, e **Onde a fila trava** numera os cruzamentos que mais seguram o trânsito. O resultado continua no mapa quando você volta à obra.
5. São três dias, cada um mais cheio (na Grande São Paulo: Domingo, Dia útil e Véspera de feriado). Cada dia dá até três estrelas: aguentar o pico, ficar no orçamento e manter a espera média baixa. O segundo dia de cada missão tem um carro quebrado, que fecha a faixa até o guincho chegar; o terceiro tem chuva e um carro quebrado.

No **Sandbox**, em cima do mapa:

- **Trânsito**: quantos veículos saem de cada cidade ou rodovia de fora por minuto, e a parte de caminhões e de ônibus. Quem tem mais trânsito também recebe mais. Dá para mudar com os carros andando.
- **Mapas**: cria, abre, renomeia, duplica e apaga mapas. O mapa aberto se salva sozinho, no próprio navegador.
- **Quebrar um carro** e **Fazer chover**: com o trânsito solto, os botões ficam junto da velocidade.

**Desfazer** e **Refazer** (Ctrl+Z e Ctrl+Shift+Z ou Ctrl+Y) valem para as vias e os cruzamentos, não para o cenário.

Ao escolher um mapa na tela de início, as nuvens fecham pelos lados e abrem já no jogo (e o mesmo na volta, pelo botão Menu) (`passage.ts`; o desenho são os dois `public/nuvem-*.webp`, feitos por `scripts/nuvem.mjs`).

Onde o mapa acaba, uma camada de nuvens cobre o terreno.

Câmera: WASD ou setas para andar, Q e E para girar, roda do mouse para aproximar, botão direito arrastando para girar e inclinar. Um clique com o botão direito, ou Esc, volta um passo: solta a faixa, fecha o cruzamento, descarta o traçado e larga a ferramenta. No celular, um dedo move e dois giram e aproximam.

## Código

```
cd fonte
npm install
npm run dev      # abre o jogo em modo de desenvolvimento
npm run check    # confere as regras sem abrir a tela
npm run check:maps  # confere o mapa de cada dificuldade
npm run check:missions  # confere as outras missões
npm run types    # confere os tipos
npm run build    # gera ../index.html
```

A versão que aparece no canto da tela de início é a `version` de `fonte/package.json`, no formato `A.B.C`, e sobe em toda publicação (`npm version X.Y.Z --no-git-tag-version`, antes do `npm run build`):

- **A** é a fase: `0` é alfa. Passa para `1` (beta) só quando a Milena pedir.
- **B** sobe numa mudança significativa, e o último número volta a zero.
- **C** sobe quando a mudança é muito pequena.

Se a `main` andar antes de o seu pull request entrar, junte-a, escolha o número seguinte e gere o `index.html` de novo.

Tudo fica em `fonte/src/highway`:

- `menu.ts`: a tela de início. A foto de fundo é `public/inicio.webp`, tirada do jogo por `scripts/foto.mjs`.
- `missions.ts`, `relief.ts`, `landmarks.ts`: as outras missões, a serra e o cenário delas.
- `levels.ts`: os mapas e as dificuldades, os nomes das cidades, a quantidade de carros e o orçamento.
- `net.ts`: as vias, a obra e os ajustes dos cruzamentos.
- `junction.ts`: conflitos e preferência entre as rotas de um cruzamento.
- `traffic.ts`: a simulação, com a troca de faixa no meio da via. Não depende do desenho.
- `jam.ts`: a lentidão de cada faixa e o cruzamento culpado por cada fila. Só observa a simulação.
- `heat.ts`: as cores da lentidão sobre as vias.
- `roads.ts`, `town.ts`, `mesher.ts`, `scene.ts`: o 3D.
- `sandbox.ts`, `maps.ts`, `panels.ts`: o cenário e o trânsito do Sandbox, os mapas salvos e os painéis dos dois.
- `main.ts`: a tela.
