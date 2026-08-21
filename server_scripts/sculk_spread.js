// Priority: 0
// File: kubejs/server_scripts/sculk_spread.js
// Sculk contamination system - CHAIN REACTION: blocks adjacent to sculk get consumed
// OPTIMIZED: Uses load spreading and hashmap lookups to prevent lag
// Toggle: use /sculkspread to enable/disable in-game

// ============ CONFIGURATION ============
var BASE_CONVERSION_TIME = 600;             // 30 seconds (600 ticks) - spread violento
var GLOOMY_SCULK_CONVERSION_TIME = 1800;   // 90 seconds for gloomy_sculk specifically
var SPREAD_CHECK_RADIUS = 48;
var MIN_Y = -256;                           // Custom world height (overworld.json: min_y=-256)
var MAX_Y = 1408;                           // Custom world height (overworld.json: -256 + 1664 = 1408)

// Reused scratch buffer for the stale-entry cleanup (declared once at file scope
// so the per-tick handler body never re-declares it in KubeJS's shared script
// scope - avoids "redeclaration of var staleKeys" on every cleanup tick).
var ssStaleKeys = [];
var SAFE_ZONE_Y = -54;  // Sculk cannot spread below this Y level (underground sanctuary)

// LOAD SPREADING CONFIG - Process blocks gradually to prevent lag spikes
var BLOCKS_PER_TICK = 36;                   // Max blocks to process per tick (was 24)
var PLAYER_SCAN_INTERVAL = 20;              // Scan every 20 ticks (deterministic)
var SS_SAMPLES_PER_PLAYER = 20;                // Random positions to sample per player (was 15)

// ============ BLOCK LISTS (HASHMAP for O(1) lookup) ============
// Converted from arrays to objects for instant lookup instead of linear search

var SS_IMMUNE_BLOCKS = {
    'minecraft:bedrock': true,
    'minecraft:barrier': true,
    'minecraft:command_block': true,
    'minecraft:chain_command_block': true,
    'minecraft:repeating_command_block': true,
    'minecraft:structure_block': true,
    'minecraft:structure_void': true,
    'minecraft:jigsaw': true,
    'minecraft:end_portal_frame': true,
    'minecraft:end_portal': true,
    'minecraft:nether_portal': true,
    'minecraft:spawner': true,
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true,
    'minecraft:gold_block': true,
    'minecraft:gold_ore': true,
    'minecraft:deepslate_gold_ore': true,
    'minecraft:raw_gold_block': true,
    'minecraft:gilded_blackstone': true,
    'deeperdarker:gloomy_sculk': true,
    'sculktransporting:sculk_emitter': true,
    'sculktransporting:sculk_transmitter': true,
};

var SKIP_BLOCKS = {
    'minecraft:air': true,
    'minecraft:cave_air': true,
    'minecraft:void_air': true,
    'minecraft:light': true,
    'minecraft:water': true,
    'minecraft:lava': true,
    'minecraft:glow_lichen': true,
};

// Keywords for container immunity (still needs string search)
var IMMUNE_CONTAINER_KEYWORDS = [
    'chest', 'barrel', 'shulker', 'hopper', 'crate',
    'backpack', 'sophisticatedstorage', 'sophisticatedbackpacks', 'vault'
];

var isImmune = (blockId) => {
    if (!blockId) return true;
    if (SS_IMMUNE_BLOCKS[blockId]) return true;
    // Check for gold in the name (covers modded gold blocks)
    if (blockId.indexOf('gold') !== -1) return true;
    // Macaw's Furniture blocks are immune (all 600+ furniture pieces)
    if (blockId.indexOf('mcwfurnitures') !== -1) return true;
    return false;
};

var shouldSkip = (blockId) => {
    if (!blockId) return true;
    return !!SKIP_BLOCKS[blockId];
};

