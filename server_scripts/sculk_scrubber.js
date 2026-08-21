// Priority: 0
// File: kubejs/server_scripts/sculk_scrubber.js
// Sculk Emitter â€” creates a safe zone that converts sculk â†’ gloomy_sculk
// and prevents sculk from spreading in its area (radius 5)
// Works permanently while the block exists (no conversion limit)

// ============ CONFIGURATION ============
const EMITTER_TICK_INTERVAL = 60;       // Process every 3 seconds (60 ticks)
const EMITTER_RADIUS = 12;              // Safe zone radius
const EMITTER_BLOCK_ID = 'sculktransporting:sculk_emitter';

// Helper: get level from player list (server.getLevel doesn't accept dimension.toString() format)
var getEmitterLevel = (server, dimKey) => {
    for (let player of server.players) {
        if (player.level.dimension.toString() === dimKey) {
            return player.level;
        }
    }
    return null;
};

// Track active emitters: { "dim:x,y,z": { x, y, z, dim } }
// Shared via global (initialized in startup_scripts/sculk_globals.js)
const activeEmitters = global.activeEmitters;

// ============ SCULK BLOCKS TO CLEANSE ============
const CLEANSABLE_SCULK = {
    'minecraft:sculk': 'deeperdarker:gloomy_sculk',
    'minecraft:sculk_vein': 'minecraft:air',
    'minecraft:sculk_catalyst': 'deeperdarker:gloomy_sculk',
    'minecraft:sculk_sensor': 'deeperdarker:gloomy_sculk',
    'minecraft:sculk_shrieker': 'deeperdarker:gloomy_sculk'
};

// ============ PLACEMENT EVENT ============
BlockEvents.placed(event => {
    let block = event.block;
    if (!block || block.id !== EMITTER_BLOCK_ID) return;

    let level = event.level;
    let pos = block.pos;
    let dimKey = level.dimension.toString();
    let key = `${dimKey}:${pos.x},${pos.y},${pos.z}`;

    activeEmitters[key] = {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        dim: dimKey
    };

    if (event.player) {
        event.player.setStatusMessage(Text.of("Purificador ativado â€” Zona Segura criada!").aqua());
    }
});

// ============ BREAK EVENT ============
BlockEvents.broken(event => {
    let block = event.block;
    if (!block || block.id !== EMITTER_BLOCK_ID) return;

    let level = event.level;
    let pos = block.pos;
    let dimKey = level.dimension.toString();
    let key = `${dimKey}:${pos.x},${pos.y},${pos.z}`;

    if (activeEmitters[key]) {
        delete activeEmitters[key];
    }
});

// ============ CHECK IF POSITION IS IN EMITTER ZONE ============
// This function is used by sculk_spread.js to prevent spreading
var isInEmitterZone = (level, x, y, z) => {
    let dimKey = level.dimension.toString();

    for (let key in activeEmitters) {
        let emitter = activeEmitters[key];
        if (emitter.dim !== dimKey) continue;

        let dx = Math.abs(x - emitter.x);
        let dy = Math.abs(y - emitter.y);
        let dz = Math.abs(z - emitter.z);

        if (dx <= EMITTER_RADIUS && dy <= EMITTER_RADIUS && dz <= EMITTER_RADIUS) {
            return true;
        }
    }
    return false;
};

// Note: isInEmitterZone is used internally only
// Other scripts scan for emitter blocks directly

// ============ MAIN TICK EVENT â€” CONVERT SCULK TO GLOOMY ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % EMITTER_TICK_INTERVAL !== 0) return;

    let server = event.server;
    let keysToRemove = [];

    for (let key in activeEmitters) {
        let emitter = activeEmitters[key];

        try {
            let level = getEmitterLevel(server, emitter.dim);
            if (!level) {
                keysToRemove.push(key);
                continue;
            }

            // Verify emitter block still exists
            let emitterBlock = level.getBlock(emitter.x, emitter.y, emitter.z);
            if (!emitterBlock || emitterBlock.id !== EMITTER_BLOCK_ID) {
                keysToRemove.push(key);
                continue;
            }

            // Diamond pattern: process all blocks at current ring distance
            let ring = emitter.currentRing || 1;
            let converted = false;

            for (let dx = -ring; dx <= ring; dx++) {
                for (let dy = -ring; dy <= ring; dy++) {
                    for (let dz = -ring; dz <= ring; dz++) {
                        // Manhattan distance = diamond shape
                        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) !== ring) continue;

                        let checkX = emitter.x + dx;
                        let checkY = emitter.y + dy;
                        let checkZ = emitter.z + dz;

                        try {
                            let block = level.getBlock(checkX, checkY, checkZ);
                            if (!block) continue;

                            let replacement = CLEANSABLE_SCULK[block.id];
                            if (replacement) {
                                block.set(replacement);
                                converted = true;
                                level.spawnParticles('minecraft:soul', true, checkX + 0.5, checkY + 0.5, checkZ + 0.5, 0.3, 0.3, 0.3, 3, 0.01);
                            }
                        } catch (ex) { }
                    }
                }
            }

            // Advance to next ring
            emitter.currentRing = (ring >= EMITTER_RADIUS) ? 1 : ring + 1;

            // Ambient particles on emitter
            level.spawnParticles('minecraft:enchant', true, emitter.x + 0.5, emitter.y + 1.5, emitter.z + 0.5, 0.3, 0.5, 0.3, 5, 0.5);

        } catch (e) {
            keysToRemove.push(key);
        }
    }

    // Cleanup
    for (let r = 0; r < keysToRemove.length; r++) {
        delete activeEmitters[keysToRemove[r]];
    }
});

// ============ PERIODIC CLEANUP ============
ServerEvents.tick(event => {
    if (event.server.tickCount % 6000 !== 0) return;

    let keysToRemove = [];
    for (let key in activeEmitters) {
        let emitter = activeEmitters[key];
        try {
            let level = getEmitterLevel(event.server, emitter.dim);
            if (!level) { keysToRemove.push(key); continue; }
            let block = level.getBlock(emitter.x, emitter.y, emitter.z);
            if (!block || block.id !== EMITTER_BLOCK_ID) {
                keysToRemove.push(key);
            }
        } catch (e) { keysToRemove.push(key); }
    }
    for (let r = 0; r < keysToRemove.length; r++) {
        delete activeEmitters[keysToRemove[r]];
    }
});

console.info('[Sculk Emitter] Loaded â€” emitters create safe zones that cleanse sculk and block spread');

// ============ BLINKING ZONE WARNING FOR PLAYERS ============
PlayerEvents.tick(event => {
    let player = event.player;
    if (!player || player.isCreative() || player.isSpectator()) return;

    let currentTick = event.server.tickCount;
    // Show text every 40 ticks (2 seconds), hide for 20 ticks = blink effect
    if (currentTick % 60 >= 40) return;

    if (currentTick % 20 !== 0) return;

    let pos = player.blockPosition();
    let level = player.level;
    if (level.clientSide) return;

    if (isInEmitterZone(level, pos.x, pos.y, pos.z)) {
        player.setStatusMessage(Text.of("âœ¦ Zona Segura â€” Purificador ativo âœ¦").aqua().bold());
    }
});
