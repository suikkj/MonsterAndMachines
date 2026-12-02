import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "test_v3.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# stubs: registries.ITEM + BuiltInRegistries ja existente ganha ITEM
rep("""      getKey(block) { return block.id; },
    } };""",
    """      getKey(block) { return block.id; },
      ITEM: { getKey(item) { return item.id; } },
    } };""")

# novas secoes antes do resumo
rep("""console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""",
    """// ------------------------------------------------- 6. laje entre andares ---
console.log('\\n6) dois blocos entre andares, cada um do dono certo');
{
  const blocks = new Map();
  const level = {
    dimension: 'x',
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : stateCache['minecraft:air']; },
  };
  A.buildFloor(level, 40, 40, 1);   // andar 2 (bookshelf) no chunk 40,40
  const PEDRA = new Set(['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks']);
  const baixo = new Set(), cima = new Set();
  for (const [k, id] of blocks) {
    const p = k.split(',').map(Number);
    if (p[0] < 640 || p[0] > 655 || p[2] < 640 || p[2] > 655) continue;
    if (p[1] === 1 * FPITCH) baixo.add(id);
    if (p[1] === 1 * FPITCH + 1) cima.add(id);
  }
  ok(baixo.size > 0 && [...baixo].every((x) => PEDRA.has(x)),
    'camada de baixo = teto do andar 1 (pedra)', [...baixo].map((x) => x.split(':')[1]).join(' '));
  ok(cima.size > 0 && [...cima].every((x) => x === 'minecraft:bookshelf'),
    'camada de cima = chao do andar 2 (bookshelf)', [...cima].map((x) => x.split(':')[1]).join(' '));

  // e entre o andar 2 e o 3: baixo = bookshelf, cima = smooth_quartz
  blocks.clear();
  A.buildFloor(level, 40, 40, 2);
  const b2 = new Set(), c2 = new Set();
  for (const [k, id] of blocks) {
    const p = k.split(',').map(Number);
    if (p[0] < 640 || p[0] > 655 || p[2] < 640 || p[2] > 655) continue;
    if (p[1] === 2 * FPITCH) b2.add(id);
    if (p[1] === 2 * FPITCH + 1) c2.add(id);
  }
  ok([...b2].every((x) => x === 'minecraft:bookshelf'), 'teto do andar 2 = bookshelf',
    [...b2].map((x) => x.split(':')[1]).join(' '));
  ok([...c2].every((x) => x === 'minecraft:smooth_quartz'), 'chao do andar 3 = smooth_quartz',
    [...c2].map((x) => x.split(':')[1]).join(' '));
}

// ---------------------------------------------------------- 7. fogo --------
console.log('\\n7) fogo nao pega nas bookshelfs (andar 2)');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  // a) isqueiro / carga de fogo / balde de lava barrados
  function click(itemId, dimension) {
    let canceled = false;
    A.onRightClickBlock({
      getLevel: () => ({ dimension: dimension }),
      getItemStack: () => ({ isEmpty: () => false, getItem: () => ({ id: itemId }) }),
      getEntity: () => null,
      setCanceled() { canceled = true; },
    });
    return canceled;
  }
  ok(click('minecraft:flint_and_steel', dim), 'isqueiro barrado no labirinto');
  ok(click('minecraft:fire_charge', dim), 'carga de fogo barrada');
  ok(click('minecraft:lava_bucket', dim), 'balde de lava barrado');
  ok(!click('minecraft:flint_and_steel', 'ResourceKey[minecraft:dimension / minecraft:overworld]'),
    'fora do labirinto continua normal');
  ok(!click('minecraft:stone', dim), 'bloco comum pode ser colocado');

  // b) dispensador: fogo colocado e cancelado
  let cancelado = false;
  A.onBlockPlace({
    getLevel: () => ({ dimension: dim }),
    getPlacedBlock: () => makeState('minecraft:fire'),
    getPos: () => new FakePos(1, 2, 3),
    setCanceled() { cancelado = true; },
  });
  ok(cancelado, 'fogo posto por dispensador e cancelado');

  // c) rede de seguranca apaga fogo que ja existe
  const blocks = new Map();
  const level = {
    dimension: dim,
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : stateCache['minecraft:air']; },
  };
  const yf = 1 * FPITCH + PLATE + 1;
  for (const [dx, dz] of [[0, 0], [3, -2], [-5, 4]]) {
    blocks.set((100 + dx) + ',' + yf + ',' + (100 + dz), 'minecraft:fire');
  }
  const players = {
    size: () => 1,
    get: () => ({ name: 'x', x: 100, y: yf, z: 100, level }),
  };
  A.guardFire({ getPlayerList: () => ({ getPlayers: () => players }) });
  let restou = 0;
  for (const [, id] of blocks) if (id === 'minecraft:fire') restou++;
  ok(restou === 0, 'fogo existente apagado na varredura', 'restou=' + restou);
}

console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("test_v3 com laje e fogo ok")
