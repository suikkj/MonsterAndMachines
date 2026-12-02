import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "README.md")
s = io.open(p, encoding="utf-8").read()


def rep(old, new):
    global s
    assert s.count(old) == 1, "nao achei: " + old[:60]
    s = s.replace(old, new)


rep("""## Regras da dimensão""",
    """## Salas (Museu e Biblioteca)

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

Material por andar em uma linha: `MATS_BY_FLOOR` no topo do script.

## Regras da dimensão""")

rep("""A cada ~60 s, para cada jogador dentro, uma parede **abre ou fecha** num raio de 4
células (5×1×20 = 100 blocos). Antes de aplicar, o código testa `tileConnected`:
se a mudança isolar qualquer área, ela é descartada. Emendas nunca fecham.""",
    """A cada ~40 s, para cada jogador dentro, uma parede **abre ou fecha** num raio de 6
células (11×1×20 = 220 blocos). Antes de aplicar, o código testa `tileConnected`:
se a mudança isolar qualquer área, ela é descartada. Emendas nunca fecham.

**Animação**: a parede não aparece de uma vez. Fechando, ela sobe do chão; abrindo,
afunda do teto — uma camada horizontal por vez (`ANIM_LAYER_EVERY` ticks, padrão 2),
20 camadas = ~2 s, com som no fim. A fila fica em `DMZ.anims` e roda no tick, mesmo
com as paredes desligadas. Foi escolhido preenchimento progressivo em vez de
`block_display`: 220 entidades por parede voltariam o problema de bloco invisível
que a gente acabou de caçar, e display entity nasce invisível por 1 tick.""")

rep("""## Testes

```
node verify2.js dreammaze.js      # 29 checks
node test_v2.js dreammaze.js      # 34 checks
node dump_bits.js dreammaze.js && python3.12 mirror.py bits.json   # espelho Python
```""",
    """## Testes

```
node verify2.js dreammaze.js      # 32 checks (gerador, escadas, custo)
node test_v2.js dreammaze.js      # 34 checks (regras, comandos, voo)
node test_free.js dreammaze.js    # 19 checks (OP)
node test_rooms.js dreammaze.js   # 18 checks (salas: 3%, colagem, portas)
python3.12 rhino_check.py         # 24 checks no Rhino REAL do pack
python3.12 mirror.py              # espelho Python do gerador
```""")

rep("""| `wipe_dim.py` | apaga a dimensão antiga (servidor parado) |""",
    """| `wipe_dim.py` | apaga a dimensão antiga (servidor parado) |
| `build_rooms.py` | converte os `.schem` das salas em `rooms_data.json` (RLE) |
| `test_rooms.js` | 18 checagens das salas |""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("README atualizado")
