// KubeJS/Rhino: `const` e `let` viram binding GLOBAL do script e estouram 'redeclaration of var'
// quando o script e reavaliado (F3+T, /kubejs reload). Aqui: IIFE + so `var` + guarda de idempotencia.
(function () {
  // idempotente: se o KubeJS reavaliar este script no mesmo contexto, nao registra tudo de novo
  var __g = (typeof this !== 'undefined' && this) ? this : null
  if (__g && __g.__expe_ticket_server_loaded) return
  if (__g) __g.__expe_ticket_server_loaded = true
// kubejs/server_scripts/expedition_ticket.js
// Bilhete de Expedição — lado servidor.
// Clique direito -> manda o cliente abrir "Participar da Expedição?" (Sim/Não).
// Sim -> teleporta para o DreamMaze (guardando onde o jogador estava).
// Sim dentro do DreamMaze -> volta pro lugar guardado.
//
// As chaves de persistentData sao as mesmas do expedition_command.js.
// 30/11/2026: destino trocado de kubejs:expedition para dreammaze:dreammaze
// (entrada fixa em 215.5 / y=2 / 215.5 = centro da celula 10,10 do andar 1;
//  o heightmap nao serve la porque o topo e uma camada de barreira em y=220).

var EXPE_DIM = 'dreammaze:dreammaze'
var EXPE_OVERWORLD = 'minecraft:overworld'
var EXPE_ITEM = 'kubejs:expedition_ticket'
var EXPE_CH_ASK = 'exp:ticket'
var EXPE_CH_ANSWER = 'exp:ticket:answer'

// entrada fixa (andar 1, celula 10,10) — ver kubejs/server_scripts/dreammaze.js
var EXPE_X = 215.5
var EXPE_Y = 2.0
var EXPE_Z = 215.5

// No KubeJS 2101, level.dimension já é um ResourceLocation (kjs$getDimension()),
// então toString() devolve o id puro ("dreammaze:dreammaze"). NÃO existe .location().
function expeDimId(player) {
    return player.level.dimension.toString()
}

// aceita id normal e também o formato antigo "ResourceKey[... / id]" já gravado em alguns jogadores
function expeNormalizeDim(raw) {
    var s = String(raw || '')
    var m = s.match(/\/\s*([a-z0-9_.\-]+:[a-z0-9_./\-]+)\s*\]/)
    return m ? m[1] : s
}

function expeSurfaceY(level, x, z) {
    var bx = Math.floor(x)
    var bz = Math.floor(z)
    try {
        // força a geração do chunk: dimensão nova devolve heightmap inválido se o chunk não existe
        level.getChunk(bx >> 4, bz >> 4)
    } catch (err) { /* segue */ }
    try {
        var Types = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
        var y = level.getHeight(Types.MOTION_BLOCKING, bx, bz)
        if (y > level.minBuildHeight + 1) return y
    } catch (err) { /* cai no fallback */ }
    return 100
}

function expeSaveReturn(player) {
    var data = player.persistentData
    data.putString('expeditionReturnDim', expeDimId(player))
    data.putDouble('expeditionReturnX', player.x)
    data.putDouble('expeditionReturnY', player.y)
    data.putDouble('expeditionReturnZ', player.z)
    data.putFloat('expeditionReturnYaw', player.yRot)
    data.putFloat('expeditionReturnPitch', player.xRot)
}

function expeEnter(player) {
    var level = player.server.getLevel(EXPE_DIM)
    if (!level) {
        player.tell(Text.of('§5[DreamMaze] §7A dimensão §edreammaze:dreammaze §7não está registrada.'))
        player.tell(Text.of('§5[DreamMaze] §7Reinicie o servidor com o datapack kubejs/data/dreammaze.'))
        return false
    }

    // NAO pre-gerar em lote aqui: 25 chunks sincronos na thread principal
    // travavam o servidor (c2me). O chunk do destino carrega no teleporte e as
    // paredes entram pela fila do dreammaze.js, com orcamento por tick.
    try {
        level.getChunk(Math.floor(EXPE_X / 16), Math.floor(EXPE_Z / 16))
    } catch (err) { /* segue */ }

    expeSaveReturn(player)
    player.teleportToLevel(level, EXPE_X, EXPE_Y, EXPE_Z, player.yRot, player.xRot)
    player.tell(Text.of('§5[DreamMaze] §7Você entrou no labirinto §e(andar 1 de 10)§7.'))
    player.tell(Text.of('§5[DreamMaze] §7Use o bilhete de novo para voltar.'))
    return true
}

function expeLeave(player) {
    var data = player.persistentData
    var dim = data.contains('expeditionReturnDim') ? expeNormalizeDim(data.getString('expeditionReturnDim')) : EXPE_OVERWORLD
    var level = player.server.getLevel(dim)
    if (!level) {
        dim = EXPE_OVERWORLD
        level = player.server.getLevel(EXPE_OVERWORLD)
    }
    if (!level) return false

    var x = data.contains('expeditionReturnX') ? data.getDouble('expeditionReturnX') : 0
    var y = data.contains('expeditionReturnY') ? data.getDouble('expeditionReturnY') : 0
    var z = data.contains('expeditionReturnZ') ? data.getDouble('expeditionReturnZ') : 0
    var yaw = data.contains('expeditionReturnYaw') ? data.getFloat('expeditionReturnYaw') : 0
    var pitch = data.contains('expeditionReturnPitch') ? data.getFloat('expeditionReturnPitch') : 0

    // posição salva inválida/antiga (ou caiu no vazio): recalcula a superfície
    if (!isFinite(y) || y <= level.minBuildHeight + 1) {
        y = expeSurfaceY(level, x, z)
    }

    player.teleportToLevel(level, x, y, z, yaw, pitch)
    player.tell(Text.of('§a[DreamMaze] §7Você voltou para onde estava.'))
    return true
}

ItemEvents.rightClicked(EXPE_ITEM, event => {
    var player = event.player
    if (!player) return
    if (player.level.clientSide) return          // o evento pode disparar nos dois lados
    player.sendData(EXPE_CH_ASK, { in_exp: expeDimId(player) === EXPE_DIM })
})

NetworkEvents.dataReceived(EXPE_CH_ANSWER, event => {
    var player = event.player
    if (!player) return
    if (!event.data.getBoolean('yes')) return

    try {
        if (expeDimId(player) === EXPE_DIM) expeLeave(player)
        else expeEnter(player)
    } catch (err) {
        console.error('[dreammaze] falha no teleporte do bilhete: ' + err)
        player.tell(Text.of('§c[DreamMaze] §7Deu erro no teleporte — veja o log do servidor.'))
    }
})
})()
