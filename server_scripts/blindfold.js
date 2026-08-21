// Priority: 900
// Blindfold System - Permanent darkness for roleplay characters
// Uses Darkness effect for immersive blind experience

// ============ CACHING GLOBAL DE CLASSES JAVA ============
const BoolArgumentType = Java.loadClass('com.mojang.brigadier.arguments.BoolArgumentType')

// ============================================
// PERSISTENT DATA
// ============================================

var getBlindfoldData = (server) => {
    let data = server.persistentData
    if (!data.blindfoldedPlayers) {
        data.blindfoldedPlayers = {}
    }
    return data.blindfoldedPlayers
}

// ============================================
// APPLY/REMOVE DARKNESS
// ============================================

var applyBlindfold = (player) => {
    player.potionEffects.add('minecraft:darkness', 999999, 0, false, false)
}

var removeBlindfold = (player) => {
    player.removeEffect('minecraft:darkness')
}

// ============================================
// PLAYER LOGIN - Reapply blindfold if needed
// ============================================

PlayerEvents.loggedIn(event => {
    let player = event.player
    let playerName = player.getName().getString()
    let data = getBlindfoldData(player.server)

    if (data[playerName]) {
        player.server.scheduleInTicks(5, () => {
            applyBlindfold(player)
            player.tell(Text.of('Â§8[Personagem cego - Blindfold ativo]'))
        })
    }
})

// ============================================
// PERIODIC REAPPLY (every 5 minutes)
// ============================================

ServerEvents.tick(event => {
    // Check every 6000 ticks (~5 minutes) - deterministic
    if (event.server.tickCount % 6000 !== 0) return

    let server = event.server
    let data = getBlindfoldData(server)

    server.getPlayers().forEach(player => {
        let playerName = player.getName().getString()
        if (data[playerName]) {
            if (!player.hasEffect('minecraft:darkness')) {
                applyBlindfold(player)
            }
        }
    })
})

// ============================================
// COMMAND: /blindfold <true/false>
// O prÃ³prio jogador ativa/desativa
// ============================================

ServerEvents.commandRegistry(event => {
    let Commands = event.commands

    event.register(
        Commands.literal('blindfold')
            // /blindfold <true/false> - Jogador ativa/desativa para si mesmo
            .then(Commands.argument('enabled', BoolArgumentType.bool())
                .executes(ctx => {
                    let source = ctx.getSource()
                    let player = source.getPlayer()

                    if (!player) {
                        return 0
                    }

                    let server = source.getServer()
                    let enabled = BoolArgumentType.getBool(ctx, 'enabled')
                    let playerName = player.getName().getString()
                    let data = getBlindfoldData(server)

                    if (enabled) {
                        data[playerName] = true
                        applyBlindfold(player)
                        player.tell(Text.of('Â§8[Personagem cego - Blindfold ativado]'))
                    } else {
                        delete data[playerName]
                        removeBlindfold(player)
                        player.tell(Text.of('Â§a[Blindfold removido]'))
                    }

                    return 1
                })
            )
            // /blindfold - Sem argumento, mostra status atual
            .executes(ctx => {
                let source = ctx.getSource()
                let player = source.getPlayer()

                if (!player) {
                    return 0
                }

                let playerName = player.getName().getString()
                let data = getBlindfoldData(source.getServer())

                if (data[playerName]) {
                    player.tell(Text.of('Â§8[Blindfold estÃ¡ ATIVO] Â§7Use /blindfold false para desativar'))
                } else {
                    player.tell(Text.of('Â§a[Blindfold estÃ¡ DESATIVADO] Â§7Use /blindfold true para ativar'))
                }

                return 1
            })
    )

    console.info('[Blindfold] Command /blindfold registered')
})
