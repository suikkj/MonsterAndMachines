// Priority: 0
// File: kubejs/server_scripts/sculk_machine_disruption.js
// Sculk disrupts nearby machines â?" machines on or adjacent to sculk are converted to sculk
// Warden spawn system: high Create machine density triggers sculk phase + Warden spawn
// ImmersiveMessages used for dramatic warnings

const SMD_AABB = Java.loadClass('net.minecraft.world.phys.AABB');
const SMD_WardenClass = Java.loadClass('net.minecraft.world.entity.monster.warden.Warden');

// ============ DISRUPTION CONFIG ============
const DISRUPTION_CHECK_INTERVAL = 1200;    // Check every 20 seconds (400 ticks)
const DISRUPTION_SCAN_RADIUS = 32;        // Radius to check around players
const DISRUPTION_PROXIMITY = 2;           // How close sculk needs to be to a machine
const DISRUPTION_CHANCE = 0.03;           // 15% chance per check

// ============ WARDEN SPAWN CONFIG ============
const WARDEN_MACHINE_THRESHOLD = 8;       // Min Create machines to trigger Warden chance
const WARDEN_SCAN_RADIUS = 16;            // Radius to count machines
const WARDEN_BASE_CHANCE = 0.03;          // 3% base chance
const WARDEN_CHANCE_PER_EXTRA = 0.02;     // +2% per machine above threshold
const WARDEN_COOLDOWN_TICKS = 12000;      // 10-minute cooldown per player
const WARDEN_MAX_NEARBY = 2;              // Max wardens within 64 blocks
const WARDEN_SCULK_PHASE_TICKS = 3600;    // 3 minutes of sculk before spawn
const WARDEN_1MIN_WARNING_TICKS = 2400;   // Warning at 2 min (1 min before spawn)
const WARDEN_SCULK_RADIUS = 3;            // Sculk spread radius around spawn point
const WARDEN_SCULK_PER_CHECK = 8;         // Sculk blocks placed per processing tick
const WARDEN_PRESCAN_INTERVAL = 100;      // Process pre-spawns every 5 seconds
const wardenCooldowns = {};
const wardenPreSpawns = {};               // { playerName: { startTick, spawnX, spawnY, spawnZ, dimKey, warned1min } }

// ============ SOUNDPROOF GLASS PROTECTION ============
const SOUNDPROOF_GLASS = 'deeperdarker:soundproof_glass';
const SOUNDPROOF_CHECK_RADIUS = 3;

// ============ MACHINES VULNERABLE TO SCULK DISRUPTION ============
const VULNERABLE_MACHINES = {
    // Create core
    'create:mechanical_mixer': true,
    'create:mechanical_press': true,
    'create:mechanical_saw': true,
    'create:mechanical_drill': true,
    'create:mechanical_harvester': true,
    'create:deployer': true,
    'create:crushing_wheel': true,
    'create:millstone': true,
    'create:encased_fan': true,
    'create:steam_engine': true,
    'create:mechanical_piston': true,
    'create:mechanical_bearing': true,
    'create:mechanical_crafter': true,
    'create:basin': true,
    'create:blaze_burner': true,
    // Create Nuclear
    'createnuclear:reactor_core': true,
    'createnuclear:fuel_rod': true,
    // Immersive Engineering
    'immersiveengineering:crusher': true,
    'immersiveengineering:metal_press': true,
    'immersiveengineering:excavator': true,
    'immersiveengineering:diesel_generator': true,
    'immersiveengineering:garden_cloche': true,
    // Vanilla redstone
    'minecraft:furnace': true,
    'minecraft:blast_furnace': true,
    'minecraft:smoker': true,
    'minecraft:dispenser': true,
    'minecraft:dropper': true,
    'minecraft:hopper': true,
    'minecraft:piston': true,
    'minecraft:sticky_piston': true
};

