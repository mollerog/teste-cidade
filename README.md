# Highway

Jogo de navegador: ligue os lugares com ruas e avenidas, atravesse o riacho e segure o horário de pico.

Jogue abrindo o `index.html` da raiz, ou rode o código:

```
cd fonte
npm install
npm run dev
```

## Como jogar

1. Leia o briefing da fase **Vão do riacho**. O mapa aéreo já mostra Ipê, Olaria e Enseada, cada um com um pedaço de via.
2. Desenhe retas ou curvas. Rua e avenida. Ponte ou túnel quando o riacho pedir. Apagar devolve o custo.
3. **Soltar trânsito** só vale com as três entradas ligadas. Sem isso, a largada é recusada.
4. Os carros saem de um lugar, seguem a malha e chegam ao destino. Cada saída tem medidor verde, amarelo ou vermelho.
5. O pico dura 80 segundos. A fase conclui se o pico acaba e nenhuma saída ficou vermelha tempo demais.
6. A obra gasta o orçamento. Passar do teto não apaga a conclusão: só marca a fase fora do orçamento.
7. Pause, mude a velocidade (1×, 2×, 3×) ou recomece a fase.

Para publicar de novo na raiz:

```
cd fonte
npm run build
cp dist/malha.js dist/malha.css ../
```

O `index.html` da raiz carrega `malha.js` e `malha.css`.

## Cruzamento 3D (teste)

`cruzamento.html` é um protótipo separado, num arquivo só: abre com dois cliques, sem servidor. Ligue as duas ruas à avenida, escolha a sinalização e solte o trânsito.

```
cd fonte
npm run dev                # depois abra /cruzamento.html
npm run build:cruzamento   # gera ../cruzamento.html
```

O código fica em `fonte/src/cruzamento`. `sim.ts` é a simulação e não depende do desenho; `scripts/check-cruzamento.ts` confere as regras dela.
