// Priority: 0
// File: kubejs/server_scripts/sculk_transmitter_spread.js
// Sculk Transmitter accelerates sculk spread in a 5x5 area around it
// When placed, it actively converts nearby blocks to sculk much faster than natural spread

// ============ CONFIGURATION ============
const TRANSMITTER_TICK_INTERVAL = 40;     // Process every 2 seconds (40 ticks)
const TRANSMITTER_RADIUS = 12;            // Spread zone radius
const TRANSMITTER_BLOCK_ID = 'sculktransporting:sculk_transmitter';
const CONVERSIONS_PER_TICK = 2;           // Convert up to 2 blocks per cycle

// Blocks immune to transmitter conversion
const STS_IMMUNE_BLOCKS = {
    'minecraft:bedrock': true,
    'minecraft:barrier': true,
    'minecraft:air': true,
    'minecraft:cave_air': true,
    'minecraft:void_air': true,
    'minecraft:water': true,
    'minecraft:lava': true,
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true,
    'minecraft:gold_block': true,
    'minecraft:raw_gold_block': true,
    'minecraft:gilded_blackstone': true,
    'minecraft:reinforced_deepslate': true,
    'deeperdarker:gloomy_sculk': true
};

var isImmuneToTransmitter = (blockId) => {
    if (!blockId) return true;
    if (STS_IMMUNE_BLOCKS[blockId]) return true;
    if (blockId.includes('gold')) return true;
    // Don't convert other transmitters or emitters
    if (blockId.includes('sculktransporting')) return true;
    if (blockId.includes('mem_sculkapocalypse')) return true;
    // Macaw's Furniture blocks are immune
    if (blockId.includes('mcwfurnitures')) return true;
    return false;
};

const STS_VEGETATION_KEYWORDS = [
    'grass', 'flower', 'fern', 'rose', 'tulip', 'orchid', 'dandelion', 'poppy', 
    'allium', 'bluet', 'daisy', 'cornflower', 'lily', 'sunflower', 'lilac', 
    'peony', 'sapling', 'mushroom', 'spore_blossom', 'sweet_berry_bush', 'azalea'
];

var STS_isVegetation = (blockId) => {
    if (!blockId) return false;
    let id = blockId.toLowerCase();
    if (id.indexOf('sculk') !== -1) return false;
    for (let i = 0; i < STS_VEGETATION_KEYWORDS.length; i++) {
        if (id.indexOf(STS_VEGETATION_KEYWORDS[i]) !== -1) return true;
    }
    return false;
};

// Helper: get level from player list (server.getLevel doesn't accept dimension.toString() format)
var getTransmitterLevel = (server, dimKey) => {
    for (let player of server.players) {
        if (player.level.dimension.toString() === dimKey) {
            return player.level;
        }
    }
    return null;
};

// Track active transmitters: { "dim:x,y,z": { x, y, z, dim } }
// Shared via global (initialized in startup_scripts/sculk_globals.js)
const activeTransmitters = global.activeTransmitters;

// ============ PLACEMENT EVENT ============
BlockEvents.placed(event => {
    let block = event.block;
    if (!block || block.id !== TRANSMITTER_BLOCK_ID) return;

    let level = event.level;
    let pos = block.pos;
    let dimKey = level.dimension.toString();
    let key = `${dimKey}:${pos.x},${pos.y},${pos.z}`;

    activeTransmitters[key] = {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        dim: dimKey
    };

    if (event.player) {
        event.player.setStatusMessage(Text.of("Nebulizador ativado â€” Espalhando VALID-71 rapidamente!").darkPurple());
    }
});

// ============ BREAK EVENT ============
BlockEvents.broken(event => {
    let block = event.block;
    if (!block || block.id !== TRANSMITTER_BLOCK_ID) return;

    let level = event.level;
    let pos = block.pos;
    let dimKey = level.dimension.toString();
    let key = `${dimKey}:${pos.x},${pos.y},${pos.z}`;

    if (activeTransmitters[key]) {
        delete activeTransmitters[key];
    }
});

