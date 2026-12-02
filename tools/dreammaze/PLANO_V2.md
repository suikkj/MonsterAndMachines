# DreamMaze v2 — plano de reformulação (procedural por andar)

## 1. O que os dois schematics dizem

| | `LaburintoMerlin.schem` | `Labirinto2.schematic` |
|---|---|---|
| formato | Sponge v2 (paleta) | MCEdit legado (`Blocks`+`Data`, id numérico) |
| tamanho | 514 × 22 × 415 | **1783 × 197 × 2365** (4,2 M colunas) |
| grade | célula 20 (parede **10** / corredor **10**) | parede de **1 bloco**, corredor de **1 a 23** (mediana 6) |
| células | 20 × 20 = 400 | orgânico, sem grade |
| altura de parede | 20 acima do piso | terraços de 3 a ~70, com laje em y=3 e y=78 |
| paleta | stone_bricks / cracked / mossy + grass | stone_bricks 548k, stone 502k, nether_brick 40k, cobblestone_wall 26k, **vine 21k**, oak_stairs 15k, barrier 2,5k |
| grafo | árvore perfeita (399 arestas), 47 becos | não é grafo de grade (desenho à mão) |
| lição | escala “catedral”, grade limpa | **densidade**: parede fina + corredor estreito = muito mais fácil se perder |

O v1 herdou só o Merlin: grade grossa, 400 células por tile, padrão **fixo** repetido em 4 rotações.
Resultado: o jogador memoriza. Era o oposto do que você quer agora.

## 2. Pesquisa (o que muda a decisão)

- **KubeJS não tem chunk generator.** A wiki oficial de worldgen para 1.21 é vazia; a de 1.20.1 diz
  literalmente “Doesn’t work”. O caminho continua sendo: dimensão por datapack (`minecraft:flat`
  para as lajes) + escrita de blocos em runtime. Nada mudou em 2101.7.2 (confirmado por `javap` nos
  jars do servidor: `ChunkEvent$Load`, `Level.setBlock`, `Registry.get(ResourceLocation)`).
- **WorldJS** (addon de KubeJS) só expõe builders para os geradores **vanilla** (`flat`/`noise`/`debug`).
  Não está instalado no servidor (`mods/` só tem `biolith` e `lithostitched`). Não resolve.
- **mazegen-datapack** (referência) usa *recursive backtracker* em mcfunction: confirma o algoritmo
  clássico como o mais adequado (labirinto perfeito, longo, sem becos curtos).
- Conclusão: a geração tem de ser **nossa**, determinística e barata. O ganho não vem de API nova,
  vem de **mudar a geometria e tornar o padrão procedural por (tile, andar)**.

## 3. Mudanças de desenho

### 3.1 Geometria: parede fina, corredor estreito (do Labirinto2)

```
CELLP (passo da célula) = 6     -> 1 bloco de parede + 5 de corredor
CELLS                   = 64    -> 64 x 64 = 4.096 células por tile
TILE                    = 384   -> 24 x 24 chunks (múltiplo de 16, emenda perfeita)
WALLH                   = 20    (mantido do Merlin: “catedral”)
PLATE                   = 2     (stone_bricks + moss_block, gerados pelo flat)
FPITCH                  = 22    (andar)
FLOORS                  = 10    -> 220 + barreira em y=220, height 224
```

- 10× mais células que o v1 → muito mais decisões por metro quadrado.
- Densidade de parede 30,6% (v1: 46,5%), e **1 bloco de espessura** → não há “miolo” para esconder.
- Custo: **~15.600 blocos/chunk** com os 10 andares (v1 maciço: 24.900). Mais barato *e* mais complexo.

### 3.2 Geração: procedural por (tile, andar)

- PRNG próprio, 32 bits inteiros (`mul32` por split de 16 bits + xor-shift), **idêntico em JS e Python**,
  porque `Math.imul` pode não existir no Rhino do KubeJS.
- `seed = mix(mix(mix(SEED, tx), tz), f)` → cada tile **e cada andar** tem labirinto próprio.
- *Recursive backtracker* iterativo (pilha explícita) sobre 64×64 → labirinto perfeito.
- **Braid** determinístico: abre aresta extra em ~65% dos becos (mantém ~100 becos por tile para as escadas).
- Cache LRU de bits por `(tx,tz,f)` (10.000 bits = 10 KB por entrada; teto de 64 entradas).

### 3.3 Escadas (spiral de lajes) ligando andar f ↔ f+1

- 6 poços por (tile, andar), escolhidos por PRNG entre as células de grau ≤ 2.
- Poço = núcleo **3×3 no canto da célula de 5×5** → o corredor da célula continua passável (L de 2 de largura).
- Escada = **espiral de 44 `stone_brick_slab`** (degrau de 0,5) nos 8 blocos do perímetro do núcleo,
  1 coluna central maciça, 22 níveis = exatamente um andar (FPITCH).
- Fase da espiral depende **só da célula** (não do andar) → se dois andares tiverem poço no mesmo lugar,
  a hélice continua sem degrau perdido.
- Buraco de 3×3 (menos a coluna central) nas duas lajes do andar de cima.
- Como os poços mudam de célula a cada andar, subir duas vezes te leva a lugares não relacionados →
  é o que quebra a memória espacial.

### 3.4 Geração **por andar** (10× mais barata)

Cada andar é fechado por lajes (o jogador só vê o andar em que está). Então:

- a fila passa a ser `(chunk, andar)`, não `(chunk)`;
- a cada 20 ticks, para cada jogador no labirinto, enfileira os chunks num raio de 8 **do andar dele**;
- `ChunkEvent.Load` continua enfileirando, mas só o andar do jogador mais próximo;
- sonda `alreadyBuilt(level, cx, cz, f)` (coluna de parede conhecida naquele andar) evita reescrever;
- custo por chunk-andar: **~1.560 blocos** (era 15.600 para os 10 andares de uma vez).

### 3.5 O que **não** muda

Dimensão/datapack (`flat`, 221 camadas + barreira), regras (sem spawn natural,
proteção de estrutura, explosão cancelada, sem voo, dia/noite, barreira invisível),
overlay de paredes móveis (agora abre/fecha 5×1×20 = 100 blocos por evento),
comandos e as ferramentas de verificação.

## 4. Implementação (arquivos)

1. `build_data.py` — deixa de emitir 4 tabelas fixas; emite só geometria + seed. O `dreammaze.js`
   passa a **gerar** os bits.
2. `dreammaze.template.js` — novo módulo `mazegen` (PRNG, backtracker, braid, escadas, cache);
   `isWallBlock` com `mod(x, CELLP) == 0`; fila por andar; `isStructurePos` com a nova geometria.
3. `verify.js` — flood fill por andar em mundo gerado (v1 já fazia), + checagem das escadas.
4. `test_mazegen.js` (novo) — 200 amostras de `(tx,tz,f)`: conectividade 100%, becos dentro da faixa,
   escadas presentes e ligando os dois andares.
5. `gen_mirror.py` (novo) — mesma PRNG/geração em Python; compara bits com o JS para 50 seeds
   (prova de que a verificação em Python vale para o jogo).

## 5. Migração

A dimensão atual tem chunks com a geometria antiga → **apagar `world/dimensions/dreammaze`** com o
servidor parado. Não há nada a preservar (era só laje + parede errada).

## 6. Riscos e mitigação

| risco | mitigação |
|---|---|
| PRNG divergir entre JS e Python | `test_mirror` compara 50 seeds bit a bit |
| `Math.imul` ausente no Rhino | `mul32` por split de 16 bits (só `*`, `>>>`, `&`) |
| paredes de 1 bloco deixarem “ver” o vizinho em diagonal | são 20 de altura; sem frestas |
| escada intransponível (fase/altura) | teste que sobe a espiral bloco a bloco (0,5 por degrau, 4 por volta → 3,5 de vão) |
| custo de geração | fila por andar + orçamento de 10 ms/tick + sonda de “já construído” |
| jogador cair para andar não construído | ao trocar de andar, enfileira 9×9 imediatamente; lajes sempre existem |

## 7. Critérios de aceite

- [x] 200 amostras `(tx,tz,f)`: 4.096/4.096 células alcançáveis, 0 ilhadas.
- [x] becos por tile entre 60 e 160 (nem árvore pura, nem “tudo aberto”).
- [x] 6 poços por andar, cada um com 44 lajes e passagem vertical contínua até o andar de cima.
- [x] mundo gerado: flood fill por andar = 1 componente, vão de 20 livre, período 384 exato.
- [x] custo/chunk-andar ≤ 2.000 blocos.
- [x] `verify2.js`, `test_v2.js`, `mirror.py` passando.

## 8. Revisão do plano (o que mudou ao implementar)

Três furos encontrados na revisão, corrigidos antes de codar:

1. **Emenda entre tiles.** Labirinto procedural por tile não garante ligação com o
   vizinho. A parede de borda (x=0 ou z=0 do tile) pertence a **um** tile só, então
   basta forçar 1/8 das bordas oeste e norte abertas *nele*. Nada de acordo entre
   vizinhos, e nenhum tile fica ilhado. Medido: mínimo de 4 portas na borda oeste e
   6 na norte em todas as amostras.
2. **Escada de descida.** Quem abre o furo da laje é o andar **de baixo**. Se o andar
   de baixo não estivesse construído, não haveria como descer. Solução: a fila
   enfileira sempre `f` **e** `f-1`.
3. **Topo.** O andar 10 não pode ter poço para cima — furaria a barreira de y=220 e
   daria para sair por cima. `stairCells` devolve lista vazia em `f = FLOORS-1`.

Correções menores:

- o overlay de paredes do v1 usava índice 0..19; aplicado numa grade de 64 abriria a
  parede errada → chave nova (`dreammaze.mods.v2`) e descarte do formato antigo;
- `Math.imul` não é garantido no Rhino → `mul32` por split de 16 bits (idêntico ao
  Python, provado em 36 casos);
- parede de 1 bloco não tem “miolo”, então o passe `HOLLOW`/interior da v1 deixou de
  existir; no lugar, a economia veio de construir **por andar**.

## 9. Resultado medido

| métrica | v1 | v2 |
|---|---|---|
| células por tile | 400 | **4.096** (10×) |
| parede / corredor | 10 / 10 | **1 / 5** |
| tiles distintos em X e Z | 1 padrão, 4 rotações | **infinitos** (PRNG por tile) |
| andares distintos | 4 (rotação) | **10 por tile** (PRNG por andar) |
| escadas | 4 poços fixos | **6 por tile/andar, mudam de célula** |
| blocos por chunk | 24.900 (macIço) | **~880 por andar** |
| conectividade | árvore + braid fixos | 320/320 amostras OK |
| espelho Python↔JS | — | 36/36 idênticos |

Distância máxima dentro de um tile: **224 células ≈ 1.344 blocos** de caminho
(sem contar voltas), ou seja, atravessar um tile na melhor das hipóteses leva
mais de mil blocos andando.