// ============ CREATE MACHINES (for Warden spawn density) ============
const CREATE_MACHINES = {
    // --- Create core ---
    'create:mechanical_mixer': true,
    'create:mechanical_press': true,
    'create:mechanical_saw': true,
    'create:mechanical_drill': true,
    'create:mechanical_harvester': true,
    'create:mechanical_roller': true,
    'create:deployer': true,
    'create:crushing_wheel': true,
    'create:millstone': true,
    'create:encased_fan': true,
    'create:steam_engine': true,
    'create:mechanical_piston': true,
    'create:mechanical_bearing': true,
    'create:mechanical_crafter': true,
    'create:basin': true,
    'create:blaze_burner': true,
    'create:chute': true,
    'create:smart_chute': true,
    'create:depot': true,
    'create:weighted_ejector': true,
    'create:mechanical_arm': true,
    'create:speedometer': true,
    'create:stressometer': true,
    'create:gearbox': true,
    'create:clutch': true,
    'create:gearshift': true,
    'create:sequenced_gearshift': true,
    'create:rotation_speed_controller': true,
    'create:creative_motor': true,
    'create:water_wheel': true,
    'create:large_water_wheel': true,
    'create:windmill_bearing': true,
    'create:hand_crank': true,
    'create:item_vault': true,
    'create:fluid_tank': true,
    'create:hose_pulley': true,
    'create:spout': true,
    'create:item_drain': true,
    'create:portable_storage_interface': true,
    'create:portable_fluid_interface': true,
    'create:andesite_funnel': true,
    'create:brass_funnel': true,
    'create:belt': true,
    'create:contraption_controls': true,
    'create:track_station': true,
    'create:display_board': true,
    // --- Create: Connected ---
    'create_connected:centrifugal_clutch': true,
    'create_connected:overstress_clutch': true,
    'create_connected:parallel_gearbox': true,
    'create_connected:six_way_gearbox': true,
    'create_connected:inverted_clutch': true,
    'create_connected:inverted_gearshift': true,
    'create_connected:brake': true,
    'create_connected:sequenced_pulse_generator': true,
    // --- Create Nuclear ---
    'createnuclear:reactor_core': true,
    'createnuclear:fuel_rod': true,
    'createnuclear:enriched_fuel_rod': true,
    'createnuclear:reactor_glass': true,
    // --- Create Crafts & Additions ---
    'createaddition:electric_motor': true,
    'createaddition:alternator': true,
    'createaddition:rolling_mill': true,
    'createaddition:tesla_coil': true,
    'createaddition:accumulator': true,
    'createaddition:portable_energy_interface': true,
    'createaddition:connector': true,
    // --- Create Diesel Generators ---
    'createdieselgenerators:diesel_engine': true,
    'createdieselgenerators:modular_diesel_engine': true,
    'createdieselgenerators:huge_diesel_engine': true,
    'createdieselgenerators:pumpjack_bearing': true,
    'createdieselgenerators:pumpjack_crank': true,
    'createdieselgenerators:distillation_controller': true,
    // --- Create: New Age ---
    'create_new_age:energiser': true,
    'create_new_age:electric_motor': true,
    'create_new_age:generator_coil': true,
    'create_new_age:carbon_brush': true,
    'create_new_age:stirling_engine': true,
    'create_new_age:solar_plate': true,
    'create_new_age:heat_pipe': true,
    // --- Create Cobblestone ---
    'createcobblestone:mechanical_generator': true,
    // --- Create Aeronautics ---
    'aeronautics:propeller_bearing': true,
    // --- Create Hypertube ---
    'create_hypertube:hypertube': true
};

// Namespaces for Create mods (used to protect blocks from pre-spawn sculk)
const CREATE_NAMESPACES = {
    'create': true, 'createaddition': true, 'createnuclear': true,
    'create_connected': true, 'createdieselgenerators': true,
    'create_new_age': true, 'createcobblestone': true,
    'create_shimmer': true, 'create_deep_dark': true,
    'create_winery': true, 'create_hypertube': true,
    'create_mf': true, 'create_ultimate_factory': true,
    'create_delete_and_repeat': true, 'copycats': true,
    'aeronautics': true, 'create_dragons_plus': true,
    'createbetterfps': true, 'createcontraptionterminals': true,
    'create_otbwg_compat': true, 'delightfulcreators': true,
    'cccbridge': true, 'offroad': true, 'simulated': true
};

