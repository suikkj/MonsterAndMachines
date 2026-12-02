# DreamMaze — dimensão-labirinto infinita (KubeJS / NeoForge 1.21.1)

Gerada a partir do build `C:/Users/lucas/Desktop/LaburintoMerlin.schem`.
Padrão de **400×400 blocos = 25×25 chunks exatos**, repetido infinitamente e emendado
sem costura, com **10 andares** empilhados.

```
/dreammaze enter [andar]     entra (1..10, padrão 1)
/dreammaze leave             volta para onde você estava no overworld
/dreammaze status            andar, célula, tile, estado das paredes
/dreammaze walls on|off      liga/desliga o evento de paredes (operador)
/dreammaze reset             limpa o overlay de paredes alteradas (operador)
```
Também dá pra entrar pelo **Bilhete de Expedição** (clique direito → Sim). O bilhete
foi apontado para `dreammaze:dreammaze` (antes ia para `kubejs:expedition`) e entra
na célula (10,10) do andar 1.

Dimensão: `dreammaze:dreammaze` — **exige restart do servidor** (registro de dimensão
só acontece no boot; `/reload` não cria dimensão).

## Regras da dimensão

| regra | como |
|---|---|
| **nenhum mob nasce** | bioma com `spawners` vazios + `FinalizeSpawnEvent` cancelado para `NATURAL`, `CHUNK_GENERATION`, `STRUCTURE`, `PATROL`, `REINFORCEMENT`, `JOCKEY`, `EVENT`, `TRIGGERED`, `TRIAL_SPAWNER` |
| **pode colocar mob** | `SPAWNER`, `SPAWN_EGG`, `/summon` (`COMMAND`), `MOB_SUMMONED`, `BREEDING`, `BUCKET`, `DISPENSER`, `CONVERSION` continuam liberados |
| **chão e paredes não quebram** | `BlockEvent.BreakEvent` cancelado quando a posição é estrutura do labirinto e o bloco é material do labirinto |
| **blocos colocados quebram normalmente** | a checagem é por posição (laje / coluna de parede / poço / barreira), não por material — o que você põe no corredor é seu |
| **explosão não destrói** | `ExplosionEvent.Start` cancelado dentro da dimensão (TNT/creeper não abre buraco) |
| **não dá pra voar** | `abilities.mayfly=false` + `flying=false` + `onUpdateAbilities()` a cada tick dentro; devolvido ao sair (criativo) |
| **dia e noite normais** | `natural: true`, `has_skylight: true`, `effects: minecraft:overworld`, **sem** `fixed_time` → `/time set day`/`night` funcionam e o céu muda |
| **céu visível no andar do topo** | o teto sólido foi removido; no lugar dele uma camada de **barreira invisível** em y=220 |
| **não dá pra subir no labirinto** | a barreira em y=220 fica exatamente em cima das paredes (que terminam em y=219) → não dá para ficar em pé na parede nem voar acima dela |

## O que foi medido no schematic

| item | valor |
|---|---|
| tamanho do build | 514 × 22 × 415 (x,y,z) |
| área do labirinto | 41 × 41 unidades de 10 blocos |
| grade | parede de **10** blocos, corredor de **10**, células de 20 |
| células | **20 × 20 = 400** |
| piso | y=0 dirt + y=1 grass/stone |
| **altura da parede acima do piso** | **20 blocos** |
| grafo | 399 arestas internas = labirinto perfeito (árvore) + 1 porta na parede externa |
| becos sem saída | **47** no original → **0** depois do braid |

## Geometria vertical (altura pensada nas paredes)

```
parede .......... 20   (medida no .schem)
laje ............. 2   (stone_bricks + moss_block)
passo por andar .. 22
andares .......... 10  -> 220
teto ............. 1   (barreira invisível em y=220)
usado ............ 221
ALTURA TOTAL ..... 224 (14 seções, min_y=0, lógica 224)
```
Piso do andar *n*: y = 22·n+1 (moss). Parede do andar *n*: y = 22·n+2 … 22·n+21.

