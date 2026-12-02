import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# stateOf com propriedades: "minecraft:chest[facing=east,type=single]" era
# passado cru para ResourceLocation.parse, que estoura -> o bloco virava ar.
# Era por isso que a biblioteca colava faltando blocos e sem os baus.
rep("""  var AIR = stateOf('minecraft:air')""",
    """  // aplica uma propriedade do blockstate ("facing=east") num BlockState
  function applyProp(st, nome, valor) {
    try {
      var def = st.getBlock().getStateDefinition()
      var prop = def.getProperty(nome)
      if (!prop) return st
      var it = prop.getPossibleValues().iterator()
      while (it.hasNext()) {
        var v = it.next()
        if (String(v) === valor) return st.setValue(prop, v)
      }
    } catch (e) { }
    return st
  }

  // aceita o estado completo, com ou sem [propriedades]
  function stateOfSpec(spec) {
    var spec2 = String(spec)
    var i = spec2.indexOf('[')
    if (i < 0) return stateOf(spec2)
    var st = stateOf(spec2.substring(0, i))
    if (!st) return null
    try {
      var fim = spec2.lastIndexOf(']')
      var inner = spec2.substring(i + 1, fim > i ? fim : spec2.length)
      var parts = inner.split(',')
      for (var k = 0; k < parts.length; k++) {
        var eq = parts[k].indexOf('=')
        if (eq < 0) continue
        st = applyProp(st, parts[k].substring(0, eq), parts[k].substring(eq + 1))
      }
    } catch (e) { }
    return st
  }

  var AIR = stateOf('minecraft:air')""")

# decodeRoom usa o parser com propriedades
rep("""    for (var i = 0; i < def.palette.length; i++) pal.push(stateOf(def.palette[i]))""",
    """    for (var i = 0; i < def.palette.length; i++) pal.push(stateOfSpec(def.palette[i]))""")

# API de teste
rep("    narrowOpen: narrowOpen,",
    """    narrowOpen: narrowOpen,
    stateOfSpec: stateOfSpec,""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("stateOfSpec ok")
