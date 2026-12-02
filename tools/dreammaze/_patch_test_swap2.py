import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "test_rooms.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:80].replace("\n", "\\n")
    s = s.replace(old, new)


rep("""  ok(pct > 1.6 && pct < 4.6, 'taxa perto de 3%', pct.toFixed(2) + '% de ' + trials + ' regioes');""",
    """  ok(pct > 18 && pct < 22, 'taxa perto de 20%', pct.toFixed(2) + '% de ' + trials + ' regioes');""")

rep("""  const museu = achaSala(1);
  const lib = achaSala(2);""",
    """  const museu = achaSala(2);
  const lib = achaSala(1);""")

rep("""  ok(!!museu && museu.id === 'museu', 'andar 2 tem museu', museu ? museu.ox + ',' + museu.oz : '-');
  ok(!!lib && lib.id === 'biblioteca', 'andar 3 tem biblioteca', lib ? lib.ox + ',' + lib.oz : '-');""",
    """  ok(!!museu && museu.id === 'museu', 'andar 3 tem museu', museu ? museu.ox + ',' + museu.oz : '-');
  ok(!!lib && lib.id === 'biblioteca', 'andar 2 tem biblioteca', lib ? lib.ox + ',' + lib.oz : '-');""")

rep("""  build(lv, museu, 1);
  const y0 = 1 * FPITCH + 1;""",
    """  build(lv, museu, 2);
  const y0 = 2 * FPITCH + 1;""")

rep("""  build(lv2, lib, 2);
  const y2 = 2 * FPITCH + 1;""",
    """  build(lv2, lib, 1);
  const y2 = 1 * FPITCH + 1;""")

rep("""  const yy = 1 * FPITCH + PLATE + 2;""",
    """  const yy = 2 * FPITCH + PLATE + 2;""")
rep("""    if (id !== 'minecraft:bookshelf') outros++;""",
    """    if (id !== 'minecraft:smooth_quartz') outros++;""")
rep("""  ok(totalP > 0 && outros === 0, 'parede do andar 2 toda de bookshelf', totalP + ' blocos');""",
    """  ok(totalP > 0 && outros === 0, 'parede do andar 3 toda de smooth_quartz', totalP + ' blocos');""")

# portas -> museu no andar 3 (contexto: y0 logo depois)
rep("""  const r = achaSala(1);
  const lv = novoLevel();
  build(lv, r, 1);
  const y0 = 1 * FPITCH + 1;
  let vaos = 0;""",
    """  const r = achaSala(2);
  const lv = novoLevel();
  build(lv, r, 2);
  const y0 = 2 * FPITCH + 1;
  let vaos = 0;""")

# escadas -> biblioteca no andar 2 (contexto: let dentro = 0)
rep("""  const r = achaSala(2);
  const lv = novoLevel();
  build(lv, r, 2);
  let dentro = 0;""",
    """  const r = achaSala(1);
  const lv = novoLevel();
  build(lv, r, 1);
  let dentro = 0;""")

# baus -> biblioteca no andar 2 (contexto: def = roomsJson...)
rep("""  const r = achaSala(2);
  const lv = novoLevel();
  build(lv, r, 2);
  const def = roomsJson.find((d) => d.id === r.id);""",
    """  const r = achaSala(1);
  const lv = novoLevel();
  build(lv, r, 1);
  const def = roomsJson.find((d) => d.id === r.id);""")

rep("""  const y0 = 2 * FPITCH + 1;
  let baus = 0, comLoot = 0;""",
    """  const y0 = 1 * FPITCH + 1;
  let baus = 0, comLoot = 0;""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("test_rooms trocado")
