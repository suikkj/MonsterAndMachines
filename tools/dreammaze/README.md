# DreamMaze v2 — labirinto procedural infinito (KubeJS / NeoForge 1.21.1)

Dimensão `dreammaze:dreammaze`: **10 andares**, cada um um labirinto **diferente**,
gerado por PRNG determinística a partir de `(tile, andar)`. Infinito em X/Z.

```
/dreammaze                 status
/dreammaze enter [andar]   entra (1..10)
/dreammaze leave           volta para onde você estava
/dreammaze debug           contadores da fila + escadas do andar
/dreammaze rebuild [raio]  reconstrói os chunks já carregados ao redor
/dreammaze walls on|off    liga/desliga paredes móveis (op)
/dreammaze reset           zera o overlay de paredes alteradas (op)
```

Entrada pelo **Bilhete de Expedição** ou por `215.5 / 2 / 215.5` (célula 35,35 do andar 1).

## Geometria (vem do `Labirinto2.schematic`)

| | |
|---|---|
| parede | **1 bloco** de espessura |
| corredor | **11 blocos** (passo de célula 12) — salas altas e largas |
| célula | 32 × 32 por tile → **1.024 células por tile/andar** |
| tile | 384 × 384 blocos = 24 × 24 chunks (emenda exata) |
| laje | 2 (stone_bricks + moss_block, gerada pelo flat) |
| parede (altura) | **20** (do `LaburintoMerlin.schem`) |
| paleta | `stone_bricks`, `mossy_stone_bricks`, `cracked_stone_bricks` e `moss_block` — **parede, chão e teto** com a mesma mistura (46/22/17/15%) |
| passo do andar | 22 (2 + 20) |
| andares | 10 → topo em y=220 |
| altura da dimensão | 224 (14 seções), barreira invisível em y=220 |

Custo real: **~880 blocos por chunk-andar** (v1 maciço era 24.900 por chunk).
A geração é **por andar**: a fila enfileira `(chunk, andar)` do andar do jogador e do
andar de baixo, num raio de 8 chunks, a cada 20 ticks.

## Como o labirinto é gerado (`dreammaze.js`)

1. `seedOf(tx, tz, f, salt)` — FNV + xor-shift de 32 bits, **sem `Math.imul`**
   (o Rhino do KubeJS pode não ter; `mul32` faz a multiplicação por split de 16 bits).
2. `makeBits` — *recursive backtracker* iterativo sobre 64×64 (labirinto perfeito),
   depois **braid**: 65% dos becos ganham uma aresta extra (sobram ~6,5%).
3. **Portas de emenda**: 1/8 das bordas oeste e norte de cada tile é forçada aberta.
   A parede da borda pertence a um único tile, então não precisa haver acordo entre
   vizinhos — e nenhum tile fica ilhado.
4. `stairCells(tx, tz, f)` — 6 poços por tile/andar, escolhidos entre células de
   grau ≤ 2. **O andar de cima (10) não tem poço para cima** (furaria a barreira).

bits por célula: `1` = parede oeste aberta, `2` = parede norte aberta.

## Escadas

Poço = núcleo **3×3 no canto da célula** (a célula de 11 continua passável em L),
com **44 lajes** (`stone_brick_slab`, degrau de 0,5) nos 8 blocos do perímetro,
uma coluna central maciça e furo de 3×3 nas duas lajes do andar de cima.

- 44 × 0,5 = **22 blocos = exatamente um andar**.
- 4 blocos de subida por volta → 3,5 de vão livre para a cabeça.
- A laje `type=bottom` é o estado padrão do bloco: sobe de qualquer lado, sem
  precisar criar blockstate com propriedade (o que o Rhino não garante).
- Poços em células **diferentes a cada andar** → subir duas vezes leva a lugares
  sem relação. É o que impede decorar o caminho.

## Salas (Museu e Biblioteca)

As duas plantas têm **24×24×20** — que é exatamente **2×2 células** (24 = 2×12)
e a **altura útil de um andar** (20). Por isso encaixam na grade sem remendo.

| planta | andar | material do andar | como entra |
|---|---|---|---|
| `Museu.schem` | **2** (índice 1) | `bookshelf` | 3% por região de 64 chunks |
| `BibliotecaLab.schem` | **3** (índice 2) | `smooth_quartz` | 3% por região de 64 chunks |

