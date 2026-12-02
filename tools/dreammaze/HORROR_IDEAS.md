# DreamMaze — catálogo de eventos de terror (baseado no pack Ato 2)

Levantado em 02/12/2026 a partir dos jars do cliente
`C:\Users\lucas\curseforge\minecraft\Instances\Ato 2 - Entre Monstros e Máquinas Official\mods`
(606 mods). Tudo aqui é verificável no pack: sons, pinturas e ganchos existem de fato.

## 0. O que já está pronto (não precisa criar nada)

### Bancos de som que **já vêm no pack** (todo cliente tem)

`horror_element_mod` — 9 eventos:
```
kids_laughing · breaking_glass · laboratory_alarm · heart_beating · acouphene
predator_clicking_noise · screamer · window1 · window2
```

`discerning_the_eldritch` — 38 eventos, os úteis:
```
insanity_voices · entity.gaoler.ambient · entity.gaoler.step · entity.gaoler.roar
ascended_one_theme · ascended_one_transition · test_boss_music · silence_cast
esoteric_edge_slash · mend_flesh · clap
```

Vanilla (sempre seguro): `ambient.cave`, `entity.warden.*`, `block.sculk_shrieker.*`,
`block.sculk_sensor.*`, `block.deepslate.*`, `entity.vex.*`, `entity.phantom.*`,
`block.wood.step`, `block.gravel.step`, `block.chest.open`, `entity.item.pickup`.

Isso resolve o problema nº 1 de terror em servidor: **não precisa de resource pack** —
os sons já estão instalados no cliente de todo mundo.

### Pinturas (`darkpaintings`, 50 variantes)

Úteis para o museu, com tamanho real:
```
1x1: acorn · shroom · pumkin · scarlet_moon · seavibe · hoot · mr_moon · bubbles · kerstball
1x2: antler_maze · constellation_libra · sunset · the_tower · silent_watcher · nighttime_calico
2x1: daybreak · foreck_skull · a_distant_light · watching_the_sunset · oceanic_view
2x2: waterway · skeleton_gothic · the_wheel · omens_wing · the_secret_neighborhood · santa_moon
4x2: lumberjack · village
4x4: whale_dream
```
`silent_watcher`, `foreck_skull`, `skeleton_gothic` e `the_tower` são as de clima de terror.

### Ganchos que o `dreammaze.js` já expõe

`ServerEvents.tick` com orçamento e detector de stall · `playSound` posicional ·
fila de animação por camada (`queueWallAnim`/`stepAnims`) · `remodel` · `rebuild` ·
`walls on|off` · salas coladas · baús com loot table · proteção de quebra · guarda de fogo ·
`runCommandSilent` (title, effect, bossbar, weather, summon).

## 1. Eventos de servidor (funcionam sem tocar no cliente)