As lajes e a barreira saem do `minecraft:flat` (custo zero, gerador nativo); o script
só escreve as **paredes**.

## Por que não fica sem saída (verificado com certeza)

1. O labirinto do schematic é um labirinto **perfeito**: 400 células, 399 passagens, 47 becos.
2. **Braid**: cada um dos 47 becos recebeu 1 passagem extra (45 arestas) → **0 células de
   grau 1**, grau mínimo 2.
3. **Emendas**: 12 portas nas paredes de borda (linhas 4/7/10/13/16 + colunas 2/5/8/11/14/17
   + a porta original em j=19) ligam um padrão ao vizinho → o mundo infinito é um único
   componente, para sempre.
4. Verificação a nível de bloco no mundo realmente gerado (não no modelo):
   - 10 andares × **85.596 colunas de corredor**, todas com 20 de vão livre;
   - **85.596/85.596** colunas alcançadas a partir de 1 célula, com wrap;
   - 4 poços de escada contínuos de y=2 a y=219 e 9 lajes furadas por poço;
   - periodicidade exata: chunk (0,0) == (25,0) == (0,25);
   - **120** colunas de porta atravessando as paredes de emenda.
   → `node verify.js dreammaze.js` → **TODAS AS VERIFICAÇÕES PASSARAM**.

## Paredes que fecham e abrem

A cada 60 s, para cada jogador dentro da dimensão (cooldown 45 s), 1–2 arestas do
labirinto num raio de 3 células são abertas ou fechadas fisicamente (10×10×20 blocos),
com som, partículas e aviso na action bar.

Invariantes garantidos **antes** de qualquer alteração:

- `tileConnected(bits)` — o tile de 400 células continua 100% conexo (senão descarta e
  sorteia outra);
- portas de emenda (entre tiles) só podem **abrir**, nunca fechar → o mundo infinito
  nunca se separa em salas isoladas.

Estado salvo em `server.persistentData["dreammaze.mods"]` e reaplicado quando o chunk
regenera. Teste: `node test_shifts.js dreammaze.js 500` → 500 alterações, 0 perdas de
conectividade, blocos físicos conferindo com o overlay.

## Como a geração roda (depois do incidente de 30/11)

O `ChunkEvent.Load` **só enfileira** o chunk — ele nunca toca no `Level`. Tocar em
`level.getBlockState`/`setBlock` ali faz `getChunk`, e durante o load (com c2me gerando
em paralelo) isso trava a thread principal. A construção acontece no `ServerEvents.tick`,
com orçamento:

```
BUILD_BUDGET_MS     = 10   // ms de trabalho por tick
BUILD_MAX_PER_TICK  = 6    // teto de chunks por tick
```

Dois passes por chunk:

| passe | o que escreve | blocos (canto / típico) | quando |
|---|---|---|---|
| 0 — casca | só a coluna de parede visível | 5.600 / ~3.500 | assim que o chunk carrega |
| 1 — interior | o miolo invisível das paredes | 32.400 / ~16.000 | sobra de tempo, sem pressa |

Soma dos dois = **parede 100% maciça** (verificado: `test_passes.js` compara com a
construção completa em 6 chunks, inclusive negativos). O passe 1 é invisível porque
quebrar bloco está bloqueado — e se o servidor desligar antes dele terminar, ninguém vê.

Nunca é forçado um load: `drainQueue` só constrói se `chunkSource.hasChunk(cx,cz)`
já for verdadeiro. Se o chunk saiu, o pedido é descartado e volta quando ele carregar.

Custo total (se tudo fosse de uma vez): ~24.900 blocos/chunk, 14.881.752 por tile de
25×25. Com `HOLLOW = true` o passe 1 nunca roda (paredes ocas, ~5.500/chunk).

## Incidente 30/11 04:10 — servidor travou ao entrar

Sintoma: `latest.log` para em `04:10:32` no meio de worldgen, sem crash-report e sem
shutdown; `world/dimensions/dreammaze/**/region/*.mca` com **0 byte**; nenhum log novo
por 17+ min. Ou seja: não foi timeout de cliente nem crash — a thread principal ficou
presa.