// Sculk blocks that cause disruption
const SMD_SCULK_BLOCKS = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true
};

// ============ HELPER FUNCTIONS ============

var isCreateBlock = (blockId) => {
    if (!blockId) return false;
    let colonIdx = blockId.indexOf(':');
    if (colonIdx === -1) return false;
    return !!CREATE_NAMESPACES[blockId.substring(0, colonIdx)];
};

// Optimized: uses random sampling instead of full cube scan
var hasSculkNearby = (level, x, y, z, radius) => {
    for (let i = 0; i < 12; i++) {
        let dx = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let dy = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let dz = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > radius) continue;
        try {
            let block = level.getBlock(x + dx, y + dy, z + dz);
            if (block && SMD_SCULK_BLOCKS[block.id]) return true;
        } catch (e) { }
    }
    return false;
};

// Check if Soundproof Glass exists near a position (checks against pre-collected set)
var isNearSoundproofGlass = (glassList, x, y, z, checkRadius) => {
    for (let i = 0; i < glassList.length; i++) {
        let g = glassList[i];
        if (Math.abs(x - g[0]) <= checkRadius &&
            Math.abs(y - g[1]) <= checkRadius &&
            Math.abs(z - g[2]) <= checkRadius) {
            return true;
        }
    }
    return false;
};

// Count Create machines, excluding those protected by Soundproof Glass
// TWO-PASS approach: 1) collect glass positions, 2) count machines
// Returns centroid of unprotected machines as spawn position
var countCreateMachines = (level, cx, cy, cz, radius) => {
    let count = 0;
    let sumX = 0, sumY = 0, sumZ = 0;

    // Pass 1: Collect all soundproof glass positions in the volume
    let glassList = [];
    for (let gx = -radius; gx <= radius; gx += 2) {
        for (let gy = -radius; gy <= radius; gy += 2) {
            for (let gz = -radius; gz <= radius; gz += 2) {
                try {
                    let gBlock = level.getBlock(cx + gx, cy + gy, cz + gz);
                    if (gBlock && gBlock.id === SOUNDPROOF_GLASS) {
                        glassList.push([cx + gx, cy + gy, cz + gz]);
                    }
                } catch (e) { }
            }
        }
    }

    // Pass 2: Count machines, skip those near soundproof glass
    for (let dx = -radius; dx <= radius; dx += 2) {
        for (let dy = -radius; dy <= radius; dy += 2) {
            for (let dz = -radius; dz <= radius; dz += 2) {
                try {
                    let block = level.getBlock(cx + dx, cy + dy, cz + dz);
                    if (block && CREATE_MACHINES[block.id]) {
                        // Skip machines protected by Soundproof Glass
                        if (glassList.length > 0 && isNearSoundproofGlass(glassList, cx + dx, cy + dy, cz + dz, SOUNDPROOF_CHECK_RADIUS)) continue;
                        count++;
                        sumX += cx + dx;
                        sumY += cy + dy;
                        sumZ += cz + dz;
                    }
                } catch (e) { }
            }
        }
    }

    if (count > 0) {
        return { count: count, x: Math.floor(sumX / count), y: Math.floor(sumY / count), z: Math.floor(sumZ / count) };
    }
    return { count: 0, x: cx, y: cy, z: cz };
};

// Check if too many Wardens already nearby
var hasWardenNearby = (level, x, y, z, radius) => {
    try {
        let box = new SMD_AABB(x - radius, y - radius, z - radius, x + radius, y + radius, z + radius);
        let entities = level.getEntitiesOfClass(SMD_WardenClass, box);
        return entities.size() >= WARDEN_MAX_NEARBY;
    } catch (e) {
        return false;
    }
};

