// ============================================================================
//  DreamMaze — container global (startup_scripts)
//  Em server/client scripts nao se pode atribuir ao binding `global`, apenas a
//  propriedades de objetos ja existentes. O startup cria o container uma unica
//  vez; server_scripts/dreammaze.js le e preenche as propriedades.
// ============================================================================
(function () {
  var g = null
  try { g = global } catch (e) { g = null }
  if (!g) {
    console.error('[DreamMaze] objeto global indisponivel - startup script ignorado')
    return
  }
  var ok = false
  try { ok = (typeof g.dreammaze === 'object' && g.dreammaze !== null) } catch (e) { ok = false }
  if (!ok) g.dreammaze = {}
})()