- Sorteio determinista por `(região 128×128, andar)`: `seedOf(rx, rz, f)` → 3% em
  100. A sala nasce em célula múltipla de 12, então as paredes dela coincidem com
  as do labirinto.
- A colagem é **por fatia de chunk**: cada chunk escreve só a parte da sala que
  cai nele, então não importa a ordem de geração.
- A sala traz paredes próprias → o gerador **não** constrói parede de labirinto
  dentro dela, e **não** coloca poço de escada lá.
- **Portas**: cada aresta aberta do labirinto que encosta na sala ganha um vão de
  3×4. Se a sala ficar cercada dos 4 lados (nenhuma aresta aberta), abre uma
  porta de serviço no oeste — isso só *acrescenta* passagem, nunca isola.
- O piso da sala cai no nível do corredor (`f*22+1`), e o anel de 1 bloco entre o
  teto dela e a laje do labirinto é selado com o material do andar.
- Bloco de mod que não exista no pack vira ar (aviso no log), nunca crash.

Material por andar: `FLOOR_MIX` no topo do script (aceita mistura).

| andar | material |
|---|---|
| 1, 5..10 | mistura fina de `stone_bricks` / `mossy_stone_bricks` / `cracked_stone_bricks` (⅓ cada) |
| 2 | `bookshelf` |
| 3 | `smooth_quartz` |
| 4 | `deepslate_bricks` + `cracked_deepslate_bricks` (½ cada) |

`framedblocks:framed_door` da biblioteca é convertido em **ar** no `build_rooms.py`
(o NBT do camuflado não sobrevive à colagem, então o bloco sairia como porta vazia).

## Regras da dimensão

| regra | como |
|---|---|
| **nenhum mob nasce** | bioma com `spawners` vazios + `FinalizeSpawnEvent` cancelado para `NATURAL`, `CHUNK_GENERATION`, `STRUCTURE`, `PATROL`, `REINFORCEMENT`, `JOCKEY`, `EVENT`, `TRIGGERED`, `TRIAL_SPAWNER` |
| **pode colocar mob** | `SPAWNER`, `SPAWN_EGG`, `/summon`, `MOB_SUMMONED`, `BREEDING`, `BUCKET`, `DISPENSER` liberados |
| **não quebra a estrutura** | `BlockEvent.BreakEvent` cancelado por **posição** (parede, laje, poço, barreira) e por material do labirinto |
| **bloco do jogador quebra normal** | a checagem é por posição, não por material |
| **explosão não abre buraco** | `ExplosionEvent.Start` cancelado na dimensão |
| **não dá pra voar** | `mayfly=false` + `flying=false` a cada tick; devolvido ao sair |
| **passe livre = OP (nível 2)** | `isOp()` checa `player.hasPermissions(2)` (com fallback na lista de OPs do servidor). Quem é OP voa livremente e quebra qualquer bloco do labirinto; quem não é continua sem voo e sem quebrar a estrutura. Vale para o `suikkj` e para qualquer outro opado — sem lista fixa de nick, ganha/perde na hora |
| **dia e noite normais** | `natural:true`, sem `fixed_time` → `/time set` funciona |
| **céu visível no topo** | barreira invisível em y=220 em vez de teto sólido |

## Paredes móveis

A cada ~40 s, para cada jogador dentro, uma parede **abre ou fecha** num raio de 6
células (11×1×20 = 220 blocos). Antes de aplicar, o código testa `tileConnected`:
se a mudança isolar qualquer área, ela é descartada. Emendas nunca fecham.

**Mistura das texturas**: `brickFor` usa `hash3` (murmur-style, `mul32` em 32 bits)
por bloco. O hash antigo (`x*31 + z*17 + y*7`) deixava **87% dos vizinhos iguais** —
era isso que aparecia como faixa. O novo fica em ~33%, que é o esperado para 3
variações (sal e pimenta de verdade).

**Animação**: a parede não aparece de uma vez. Fechando, ela **desce do teto**; abrindo,
sobe do chão — uma camada horizontal por vez (`ANIM_LAYER_EVERY` ticks, padrão 2),
20 camadas = ~2 s, com som no fim. A fila fica em `DMZ.anims` e roda no tick, mesmo
com as paredes desligadas. Foi escolhido preenchimento progressivo em vez de
`block_display`: 220 entidades por parede voltariam o problema de bloco invisível
que a gente acabou de caçar, e display entity nasce invisível por 1 tick.
Estado fica em `persistentData['dreammaze.mods.v2']` (a chave v1 é ignorada de
propósito: índices de 0..19 aplicados numa grade de 64 abririam a parede errada).