// Send ImmersiveMessages to nearby players
var sendImmersiveMessage = (server, dimKey, x, y, z, radius, nbtParams, duration, message) => {
    server.runCommandSilent(
        `execute in ${dimKey} positioned ${x} ${y} ${z} run immersivemessages sendcustom @a[distance=..${radius}] ${nbtParams} ${duration} ${message}`
    );
};

// Place sculk blocks around a position, skipping Create blocks and non-solids
var placeSculkAroundPoint = (level, cx, cy, cz, radius, maxBlocks) => {
    let placed = 0;
    for (let i = 0; i < maxBlocks * 3 && placed < maxBlocks; i++) {
        let dx = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let dy = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        let dz = Math.floor(Math.random() * (radius * 2 + 1)) - radius;
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > radius) continue;

        try {
            let block = level.getBlock(cx + dx, cy + dy, cz + dz);
            if (!block) continue;
            let bid = block.id;
            if (bid === 'minecraft:sculk' || bid === 'minecraft:air' ||
                bid === 'minecraft:cave_air' || bid === 'minecraft:water' ||
                bid === 'minecraft:lava' || bid === 'minecraft:bedrock') continue;
            if (isCreateBlock(bid)) continue;
            if (SMD_SCULK_BLOCKS[bid]) continue;
            if (block.block.defaultBlockState().isSolid()) {
                block.set('minecraft:sculk');
                placed++;
            }
        } catch (e) { }
    }
    return placed;
};

// ============ MAIN DISRUPTION TICK ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % DISRUPTION_CHECK_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.playerList.players;

    for (let p = 0; p < players.size(); p++) {
        let player = players.get(p);
        if (player.isCreative() || player.isSpectator()) continue;

        let level = player.level;
        if (level.clientSide) continue;

        let dimKey = level.dimension.toString();
        let playerPos = player.blockPosition();

        let maxSamples = 30;
        let machinesDisrupted = 0;

        for (let s = 0; s < maxSamples && machinesDisrupted < 3; s++) {
            let rx = Math.floor((Math.random() * DISRUPTION_SCAN_RADIUS * 2) - DISRUPTION_SCAN_RADIUS);
            let rz = Math.floor((Math.random() * DISRUPTION_SCAN_RADIUS * 2) - DISRUPTION_SCAN_RADIUS);
            let ry = Math.floor((Math.random() * 16) - 8);

            let checkX = playerPos.x + rx;
            let checkY = playerPos.y + ry;
            let checkZ = playerPos.z + rz;

            try {
                let block = level.getBlock(checkX, checkY, checkZ);
                if (!block) continue;

                let blockId = block.id;
                if (!VULNERABLE_MACHINES[blockId]) continue;
                if (!hasSculkNearby(level, checkX, checkY, checkZ, DISRUPTION_PROXIMITY)) continue;
                if (Math.random() > DISRUPTION_CHANCE) continue;

                block.set('minecraft:sculk');
                machinesDisrupted++;

                server.runCommandSilent(`execute in ${dimKey} positioned ${checkX} ${checkY} ${checkZ} run particle minecraft:sculk_charge_pop ~ ~0.5 ~ 0.5 0.5 0.5 0.02 15 force`);
                server.runCommandSilent(`execute in ${dimKey} positioned ${checkX} ${checkY} ${checkZ} run playsound minecraft:block.sculk.spread master @a ~ ~ ~ 1 0.3`);
                server.runCommandSilent(`execute in ${dimKey} positioned ${checkX} ${checkY} ${checkZ} run title @a[distance=..32] actionbar {"text":"O sculk consumeu uma mÃ¡quina prÃ³xima!","color":"dark_purple"}`);
            } catch (e) { }
        }
    }
});

