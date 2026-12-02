import io

p = 'test_horror.js'
s = io.open(p, encoding='utf-8').read()

# nome de exibicao no stub
old = "    tell(t) { this.msgs.push(t); },"
new = "    fake: null,\n    getDisplayName() { return { getString: () => (this.fake || this.username) }; },\n    tell(t) { this.msgs.push(t); },"
assert s.count(old) == 1
s = s.replace(old, new)

marca = "process.exit(failN ? 1 : 0);"
assert s.count(marca) == 1

NOVE = """console.log('10) placa "voce ja esteve aqui"');
{
  const lv = novoLevel();
  const p = novoPlayer('Conta_Real', 100.5, 46.5, 100.5, lv);
  p.fake = 'Kali';                      // nome do mod Fakename
  const srv = novoServer([p]);
  lv.server = srv;
  const r = H.test('placa', lv, p, 2);
  const setb = srv.comandos.filter((c) => c.indexOf('minecraft:oak_sign') >= 0);
  const merge = srv.comandos.filter((c) => c.indexOf('data merge block') >= 0);
  ok(r !== false && setb.length === 1, 'placa colocada', setb.length + ' setblock');
  ok(merge.length === 1, 'texto gravado na placa', merge.length + ' data merge');
  const txt = merge.length ? merge[0] : '';
  ok(txt.indexOf('Voce ja esteve') >= 0 && txt.indexOf('aqui.') >= 0, 'linhas 1 e 2 corretas', 'ok');
  ok(txt.indexOf('Kali') >= 0, 'usa o nome do Fakename (nao o da conta)', 'Kali');
  ok(txt.indexOf('Conta_Real') < 0, 'nao vaza o nick da conta', 'ok');
  ok(/\\{"text":"d\\d+ \\d+:\\d\\d"\\}/.test(txt), 'quarta linha com dia e hora', 'ok');
  ok(H.stats.placa >= 1, 'contador de placas', H.stats.placa);
  // registro de visita por chunk
  H.chunk = {}; H.visitas = {};
  const p2 = novoPlayer('V', 100.5, 46.5, 100.5, lv);
  H.chunk['V'] = '0,0';
  p2.x = 200.5;                        // outro chunk
  H.visitas['12,0'] = 1;
  H.cd = {};
  for (let i = 0; i < 300; i++) { H.cd = {}; H.chunk['V'] = '0,0'; p2.x = 200.5; H.test('placa', lv, p2, 2); }
  ok(H.visitas['12,0'] >= 1, 'chunks visitados sao contados', Object.keys(H.visitas).length + ' chunks');
}

console.log('11) expedicao falsa');
{
  const lv = novoLevel();
  const p = novoPlayer('Z', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  const nicks = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi'];
  const vistos = new Set();
  let formatoOk = true, corOk = true, nickOk = true;
  for (let i = 0; i < 60; i++) {
    H.test('falsa', lv, p, 2);
    const c = srv.comandos[srv.comandos.length - 1];
    if (c.indexOf('tellraw @a ') !== 0) formatoOk = false;
    if (c.indexOf('"color":"yellow"') < 0) corOk = false;
    const m = c.match(/\\[([A-Za-z]+)\\] (ingressou na expedi\\u00e7\\u00e3o|desertou a expedi\\u00e7\\u00e3o)/);
    if (!m) { formatoOk = false; continue; }
    if (nicks.indexOf(m[1]) < 0) nickOk = false;
    vistos.add(m[1]);
  }
  ok(formatoOk, 'formato [Nome] ingressou/desertou', 'ok');
  ok(corOk, 'cor amarela igual a mensagem do servidor', 'ok');
  ok(nickOk, 'so usa os 5 nicks combinados', Array.from(vistos).join(', '));
  ok(vistos.size >= 3, 'sorteia entre os nicks', vistos.size + '/5');
  ok(H.stats.falsa >= 60, 'contador de expedicao falsa', H.stats.falsa);
}

console.log('12) separar por andar');
{
  const lv = novoLevel();
  const a = novoPlayer('A1', 100.5, 46.5, 100.5, lv);
  const b = novoPlayer('B1', 108.5, 46.5, 100.5, lv);
  const srv = novoServer([a, b]);
  lv.server = srv;
  const r = H.test('separar', lv, a, 2);
  ok(r !== false, 'evento disparou', 'ok');
  const subiu = b.teleportes.length ? b.teleportes[0] : null;
  ok(subiu && subiu[1] === 68, 'parceiro foi para o andar de cima (y=68)', subiu ? 'y=' + subiu[1] : '-');
  ok(lv.sons.some((s2) => s2.id.indexOf('enderman.teleport') >= 0), 'som de teleporte', 'ok');
  passo(650, srv);
  ok(b.teleportes.length === 2, 'voltou depois de 30 s', b.teleportes.length + ' teleportes');
  const voltou = b.teleportes.length >= 2 ? b.teleportes[1] : null;
  ok(voltou && Math.abs(voltou[1] - 46.5) < 0.001, 'voltou ao andar original (y=46.5)', voltou ? 'y=' + voltou[1] : '-');
  const so = novoPlayer('C1', 400.5, 46.5, 400.5, lv);
  const srv2 = novoServer([a, so]);
  lv.server = srv2;
  H.stats.separar = 0;
  for (let i = 0; i < 10; i++) H.test('separar', lv, a, 2);
  ok(H.stats.separar === 0, 'nao separa quem esta longe', H.stats.separar + ' eventos');
}

"""
s = s.replace(marca, NOVE + marca)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('testes 10-12 adicionados')