## Refazer o labirinto (`/dreammaze remodel`)

`/dreammaze remodel [raio]` (perm 2, raio 1..12, padrão 4):

- sorteia **labirintos novos** para os tiles em volta do jogador (andar atual ±1),
  usando `makeBits(tx, tz, f, salt)` com semente nova;
- apaga as paredes móveis daqueles tiles (o labirinto novo já nasce conectado);
- troca o labirinto **camada por camada**, 1 camada por tick (20 ticks = 1 s por
  chunk-andar), na mesma animação da construção — a parede sobe/afunda na frente
  do jogador;
- não mexe nas salas (museu/biblioteca ficam intactas);
- no fim consolida o labirinto novo como oficial (`DMZ.gen`) e descarta o `rgen`.

`/dreammaze remodel stop` interrompe. O estado vive em `DMZ.remodel`, então
sobrevive a reload de script.

## Proteção de quebra (por que dava pra quebrar)

A checagem era `if (!MATS[bloco]) return` — uma **lista fixa com as 4 pedras**.
Quando os andares 2/3 viraram `bookshelf`/`smooth_quartz` e as salas entraram, todo
bloco desses materiais deixou de ser reconhecido como estrutura e passou a ser
quebrável. Além disso, `isOp(null)` estourava dentro do `try` e o evento **não era
cancelado** quando `getPlayer()` vinha nulo.

Agora:

- `MATS` é montado a partir das misturas (`WALL_MIX`, `FLOOR_MIX`) **e** das paletas
  das salas — material novo entra na proteção sozinho;
- `isStructurePos` continua valendo como segunda barreira (parede, laje, poço, barreira);
- `BlockEvent$EntityPlaceEvent` registra o que o jogador **coloca** (`DMZ.placed`,
  poda em 30 min) e o `BreakEvent` libera exatamente esses blocos — é isso que
  mantém "posso colocar e quebrar meus blocos" sem afrouxar a estrutura;
- `isOp` só é chamado se o jogador existir (OP nível 2 continua com passe livre — se
  um jogador seu quebra tudo, confira `/op list`).

## Arquivos

| arquivo | papel |
|---|---|
| `dreammaze.template.js` | fonte; vira `dreammaze.js` no build |
| `build_data.py` | gera o datapack (`flat` de 221 camadas + barreira) e o `dreammaze.js` |
| `deploy.py` | copia para `Desktop/Kubejs Server/kubejs` e para o share do servidor |
| `verify2.js` | 29 checagens: conectividade (grafo e bloco), emendas, escadas, custo |
| `test_v2.js` | 34 checagens: regras, comandos, voo, spawn, paredes móveis |
| `mirror.py` + `dump_bits.js` | reimplementa o gerador em Python e compara bit a bit (36 casos) |
| `preview2.py` | desenha `preview_v2.png` |
| `wipe_dim.py` | apaga a dimensão antiga (servidor parado) |
| `build_rooms.py` | converte os `.schem` das salas em `rooms_data.json` (RLE) |
| `test_rooms.js` | 18 checagens das salas |
| `_legacy/` | versão v1 (grade 20×20, tabelas fixas) — não usar |

## Testes

```
node verify2.js dreammaze.js      # 32 checks (gerador, escadas, custo)
node test_v2.js dreammaze.js      # 34 checks (regras, comandos, voo)
node test_free.js dreammaze.js    # 19 checks (OP)
node test_rooms.js dreammaze.js   # 18 checks (salas: 3%, colagem, portas)
node test_v3.js dreammaze.js      # 23 checks (textura, andar 4, quebra, remodel)
python3.12 rhino_check.py         # 28 checks no Rhino REAL do pack
python3.12 mirror.py              # espelho Python do gerador
```

## Limitações conhecidas

- pistão ainda pode empurrar bloco de parede (mesma da v1);
- `/reload` troca o script, mas **chunk já gerado não é reescrito** — use
  `/dreammaze rebuild <raio>` perto de você;
- a dimensão antiga precisa ser apagada (`wipe_dim.py --force`, servidor parado)
  porque a geometria mudou de 10/10 para 1/5.
