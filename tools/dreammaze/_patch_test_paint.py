import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "test_rooms.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:80].replace("\n", "\\n")
    s = s.replace(old, new)


# level de teste ganha getServer() que captura comandos
rep("""    getBlockEntity(pos) {""",
    """    cmds: [],
    getServer() {
      const self = this;
      return { runCommandSilent(c) { self.cmds.push(c); return 1; } };
    },
    getBlockEntity(pos) {""")

rep("""console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""",
    """// ------------------------------------------------- 10. quadros do museu ---
console.log('\\n10) quadros do museu (pintura e entidade, nao bloco)');
{
  const museu = achaSala(2);
  const lv = novoLevel();
  build(lv, museu, 2);
  const pinturas = lv.cmds.filter((c) => c.indexOf('summon minecraft:painting') === 0);
  ok(pinturas.length >= 10, 'pelo menos 10 quadros plantados', pinturas.length + ' comandos');
  ok(pinturas.length <= 80, 'sem exagero de quadros', pinturas.length + ' comandos');
  const comVariante = pinturas.filter((c) => /variant:"minecraft:[a-z_]+"/.test(c));
  ok(comVariante.length === pinturas.length, 'todos com variant valido');
  const comFace = pinturas.filter((c) => /facing:[0-3]b\\}/.test(c));
  ok(comFace.length === pinturas.length, 'todos com facing 0..3');
  const faces = new Set(pinturas.map((c) => (/facing:([0-3])b/.exec(c) || [])[1]));
  ok(faces.size >= 3, 'quadros nas 4 paredes', 'faces vistas: ' + [...faces].join(','));

  // a biblioteca nao recebe quadro
  const lib = achaSala(1);
  const lv2 = novoLevel();
  build(lv2, lib, 1);
  const pinturasLib = lv2.cmds.filter((c) => c.indexOf('summon minecraft:painting') === 0);
  ok(pinturasLib.length === 0, 'biblioteca sem quadros', pinturasLib.length + ' comandos');
}

console.log('\\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM'""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("test dos quadros ok")