| # | nome | como fazer | andar | custo |
|---|---|---|---|---|
| 1 | Batimento que cresce | `heart_beating` a 8 blocos atrás, volume subindo 0.3→1.0 em 12 s, para se o jogador olhar | 1–4 | 1 som/2 s |
| 2 | Zumbido (acouphene) | `acouphene` no próprio jogador, volume 0.15, 20 s | todos | 1 som |
| 3 | Risada de criança | `kids_laughing` a 15–25 blocos, pitch 0.85, some quando o jogador chega perto | 1–2 | 1 som |
| 4 | Vidro quebrando atrás | `breaking_glass` + 3 blocos de `glass` virando ar num corredor já visitado | 3 | 1 som + 3 blocos |
| 5 | Alarme de laboratório | `laboratory_alarm` com `pitch 0.6` e `volume 0.5` | 6 | 1 som |
| 6 | Clique do predador | `predator_clicking_noise` a 6 blocos, sem entidade nenhuma | 4–5 | 1 som |
| 7 | Grito (screamer) | `screamer` **só uma vez por jogador por sessão** + `blindness` 10 ticks | qualquer | 1 som |
| 8 | Vozes da insanidade | `insanity_voices` a 10 blocos, `pitch 0.7` | 3–4 | 1 som |
| 9 | Gaoler rondando | `entity.gaoler.step` em sequência de 4 passos se aproximando | 4 | 4 sons |
| 10 | Rugido distante | `entity.gaoler.roar` a 40 blocos, volume 0.4 | 4 | 1 som |
| 11 | Janela/porta batendo | `window1`/`window2` atrás do jogador + `queueWallAnim` fechando a aresta que ele cruzou | 2 | 1 som + anim |
| 12 | Bossbar "???" | `/bossbar add`, enche 40 s, esvazia de uma vez | qualquer | 1 comando |
| 13 | Título seco | `/title @s subtitle "ARE YOU STILL YOU?"` (texto do próprio mod eldritch) | 4 | 1 comando |
| 14 | Escuridão oficial | `/effect give @s minecraft:darkness 6 0 true` | 4 | 1 comando |
| 15 | Piscada | `blindness` 12 ticks + `nausea` 40 ticks | qualquer | 1 comando |
| 16 | Fake player | armor stand + cabeça de jogador + name tag, some a <8 blocos | 2 | 1 entidade |
| 17 | Andar gêmeo | `tp` para a mesma coordenada **um andar abaixo** (geometria idêntica) | 2–3 | 1 comando |
| 18 | Escada que trai | 1 em 6 subidas devolve ao andar de baixo | 5 | 1 comando |
| 19 | Tocha que apaga | `BlockEvents.placed` de tocha → ar + devolve o item 2 s depois | 1–3 | 1 evento |
| 20 | Baú que mente | ao abrir, troca a loot table para `andar4` (sculk/discos) | 3 | 1 evento |
| 21 | Relógio parado | trava `dayTime` em 18000 por 3 min | qualquer | 1 comando/20 s |
| 22 | Refazer atrás | `remodel 6` automático ao descer um andar | 4–6 | já existe |
| 23 | Presença invisível | mob `NoAI + Silent + Invisible` teleportado a 10 blocos, some em 3 s | 4 | 1 entidade |
| 24 | Inventário traiçoeiro | dá papel nomeado e remove **1 item barato** aleatório | qualquer | 1 evento |

## 2. Ideias novas, específicas do pack

25. **Museu que muda de quadro** — o museu usa `darkpaintings`; quando o jogador
    atravessa a sala e volta, 1 quadro troca de variante (`silent_watcher` no lugar de
    uma paisagem). Precisa: guardar as posições das pinturas por sala e re-`summon`.
26. **Sala do Carlito é um arquivo** — a biblioteca tem o papel "Carlito Pascoal" (90%).
    Se o jogador pegar o papel, a **próxima** biblioteca que ele encontrar tem um
    `written_book` com a mesma caligrafia e uma frase nova. Usa `ItemEvents.pickedUp`
    + estado em `persistentData`.
27. **Andar 4 é o Otherside** — o pack tem `deeperdarker` e `create_deep_dark`. Usar
    `block.sculk_shrieker.shriek` a cada ~40 s no andar 4 e apagar as luzes do andar
    quando o shrieker dispara (sculk "reage" ao jogador).
28. **Sable (física) como susto** — o pack tem `sable`. Uma parede que **desaba** em
    blocos físicos (ou um bloco flutuando que cai quando você passa) é o tipo de coisa
    que nenhum outro pack consegue fazer. Precisa testar a API do Sable pelo KubeJS.
29. **Ars Nouveau como gatilho** — o pack tem `ars_nouveau` + 8 addons. Um ritual
    "ritual of the watching" que o jogador encontra e, ao ativar, dispara um evento de
    terror no andar inteiro. Usa `BlockEvents.rightClicked` no bloco de ritual.
30. **Voidscape / abyssia** — dimensões de vazio no pack: um corredor do andar 6 pode
    abrir uma fenda de 1 bloco para o Voidscape (visual, não passável).
31. **Culto da noite** — o pack tem `bloodlines` (noble/zealot/bloodknight) e
    `discerning_the_eldritch` (apostle, blood witch). No andar 3, um "altar" de
    `darkpaintings` + `candle` e, se o jogador ficar 10 s parado perto, `ascended_one_theme`
    começa a tocar baixinho.
32. **`darksleep`** — dormir na dimensão (se ele deixar) vira gatilho: acordar em outro
    ponto do labirinto, com o inventário intacto e um `heart_beating` na primeira noite.
33. **Farsight** — o pack tem `farsight` (renderização distante). Um "vulto" colocado a
    200 blocos pode ser visto de longe antes de sumir quando você se aproxima.

