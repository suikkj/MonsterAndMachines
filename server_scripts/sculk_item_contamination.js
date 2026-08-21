// Priority: 0
// File: kubejs/server_scripts/sculk_item_contamination.js
// Items dropped on sculk get contaminated over time
// 60 seconds = Curse of Vanishing added
// 3 minutes = item is destroyed

// ============ CONFIGURATION ============
const CONTAMINATION_CHECK_INTERVAL = 100;    // Check every 5 seconds (100 ticks)
const CURSE_THRESHOLD_TICKS = 1200;          // 60 seconds (1200 ticks)
const DESTROY_THRESHOLD_TICKS = 3600;        // 3 minutes (3600 ticks)
const CONTAMINATION_RADIUS = 48;             // Scan radius around players

// Reused scratch buffer (declared once at file scope so the per-tick handler
// body never re-declares it in KubeJS's shared script scope â€” avoids
// "redeclaration of var staleKeys" on every cleanup tick).
let sicStaleKeys = [];

// Blocks that contaminate
const CONTAMINATING_BLOCKS = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true
};

// Items immune to contamination (tools, important items)
const IMMUNE_ITEMS = {
    'minecraft:golden_hoe': true,
    'minecraft:golden_boots': true,
    'minecraft:gold_block': true,
    'minecraft:raw_gold_block': true,
    'minecraft:gold_ingot': true,
    'minecraft:gold_nugget': true
};

// Sculk Transformations: { inputItem: { output: 'modid:item', chance: 0.0-1.0 } }
const SCULK_TRANSFORMATIONS = {
    'crystal_chronicles:voidstone_shard': { output: 'minecraft:echo_shard', chance: 0.5 }
};

// ============ TRACKING ============
// Track contamination time: { entityUUID: startTick }
const contaminationTracker = {};

