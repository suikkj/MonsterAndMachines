// Priority: 0
// File: kubejs/server_scripts/creeper_sculk_spread.js
// Creepers spread sculk when they explode (including modded creepers)
// Uses LevelEvents.beforeExplosion to detect creeper explosions

// ============ CONFIGURATION ============
const SCULK_RADIUS = 5;
const SCULK_CHANCE = 0.5;
const VEIN_CHANCE = 0.7;

// Blocks that should NOT be replaced (hashmap for O(1) lookup)
const PROTECTED_BLOCKS = {
    'minecraft:bedrock': true,
    'minecraft:air': true,
    'minecraft:cave_air': true,
    'minecraft:void_air': true,
    'minecraft:water': true,
    'minecraft:lava': true,
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true
};

// Helper function to check if block is protected
const isProtectedBlock = blockId => !!PROTECTED_BLOCKS[blockId];

const CSS_VEGETATION_KEYWORDS = [
    'grass', 'flower', 'fern', 'rose', 'tulip', 'orchid', 'dandelion', 'poppy', 
    'allium', 'bluet', 'daisy', 'cornflower', 'lily', 'sunflower', 'lilac', 
    'peony', 'sapling', 'mushroom', 'spore_blossom', 'sweet_berry_bush', 'azalea'
];

var CSS_isVegetation = (blockId) => {
    if (!blockId) return false;
    let id = blockId.toLowerCase();
    if (id.indexOf('sculk') !== -1) return false;
    for (let i = 0; i < CSS_VEGETATION_KEYWORDS.length; i++) {
        if (id.indexOf(CSS_VEGETATION_KEYWORDS[i]) !== -1) return true;
    }
    return false;
};

// Helper function to spread sculk around a position
var spreadSculkAtPosition = (level, centerPos) => {
    let radius = SCULK_RADIUS;

    for (let x = -radius; x <= radius; x++) {
        for (let z = -radius; z <= radius; z++) {
            for (let y = -2; y <= 2; y++) {
                let checkPos = centerPos.offset(x, y, z);
                let distance = Math.sqrt(x * x + y * y + z * z);

                if (distance > radius) continue;

                let block = level.getBlock(checkPos);
                let blockId = block.id;

                // Skip protected blocks
                if (isProtectedBlock(blockId)) continue;

                // Random chance based on distance
                let chance = Math.random();
                let distanceFactor = 1 - (distance / radius);

                // Replace ANY solid block with sculk
                if (block.block.defaultBlockState().isSolid()) {
                    if (chance < SCULK_CHANCE * distanceFactor) {
                        level.setBlock(checkPos, 'minecraft:sculk', 3);

                        // Clean up floating vegetation on top of converted block
                        try {
                            let abovePos = checkPos.offset(0, 1, 0);
                            let aboveBlock = level.getBlock(abovePos);
                            if (aboveBlock && CSS_isVegetation(aboveBlock.id)) {
                                level.setBlock(abovePos, 'minecraft:air', 3);
                            }
                        } catch (err) { }
                    }
                }
                // Place sculk vein on air blocks next to solid blocks
                else if (blockId === 'minecraft:air') {
                    let hasAdjacentSolid = false;
                    let offsets = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
                    for (let j = 0; j < offsets.length; j++) {
                        let adjacent = level.getBlock(checkPos.offset(offsets[j][0], offsets[j][1], offsets[j][2]));
                        if (adjacent.block.defaultBlockState().isSolid()) {
                            hasAdjacentSolid = true;
                            break;
                        }
                    }
                    if (hasAdjacentSolid && chance < VEIN_CHANCE * distanceFactor) {
                        level.setBlock(checkPos, 'minecraft:sculk_vein', 3);
                    }
                }
            }
        }
    }
};

// ============ EXPLOSION EVENT ============
// Use LevelEvents.beforeExplosion to detect creeper explosions
LevelEvents.beforeExplosion(event => {
    let level = event.level;
    if (level.clientSide) return;

    // Safely get explosion object
    let explosion = event.explosion;
    if (!explosion) return;

    // Safely get the source entity - different methods for different KubeJS versions
    let exploder = null;
    try {
        if (explosion.directSourceEntity) {
            exploder = explosion.directSourceEntity;
        } else if (explosion.getDirectSourceEntity) {
            exploder = explosion.getDirectSourceEntity();
        } else if (explosion.source) {
            exploder = explosion.source;
        } else if (explosion.getSource) {
            exploder = explosion.getSource();
        }
    } catch (e) {
        // Silently ignore if we can't get the entity
        return;
    }

    if (!exploder) return;

    // Check if the source is any type of creeper (vanilla or modded)
    let typeString = exploder.type.toString().toLowerCase();
    if (!typeString.includes('creeper')) return;

    // Get explosion position
    let pos = exploder.blockPosition();

    // Spread sculk at the explosion location
    spreadSculkAtPosition(level, pos);
});