// ============ WARDEN SPAWN DETECTION (Overworld only) ============
ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;

    // Offset by 200 ticks from disruption to spread load
    if ((currentTick + 200) % DISRUPTION_CHECK_INTERVAL !== 0) return;

    let wardenScanPlayers = server.playerList.players;

    for (let p = 0; p < wardenScanPlayers.size(); p++) {
        let player = wardenScanPlayers.get(p);
        if (player.isCreative() || player.isSpectator()) continue;

        let level = player.level;
        if (level.clientSide) continue;

        let dimKey = level.dimension.toString();
        if (dimKey.indexOf('overworld') === -1 && dimKey !== 'kubejs:expedition') continue;

        let playerName = player.getName().getString();

        // Skip if already in pre-spawn phase
        if (wardenPreSpawns[playerName]) continue;

        // Check cooldown
        let lastSpawn = wardenCooldowns[playerName] || 0;
        if (currentTick - lastSpawn < WARDEN_COOLDOWN_TICKS) continue;

        let playerPos = player.blockPosition();
        let result = countCreateMachines(level, playerPos.x, playerPos.y, playerPos.z, WARDEN_SCAN_RADIUS);

        if (result.count < WARDEN_MACHINE_THRESHOLD) continue;

        // Calculate spawn chance
        let extraMachines = result.count - WARDEN_MACHINE_THRESHOLD;
        let spawnChance = WARDEN_BASE_CHANCE + (extraMachines * WARDEN_CHANCE_PER_EXTRA);
        spawnChance = Math.min(spawnChance, 0.35);

        if (Math.random() > spawnChance) continue;

        // Check if too many Wardens already nearby
        if (hasWardenNearby(level, result.x, result.y, result.z, 64)) continue;

        // Find solid ground for spawn point
        let spawnX = result.x + Math.floor(Math.random() * 6) - 3;
        let spawnY = result.y - 1;
        let spawnZ = result.z + Math.floor(Math.random() * 6) - 3;

        for (let findY = spawnY; findY > spawnY - 10; findY--) {
            try {
                let below = level.getBlock(spawnX, findY, spawnZ);
                let above = level.getBlock(spawnX, findY + 1, spawnZ);
                if (below && below.id !== 'minecraft:air' && above && above.id === 'minecraft:air') {
                    spawnY = findY + 1;
                    break;
                }
            } catch (e) { }
        }

        // START PRE-SPAWN PHASE
        wardenPreSpawns[playerName] = {
            startTick: currentTick,
            spawnX: spawnX,
            spawnY: spawnY,
            spawnZ: spawnZ,
            dimKey: dimKey,
            warned1min: false,
            machineCount: result.count
        };

        // Set cooldown immediately to prevent duplicate triggers
        wardenCooldowns[playerName] = currentTick;

        // Phase 1 message: "A Profanidade exige silÃªncio..."
        sendImmersiveMessage(server, dimKey, spawnX, spawnY, spawnZ, 64,
            '{anchor:4,background:1,typewriter:1,color:"#5B0A6F",italic:1,shake:1}',
            5, 'A Profanidade exige silencio...');

        // Pre-spawn sound effects
        server.runCommandSilent(`execute in ${dimKey} positioned ${spawnX} ${spawnY} ${spawnZ} run playsound minecraft:entity.warden.nearby_closer hostile @a[distance=..64] ~ ~ ~ 1.5 0.5`);

        console.info(`[Sculk Disruption] Pre-spawn phase started at ${spawnX}, ${spawnY}, ${spawnZ} â?" ${result.count} machines detected (player: ${playerName})`);
    }
});

