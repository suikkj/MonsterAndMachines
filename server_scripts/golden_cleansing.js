// Priority: 0
// File: kubejs/server_scripts/golden_cleansing.js
// Golden blocks cleanse sculk - block is CONSUMED and cleanses diamond-shaped area
// Sculk is replaced with gloomy_sculk from Deeper and Darker

// ============ CONFIGURATION ============
// ============ CONFIGURATION ============
const CLEANSE_RADIUS = 3            // Diamond shape radius

// Golden blocks that can cleanse
const GOLDEN_BLOCKS = [
    'minecraft:gold_block',
    'minecraft:raw_gold_block',
    'minecraft:gilded_blackstone'
]

var isGoldenBlock = (blockId) => {
    if (!blockId) return false
    return GOLDEN_BLOCKS.includes(blockId)
}

// Cleanse sculk in a DIAMOND (losangular) shaped area
// Diamond shape: Manhattan distance <= radius
var cleanseSculkAreaDiamond = (level, centerX, centerY, centerZ, radius) => {
    let blocksCleansed = 0

    for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
            for (let z = -radius; z <= radius; z++) {
                // Diamond shape: sum of absolute values <= radius
                let manhattanDist = Math.abs(x) + Math.abs(y) + Math.abs(z)
                if (manhattanDist > radius) continue

                // Don't process center
                if (x === 0 && y === 0 && z === 0) continue

                let block = level.getBlock(centerX + x, centerY + y, centerZ + z)
                if (!block) continue
                let blockId = block.id

                // Cleanse sculk blocks - replace with gloomy_sculk
                if (blockId === 'minecraft:sculk') {
                    block.set('deeperdarker:gloomy_sculk')
                    blocksCleansed++
                } else if (blockId === 'minecraft:sculk_vein') {
                    // Just remove veins
                    block.set('minecraft:air')
                    blocksCleansed++
                } else if (blockId === 'minecraft:sculk_catalyst' ||
                    blockId === 'minecraft:sculk_sensor' ||
                    blockId === 'minecraft:sculk_shrieker') {
                    // Remove dangerous sculk blocks - replace with gloomy_sculk
                    block.set('deeperdarker:gloomy_sculk')
                    blocksCleansed++
                }
            }
        }
    }

    return blocksCleansed
}

// ============ BLOCK PLACEMENT EVENT ============
BlockEvents.placed(event => {
    let block = event.block
    let blockId = block.id

    // Only process golden blocks
    if (!isGoldenBlock(blockId)) return

    let level = event.level
    let pos = block.pos

    // Check if placed on top of sculk
    let blockBelow = level.getBlock(pos.x, pos.y - 1, pos.z)
    let isOnSculk = blockBelow && blockBelow.id === 'minecraft:sculk'

    // Cleanse the diamond-shaped area
    cleanseSculkAreaDiamond(level, pos.x, pos.y, pos.z, CLEANSE_RADIUS)

    // CONSUME the gold block ONLY if placed on sculk - replace with gloomy_sculk
    if (isOnSculk) {
        block.set('deeperdarker:gloomy_sculk')
    }
})
