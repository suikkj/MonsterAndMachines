// Heinrich's Lab ??" Atmosphere Script
// Handles: darkness effect, ambient sounds, anti-light rules
// Target dimension: mmdimensions:heinrichlab

const HEINRICH_DIM = 'cyberspace:darknet_dimension'

// ============================================================
// TICK ??" darkness + heartbeat sounds while inside the lab
// ============================================================
PlayerEvents.tick(event => {
    let player = event.player
    if (player.level.dimension.toString() !== HEINRICH_DIM) return

    let tick = event.server.tickCount

    // Apply Darkness effect every 5 seconds (keeps it permanent without particles)
    if (tick % 100 === 0) {
        player.potionEffects.add('minecraft:darkness', 140, 0, false, false)
    }

    // Low-frequency ambient sculk click sounds (every 12 seconds)
    if (tick % 240 === 0) {
        let r = Math.random()
        let level = player.level
        if (r < 0.4) {
            level.playSound(null, player.x, player.y, player.z, 'minecraft:block.sculk_sensor.clicking', 'players', 0.5, 0.5 + Math.random() * 0.5)
        } else if (r < 0.65) {
            level.playSound(null, player.x, player.y, player.z, 'minecraft:entity.warden.heartbeat', 'players', 0.3, 0.8 + Math.random() * 0.3)
        } else if (r < 0.75) {
            // Very rare ??" the Warden's distant roar
            level.playSound(null, player.x, player.y, player.z, 'minecraft:entity.warden.roar', 'players', 0.15, 0.6)
        }
    }

    // Actionbar reminder when first entering (first 10 seconds)
    if (tick % 20 === 0 && player.persistentData.getInt('hl_entry_ticks') < 200) {
        let entryTicks = player.persistentData.getInt('hl_entry_ticks') + 20
        player.persistentData.putInt('hl_entry_ticks', entryTicks)
        if (entryTicks <= 200) {
            player.setStatusMessage(Text.of('Fique em silêncio.').italic().color('dark_red'))
        }
    }
})

// ============================================================
// DIMENSION ENTER ??" reset counter
// ============================================================
PlayerEvents.loggedIn(event => {
    event.player.persistentData.putInt('hl_entry_ticks', 0)
})

PlayerEvents.respawned(event => {
    if (event.player.level.dimension.toString() === HEINRICH_DIM) {
        event.player.persistentData.putInt('hl_entry_ticks', 0)
    }
})

// ============================================================
// BLOCK PLACEMENT RESTRICTION (OPTIONAL)
// Prevent placing light sources inside the lab
// Toggle: set HL_RESTRICT_LIGHT to true to enable
// ============================================================
const HL_RESTRICT_LIGHT = false

if (HL_RESTRICT_LIGHT) {
    BlockEvents.placed(event => {
        let player = event.player
        if (!player) return
        if (player.level.dimension.toString() !== HEINRICH_DIM) return

        let lightBlocks = [
            'minecraft:torch', 'minecraft:wall_torch',
            'minecraft:soul_torch', 'minecraft:soul_wall_torch',
            'minecraft:lantern', 'minecraft:glowstone',
            'minecraft:sea_lantern', 'minecraft:shroomlight',
            'minecraft:jack_o_lantern', 'minecraft:campfire',
            'minecraft:soul_campfire'
        ]
        if (lightBlocks.includes(event.block.id)) {
            event.block.set('minecraft:air')
            player.setStatusMessage(Text.of('A luz não é permitida aqui. ').italic().color('dark_gray'))
        }
    })
}
