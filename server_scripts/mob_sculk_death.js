// Priority: 0
// File: kubejs/server_scripts/mob_sculk_death.js
// When mobs die near sculk without golden weapon, spread sculk in 5x5 diamond

// ============ CONFIGURATION ============
const MSD_SCULK_DETECTION_RADIUS = 5;   // How close to sculk the mob needs to be
const SPREAD_RADIUS = 2;            // 5x5 diamond = radius of 2

// ============ GOLDEN WEAPONS (hashmap for O(1) lookup) ============
// Weapons that prevent sculk spread on kill
const GOLDEN_WEAPONS = {
    'minecraft:golden_sword': true,
    'minecraft:golden_axe': true,
    'minecraft:golden_pickaxe': true,
    'minecraft:golden_shovel': true,
    'minecraft:golden_hoe': true
};

var isGoldenWeapon = itemId => {
    if (!itemId) return false;
    if (GOLDEN_WEAPONS[itemId]) return true;
    // Check for golden in name (modded weapons)
    return itemId.indexOf('gold') !== -1;
};

// Check if position is near sculk (random sampling â€” 15 samples instead of full cube scan)
var isNearSculk = (level, pos, radius) => {
    for (let s = 0; s < 15; s++) {
        let x = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let y = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let z = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        try {
            let checkPos = pos.offset(x, y, z);
            let blockId = level.getBlock(checkPos).id;
            if (blockId === 'minecraft:sculk' || blockId === 'minecraft:sculk_vein') {
                return true;
            }
        } catch (e) { }
    }
    return false;
};

// Spread sculk in a circle pattern (sculk blocks only, no veins)
var spreadSculkCircle = (level, centerPos, radius) => {
    let blocksPlaced = 0;

    for (let x = -radius; x <= radius; x++) {
        for (let z = -radius; z <= radius; z++) {
            // Circle shape: xÂ² + zÂ² <= radiusÂ²
            let distSquared = x * x + z * z;
            if (distSquared > radius * radius) continue;

            try {
                let pos = centerPos.offset(x, 0, z);
                let block = level.getBlock(pos);
                if (!block) continue;
                let blockId = block.id;

                // Skip certain blocks
                if (blockId === 'minecraft:air' ||
                    blockId === 'minecraft:cave_air' ||
                    blockId === 'minecraft:bedrock' ||
                    blockId === 'minecraft:sculk' ||
                    blockId === 'minecraft:water' ||
                    blockId === 'minecraft:lava' ||
                    blockId.indexOf('gold') !== -1) {
                    continue;
                }

                // Only place sculk blocks (no veins)
                if (Math.random() < 0.8) {
                    block.set('minecraft:sculk');
                    blocksPlaced++;
                }
            } catch (e) {
                // Skip blocks that fail to load (unloaded chunks, etc.)
            }
        }
    }

    return blocksPlaced;
};

// ============ MOB DEATH EVENT ============
EntityEvents.death(event => {
    try {
        let entity = event.entity;
        if (!entity) return;
        let level = entity.level;

        // Skip players and non-living
        if (entity.player) return;
        if (!entity.living) return;

        // Server side only
        if (level.clientSide) return;

        // Get death position (can fail if entity already invalidated)
        let pos;
        try {
            pos = entity.blockPosition();
        } catch (e) {
            return;
        }
        if (!pos) return;

        // Check if near sculk
        if (!isNearSculk(level, pos, MSD_SCULK_DETECTION_RADIUS)) return;

        // Check if killed by player with golden weapon
        let source = event.source;
        if (source) {
            // KubeJS 1.20+: use source.entity instead of source.actual
            let attacker = null;
            try {
                attacker = source.entity;
            } catch (e) {
                // source.entity not available, skip attacker check
            }
            if (attacker && attacker.player) {
                try {
                    let mainHand = attacker.mainHandItem;
                    if (mainHand && isGoldenWeapon(mainHand.id)) {
                        // Golden weapon - no sculk spread
                        return;
                    }
                } catch (e) {
                    // Failed to read main hand, continue with spread
                }
            }
        }

        // Spread sculk in circle pattern!
        spreadSculkCircle(level, pos, SPREAD_RADIUS);
    } catch (e) {
        // Catch-all to prevent log spam from edge cases
    }
});