var isImmuneContainer = (blockId) => {
    if (!blockId) return false;
    let id = blockId.toLowerCase();
    for (let i = 0; i < IMMUNE_CONTAINER_KEYWORDS.length; i++) {
        if (id.indexOf(IMMUNE_CONTAINER_KEYWORDS[i]) !== -1) return true;
    }
    return false;
};

var isSculk = (blockId) => {
    return blockId === 'minecraft:sculk' ||
        blockId === 'minecraft:sculk_vein' ||
        blockId === 'minecraft:sculk_catalyst';
};

var SS_VEGETATION_KEYWORDS = [
    'grass', 'flower', 'fern', 'rose', 'tulip', 'orchid', 'dandelion', 'poppy',
    'allium', 'bluet', 'daisy', 'cornflower', 'lily', 'sunflower', 'lilac',
    'peony', 'sapling', 'mushroom', 'spore_blossom', 'sweet_berry_bush', 'azalea'
];

var SS_isVegetation = (blockId) => {
    if (!blockId) return false;
    let id = blockId.toLowerCase();
    if (id.indexOf('sculk') !== -1) return false;
    for (let i = 0; i < SS_VEGETATION_KEYWORDS.length; i++) {
        if (id.indexOf(SS_VEGETATION_KEYWORDS[i]) !== -1) return true;
    }
    return false;
};

var isChunkLoaded = (level, x, z) => {
    try {
        let chunkX = Math.floor(x / 16);
        let chunkZ = Math.floor(z / 16);
        return level.hasChunk(chunkX, chunkZ);
    } catch (e) {
        return false;
    }
};

var getBlockSafe = (level, x, y, z) => {
    if (!isChunkLoaded(level, x, z)) return null;
    try {
        return level.getBlock(x, y, z);
    } catch (e) {
        return null;
    }
};

// ============ EMITTER ZONE CHECK ============
// Coordinate-based check against global.activeEmitters (shared with sculk_scrubber.js)
// O(n) where n = number of emitters (typically <10), zero getBlock() calls
var EMITTER_CHECK_RADIUS = 12;

var isBlockedByEmitter = (level, x, y, z) => {
    let emitters = global.activeEmitters;
    if (!emitters) return false;
    let dimKey = level.dimension.toString();
    for (let key in emitters) {
        let e = emitters[key];
        if (e.dim !== dimKey) continue;
        if (Math.abs(x - e.x) <= EMITTER_CHECK_RADIUS &&
            Math.abs(y - e.y) <= EMITTER_CHECK_RADIUS &&
            Math.abs(z - e.z) <= EMITTER_CHECK_RADIUS) {
            return true;
        }
    }
    return false;
};

// Helper: get level from server (uses getAllLevels instead of player iteration)
// This ensures conversion works even if no player is currently in the target dimension
var getSpreadLevel = (server, dimKey) => {
    try {
        let level = server.getLevel(dimKey);
        if (level) return level;
    } catch (e) { }

    // Try server.getAllLevels() fallback
    try {
        let levels = server.getAllLevels();
        let iter = levels.iterator();
        while (iter.hasNext()) {
            let lvl = iter.next();
            if (lvl.dimension.toString() === dimKey) {
                return lvl;
            }
        }
    } catch (e) {
    }
    // Fallback to player-based lookup
    try {
        let players = server.players; // Modern KubeJS (1.19+)
        for (let i = 0; i < players.length; i++) {
            if (players[i].level.dimension.toString() === dimKey) {
                return players[i].level;
            }
        }
    } catch (e) { }
    return null;
};

// ============ TOGGLE ============
var sculkSpreadEnabled = true;

// ============ SPREADING BLOCKS STORAGE ============
var spreadingBlocks = {};
var spreadDebugStats = { queued: 0, converted: 0, scanned: 0, lastLogTick: 0 };