## 3. Diretor de tensão (arquitetura)

```
tensao 0..100 por jogador
  sobe: tempo no escuro, andar mais fundo, distância da última tocha
  desce: achar tocha, abrir baú, matar algo
evento: só se cooldown (25–60 s) e tensao >= limiar do evento
pool por andar (1..6), nunca dois eventos no mesmo tick (usa o `stalled`)
```

Regras que valem a pena:
- som **sempre posicional** — `@a` play vira trilha sonora e mata o medo;
- silêncio entre eventos é parte do design (30–60 s);
- nunca dano: terror que mata vira raiva;
- `screamer` 1× por sessão por jogador (o resto é o que constrói);
- teleporte só com retorno garantido no mesmo tick.

## 4. O que NÃO dá em KubeJS puro

- overlay de estática/BSOD em tela cheia, tremor de câmera, fog dinâmico, falso crash:
  precisam de `kubejs/client_scripts` (e alguns de mixin). Dá para fazer, mas é outro
  escopo e precisa validar a API de render do KubeJS 2101.
- **Não** confiar em `ClientEvents` sem abrir o jar: a lista de eventos de cliente muda
  entre builds do 2101.

## 5. Ordem sugerida de implementação

1. `horror.js` com os itens 1, 2, 3, 6, 8, 12, 13, 14 (só som/comando, zero risco).
2. Itens 11, 17, 18, 19, 22 (usam o que o labirinto já tem: animação, tp, remodel).
3. Item 25 (quadros do museu com `darkpaintings`) — melhora visual imediata.
4. Itens 20, 24, 26 (precisam de estado por jogador em `persistentData`).
5. Itens 28, 29, 31 (dependem de API de outros mods — testar isolado antes).

---

# ESTADO EM 02/12/2026 — implementado

Arquivo novo: `kubejs/server_scripts/dreammaze_horror.js` (md5 `fafeec55721d9b40a87d0984b19e6ef6`).
Gerador regerado: `dreammaze.js` (md5 `655214a94e6c925598db8d942d87f3db`) com `remodelAt` exportado.
Testes: `test_horror.js` — 34 checagens; suíte total 214 + 28 Rhino.

| pedido | estado | como |
|---|---|---|
| Museu com quadros que mudam | FEITO | `repaint`: mata as paintings da sala e ressorteia (16 variantes, 9 do `darkpaintings`), cooldown 400 ticks |
| Andar 4 que reage | FEITO | `escuro`: shrieker + 2 clicks + `darkness` 5 s + 10 partículas de sculk |
| Dormir -> teleporte ~500 | FEITO | detecta `isSleeping()` true->false; 470-530 blocos, mesmo andar, acha vão com ar em cima/embaixo |
| Parede que desaba | FEITO | painel 3x3, 1 camada/2 ticks de cima p/ baixo, 3 `falling_block` (DropItem:0, HurtEntities:0), kill em 2 s, reconstroi em 15 s |
| Tocha que apaga | FEITO | 55% no `EntityPlaceEvent`; 4-15 s depois vira ar + som + devolve o item |
| Passos atrás | FEITO | 4 passos de 6.5 a 2.3 blocos atrás do vetor de visão, 1 a cada 7 ticks |
| Refazer ao redor | FEITO | evento `refaz` nos andares 5+ -> `api.remodelAt(player, 4)`; comando `/dreammaze remodel` inalterado |
| Dois jogadores: parede | FEITO | 3-14 blocos de distância, 20% por tentativa, parede 7x3 perpendicular subindo em 3 camadas |
| Falso crash | REMOVIDO | pedido de cliente — retirado a pedido |
| Tela tremendo | REMOVIDO | idem |
| Estática | REMOVIDO | idem (exigiria mod companheiro) |
| HUD corrompido | REMOVIDO | idem |

## Comandos
`/horror` (status) · `/horror on|off` · `/horror test foot|kids|heart|voz|janela|cego|gaoler|escuro|desaba|repaint|selar|refaz|sono`

Escopo final: **somente servidor** — nenhum arquivo de cliente foi criado ou alterado.

---

# SEGUNDA LEVA — ideias novas (02/12/2026)

