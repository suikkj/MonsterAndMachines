// Priority: 0
// Darkvision Command - Permite jogadores específicos enxergarem no escuro
// Aplica Night Vision infinita para simular visão no escuro

// ============================================
// JOGADORES PERMITIDOS
// ============================================
// Apenas estes jogadores podem usar o comando /darkvision

const DARKVISION_ALLOWED_PLAYERS = [
    'dupcdugamer',
    '_Myos_',
    'Undy55',
    'adrielg1',
    'Ma4tsu',
    'suikkj',
    'cactian0',
    'MonoChroma9696',
    'Cineraria_'
]

// Duração do efeito em ticks - Integer.MAX_VALUE = infinito (~2 bilhões de ticks)
const DARKVISION_DURATION = 2147483647

// ============================================
// HELPER FUNCTIONS
// ============================================

var isPlayerAllowed = (playerName) => {
    return DARKVISION_ALLOWED_PLAYERS.includes(playerName)
}

var hasDarkvision = (player) => {
    return player.hasEffect('minecraft:night_vision')
}

var enableDarkvision = (player) => {
    // Night Vision com duração longa, sem partículas
    player.potionEffects.add('minecraft:night_vision', DARKVISION_DURATION, 0, false, false)
    return true
}

var disableDarkvision = (player) => {
    player.removeEffect('minecraft:night_vision')
    return true
}

// ============================================
// PERSISTÊNCIA DO ESTADO
// ============================================

var getDarkvisionState = (server, playerName) => {
    let data = server.persistentData
    let key = `darkvision_enabled_${playerName}`
    return data.getBoolean(key)
}

var setDarkvisionState = (server, playerName, enabled) => {
    let data = server.persistentData
    let key = `darkvision_enabled_${playerName}`
    data.putBoolean(key, enabled)
}

// ============================================
// REAPLICAR EFEITO AUTOMATICAMENTE
// ============================================

ServerEvents.tick(event => {
    // Verificar a cada 30 segundos (600 ticks) - determinístico
    if (event.server.tickCount % 600 !== 0) return

    let server = event.server

    server.getPlayers().forEach(player => {
        let playerName = player.getName().getString()

        // Verificar se o jogador está na lista E tem darkvision ativado
        if (isPlayerAllowed(playerName) && getDarkvisionState(server, playerName)) {
            // Reaplicar o efeito se estiver acabando ou não tiver
            if (!hasDarkvision(player)) {
                enableDarkvision(player)
            }
        }
    })
})

// ============================================
// RESTAURAR DARKVISION NO LOGIN
// ============================================

PlayerEvents.loggedIn(event => {
    let player = event.player
    let playerName = player.getName().getString()
    let server = player.server

    // Se o jogador é permitido e tinha darkvision ativado, reaplicar
    if (isPlayerAllowed(playerName) && getDarkvisionState(server, playerName)) {
        // Pequeno delay para garantir que o jogador está totalmente carregado
        server.scheduleInTicks(20, () => {
            enableDarkvision(player)
            player.tell(Text.of('§7[Darkvision] §fSua visão noturna foi restaurada.'))
        })
    }
})

// ============================================
// COMANDO /darkvision
// ============================================

ServerEvents.commandRegistry(event => {
    let Commands = event.commands

    event.register(
        Commands.literal('darkvision')
            .executes(ctx => {
                let source = ctx.getSource()
                let player = source.getPlayer()

                if (!player) {
                    source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'))
                    return 0
                }

                let playerName = player.getName().getString()

                // Verificar se o jogador está na lista de permitidos
                if (!isPlayerAllowed(playerName)) {
                    player.tell(Text.of('§c[Darkvision] §fVocê não possui a habilidade de visão noturna.'))
                    return 0
                }

                let server = player.server
                let currentState = getDarkvisionState(server, playerName)

                if (currentState) {
                    // Desativar darkvision
                    disableDarkvision(player)
                    setDarkvisionState(server, playerName, false)
                    player.tell(Text.of('§7[Darkvision] §fVisão noturna §cdesativada§f.'))
                } else {
                    // Ativar darkvision
                    enableDarkvision(player)
                    setDarkvisionState(server, playerName, true)
                    player.tell(Text.of('§7[Darkvision] §fVisão noturna §aativada§f.'))
                }

                return 1
            })
            .then(Commands.literal('on')
                .executes(ctx => {
                    let source = ctx.getSource()
                    let player = source.getPlayer()

                    if (!player) {
                        source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'))
                        return 0
                    }

                    let playerName = player.getName().getString()

                    if (!isPlayerAllowed(playerName)) {
                        player.tell(Text.of('§c[Darkvision] §fVocê não possui a habilidade de visão noturna.'))
                        return 0
                    }

                    enableDarkvision(player)
                    setDarkvisionState(player.server, playerName, true)
                    player.tell(Text.of('§7[Darkvision] §fVisão noturna §aativada§f.'))

                    return 1
                })
            )
            .then(Commands.literal('off')
                .executes(ctx => {
                    let source = ctx.getSource()
                    let player = source.getPlayer()

                    if (!player) {
                        source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'))
                        return 0
                    }

                    let playerName = player.getName().getString()

                    if (!isPlayerAllowed(playerName)) {
                        player.tell(Text.of('§c[Darkvision] §fVocê não possui a habilidade de visão noturna.'))
                        return 0
                    }

                    disableDarkvision(player)
                    setDarkvisionState(player.server, playerName, false)
                    player.tell(Text.of('§7[Darkvision] §fVisão noturna §cdesativada§f.'))

                    return 1
                })
            )
    )

    console.info('[Darkvision] Command registered')
})

console.info(`[Darkvision] System loaded - ${DARKVISION_ALLOWED_PLAYERS.length} players allowed`)
