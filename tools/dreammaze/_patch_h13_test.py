import io

p = 'test_horror.js'
s = io.open(p, encoding='utf-8').read()

marca = "process.exit(failN ? 1 : 0);"
assert s.count(marca) == 1

NOVO = """console.log('17) eventos novos (calmaria, relogio, respiro, perseguicao, fita, esgoto)');
{
  // --- cooldowns: nada abaixo de 12 min (so o pingo, que e' ambiencia)
  const cds = Object.keys(H.evCd);
  const curtos = cds.filter((k) => k !== 'pingo' && H.evCd[k] < 12000);
  ok(curtos.length === 0, 'nenhum cooldown curto', cds.length + ' eventos; curtos: ' + (curtos.join(',') || 'nenhum'));

  // --- cada evento roda sem estourar
  const lv = novoLevel();
  const p = novoPlayer('EV', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  const evs = ['calmaria', 'relogio', 'respiro', 'perseguicao', 'fita', 'pingo', 'texto', 'instavel'];
  const antes = Object.assign({}, H.stats);
  let erros = [];
  for (const ev of evs) {
    try { H.test(ev, lv, p, 2); } catch (e) { erros.push(ev + ': ' + e.message); }
  }
  ok(erros.length === 0, 'todos rodam sem excecao', erros.join(' | ') || 'ok');
  ok(H.stats.calmaria === antes.calmaria + 1, 'calmaria contada', H.stats.calmaria);
  ok(H.stats.relogio === antes.relogio + 1, 'relogio contado', H.stats.relogio);
  ok(H.stats.respiro === antes.respiro + 1, 'respiro contado', H.stats.respiro);
  ok(H.stats.perseguicao === antes.perseguicao + 1, 'perseguicao contada', H.stats.perseguicao);
  ok(H.stats.fita === antes.fita + 1, 'fita contada', H.stats.fita);

  // --- calmaria silencia o diretor por 3 min
  ok(H.calmo['EV'] > H.t, 'calmaria marcada para o jogador', H.calmo['EV'] - H.t + ' ticks');
  const evAntes = H.stats.eventos;
  for (let i = 0; i < 120; i++) { H.proximo['EV'] = 0; passo(20, srv); }
  ok(H.stats.eventos === evAntes, 'nada dispara durante a calmaria', H.stats.eventos + ' eventos');

  // --- perseguicao fecha parede e termina sozinha
  H.perseguindo = {};
  H.stats.perseguicao = 0;
  H.test('perseguicao', lv, p, 2);
  ok(H.perseguindo['EV'] > H.t, 'perseguicao ativa', 'ok');
  H.test('perseguicao', lv, p, 2);
  ok(H.stats.perseguicao === 1, 'nao empilha perseguicao', H.stats.perseguicao);
  passo(500, srv);
  ok(!H.perseguindo['EV'], 'perseguicao termina', 'ok');
}

console.log('18) agua que sobe (enche, espera 1 min, desce)');
{
  const lv = novoLevel();
  const p = novoPlayer('AG', 100.5, -18.5, 100.5, lv);       // dentro do esgoto
  const srv = novoServer([p]);
  lv.server = srv;
  H.agua = null;
  H.stats.aguasobe = 0;
  const r = H.test('aguasobe', lv, p, -1);
  ok(r !== false, 'evento disparou', 'ok');
  ok(H.agua !== null, 'estado de enchente criado', 'ok');
  H.test('aguasobe', lv, p, -1);
  ok(H.stats.aguasobe === 1, 'nao empilha duas enchentes', H.stats.aguasobe);

  const conta = () => {
    let n = 0;
    for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:water') n++;
    return n;
  };
  passo(60, srv);                       // ~3 s: primeiras camadas
  const subindo = conta();
  ok(subindo > 0, 'agua comeca a subir', subindo + ' blocos');
  passo(120, srv);                      // meio da subida
  const mais = conta();
  ok(mais > subindo, 'nivel continua subindo', subindo + ' -> ' + mais);
  passo(1200, srv);                     // encheu + 1 min parada
  const cheio = conta();
  ok(cheio > mais, 'ficou cheio', cheio + ' blocos');
  passo(200, srv);                      // drenagem
  const depois = conta();
  ok(depois < cheio, 'agua comeca a descer', cheio + ' -> ' + depois);
  passo(600, srv);
  ok(conta() === 0, 'agua drenada por completo', conta() + ' blocos');
  ok(H.agua === null, 'estado liberado para o proximo evento', 'ok');
}

console.log('19) correnteza e nadar no escuro');
{
  const lv = novoLevel();
  const p = novoPlayer('CR', 100.5, -18.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.corr = {};
  const x0 = p.x, z0 = p.z;
  H.test('correnteza', lv, p, -1);
  passo(80, srv);
  const moveu = Math.hypot(p.x - x0, p.z - z0);
  ok(moveu > 1, 'correnteza empurrou o jogador', moveu.toFixed(1) + ' blocos');
  ok(H.corr['CR'] === false, 'estado liberado', 'ok');

  // parede na frente: nao deve atravessar
  const lv2 = novoLevel();
  const p2 = novoPlayer('CR2', 100.5, -18.5, 100.5, lv2);
  novoServer([p2]);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++)
    lv2.blocos.set((100 + dx) + ',-18,' + (100 + dz), stateFor('minecraft:mud_bricks'));
  H.corr = {};
  H.test('correnteza', lv2, p2, -1);
  passo(80, lv2.server);
  ok(Math.hypot(p2.x - 100.5, p2.z - 100.5) < 0.6, 'nao empurra para dentro de parede',
    Math.hypot(p2.x - 100.5, p2.z - 100.5).toFixed(2));

  // lanterna apaga e volta
  const lv3 = novoLevel();
  const p3 = novoPlayer('LA', 100.5, -18.5, 100.5, lv3);
  novoServer([p3]);
  lv3.blocos.set('104,-18,104', stateFor('minecraft:lantern'));
  const r3 = H.test('nadarEscuro', lv3, p3, -1);
  ok(r3 !== false, 'lanterna encontrada e apagada', 'ok');
  const apagada = lv3.blocos.get('104,-18,104');
  ok(apagada && apagada.isAir(), 'virou ar', apagada ? apagada.id : '-');
  passo(400, lv3.server);
  const voltou = lv3.blocos.get('104,-18,104');
  ok(voltou && voltou.id === 'minecraft:lantern', 'lanterna reacende', voltou ? voltou.id : '-');
}

console.log('20) welcome back (placa depois de morrer)');
{
  const lv = novoLevel();
  const p = novoPlayer('WB', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.mortes = {};
  H.dim = {};
  H.cd = {};
  H.mortes['WB'] = { dia: 42 };
  const antes = srv.comandos.length;
  passo(20, srv);                          // primeiro tick detecta a dimensao
  const cmdWB = srv.comandos.slice(antes).filter((c) => c.indexOf('data merge block') >= 0);
  ok(cmdWB.length === 1, 'placa de boas-vindas colocada', cmdWB.length + ' data merge');
  ok(cmdWB.length && cmdWB[0].indexOf('Bem-vindo de volta') >= 0, 'texto de retorno', 'ok');
  ok(cmdWB.length && cmdWB[0].indexOf('dia 42') >= 0, 'mostra o dia da morte', 'ok');
  ok(H.stats.voltar >= 1, 'contador', H.stats.voltar);
  ok(H.mortes['WB'] === undefined, 'morte consumida (nao repete)', 'ok');
}

"""
s = s.replace(marca, NOVO + marca)
linhas = s.split('\n')
i = [k for k, l in enumerate(linhas) if 'RESULTADO: ' in l][0]
linha = linhas.pop(i)
j = [k for k, l in enumerate(linhas) if l.startswith('process.exit')][0]
linhas.insert(j, linha)
io.open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(linhas))
print('testes 17-20 adicionados')
