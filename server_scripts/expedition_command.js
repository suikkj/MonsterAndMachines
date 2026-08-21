// Priority: 0
// Expedition World System - Commands for the exploration dimension
// /expedition join - Go to the Expedition World
// /expedition leave - Leave the Expedition World (return to previous position)
// /expedition reset - (Admin) Teleport everyone back and instruct manual deletion

const EXPEDITION_DIM = 'kubejs:expedition'
const OVERWORLD_DIM = 'minecraft:overworld'
const COOLDOWN_TICKS = 200 // 10 seconds

// Cooldown tracking
const expeditionCooldowns = {}

// ============ HELPERS ============

// Helpers de reset global e persistência do jogador
var getExpeditionResetId = (server) => {
    let data = server.persistentData;
    if (!data.contains('expeditionResetId')) {
        data.putInt('expeditionResetId', 1);
    }
    return data.getInt('expeditionResetId');
};

var incrementExpeditionResetId = (server) => {
    let data = server.persistentData;
    let current = getExpeditionResetId(server);
    data.putInt('expeditionResetId', current + 1);
    return current + 1;
};

var savePlayerReturnPosition = (player) => {
    let data = player.persistentData;
    data.putString('expeditionReturnDim', player.level.dimension.toString());
    data.putDouble('expeditionReturnX', player.x);
    data.putDouble('expeditionReturnY', player.y);
    data.putDouble('expeditionReturnZ', player.z);
    data.putFloat('expeditionReturnYaw', player.yRot);
    data.putFloat('expeditionReturnPitch', player.xRot);
};

var getPlayerReturnPosition = (player) => {
    let data = player.persistentData;
    if (!data.contains('expeditionReturnDim')) return null;
    return {
        dim: data.getString('expeditionReturnDim') || OVERWORLD_DIM,
        x: data.getDouble('expeditionReturnX'),
        y: data.getDouble('expeditionReturnY'),
        z: data.getDouble('expeditionReturnZ'),
        yaw: data.getFloat('expeditionReturnYaw'),
        pitch: data.getFloat('expeditionReturnPitch')
    };
};

var savePlayerExpeditionPosition = (player) => {
    let data = player.persistentData;
    data.putDouble('expeditionX', player.x);
    data.putDouble('expeditionY', player.y);
    data.putDouble('expeditionZ', player.z);
    data.putFloat('expeditionYaw', player.yRot);
    data.putFloat('expeditionPitch', player.xRot);
    data.putBoolean('hasExpeditionPos', true);
    
    // Salva o reset ID atual para indicar que esta posição pertence à expedição atual
    let currentResetId = getExpeditionResetId(player.server);
    data.putInt('lastExpeditionResetId', currentResetId);
};

var getPlayerExpeditionPosition = (player) => {
    let data = player.persistentData;
    if (!data.getBoolean('hasExpeditionPos')) return null;
    
    // Se a expedição foi resetada, ignora a posição salva
    let currentResetId = getExpeditionResetId(player.server);
    let playerResetId = data.getInt('lastExpeditionResetId');
    if (playerResetId !== currentResetId) {
        return null;
    }
    
    return {
        x: data.getDouble('expeditionX'),
        y: data.getDouble('expeditionY'),
        z: data.getDouble('expeditionZ'),
        yaw: data.getFloat('expeditionYaw'),
        pitch: data.getFloat('expeditionPitch')
    };
};

var clearPlayerExpeditionPosition = (player) => {
    let data = player.persistentData;
    data.remove('hasExpeditionPos');
    data.remove('expeditionX');
    data.remove('expeditionY');
    data.remove('expeditionZ');
    data.remove('expeditionYaw');
    data.remove('expeditionPitch');
    
    let currentResetId = getExpeditionResetId(player.server);
    data.putInt('lastExpeditionResetId', currentResetId);
};

var findSafeY = (level, x, z) => {
    // Find the highest solid block at the given X/Z
    let maxY = 320
    let minY = -64

    try {
        maxY = level.maxBuildHeight
        minY = level.minBuildHeight
    } catch (e) {
        // Use defaults
    }

    // Start from top and work down
    for (let y = Math.min(maxY - 1, 320); y >= minY; y--) {
        try {
            let block = level.getBlock(x, y, z)
            let blockAbove = level.getBlock(x, y + 1, z)
            let blockAbove2 = level.getBlock(x, y + 2, z)

            if (block && block.id !== 'minecraft:air' &&
                block.id !== 'minecraft:water' &&
                block.id !== 'minecraft:lava' &&
                blockAbove && blockAbove.id === 'minecraft:air' &&
                blockAbove2 && blockAbove2.id === 'minecraft:air') {
                return y + 1
            }
        } catch (e) {
            continue
        }
    }

    // Fallback: return a high Y and let the player fall
    return 200
}

