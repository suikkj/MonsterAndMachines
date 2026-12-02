import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "test_rooms.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# stubs de ResourceKey/Registries
rep("""  } else cls = { __class: name };""",
    """  } else if (name === 'net.minecraft.resources.ResourceKey') {
    cls = { create: (registry, id) => ({ registry, id }) };
  } else if (name === 'net.minecraft.core.registries.Registries') {
    cls = { LOOT_TABLE: 'minecraft:loot_table' };
  } else cls = { __class: name };""")

# level com block entity
rep("""function novoLevel() {
  const blocks = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks,""",
    """function novoLevel() {
  const blocks = new Map();
  const bes = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks,
    bes,
    getBlockEntity(pos) {
      const k = pos.x + ',' + pos.y + ',' + pos.z;
      if (!bes.has(k)) {
        bes.set(k, {
          loot: null, seed: null,
          setLootTable(key) { this.loot = key; },
          setLootTableSeed(seed) { this.seed = seed; },
        });
      }
      return bes.get(k);
    },""")

# nova secao de teste antes do resumo
rep("""console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""",
    """// ------------------------------------------------- 9. bau de loot -------
console.log('\\n9) baus da biblioteca viram bau de loot (papel "Carlito Pascoal" 90%)');
{
  const ltPath = __dirname + '/out/data/dreammaze/loot_table/chests/biblioteca.json';
  let lt = null;
  try { lt = JSON.parse(fs.readFileSync(ltPath, 'utf8')); } catch (e) { }
  ok(!!lt, 'loot table existe no datapack', ltPath.split('/').slice(-2).join('/'));
  if (lt) {
    const p0 = lt.pools[0];
    const cond = (p0.conditions || [])[0] || {};
    ok(cond.condition === 'minecraft:random_chance' && Math.abs(cond.chance - 0.9) < 1e-9,
      'papel com 90% de chance', 'chance=' + cond.chance);
    const fn = (p0.entries[0].functions || []).find((f) => f.function === 'minecraft:set_name');
    ok(!!fn && fn.name.text === 'Carlito Pascoal', 'papel nomeado "Carlito Pascoal"',
      fn ? JSON.stringify(fn.name) : '-');
    ok(p0.entries[0].name === 'minecraft:paper', 'o item e papel');
    ok(lt.type === 'minecraft:chest', 'tipo chest');
    const total = lt.pools.reduce((n, pool) => n + (pool.entries || []).length, 0);
    ok(total >= 7, 'tem loot de biblioteca junto', total + ' entradas');
  }

  // colagem real: os 3 baus tem de sair com a loot table
  const r = achaSala(2);
  const lv = novoLevel();
  build(lv, r, 2);
  const def = roomsJson.find((d) => d.id === r.id);
  const arr = [];
  for (const part of def.rle.split(',')) { const [c, v] = part.split(':'); for (let i = 0; i < +c; i++) arr.push(+v); }
  const chestIdx = new Set(def.palette.map((p, i) => (p.startsWith('minecraft:chest') ? i : -1)).filter((i) => i >= 0));
  const y0 = 2 * FPITCH + 1;
  let baus = 0, comLoot = 0;
  for (let y = 0; y < def.h; y++) {
    for (let z = 0; z < def.l; z++) {
      for (let x = 0; x < def.w; x++) {
        if (!chestIdx.has(arr[(y * def.l + z) * def.w + x])) continue;
        baus++;
        const be = lv.bes.get((r.ox + x) + ',' + (y0 + y) + ',' + (r.oz + z));
        if (be && be.loot && be.loot.id === 'dreammaze:chests/biblioteca') comLoot++;
      }
    }
  }
  ok(baus === 3, 'a planta tem 3 baus', String(baus));
  ok(comLoot === baus, 'todos os baus receberam a loot table', comLoot + '/' + baus);

  // e o bau continua existindo como bloco
  let bloco = 0;
  for (const [k, id] of lv.blocks) if (id.startsWith('minecraft:chest')) bloco++;
  ok(bloco === baus, 'bloco de bau colado no mundo', bloco + ' blocos');
}

console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("test_rooms com loot ok")
