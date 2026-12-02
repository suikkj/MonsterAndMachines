import io

# ---- horror.js: ler o nome do Fakename de onde ele realmente fica
p = 'horror.js'
s = io.open(p, encoding='utf-8').read()
old = """  // nome de exibicao = o do mod Fakename (PlayerEvent.NameFormat), nao o da conta
  function nomeFake(p) {
    var n = null
    try { n = p.getDisplayName() } catch (e) { n = null }
    if (n) {
      try {
        var t = n.getString()
        if (t) return String(t)
      } catch (e2) { }
      try { if (String(n)) return String(n) } catch (e3) { }
    }
    return nome(p)
  }"""
new = """  // nome do mod Fakename: ele grava em getPersistentData().getString('fakename')
  // (FakenameEvents.renderName le exatamente essa chave), NAO no perfil da conta.
  function nomeFake(p) {
    var t = ''
    try {
      var pd = p.getPersistentData()
      if (pd != null) t = String(pd.getString('fakename'))
    } catch (e) { t = '' }
    if (t && t !== 'null' && t !== 'undefined' && t.length > 0) return t
    try {
      var d = p.getDisplayName()
      if (d != null) {
        var d2 = d.getString()
        if (d2) return String(d2)
      }
    } catch (e2) { }
    return nome(p)
  }"""
assert s.count(old) == 1
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('nomeFake lendo persistentData.fakename')

# ---- harness: stub do persistentData
p = 'test_horror.js'
t = io.open(p, encoding='utf-8').read()
old2 = "    fake: null,\n    getDisplayName() { return { getString: () => (this.fake || this.username) }; },"
new2 = ("    fake: null,\n"
        "    getPersistentData() { const f = this.fake; return { getString: (k) => (k === 'fakename' && f ? f : '') }; },\n"
        "    getDisplayName() { return { getString: () => (this.fake || this.username) }; },")
assert t.count(old2) == 1
t = t.replace(old2, new2)
io.open(p, 'w', encoding='utf-8', newline='\n').write(t)
print('harness com persistentData')