Tudo aqui é executável só no servidor, com o que já existe no `dreammaze.js`
(`remodelAt`, `queueWallAnim`, `stairHoleAt`, `wallAt`, `ellBits`, `roomsNear`) e nos sons do pack.

## A. Usar o labirinto contra o jogador

1. **Remodel que persegue** — `api.remodelAt(player, 2)` a cada 60 s, sempre à frente do vetor de
   visão. O jogador vê o corredor se refazendo antes de chegar nele. Custo: 1 remodel pequeno/min.
2. **Escada fugitiva** — quando o jogador chega a 8 blocos de um poço, fecha a boca (`setBlock` ar
   na laje+barreira) e abre outro poço em uma célula 4–6 adiante. Ele vê o buraco sumir.
   Custo médio: 2 reconstruções de poço; risco: travar o jogador → sempre abrir o novo antes.
3. **Corredor que estreita** — 1 bloco de borda preenchido a cada 20 s no corredor onde ele está,
   até 11 → 9 → 7. Nunca fecha inteiro.
4. **Porta que fecha atrás** — usa `queueWallAnim` na aresta recém-cruzada, só quando a célula é
   beco sem saída. Ele fica 30 s preso e a parede sobe de novo.
5. **Rastro de material** — troca `stone_bricks` → `cracked_stone_bricks` nos blocos que ele pisa.
   Depois de 50 blocos, o caminho mostra que algo passou por ali **depois** dele.
6. **Salas só de noite** — condicionar o `pasteRoom` a `level.getDayTime() > 13000`; de dia a mesma
   coordenada é corredor vazio.

## B. Presenças (sem mob de verdade)

7. **Fake player** — `armor_stand` invisível com `player_head` do perfil do próprio jogador (ou de
   outro), 12 blocos à frente; some a <6 blocos. Custo: 1 entidade.
8. **Item que anda** — um `item` (echo_shard) teleportado 1 bloco em direção ao jogador a cada
   10 ticks, sempre atrás do vetor de visão; para quando ele olha.
9. **Eco dos próprios passos** — repetir o som de passo do bloco que ele pisou, 8 ticks depois, no
   mesmo lugar. Sensação de estar sendo seguido por si mesmo.
10. **Respiração** — `entity.warden.ambient` a volume 0.15, a cada 30 s, acelerando com HP baixo.

## C. Percepção e luz

11. **Relógio parado** — `level.setDayTime(18000)` por 3 min: a noite não passa.
12. **Tempestade no topo** — `/weather thunder` (só o andar 10 vê o céu).
13. **Flicker de tocha** — 20% a cada 5 s de apagar **uma** tocha por 2 s e reacender (ida e volta
    de `setBlock`, sem destruir).
14. **Pulso de escuridão** — `darkness` 3 s a cada 45 s, sincronizado com o shrieker do andar 4.

## D. Estado do jogador

15. **Item amaldiçoado** — dá um `echo_shard` nomeado "você" que **não pode ser dropado**
    (`ItemTossEvent` cancelado e devolvido) e sussurra enquanto está no inventário.
16. **Fome no escuro** — drena 1 de saturação a cada 10 s sem tocha acesa por perto.
17. **Você já esteve aqui** — 1% ao entrar em chunk já visitado: placa com o nome dele e a hora,
    ou baú com um item que ele perdeu antes.
18. **Morte no labirinto** — respawn na entrada + `remodelAt(6)`: os itens ficam em corredores que
    deixaram de existir.

## E. Social / meta

19. **Entrada falsa** — `tellraw @a {"text":"<Nome> entrou no jogo","color":"yellow"}` com o nome de
    alguém offline (ou de um jogador que morreu no labirinto).
20. **Chat devolvido** — guarda as últimas 3 mensagens do jogador e devolve uma 3 min depois, em
    cinza itálico, sem autor.
21. **Placar falso** — sidebar com "???" e um número que decresce sozinho, sem função nenhuma.
22. **Cada um vê uma coisa** — título/subtítulo diferente por jogador no mesmo evento (pintura é
    global, mas texto não é).
23. **Separar por andar** — em vez de parede: teleporta um dos dois para o andar de cima por 30 s.

## F. Recompensa que trai

24. **Baú armadilha** — 10% dos baús disparam `desaba` em cima e fecham a saída.
25. **Baú que foge** — ao abrir, o baú some e reaparece 8 blocos atrás, mesma loot table.
26. **Corredor de espelhos** — repete a mesma decoração 3 vezes num corredor de 30 blocos.