// ============ QUEUE ADJACENT BLOCKS FOR CONVERSION ============
// This is the KEY function - when a block becomes sculk, 
// we check ALL neighbors and queue them for conversion too!
var queueAdjacentBlocks = (level, x, y, z, currentTick, dimKey) => {
    let offsets = [
        [0, -1, 0], [0, 1, 0],   // Below, Above
        [1, 0, 0], [-1, 0, 0],   // East, West
        [0, 0, 1], [0, 0, -1]    // South, North
    ];

    let conversionTime = BASE_CONVERSION_TIME;

    for (let i = 0; i < offsets.length; i++) {
        let o = offsets[i];
        let nx = x + o[0];
        let ny = y + o[1];
        let nz = z + o[2];

        if (ny < MIN_Y || ny > MAX_Y) continue;

        // SAFE ZONE: Sculk cannot spread below Y=-48 (underground sanctuary)
        if (ny < SAFE_ZONE_Y) continue;

        let block = getBlockSafe(level, nx, ny, nz);
        if (!block) continue;

        let blockId = block.id;

        // Skip if air, fluid, immune, or already sculk
        if (shouldSkip(blockId)) continue;
        if (isImmune(blockId)) continue;
        if (isSculk(blockId)) continue;
        if (isImmuneContainer(blockId)) continue;  // Chests, barrels, backpacks are immune

        // EMITTER ZONE: Don't spread into emitter safe zones
        if (isBlockedByEmitter(level, nx, ny, nz)) continue;

        // DIMENSION CHECK: Do not spread in the Nether
        if (dimKey.indexOf('the_nether') !== -1) continue;

        let posKey = `${dimKey}:${nx},${ny},${nz}`;

        // Only add if not already tracking
        if (!spreadingBlocks[posKey]) {
            // Gloomy sculk takes 30 minutes to convert, other blocks 3 minutes
            let blockConversionTime = conversionTime;
            if (blockId === 'deeperdarker:gloomy_sculk') {
                blockConversionTime = GLOOMY_SCULK_CONVERSION_TIME;
            }

            spreadingBlocks[posKey] = {
                startTick: currentTick,
                conversionTime: blockConversionTime,
                x: nx,
                y: ny,
                z: nz,
                dim: dimKey
            };
        }
    }
};

// ============ COMMAND: /sculkspread ============
ServerEvents.commandRegistry(event => {
    let Commands = event.commands;
    event.register(
        Commands.literal('sculkspread')
            .requires(src => src.hasPermission(2))
            .executes(ctx => {
                sculkSpreadEnabled = !sculkSpreadEnabled;
                let state = sculkSpreadEnabled ? '§aATIVADO' : '§cDESATIVADO';
                ctx.source.sendSuccess(
                    Text.literal(`[SculkSpread] Sistema: ${state}§r`).gold(),
                    true
                );
                console.info(`[SculkSpread-KJS] Sistema ${sculkSpreadEnabled ? 'ATIVADO' : 'DESATIVADO'} por ${ctx.source.textName}`);
                return 1;
            })
            .then(
                Commands.literal('on')
                    .executes(ctx => {
                        sculkSpreadEnabled = true;
                        ctx.source.sendSuccess(
                            Text.literal('[SculkSpread] Sistema: §aATIVADO§r').gold(),
                            true
                        );
                        console.info(`[SculkSpread-KJS] Sistema ATIVADO por ${ctx.source.textName}`);
                        return 1;
                    })
            )
            .then(
                Commands.literal('off')
                    .executes(ctx => {
                        sculkSpreadEnabled = false;
                        ctx.source.sendSuccess(
                            Text.literal('[SculkSpread] Sistema: §cDESATIVADO§r').gold(),
                            true
                        );
                        console.info(`[SculkSpread-KJS] Sistema DESATIVADO por ${ctx.source.textName}`);
                        return 1;
                    })
            )
            .then(
                Commands.literal('status')
                    .executes(ctx => {
                        let state = sculkSpreadEnabled ? '§aATIVADO' : '§cDESATIVADO';
                        ctx.source.sendSuccess(
                            Text.literal(`[SculkSpread] Status atual: ${state}§r`).gold(),
                            false
                        );
                        return 1;
                    })
            )
    );
});

