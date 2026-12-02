import io

p = 'test_horror.js'
s = io.open(p, encoding='utf-8').read()

# 1) registra os blocos de lampada no stub
old = "  'oak_log', 'oak_leaves', 'chest', 'torch', 'wall_torch', 'lantern', 'glowstone', 'sculk', 'sculk_vein'])"
new = ("  'oak_log', 'oak_leaves', 'chest', 'torch', 'wall_torch', 'lantern', 'glowstone', 'sculk', 'sculk_vein',\n"
       "  'lamp_on', 'lamp_off'])")
assert s.count(old) == 1
s = s.replace(old, new)

# 2) blocos de lampada tambem com namespace dreammaze
old2 = "  if (!registry['minecraft:' + id]) registry['minecraft:' + id] = { air: false };"
new2 = ("  if (!registry['minecraft:' + id]) registry['minecraft:' + id] = { air: false };\n"
        "for (const id of ['dreammaze:lamp_on', 'dreammaze:lamp_off']) if (!registry[id]) registry[id] = { air: false };")
assert s.count(old2) == 1
s = s.replace(old2, new2)

# 3) secoes 13 e 14
marca = "process.exit(failN ? 1 : 0);"
assert s.count(marca) == 1
NOVO = """console.log('13) lampadas do andar claro');
{
  const lv = novoLevel();
  const p = novoPlayer('L', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  let n2 = 0, nOutros = 0;
  for (let cx = 0; cx < 4; cx++) for (let cz = 0; cz < 4; cz++) {
    n2 += DMZ.api.buildLamps(lv, cx, cz, 2, DMZ.api.effBits(0, 0, 2));
    nOutros += DMZ.api.buildLamps(lv, cx, cz, 0, DMZ.api.effBits(0, 0, 0));
  }
  const colocadas = [...lv.blocos.values()].filter((s2) => s2.id === 'dreammaze:lamp_on').length;
  ok(n2 > 0, 'lampadas no andar 3 (indice 2)', n2 + ' por 16 chunks');
  ok(colocadas > 0, 'bloco dreammaze:lamp_on no mundo', colocadas);
  ok(nOutros === 0, 'nenhuma lampada nos outros andares', nOutros);
  const y = 2 * 22 + 2 + 19;
  const noTeto = [...lv.blocos.keys()].filter((k) => s2(k) === y).length;
  function s2(k) { return parseInt(k.split(',')[1], 10); }
  ok(noTeto === colocadas, 'todas presas no teto (y=' + y + ')', noTeto);

  // evento: uma lampada vira queimada
  const alvo = [...lv.blocos.entries()].find(([, st]) => st.id === 'dreammaze:lamp_on');
  ok(!!alvo, 'tem lampada para estourar', alvo ? alvo[0] : '-');
  const [chave, st] = alvo;
  const [ax, ay, az] = chave.split(',').map(Number);
  const px = novoPlayer('L2', ax + 0.5, ay - 19.5, az + 0.5, lv);
  lv.server = novoServer([px]);
  const antes = dmzSons(lv);
  H.test('lampada', lv, px, 2);
  const depois = lv.blocos.get(chave);
  ok(depois && depois.id === 'dreammaze:lamp_off', 'lampada ficou queimada', depois ? depois.id : '-');
  ok(lv.sons.some((x) => x.id.indexOf('glass.break') >= 0), 'som de vidro quebrando', 'ok');
  ok(lv.particulas >= 0 && H.stats.lampada >= 1, 'contador de lampada', H.stats.lampada);
}

function dmzSons(lv) { return lv.sons.length; }

console.log('14) setores por distancia');
{
  const lv = novoLevel();
  const perto = novoPlayer('P0', 215.5, 46.5, 215.5, lv);
  const normal = novoPlayer('P1', 600.5, 46.5, 215.5, lv);
  const hostil = novoPlayer('P2', 900.5, 46.5, 215.5, lv);
  const fundo = novoPlayer('P3', 2200.5, 46.5, 215.5, lv);
  novoServer([perto, normal, hostil, fundo]);
  const sp = (p) => { H.setor = {}; H.proximo = {}; return p; };
  // setorDe e interno; exposto via H.test? usa a consequencia: pool + intervalo.
  // Chamamos o diretor uma vez por jogador e lemos H.setor[nome].
  const casos = [[perto, 0], [normal, 1], [hostil, 2], [fundo, 3]];
  for (const [pl, esperado] of casos) {
    H.setor = {};
    for (let i = 0; i < 40; i++) {
      H.proximo[pl.username] = 0;
      passo(20, lv.server);
      if (H.setor[pl.username] !== undefined) break;
    }
    ok(H.setor[pl.username] === esperado, 'setor de ' + pl.username + ' = ' + esperado, H.setor[pl.username]);
  }
}

"""
s = s.replace(marca, NOVO + marca)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('testes 13-14 adicionados')
