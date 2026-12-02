import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "README.md")
s = io.open(p, encoding="utf-8").read()


def rep(old, new):
    global s
    assert s.count(old) == 1, "nao achei: " + old[:60]
    s = s.replace(old, new)


rep("""Material por andar em uma linha: `MATS_BY_FLOOR` no topo do script.""",
    """Material por andar: `FLOOR_MIX` no topo do script (aceita mistura).

| andar | material |
|---|---|
| 1, 5..10 | mistura fina de `stone_bricks` / `mossy_stone_bricks` / `cracked_stone_bricks` (⅓ cada) |
| 2 | `bookshelf` |
| 3 | `smooth_quartz` |
| 4 | `deepslate_bricks` + `cracked_deepslate_bricks` (½ cada) |

`framedblocks:framed_door` da biblioteca é convertido em **ar** no `build_rooms.py`
(o NBT do camuflado não sobrevive à colagem, então o bloco sairia como porta vazia).""")

rep("""**Animação**: a parede não aparece de uma vez.""",
    """**Mistura das texturas**: `brickFor` usa `hash3` (murmur-style, `mul32` em 32 bits)
por bloco. O hash antigo (`x*31 + z*17 + y*7`) deixava **87% dos vizinhos iguais** —
era isso que aparecia como faixa. O novo fica em ~33%, que é o esperado para 3
variações (sal e pimenta de verdade).

**Animação**: a parede não aparece de uma vez.""")

rep("""## Arquivos""",
    """## Refazer o labirinto (`/dreammaze remodel`)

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

## Arquivos""")

rep("""node test_rooms.js dreammaze.js   # 18 checks (salas: 3%, colagem, portas)""",
    """node test_rooms.js dreammaze.js   # 18 checks (salas: 3%, colagem, portas)
node test_v3.js dreammaze.js      # 23 checks (textura, andar 4, quebra, remodel)""")

rep("""python3.12 rhino_check.py         # 24 checks no Rhino REAL do pack""",
    """python3.12 rhino_check.py         # 28 checks no Rhino REAL do pack""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("README v3 ok")