## G. Escalada

27. **Medidor de tensão** — tempo no andar muda o pool: a cada 5 min entram mais `escuro`/`desaba`.
28. **Contador de expedição** — `/horror status` passa a mostrar tempo no labirinto e eventos sofridos.

## Recomendação (custo x impacto)

1. **Eco dos passos** (#9) e **item que anda** (#8) — baratos, alto impacto.
2. **Porta que fecha atrás** (#4) — usa animação pronta, impacto enorme.
3. **Fake player** (#7) — 1 entidade, o clássico do gênero.
4. **Corredor que estreita** (#3) — muda a sensação do labirinto inteiro.
5. **Baú armadilha** (#24) — conecta o loot que já existe com o terror.

---

# TERCEIRA LEVA — implementado (02/12/2026)

| pedido | como ficou |
|---|---|
| **"Voce ja esteve aqui" (só placas)** | `visitaChunk`: guarda o chunk por jogador em `H.visitas`; ao voltar num chunk já visto, **1%** (cooldown 20 min por jogador) coloca uma `oak_sign` no chão à frente. Linhas: `Voce ja esteve` / `aqui.` / **nome do Fakename** / `d<dia> HH:MM` |
| **Nome do Fakename** | lido de `player.getPersistentData().getString('fakename')` — é exatamente a chave que `FakenameEvents.renderName` usa (confirmado no bytecode do `fakename-1.5.0.jar`). Fallback: displayName, depois o nick da conta |
| **Entrada/saída falsa** | `tellraw @a {"text":"[Nick] ingressou na expedição","color":"yellow"}` — mesmo texto e mesma cor do seu `expedicao_join_leave.js`, então o cliente não reescreve (ele só troca `TranslatableContents`, e tellraw é `TextContents`) |
| **Nicks** | Kali, Oribela, Carlito, Roselynne, Desi — sorteio 50/50 entre ingressou e desertou |
| **Separar por andar** | `separarPorAndar`: par a 2-14 blocos no mesmo andar -> um deles é teleportado para o **andar de cima** na mesma coordenada, com som de enderman, e volta em **600 ticks (30 s)** |

Comandos novos de teste: `/horror test placa`, `/horror test falsa`, `/horror test separar`.
`/horror status` agora mostra placas, expedicao falsa, separar e refaz.

---

# QUARTA LEVA — os 3 primeiros do Liminal (02/12/2026)

| item | estado |
|---|---|
| **1. Escuridão de verdade** | JÁ ESTAVA no ar: `dimension_type/dreammaze.json` com `ambient_light: 0.0`, `monster_spawn_light_level: 0..0`, `monster_spawn_block_light_limit: 0`, `has_skylight: true` (mantém o ciclo dia/noite no topo) |
| **2. Lâmpada on/off** | FEITO: blocos `dreammaze:lamp_on` (`.lightLevel(1.0)`, `.unbreakable()`, `.noDrops()`, `.noItem()`) e `dreammaze:lamp_off`; texturas 16x16 próprias em `assets/dreammaze/textures/block/`; colocadas no teto do andar 3 (índice 2) a cada 2 células (9 por 64x64); evento `lampada` troca por queimada + vidro quebrando + partículas (white_ash/smoke), 50% volta em 20 s |
| **3. Setores por distância** | FEITO: 0-128 acampamento (só eventos leves, intervalo x1.7) · 128-512 normal · 512-1500 hostil (+desaba/voz/escuro, x0.75) · 1500+ fundo (+gaoler/refaz, x0.55). Base = entrada (215.5, 215.5) |

Arquivos: `startup_scripts/dreammaze_lamp.js` (md5 `02fbb6f40715a4f17b7d46c582bb7fd6`) — precisa ir também no CLIENTE,
senão o bloco não registra e o modelo não é gerado. Texturas idem.
`dreammaze.js` md5 `adcffa76e0891536dd70c4d45a2d1a83` · `dreammaze_horror.js` md5 `c6d6fd75a5388fce603199b377308494`.
Testes: 62 no `test_horror`, 244 na suíte + 28 Rhino.
Comando de teste: `/horror test lampada`. `/horror status` mostra o setor de cada jogador.
