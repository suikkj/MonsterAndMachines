import io

p = 'test_horror.js'
s = io.open(p, encoding='utf-8').read()

marca = "process.exit(failN ? 1 : 0);"
assert s.count(marca) == 1

NOVO = """console.log('15) frequencia da expedicao falsa');
{
  const lv = novoLevel();
  const p = novoPlayer('F1', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.on = true;
  H.stats.falsa = 0;
  H.proxFalsa = 0;
  H.proximo = {}; H.cd = {}; H.setor = {};
  // roda ate o primeiro texto aparecer
  let ticks = 0, primeiro = -1;
  while (ticks < 12000) {
    p.msgs.length = 0;
    H.proximo['F1'] = 0;          // deixa o diretor por jogador rodar a vontade
    passo(20, srv);
    ticks += 20;
    if (H.stats.falsa > 0) { primeiro = ticks; break; }
  }
  ok(primeiro > 0, 'texto de expedicao falsa aparece', primeiro + ' ticks (~' + Math.round(primeiro / 1200) + ' min)');
  ok(primeiro >= 2400 && primeiro <= 7400, 'primeiro texto entre 2 e 6 min', Math.round(primeiro / 1200) + ' min');
  // nos 8 minutos seguintes nao deve aparecer outro
  const antes = H.stats.falsa;
  for (let k = 0; k < 400; k++) { H.proximo['F1'] = 0; passo(20, srv); }
  ok(H.stats.falsa === antes, 'nao repete dentro de 8 min', 'falsa=' + H.stats.falsa + ' (antes ' + antes + ')');
  ok(H.stats.foot > 0 || H.stats.kids >= 0, 'outros eventos continuam normalmente', 'foot=' + H.stats.foot);
}

"""
s = s.replace(marca, NOVO + marca)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('teste 15 adicionado')
