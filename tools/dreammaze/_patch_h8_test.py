import io

p = 'test_v3.js'
s = io.open(p, encoding='utf-8').read()

marca = "// ------------------------------------------------------------- 5. remodel --"
assert s.count(marca) == 1

NOVO = """// --------------------------- 4b) quebrar parede = teleporte de 50 blocos ---
console.log('\\n4b) punicao por tentar quebrar a estrutura');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const blocos = new Map();
  const level = {
    dimension: dim,
    setBlock(p, st) { blocos.set(p.x + ',' + p.y + ',' + p.z, st.id); return true; },
    getBlockState(p) { const k = p.x + ',' + p.y + ',' + p.z; const id = blocos.get(k); return id ? makeState(id) : stateCache['minecraft:air']; },
    playSound() { },
  };
  const pl = {
    name: 'Teste', x: 0.5, y: FPITCH + PLATE, z: 0.5, level, teleportes: [],
    displayClientMessage() { }, teleportTo(x, y, z) { this.teleportes.push([x, y, z]); this.x = x; this.y = y; this.z = z; return true; },
  };
  const evento = () => {
    let cancelado = false;
    const e = {
      getLevel: () => level,
      getState: () => makeState('minecraft:bookshelf'),
      getPos: () => new FakePos(0, FPITCH + PLATE + 1, 0),
      getPlayer: () => pl,
      setCanceled() { cancelado = true; },
    };
    A.onBlockBreak(e);
    return cancelado;
  };
  ok(evento(), 'quebra continua cancelada');
  ok(pl.teleportes.length === 1, 'jogador teleportado', pl.teleportes.length + ' teleporte(s)');
  if (pl.teleportes.length) {
    const [x, y, z] = pl.teleportes[0];
    const d = Math.hypot(x - 0.5, z - 0.5);
    ok(d >= 40 && d <= 60, 'distancia de ~50 blocos', Math.round(d) + ' blocos');
    ok(y === FPITCH + PLATE, 'sem trocar de andar', 'y=' + y);
  } else {
    ok(false, 'distancia de ~50 blocos', '-');
    ok(false, 'sem trocar de andar', '-');
  }
  evento();
  ok(pl.teleportes.length === 1, 'cooldown de 4 s entre punicoes', pl.teleportes.length + ' teleporte(s)');
}

// --------------------------------- 4c) fogo e lava sao apagados pelo guardiao -
console.log('\\n4c) fogo e lava nao sobrevivem no labirinto');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const blocos = new Map();
  const f = 1;
  const y0 = f * FPITCH + PLATE;
  const chaves = ['10,' + y0 + ',10', '11,' + y0 + ',10', '12,' + (y0 + 1) + ',10'];
  blocos.set(chaves[0], 'minecraft:fire');
  blocos.set(chaves[1], 'minecraft:lava');
  blocos.set(chaves[2], 'minecraft:flowing_lava');
  const level = {
    dimension: dim,
    setBlock(p, st) { blocos.set(p.x + ',' + p.y + ',' + p.z, st.id); return true; },
    getBlockState(p) { const k = p.x + ',' + p.y + ',' + p.z; const id = blocos.get(k); return id ? makeState(id) : stateCache['minecraft:air']; },
  };
  const pl = { x: 10.5, y: y0, z: 10.5, level };
  const lista = { size: () => 1, get: () => pl, iterator() { return { hasNext: () => false, next: () => null }; } };
  A.guardFire({ getPlayerList: () => ({ getPlayers: () => lista }) });
  const restou = chaves.filter((k) => {
    const id = blocos.get(k);
    return id && id !== 'minecraft:air';
  });
  ok(restou.length === 0, 'fogo e lava removidos', restou.length + ' sobraram');
  ok(DMZ.fireKilled >= 3, 'contador do guardiao', DMZ.fireKilled);
}

""" + marca

s = s.replace(marca, NOVO)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('test_v3: punicao + guardiao de fogo/lava')