// ============ MAIN TICK EVENT ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % CONTAMINATION_CHECK_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.players;

    players.forEach(player => {
        let level = player.level;
        if (level.clientSide) return;

        let dimKey = level.dimension.toString();
        let playerPos = player.blockPosition();

        // Get all item entities near the player
        try {
            let entities = level.getEntitiesWithin(
                AABB.of(
                    playerPos.x - CONTAMINATION_RADIUS,
                    playerPos.y - 10,
                    playerPos.z - CONTAMINATION_RADIUS,
                    playerPos.x + CONTAMINATION_RADIUS,
                    playerPos.y + 10,
                    playerPos.z + CONTAMINATION_RADIUS
                )
            );

            entities.forEach(entity => {
                // Only process item entities
                if (entity.type.toString() !== 'minecraft:item') return;

                let itemPos = entity.blockPosition();
                let entityId = entity.uuid.toString();

                // Check block below the item
                let blockBelow = level.getBlock(itemPos.x, itemPos.y - 1, itemPos.z);
                let blockAt = level.getBlock(itemPos.x, itemPos.y, itemPos.z);

                let onSculk = false;
                if (blockBelow && CONTAMINATING_BLOCKS[blockBelow.id]) onSculk = true;
                if (blockAt && CONTAMINATING_BLOCKS[blockAt.id]) onSculk = true;

                if (!onSculk) {
                    // Not on sculk â€” remove from tracking
                    if (contaminationTracker[entityId]) {
                        delete contaminationTracker[entityId];
                    }
                    return;
                }

                // Check if item is immune (gold items)
                try {
                    let itemStack = entity.item;
                    if (itemStack && IMMUNE_ITEMS[itemStack.id]) return;
                    // Also skip items that already have gold in the name
                    if (itemStack && itemStack.id.indexOf('gold') !== -1) return;
                } catch (ex) { }

                // Start tracking if not already
                if (!contaminationTracker[entityId]) {
                    contaminationTracker[entityId] = currentTick;
                }

                let timeOnSculk = currentTick - contaminationTracker[entityId];

                // ============ SCULK TRANSFORMATION ============
                // Check if item can be transformed by sculk
                // Each item in the stack rolls independently
                // Staaaaaaaaaaaack mod compatibility: reads real count from entity NBT
                try {
                    let itemStack = entity.item;
                    let transformation = SCULK_TRANSFORMATIONS[itemStack.id];
                    if (transformation && timeOnSculk >= DESTROY_THRESHOLD_TICKS) {
                        // Get the REAL item count (Staaaaaaaaaaaack stores count beyond 64)
                        // Try reading from entity NBT first, fallback to itemStack.count
                        let itemCount = itemStack.count;
                        try {
                            let entityNbt = entity.nbt;
                            if (entityNbt) {
                                // Staaaaaaaaaaaack stores extra count in the Item compound
                                let itemNbt = entityNbt.get('Item');
                                if (itemNbt) {
                                    let nbtCount = itemNbt.getInt('count');
                                    if (!nbtCount) nbtCount = itemNbt.getInt('Count');
                                    if (nbtCount && nbtCount > itemCount) {
                                        itemCount = nbtCount;
                                    }
                                }
                                // Also check for staaaaaaaaaaaack-specific NBT field
                                let stxckCount = entityNbt.getInt('staaaaaaaaaaaack:count');
                                if (!stxckCount) stxckCount = entityNbt.getInt('StxckCount');
                                if (stxckCount && stxckCount > itemCount) {
                                    itemCount = stxckCount;
                                }
                            }
                        } catch (nbtEx) {
                            // NBT reading failed, use itemStack.count
                        }

                        // Safety: ensure at least 1
                        if (itemCount < 1) itemCount = 1;

                        // DEBUG: Log to verify Staaaaaack count detection
                        console.info(`[Sculk Transform] Item: ${itemStack.id} | itemStack.count=${itemStack.count} | realCount=${itemCount}`);

                        entity.kill();
                        delete contaminationTracker[entityId];

                        // Roll each item individually instead of all-or-nothing
                        let successCount = 0;
                        for (let roll = 0; roll < itemCount; roll++) {
                            if (Math.random() < transformation.chance) {
                                successCount++;
                            }
                        }
                        let failCount = itemCount - successCount;

                        if (successCount > 0) {
                            // Spawn transformed items in batches of 64 to avoid NBT byte overflow
                            let remaining = successCount;
                            while (remaining > 0) {
                                let batchSize = Math.min(remaining, 64);
                                server.runCommandSilent(`execute in ${dimKey} positioned ${itemPos.x} ${itemPos.y} ${itemPos.z} run summon minecraft:item ~ ~0.5 ~ {Item:{id:"${transformation.output}",count:${batchSize}},PickupDelay:20}`);
                                remaining -= batchSize;
                            }
                            level.spawnParticles('minecraft:sculk_soul', true, itemPos.x + 0.5, itemPos.y + 0.5, itemPos.z + 0.5, 0.2, 0.3, 0.2, 10, 0.02);
                            level.playSound(null, itemPos.x, itemPos.y, itemPos.z, 'minecraft:block.sculk_catalyst.bloom', 'master', 0.8, 1.2);
                        }

                        if (failCount > 0) {
                            // Items consumed by sculk
                            level.spawnParticles('minecraft:smoke', true, itemPos.x + 0.5, itemPos.y + 0.3, itemPos.z + 0.5, 0.2, 0.2, 0.2, 8, 0.01);
                            level.playSound(null, itemPos.x, itemPos.y, itemPos.z, 'minecraft:block.sculk.break', 'master', 0.5, 0.5);
                        }
                        return;
                    }
                } catch (ex) { }

                // Stage 2: Destroy after 3 minutes
                if (timeOnSculk >= DESTROY_THRESHOLD_TICKS) {
                    try {
                        entity.kill();
                        // Destruction particles & sounds natively
                        level.spawnParticles('minecraft:sculk_soul', true, itemPos.x + 0.5, itemPos.y + 0.3, itemPos.z + 0.5, 0.2, 0.2, 0.2, 5, 0.01);
                        level.playSound(null, itemPos.x, itemPos.y, itemPos.z, 'minecraft:block.sculk.break', 'master', 0.5, 0.5);
                    } catch (ex) { }
                    delete contaminationTracker[entityId];
                    return;
                }

                // Stage 1: Warning particles (sculk rising)
                if (timeOnSculk >= CURSE_THRESHOLD_TICKS / 2) {
                    try {
                        level.spawnParticles('minecraft:sculk_charge_pop', true, itemPos.x + 0.5, itemPos.y + 0.3, itemPos.z + 0.5, 0.1, 0.2, 0.1, 2, 0.005);
                    } catch (ex) { }
                }
            });
        } catch (e) { }
    });

    // Cleanup stale entries every 5 minutes
    if (currentTick % 6000 === 0) {
        sicStaleKeys = [];
        for (let id in contaminationTracker) {
            if (currentTick - contaminationTracker[id] > DESTROY_THRESHOLD_TICKS + 1200) {
                sicStaleKeys.push(id);
            }
        }
        for (let s = 0; s < sicStaleKeys.length; s++) {
            delete contaminationTracker[sicStaleKeys[s]];
        }
    }
});

console.info('[Sculk Item Contamination] Loaded â€” items on sculk will be consumed over time');