// ============ MAIN TICK EVENT â€” ACCELERATED SPREAD ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % TRANSMITTER_TICK_INTERVAL !== 0) return;

    let server = event.server;
    let keysToRemove = [];

    for (let key in activeTransmitters) {
        let transmitter = activeTransmitters[key];

        try {
            let level = getTransmitterLevel(server, transmitter.dim);
            if (!level) {
                keysToRemove.push(key);
                continue;
            }

            // Verify transmitter still exists
            let tBlock = level.getBlock(transmitter.x, transmitter.y, transmitter.z);
            if (!tBlock || tBlock.id !== TRANSMITTER_BLOCK_ID) {
                keysToRemove.push(key);
                continue;
            }

            // Diamond pattern: process all blocks at current ring distance
            let ring = transmitter.currentRing || 1;

            for (let dx = -ring; dx <= ring; dx++) {
                for (let dy = -ring; dy <= ring; dy++) {
                    for (let dz = -ring; dz <= ring; dz++) {
                        // Manhattan distance = diamond shape
                        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) !== ring) continue;

                        // Don't convert center
                        if (dx === 0 && dy === 0 && dz === 0) continue;

                        let checkX = transmitter.x + dx;
                        let checkY = transmitter.y + dy;
                        let checkZ = transmitter.z + dz;

                        try {
                            let block = level.getBlock(checkX, checkY, checkZ);
                            if (!block) continue;

                            let blockId = block.id;
                            if (isImmuneToTransmitter(blockId)) continue;

                            block.set('minecraft:sculk');

                            // Clean up floating vegetation on top of converted block
                            try {
                                let aboveBlock = level.getBlock(checkX, checkY + 1, checkZ);
                                if (aboveBlock && STS_isVegetation(aboveBlock.id)) {
                                    aboveBlock.set('minecraft:air');
                                }
                            } catch (err) { }

                            level.spawnParticles('minecraft:sculk_charge_pop', true, checkX + 0.5, checkY + 0.5, checkZ + 0.5, 0.2, 0.2, 0.2, 3, 0.01);
                        } catch (ex) { }
                    }
                }
            }

            // Advance to next ring
            transmitter.currentRing = (ring >= TRANSMITTER_RADIUS) ? 1 : ring + 1;

            // Ambient effect on transmitter
            if (currentTick % 80 === 0) {
                level.spawnParticles('minecraft:sculk_soul', true, transmitter.x + 0.5, transmitter.y + 1.5, transmitter.z + 0.5, 0.3, 0.5, 0.3, 3, 0.01);
            }

        } catch (e) {
            keysToRemove.push(key);
        }
    }

    // Cleanup
    for (let r = 0; r < keysToRemove.length; r++) {
        delete activeTransmitters[keysToRemove[r]];
    }
});

// ============ PERIODIC CLEANUP ============
ServerEvents.tick(event => {
    if (event.server.tickCount % 6000 !== 0) return;

    let keysToRemove = [];
    for (let key in activeTransmitters) {
        let t = activeTransmitters[key];
        try {
            let level = getTransmitterLevel(event.server, t.dim);
            if (!level) { keysToRemove.push(key); continue; }
            let block = level.getBlock(t.x, t.y, t.z);
            if (!block || block.id !== TRANSMITTER_BLOCK_ID) {
                keysToRemove.push(key);
            }
        } catch (e) { keysToRemove.push(key); }
    }
    for (let r = 0; r < keysToRemove.length; r++) {
        delete activeTransmitters[keysToRemove[r]];
    }
});

// ============ BLOCK PLACEMENT IN TRANSMITTER ZONE ============
// Any block placed in a transmitter zone is immediately converted to sculk
BlockEvents.placed(event => {
    let block = event.block;
    if (!block) return;

    let blockId = block.id;

    // Don't convert sculk, air, transmitters, emitters, or gold
    if (isImmuneToTransmitter(blockId)) return;
    if (blockId === TRANSMITTER_BLOCK_ID) return;

    let level = event.level;
    let pos = block.pos;
    let dimKey = level.dimension.toString();

    // Check if this position is within any active transmitter's zone
    let inTransmitterZone = false;
    for (let key in activeTransmitters) {
        let t = activeTransmitters[key];
        if (t.dim !== dimKey) continue;

        let dx = Math.abs(pos.x - t.x);
        let dy = Math.abs(pos.y - t.y);
        let dz = Math.abs(pos.z - t.z);

        if (dx <= TRANSMITTER_RADIUS && dy <= TRANSMITTER_RADIUS && dz <= TRANSMITTER_RADIUS) {
            inTransmitterZone = true;
            break;
        }
    }

    if (!inTransmitterZone) return;

    // Convert placed block to sculk!
    block.set('minecraft:sculk');

    // Clean up floating vegetation on top of placed block
    try {
        let aboveBlock = level.getBlock(pos.x, pos.y + 1, pos.z);
        if (aboveBlock && STS_isVegetation(aboveBlock.id)) {
            aboveBlock.set('minecraft:air');
        }
    } catch (err) { }

    // Particles natively
    level.spawnParticles('minecraft:sculk_charge_pop', true, pos.x + 0.5, pos.y + 0.5, pos.z + 0.5, 0.2, 0.2, 0.2, 5, 0.01);

    // Warn player natively
    if (event.player) {
        event.player.setStatusMessage(Text.of("O VALID-71 consumiu o bloco que vocÃª colocou!").darkPurple());
    }
});

console.info('[Nebulizador] Loaded â€” transmitters accelerate void spread and consume placed blocks');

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
    let dimKey = level.dimension.toString();

    for (let key in activeTransmitters) {
        let t = activeTransmitters[key];
        if (t.dim !== dimKey) continue;

        let dx = Math.abs(pos.x - t.x);
        let dy = Math.abs(pos.y - t.y);
        let dz = Math.abs(pos.z - t.z);

        if (dx <= TRANSMITTER_RADIUS && dy <= TRANSMITTER_RADIUS && dz <= TRANSMITTER_RADIUS) {
            player.setStatusMessage(Text.of("âš  Zona de Perigo â€” Nebulizador ativo âš ").darkPurple().bold());
            return;
        }
    }
});
