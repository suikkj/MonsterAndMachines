import io

p = 'test_v3.js'
s = io.open(p, encoding='utf-8').read()

marca = "// ------------------------------------------------------------- 5. remodel --"
assert s.count(marca) == 1

NOVO = """// ------------------------------- 4d) paredes: andar 5 fixo, onda fecha/abre --
console.log('\\n4d) paredes movedicas');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const level = {
    dimension: dim,
    setBlock() { return true; },
    getBlockState() { return stateCache['minecraft:air']; },
    playSound() { },
  };
  const srv = { runCommandSilent() { return 1; } };
  const mkP = (nome, andar) => ({
    name: nome, x: 100.5, y: andar * FPITCH + PLATE, z: 100.5, level,
    displayClientMessage() { },
  });

  DMZ.anims.length = 0;
  const p4 = mkP('W4', 4);                       // andar 5 = spruce (NARROW_FLOOR)
  let mexeu4 = false;
  for (let i = 0; i < 10; i++) if (A.shiftOneWall(srv, level, p4, 'close')) mexeu4 = true;
  ok(mexeu4 === false, 'andar 5 nao mexe em parede');
  ok(DMZ.anims.length === 0, 'nenhuma animacao no andar 5', DMZ.anims.length + ' animacoes');

  const p0 = mkP('W0', 0);
  let fechou = false;
  for (let i = 0; i < 40 && !fechou; i++) fechou = A.shiftOneWall(srv, level, p0, 'close');
  ok(fechou, 'andar 1 fecha parede', DMZ.anims.length + ' animacoes');
  const modsAntes = Object.keys(DMZ.mods).length;
  let abriu = false;
  for (let i = 0; i < 80 && !abriu; i++) abriu = A.shiftOneWall(srv, level, p0, 'open');
  ok(abriu, 'a mesma onda reabre depois');
  ok(Object.keys(DMZ.mods).length >= modsAntes, 'modificacao registrada no overlay', Object.keys(DMZ.mods).length);

  ok(C.shiftPeriod >= 6000, 'intervalo entre ondas >= 5 min', C.shiftPeriod + ' ticks');
  ok(C.shiftCooldown >= 6000, 'cooldown por jogador >= 5 min', C.shiftCooldown + ' ticks');
}

""" + marca

s = s.replace(marca, NOVO)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('test_v3: paredes (andar 5 fixo + onda)')