// ============ MAIN TICK EVENT (LOAD SPREADING) ============
ServerEvents.tick(event => {
    if (!sculkSpreadEnabled) return;
    var currentTick = event.server.tickCount;
    var server = event.server;

    // === DEBUG LOG every 30 seconds (600 ticks) ===
    if (currentTick - spreadDebugStats.lastLogTick >= 600) {
        var queueSize = 0;
        for (var k in spreadingBlocks) queueSize++;
        if (queueSize > 0) {
            console.info(`[SculkSpread] Queue: ${queueSize} | Converted: ${spreadDebugStats.converted} | Scanned: ${spreadDebugStats.scanned}`);
        }
        spreadDebugStats.queued = 0;
        spreadDebugStats.converted = 0;
        spreadDebugStats.scanned = 0;
        spreadDebugStats.lastLogTick = currentTick;
    }

    // === PART 1: Process pending block conversions (runs EVERY tick) ===
    // Process a small batch every tick to spread the load
    var keysToRemove = [];
    var blocksConverted = [];
    var blocksProcessed = 0;

    // Use for-in instead of Object.keys() to avoid creating a new array every tick
    for (var posKey in spreadingBlocks) {
        if (blocksProcessed >= BLOCKS_PER_TICK) break;
        var trackData = spreadingBlocks[posKey];

        if (!trackData) continue;

        var elapsed = currentTick - trackData.startTick;

        // Only process blocks that have reached their conversion time
        if (elapsed >= trackData.conversionTime) {
            blocksProcessed++;

            try {
                var targetLevel = getSpreadLevel(server, trackData.dim);
                if (targetLevel) {
                    if (!isChunkLoaded(targetLevel, trackData.x, trackData.z)) {
                        keysToRemove.push(posKey);
                        continue;
                    }

                    var block = getBlockSafe(targetLevel, trackData.x, trackData.y, trackData.z);
                    if (block) {
                        var blockId = block.id;
                        if (!shouldSkip(blockId) && !isSculk(blockId) && !isImmune(blockId) && !isImmuneContainer(blockId)) {
                            block.set('minecraft:sculk');
                            spreadDebugStats.converted++;

                            // Remove vegetações flutuantes que possam ter ficado no bloco acima
                            try {
                                var aboveBlock = getBlockSafe(targetLevel, trackData.x, trackData.y + 1, trackData.z);
                                if (aboveBlock && SS_isVegetation(aboveBlock.id)) {
                                    aboveBlock.set('minecraft:air');
                                }
                            } catch (err) { }

                            // CHAIN REACTION: Queue neighbors for conversion!
                            blocksConverted.push({
                                level: targetLevel,
                                x: trackData.x,
                                y: trackData.y,
                                z: trackData.z,
                                dim: trackData.dim
                            });
                        }
                    }
                }
            } catch (e) { }
            keysToRemove.push(posKey);
        }
    }

    // Remove processed entries
    for (var r = 0; r < keysToRemove.length; r++) {
        delete spreadingBlocks[keysToRemove[r]];
    }

    // CHAIN REACTION: For each block that was converted, queue its neighbors!
    for (var c = 0; c < blocksConverted.length; c++) {
        var conv = blocksConverted[c];
        queueAdjacentBlocks(conv.level, conv.x, conv.y, conv.z, currentTick, conv.dim);
    }

    // === PART 2: Scan for existing sculk (deterministic interval) ===
    if (currentTick % PLAYER_SCAN_INTERVAL === 0) {
        try {
            var scanPlayers = server.players; // Modern KubeJS syntax
            if (scanPlayers) {
                var size = scanPlayers.length || scanPlayers.size();
                for (var p = 0; p < size; p++) {
                    var player = scanPlayers.get ? scanPlayers.get(p) : scanPlayers[p];
                    if (!player) continue;
                    var ssLevel = player.level;
                    var dimKey = ssLevel.dimension.toString();
                    var playerPos = player.blockPosition();

                    // Sample random positions around the player
                    for (var s = 0; s < SS_SAMPLES_PER_PLAYER; s++) {
                        var rx = Math.floor((Math.random() * SPREAD_CHECK_RADIUS * 2) - SPREAD_CHECK_RADIUS);
                        var rz = Math.floor((Math.random() * SPREAD_CHECK_RADIUS * 2) - SPREAD_CHECK_RADIUS);
                        var ry = Math.floor((Math.random() * SPREAD_CHECK_RADIUS * 2) - SPREAD_CHECK_RADIUS);

                        var checkX = playerPos.x + rx;
                        var checkY = playerPos.y + ry;
                        var checkZ = playerPos.z + rz;

                        if (checkY < MIN_Y || checkY > MAX_Y) continue;
                        if (!isChunkLoaded(ssLevel, checkX, checkZ)) continue;

                        // First check if this position has sculk
                        var centerBlock = getBlockSafe(ssLevel, checkX, checkY, checkZ);
                        if (!centerBlock || centerBlock.id !== 'minecraft:sculk') continue;

                        // Found a sculk block! Queue all its non-sculk neighbors
                        spreadDebugStats.scanned++;
                        queueAdjacentBlocks(ssLevel, checkX, checkY, checkZ, currentTick, dimKey);
                    }
                }
            }
        } catch (e) { }
    }

    // === PART 3: Cleanup stale entries (every 5 minutes) ===
    if (currentTick % 6000 === 0) {
        ssStaleKeys = [];
        for (var staleKey in spreadingBlocks) {
            var staleData = spreadingBlocks[staleKey];
            if (currentTick - staleData.startTick > 36000) {
                ssStaleKeys.push(staleKey);
            }
        }
        for (var sk = 0; sk < ssStaleKeys.length; sk++) {
            delete spreadingBlocks[ssStaleKeys[sk]];
        }
    }
});