var isOnCooldown = (player) => {
    let uuid = player.uuid.toString()
    let now = player.server.tickCount

    if (expeditionCooldowns[uuid] && (now - expeditionCooldowns[uuid]) < COOLDOWN_TICKS) {
        let remaining = Math.ceil((COOLDOWN_TICKS - (now - expeditionCooldowns[uuid])) / 20)
        player.tell(Text.of(`§c[Expedition] §7Aguarde §e${remaining} segundos §7para usar o comando novamente.`))
        return true
    }
    return false
}

var setCooldown = (player) => {
    expeditionCooldowns[player.uuid.toString()] = player.server.tickCount
}

// ============ COMMANDS ============

ServerEvents.commandRegistry(event => {
    let Commands = event.commands

    event.register(
        Commands.literal('expedition')
            // /expedition join - Go TO the Expedition World
            .then(Commands.literal('join')
                .requires(src => src.hasPermission(0))
                .executes(ctx => {
                    let player = ctx.source.player
                    if (!player) return 0

                    let currentDim = player.level.dimension.toString()

                    // Cannot already be in expedition
                    if (currentDim === EXPEDITION_DIM) {
                        player.tell(Text.of('§c[Expedition] §7Você já está no Mundo de Expedição!'))
                        return 0
                    }

                    // Cooldown check
                    if (isOnCooldown(player)) return 0

                    // Save current position (any dimension) as return point
                    savePlayerReturnPosition(player)

                    // Get expedition level
                    let expeditionLevel = player.server.getLevel(EXPEDITION_DIM)

                    if (!expeditionLevel) {
                        player.tell(Text.of('§c[Expedition] §7O mundo de expedição não foi encontrado!'))
                        return 0
                    }

                    // Check for saved expedition position (resume where they left off)
                    let savedExpPos = getPlayerExpeditionPosition(player)

                    let targetX, targetY, targetZ, targetYaw, targetPitch

                    if (savedExpPos) {
                        targetX = savedExpPos.x
                        targetY = savedExpPos.y
                        targetZ = savedExpPos.z
                        targetYaw = savedExpPos.yaw
                        targetPitch = savedExpPos.pitch
                    } else {
                        // First time - spawn at 0, 0
                        targetX = 0
                        targetZ = 0
                        targetY = findSafeY(expeditionLevel, 0, 0)
                        targetYaw = 0
                        targetPitch = 0
                    }

                    // Show immersive message
                    try {
                        player.sendTitle(Text.of('§6? Expedição ?').bold(), Text.of('§7Adentrando territórios inexplorados...'), 10, 70, 20)
                    } catch (e) {
                        // Ignore title errors
                    }

                    // Teleport to expedition
                    player.teleportTo(EXPEDITION_DIM, targetX, targetY, targetZ, targetYaw, targetPitch)

                    // Inform the player
                    player.tell(Text.of('§6[Expedition] §7Você entrou no Mundo de Expedição!'))
                    player.tell(Text.of('§6[Expedition] §cAtenção: §7Homes aqui serão perdidos no reset semanal.'))
                    player.tell(Text.of('§6[Expedition] §7Use §e/expedition leave §7para sair.'))

                    if (savedExpPos) {
                        player.tell(Text.of('§6[Expedition] §7Você retornou à sua última posição na expedição.'))
                    }

                    setCooldown(player)
                    console.info(`[Expedition] ${player.username} entered expedition at ${targetX}, ${targetY}, ${targetZ}`)
                    return 1
                })
            )

            // /expedition leave - Leave the Expedition World, return to previous position
            .then(Commands.literal('leave')
                .requires(src => src.hasPermission(0))
                .executes(ctx => {
                    let player = ctx.source.player
                    if (!player) return 0

                    let currentDim = player.level.dimension.toString()

                    // Must be in Expedition
                    if (currentDim !== EXPEDITION_DIM) {
                        player.tell(Text.of('§c[Expedition] §7Você precisa estar no §eMundo de Expedição §7para sair!'))
                        return 0
                    }

                    // Cooldown check
                    if (isOnCooldown(player)) return 0

                    // Save current expedition position before leaving
                    savePlayerExpeditionPosition(player)

                    // Get saved return position (where they were before entering)
                    let savedPos = getPlayerReturnPosition(player)

                    // Show title
                    try {
                        player.sendTitle(Text.of('§a? Retorno ?').bold(), Text.of('§7Retornando...'), 10, 70, 20)
                    } catch (e) {
                        // Ignore title errors
                    }

                    if (savedPos) {
                        // Teleport to saved position in the original dimension
                        player.teleportTo(savedPos.dim, savedPos.x, savedPos.y, savedPos.z, savedPos.yaw, savedPos.pitch)
                        player.tell(Text.of('§a[Expedition] §7Você retornou à sua posição anterior.'))
                    } else {
                        // No saved position, teleport to overworld spawn
                        player.teleportTo(OVERWORLD_DIM, 0, 100, 0, 0, 0)
                        player.tell(Text.of('§a[Expedition] §7Você retornou ao Overworld no spawn do mundo.'))
                    }

                    setCooldown(player)
                    console.info(`[Expedition] ${player.username} left expedition, returned to ${savedPos ? savedPos.dim : OVERWORLD_DIM}`)
                    return 1
                })
            )

            // /expedition reset (Admin only)
            .then(Commands.literal('reset')
                .requires(src => src.hasPermission(2))
                .executes(ctx => {
                    let player = ctx.source.player
                    let server = ctx.source.server

                    // Warning message to all players
                    server.tell(Text.of('§c[Expedition] §eO Mundo de Expedição será resetado! Todos os jogadores serão teleportados de volta.'))

                    // Incrementa o resetId global para invalidar posições de expedição antigas
                    let newResetId = incrementExpeditionResetId(server)

                    // Teleport all players in expedition back and clear position data
                    let players = server.playerList.players
                    let teleportedCount = 0

                    for (let i = 0; i < players.size(); i++) {
                        let p = players.get(i)
                        
                        // Teleporta se estiver na dimensão da expedição
                        if (p.level.dimension.toString() === EXPEDITION_DIM) {
                            let savedPos = getPlayerReturnPosition(p)
                            if (savedPos) {
                                p.teleportTo(savedPos.dim, savedPos.x, savedPos.y, savedPos.z, savedPos.yaw, savedPos.pitch)
                            } else {
                                p.teleportTo(OVERWORLD_DIM, 0, 100, 0, 0, 0)
                            }
                            p.tell(Text.of('§c[Expedition] §7Você foi teleportado de volta. O mundo de expedição será resetado.'))
                            teleportedCount++
                        }
                        
                        // Limpa a posição da expedição em tempo real de todos os jogadores ativos no servidor
                        clearPlayerExpeditionPosition(p)
                    }

                    // Gerar uma seed aleatória e salvar no expedition.json
                    let seedChanged = false
                    let newSeed = 0
                    try {
                        let path = 'kubejs/data/kubejs/dimension/expedition.json'
                        let json = JsonIO.read(path)
                        if (json && json.generator) {
                            // Gera uma semente aleatória de 64 bits aproximada no JS (entre -9e15 e 9e15)
                            newSeed = Math.floor(Math.random() * 18000000000000000) - 9000000000000000
                            json.generator.seed = newSeed
                            JsonIO.write(path, json)
                            seedChanged = true
                        }
                    } catch (e) {
                        console.error(`[Expedition] Erro ao gravar nova seed em expedition.json: ${e}`)
                    }

                    // Notify admin
                    if (player) {
                        player.tell(Text.of(`§c[Expedition] §7Teleportados §e${teleportedCount} §7jogadores.`))
                        player.tell(Text.of(`§c[Expedition] §7Reset ID global incrementado para: §e${newResetId}`))
                        if (seedChanged) {
                            player.tell(Text.of(`§a[Expedition] §7Nova semente gerada com sucesso no JSON: §e${newSeed}`))
                        } else {
                            player.tell(Text.of('§c[Expedition] §7Não foi possível alterar a semente no arquivo JSON (verifique o console).'))
                        }
                        player.tell(Text.of('§c[Expedition] §7Para completar o reset:'))
                        player.tell(Text.of('§c[Expedition] §71. Execute §e/save-all'))
                        player.tell(Text.of('§c[Expedition] §72. Pare o servidor'))
                        player.tell(Text.of('§c[Expedition] §73. Delete a pasta §eworld/dimensions/kubejs/expedition/'))
                        player.tell(Text.of('§c[Expedition] §74. Reinicie o servidor'))
                    }

                    console.info(`[Expedition] Reset initiated by ${player ? player.username : 'console'}. Teleported ${teleportedCount} players. New seed: ${newSeed}`)
                    return 1
                })
            )
    )

    console.info('[Expedition] Commands registered: /expedition join, /expedition leave, /expedition reset')
})

// ============ PERIODIC LOGGING ============

// Log expedition player count every 5 minutes
ServerEvents.tick(event => {
    let server = event.server
    let tick = server.tickCount

    if (tick % 6000 === 0) {
        let count = 0
        let players = server.playerList.players
        for (let i = 0; i < players.size(); i++) {
            if (players.get(i).level.dimension.toString() === EXPEDITION_DIM) {
                count++
            }
        }
        if (count > 0) {
            console.info(`[Expedition] ${count} player(s) currently in Expedition World`)
        }
    }

    // Cleanup cooldowns every 10 minutes
    if (tick % 12000 === 0) {
        let now = tick
        let cleaned = 0
        let keys = Object.keys(expeditionCooldowns)
        for (let i = 0; i < keys.length; i++) {
            if ((now - expeditionCooldowns[keys[i]]) > COOLDOWN_TICKS * 2) {
                delete expeditionCooldowns[keys[i]]
                cleaned++
            }
        }
        if (cleaned > 0) {
            console.info(`[Expedition] Cleaned ${cleaned} expired cooldowns`)
        }
    }
})

console.info('[Expedition] System loaded')
