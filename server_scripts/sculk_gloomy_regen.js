// Priority: 0
// File: kubejs/server_scripts/sculk_gloomy_regen.js
// Gloomy sculk regenerates back to regular sculk over time
// Golden blocks within radius 3 prevent regeneration (safe zone)

// ============ CONFIGURATION ============
const GLOOMY_SCAN_INTERVAL = 100;    // Scan every 5 seconds (100 ticks)
const SGR_SAMPLES_PER_PLAYER = 10;       // Random positions to sample per player
const GLOOMY_SCAN_RADIUS = 32;       // How far to scan around player
const REGEN_CHANCE = 0.01;            // 1% chance per scan per block
const GOLD_PROTECTION_RADIUS = 3;    // Gold blocks within this radius prevent regen

// Blocks that count as gold protection
const GOLD_PROTECTORS = {
    'minecraft:gold_block': true,
    'minecraft:raw_gold_block': true,
    'minecraft:gilded_blackstone': true
};

// ============ HELPER FUNCTIONS ============
var hasGoldNearby = (level, x, y, z) => {
    for (let dx = -GOLD_PROTECTION_RADIUS; dx <= GOLD_PROTECTION_RADIUS; dx++) {
        for (let dy = -GOLD_PROTECTION_RADIUS; dy <= GOLD_PROTECTION_RADIUS; dy++) {
            for (let dz = -GOLD_PROTECTION_RADIUS; dz <= GOLD_PROTECTION_RADIUS; dz++) {
                let dist = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
                if (dist > GOLD_PROTECTION_RADIUS) continue;

                try {
                    let block = level.getBlock(x + dx, y + dy, z + dz);
                    if (block && GOLD_PROTECTORS[block.id]) {
                        return true;
                    }
                } catch (e) { }
            }
        }
    }
    return false;
};

// ============ MAIN TICK EVENT ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % GLOOMY_SCAN_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.players;

    players.forEach(player => {
        if (player.isCreative() || player.isSpectator()) return;

        let level = player.level;
        if (level.clientSide) return;

        let playerPos = player.blockPosition();

        // Sample random positions around the player
        for (let s = 0; s < SGR_SAMPLES_PER_PLAYER; s++) {
            let rx = Math.floor((Math.random() * GLOOMY_SCAN_RADIUS * 2) - GLOOMY_SCAN_RADIUS);
            let rz = Math.floor((Math.random() * GLOOMY_SCAN_RADIUS * 2) - GLOOMY_SCAN_RADIUS);
            let ry = Math.floor((Math.random() * GLOOMY_SCAN_RADIUS * 2) - GLOOMY_SCAN_RADIUS);

            let checkX = playerPos.x + rx;
            let checkY = playerPos.y + ry;
            let checkZ = playerPos.z + rz;

            try {
                let block = level.getBlock(checkX, checkY, checkZ);
                if (!block) continue;

                // Check if it's gloomy sculk
                if (block.id !== 'deeperdarker:gloomy_sculk') continue;

                // Roll regen chance
                if (Math.random() > REGEN_CHANCE) continue;

                // Check for gold protection
                if (hasGoldNearby(level, checkX, checkY, checkZ)) continue;

                // Check for emitter safe zone (scan for nearby emitter block)
                let emitterFound = false;
                for (let es = 0; es < 8; es++) {
                    let erx = Math.floor((Math.random() * 24 + 1) - 12);
                    let ery = Math.floor((Math.random() * 24 + 1) - 12);
                    let erz = Math.floor((Math.random() * 24 + 1) - 12);
                    try {
                        let eBlock = level.getBlock(checkX + erx, checkY + ery, checkZ + erz);
                        if (eBlock && eBlock.id === 'mem_sculkapocalypse:void_cleaner') { 
                            emitterFound = true; 
                            break; 
                        }
                    } catch (e) { }
                }
                if (emitterFound) continue;

                // Regenerate! Gloomy sculk â†’ sculk
                block.set('minecraft:sculk');

            } catch (e) { }
        }
    });
});

console.info('[Sculk Gloomy Regen] Loaded â€” gloomy sculk will regenerate to sculk unless gold is nearby');