// ============ BLOCK PLACEMENT EVENT ============
BlockEvents.placed(event => {
    if (!sculkSpreadEnabled) return;
    let level = event.level;
    if (!level) return;

    let pos = event.block.pos;
    let placedBlock = event.block;
    let placedId = placedBlock.id;

    if (shouldSkip(placedId) || isSculk(placedId) || isImmune(placedId)) return;
    if (isImmuneContainer(placedId)) return;  // Containers are immune to sculk

    // SAFE ZONE: Blocks placed below Y=-48 are safe from sculk
    if (pos.y < SAFE_ZONE_Y) return;

    // Check if placed adjacent to sculk
    let offsets = [
        [0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]
    ];

    let adjacentToSculk = false;
    for (let i = 0; i < offsets.length; i++) {
        let o = offsets[i];
        let checkBlock = getBlockSafe(level, pos.x + o[0], pos.y + o[1], pos.z + o[2]);
        if (checkBlock && checkBlock.id === 'minecraft:sculk') {
            adjacentToSculk = true;
            break;
        }
    }

    if (!adjacentToSculk) return;

    let dimKey = level.dimension.toString();
    let posKey = `${dimKey}:${pos.x},${pos.y},${pos.z}`;

    if (!spreadingBlocks[posKey]) {
        let conversionTime = BASE_CONVERSION_TIME;
        let currentTick = level.server.tickCount;
        spreadingBlocks[posKey] = {
            startTick: currentTick,
            conversionTime: conversionTime,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            dim: dimKey
        };
    }
});

console.info('[SculkSpread-KJS] Script loaded successfully - spread system active');
console.info('[SculkSpread-KJS] Use /sculkspread [on|off|status] para controlar o sistema');