Causa provável (dois padrões que existiam no código e batem com o horário):

1. o bilhete fazia **25 `getChunk` síncronos** em laço na thread principal — com c2me
   (18 threads de geração) isso é a receita clássica de deadlock/espera longa;
2. `alreadyBuilt`/`buildChunk` rodavam **dentro** do `ChunkEvent.Load`, chamando
   `level.getBlockState`/`setBlock` → `getChunk` no meio do load do próprio chunk.

Correção: as duas coisas saíram (fila + orçamento + 2 passes, ver acima) e o bilhete
não pré-gera mais nada. `enter` também só toca o chunk de destino.

## Arquivos

```
kubejs/data/dreammaze/dimension/dreammaze.json        flat 221 camadas + bioma
kubejs/data/dreammaze/dimension_type/dreammaze.json   min_y 0, height 224, luz 0.5, dia/noite
kubejs/data/dreammaze/worldgen/biome/dreammaze.json   sem spawners, céu de overworld
kubejs/server_scripts/dreammaze.js                    gerador + regras + eventos + comandos
kubejs/server_scripts/expedition_ticket.js            bilhete agora leva ao DreamMaze
kubejs/startup_scripts/dreammaze_boot.js              cria global.dreammaze
```

Ferramentas (não vão para o servidor):

```
_tools/dreammaze/build_data.py           relê o .schem e regera TUDO (tabelas, js, datapack)
_tools/dreammaze/dreammaze.template.js   fonte do script (placeholder das tabelas)
_tools/dreammaze/expedition_ticket.js    fonte do bilhete
_tools/dreammaze/harness.js              roda o JS real com stubs Java e despeja blocos
_tools/dreammaze/verify.js               verifica o mundo gerado (conectividade, poços, período)
_tools/dreammaze/test_shifts.js          estresse do evento de paredes
_tools/dreammaze/test_commands.js        árvore de /dreammaze + handlers
_tools/dreammaze/test_rules.js           proteção de quebra, explosão, spawn, voo, barreira
_tools/dreammaze/test_passes.js          casca + interior == mundo completo
_tools/dreammaze/test_infinite.js        andares infinitos (inclui coordenadas negativas)
_tools/dreammaze/test_ticket.js          bilhete de expedição -> DreamMaze
_tools/dreammaze/preview.py              PNGs de prévia (mapa + corte vertical)
_tools/dreammaze/deploy.py               copia para o espelho local e para o share
_tools/dreammaze/report.txt              relatório da última construção
```

## Ajustes rápidos (topo de `dreammaze.js`)

| constante | efeito |
|---|---|
| `FLOORS` | número de andares (muda altura e lajes — rode `build_data.py`) |
| `HOLLOW` | `false` = parede maciça (padrão), `true` = casca oca (5× mais leve) |
| `SHIFT_PERIOD` / `SHIFT_COOLDOWN` | frequência do evento de paredes (ticks) |
| `SHIFT_MAX_DIST` | raio em células das alterações |

Depois de editar: `python3.12 deploy.py` (scripts pegam com `/reload`; o datapack
precisa de restart).

## Observações

- `ambient_light 0.5`: os andares 1–9 são fechados (sem luz do céu), então a luz de
  ambiente é o que mantém tudo visível — dia/noite muda de verdade no **andar do topo**
  e no céu, não nos andares internos. Archotes continuam funcionando normalmente.
- A barreira do topo é invisível: você vê o céu, mas não passa por ela.
- O script **não** usa `const`/`let` (reload reavalia no mesmo contexto Rhino) e não usa
  `Uint8Array` (o Rhino do KubeJS não implementa typed arrays).
- Chunks já gerados guardam o estado antigo após `/dreammaze reset` — só chunks novos
  usam o overlay limpo.
- O bioma não tem spawners, mas se você colocar um **spawner** ou usar ovo, o mob nasce.
