// Priority: 0
// Remove brewing stands and enchantment tables from structure generation

// Verifica periodicamente ao redor dos jogadores e remove blocos de estrutura
PlayerEvents.tick(event => {
    let player = event.player

    // Check every 200 ticks (~10 seconds) - deterministic
    if (player.age % 200 !== 0) return

    let level = player.level
    let pos = player.blockPosition()

    // Check in a radius around the player
    let radius = 24

    for (let x = -radius; x <= radius; x += 8) {
        for (let y = -16; y <= 16; y += 8) {
            for (let z = -radius; z <= radius; z += 8) {
                let checkPos = pos.offset(x, y, z)
                let blockId = level.getBlockState(checkPos).block.id

                if (blockId === 'minecraft:brewing_stand' || blockId === 'minecraft:enchanting_table') {
                    // Count nearby structure blocks
                    let nearbyStructureBlocks = 0

                    for (let dx = -2; dx <= 2; dx++) {
                        for (let dy = -2; dy <= 2; dy++) {
                            for (let dz = -2; dz <= 2; dz++) {
                                let nearPos = checkPos.offset(dx, dy, dz)
                                let nearBlock = level.getBlockState(nearPos).block.id

                                // Common blocks in structures
                                if (nearBlock.includes('cobblestone') ||
                                    nearBlock.includes('stone_brick') ||
                                    nearBlock.includes('mossy') ||
                                    nearBlock === 'minecraft:spawner' ||
                                    nearBlock === 'minecraft:chest') {
                                    nearbyStructureBlocks++
                                }
                            }
                        }
                    }

                    // If surrounded by structure blocks, remove
                    if (nearbyStructureBlocks >= 3) {
                        level.setBlockAndUpdate(checkPos, Block.getBlock('minecraft:air').defaultBlockState())
                    }
                }
            }
        }
    }
})

console.info('[Structure Block Removal] Active - removes brewing stands and enchantment tables from structures')