// ============ WARDEN PRE-SPAWN PROCESSING ============
ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;

    // Process every 100 ticks (5 seconds)
    if (currentTick % WARDEN_PRESCAN_INTERVAL !== 0) return;

    let keysToRemove = [];

    for (let playerName in wardenPreSpawns) {
        let ps = wardenPreSpawns[playerName];
        let elapsed = currentTick - ps.startTick;

        // Get the level for this dimension
        let level = null;
        let prespawnPlayers = server.playerList.players;
        for (let i = 0; i < prespawnPlayers.size(); i++) {
            if (prespawnPlayers.get(i).level.dimension.toString() === ps.dimKey) {
                level = prespawnPlayers.get(i).level;
                break;
            }
        }

        if (!level) {
            // Dimension not loaded, cancel pre-spawn
            keysToRemove.push(playerName);
            continue;
        }

        // Check if the player is still online
        let playerOnline = false;
        for (let j = 0; j < prespawnPlayers.size(); j++) {
            if (prespawnPlayers.get(j).getName().getString() === playerName) {
                playerOnline = true;
                break;
            }
        }
        if (!playerOnline) {
            keysToRemove.push(playerName);
            continue;
        }

        // --- SCULK PHASE (0 to 3 minutes) ---
        if (elapsed < WARDEN_SCULK_PHASE_TICKS) {
            // Place sculk gradually around spawn point
            placeSculkAroundPoint(level, ps.spawnX, ps.spawnY, ps.spawnZ, WARDEN_SCULK_RADIUS, WARDEN_SCULK_PER_CHECK);

            // Ambient sculk particles
            server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run particle minecraft:sculk_charge_pop ~ ~0.5 ~ 2 2 2 0.01 5 force`);

            // 1-minute warning (at 2 minutes elapsed)
            if (!ps.warned1min && elapsed >= WARDEN_1MIN_WARNING_TICKS) {
                ps.warned1min = true;
                sendImmersiveMessage(server, ps.dimKey, ps.spawnX, ps.spawnY, ps.spawnZ, 64,
                    '{anchor:4,background:1,typewriter:1,color:"#3D0A5B",bold:1,wave:1}',
                    5, 'O guardiao procura voce...');

                server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run playsound minecraft:entity.warden.nearby_closest hostile @a[distance=..64] ~ ~ ~ 2 0.3`);
                server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run particle minecraft:sculk_soul ~ ~ ~ 1 1 1 0.02 20 force`);
            }
            continue;
        }

        // --- SPAWN WARDEN (at 3 minutes) ---
        try {
            // Dramatic spawn effects
            server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run playsound minecraft:entity.warden.emerge hostile @a[distance=..64] ~ ~ ~ 2 1`);
            server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run particle minecraft:explosion ~ ~1 ~ 0.5 0.5 0.5 0.1 5 force`);
            server.runCommandSilent(`execute in ${ps.dimKey} positioned ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} run particle minecraft:sculk_charge_pop ~ ~1 ~ 1 1 1 0.02 50 force`);

            // Summon Warden with machine_spawned tag for timed despawn
            server.runCommandSilent(`execute in ${ps.dimKey} run summon minecraft:warden ${ps.spawnX} ${ps.spawnY} ${ps.spawnZ} {Tags:["machine_spawned"]}`);

            // Phase 3 message: "Corra."
            sendImmersiveMessage(server, ps.dimKey, ps.spawnX, ps.spawnY, ps.spawnZ, 64,
                '{anchor:4,background:1,bold:1,color:"#8B0000",shake:1,size:1.5}',
                6, 'Corra.');

            console.warn(`[Sculk Disruption] WARDEN SPAWNED at ${ps.spawnX}, ${ps.spawnY}, ${ps.spawnZ} â?" ${ps.machineCount} Create machines detected!`);
        } catch (spawnErr) {
            console.error(`[Sculk Disruption] Failed to spawn Warden: ${spawnErr}`);
        }

        keysToRemove.push(playerName);
    }

    // Cleanup finished pre-spawns
    for (let r = 0; r < keysToRemove.length; r++) {
        delete wardenPreSpawns[keysToRemove[r]];
    }
});

console.info('[Sculk Machine Disruption] Loaded â?" sculk consumes machines, Warden spawn with sculk pre-phase active');
console.info('[Sculk Machine Disruption] Soundproof Glass (deeperdarker:soundproof_glass) protects machines from Warden spawn');
console.info(`[Sculk Machine Disruption] ${WARDEN_MACHINE_THRESHOLD}+ Create machines in ${WARDEN_SCAN_RADIUS} blocks triggers Warden (Overworld only)`);
