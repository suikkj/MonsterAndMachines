import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()


def troca(antigo, novo, n=1):
    global s
    assert s.count(antigo) == n, (s.count(antigo), antigo[:80])
    s = s.replace(antigo, novo)


# ------------------------------------------- 1) sai do diretor (automatico) --
troca("""    // parede entre dois jogadores: chance pequena, checagem propria
    if (H.t % 120 === 0 && Math.random() < 0.25) {      // a cada 2 min, 1 em 4
      var i3
      for (i3 = 0; i3 < ps.length; i3++) {
        if (!ps[i3] || !isDream(ps[i3].level)) continue
        tentaSelar(ps[i3].level, fOf(ps[i3].y))
      }
    }
""", "")

# ------------------------------------------------- 2) sai do despachante ----
troca("    if (nomeEv === 'selar') { tentaSelar(l, f, true); return }\n", "")

# ------------------------------------------------------- 3) sai do comando ---
troca("          .then(C.literal('selar').executes(function (ctx) { return testCmd(ctx, 'selar') }))\n", "")

# --------------------------------------------- 4) sai do testCmd (ramo) -----
troca("""    if (ev === 'selar') {
      if (!tentaSelar(l, f, true)) { msg(ctx, '\u00a77Sem par de jogadores perto (ou sem sorte)'); return 1 }
      msg(ctx, '\u00a75Parede subiu entre os dois'); return 1
    }
""", "")

# ------------------------------------------------- 5) remove as funcoes -----
ini = s.index("  // ------------------------------------- 5. dois jogadores: sobe a parede ----")
fim = s.index("  // ------------------------------------------- 6. quadros que mudam (museu) --")
removido = s[ini:fim]
assert 'selarEntre' in removido and 'tentaSelar' in removido
s = s[:ini] + """  // (evento "parede entre dois jogadores" REMOVIDO: travava gente e o cooldown
  //  nao segurava. Se um dia voltar, ele vivia aqui: selarEntre/tentaSelar.)

""" + s[fim:]

# ------------------------------------------------- 6) stats e status --------
s = s.replace(", separar: 0,", ", separar: 0,")
s = s.replace("seal: 0, ", "")
s = s.replace("' \u00a77selar \u00a7f' + s.seal + ", "")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('parede entre jogadores removida; restam:', 'selar' in s and 'AINDA TEM' or 'limpo')
