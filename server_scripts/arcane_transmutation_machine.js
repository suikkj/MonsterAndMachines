// Priority: 0
// Arcane Transmutation Machine
// 4 items on arcane_pedestals near spell_sensor, earth_relay, transmutation_turret
// Right-click earth_relay to activate. After 30 seconds: consume items -> outputs

// ============ CONFIGURATION ============
const ATM_PROCESS_TICKS = 600;       // 30 seconds processing time
const ATM_MACHINE_RADIUS = 6;        // Radius to find machine parts around turret

const ATM_PEDESTAL = 'ars_nouveau:arcane_pedestal';
const ATM_REQUIRED_BLOCKS = [
    'ars_nouveau:spell_sensor',
    'ars_elemental:earth_relay',
    'ars_technica:transmutation_turret'
];
const ATM_PEDESTAL_COUNT = 4;

// ============ RECIPES ============
// Each recipe: { inputs: [{id, count}], outputs: [{id, count}] }
// Total input count must equal ATM_PEDESTAL_COUNT (4)
const ATM_RECIPES = [
    {
        name: 'Amuleto da Salvação e da Ressonância',
        inputs: [
            { id: 'createnuclear:uranium_rod', count: 4 }
        ],
        outputs: [
            { id: 'ars_additions:void_protection_charm', count: 10 },
            { id: 'ars_additions:sonic_boom_protection_charm', count: 10 }
        ]
    },
    {
        name: 'Escama de Dragão',
        inputs: [
            { id: 'irons_spellbooks:bloody_vellum', count: 2 },
            { id: 'irons_spellbooks:ender_rune', count: 1 },
            { id: 'irons_spellbooks:cinderous_soulcaller', count: 1 }
        ],
        outputs: [
            { id: 'irons_spellbooks:dragonskin', count: 8 }
        ]
    },
    {
        name: 'Fragmento de Manuscrito',
        inputs: [
            { id: 'minecraft:echo_shard', count: 2 },
            { id: 'minecraft:paper', count: 1 },
            { id: 'irons_spellbooks:timeless_slurry', count: 1 }
        ],
        outputs: [
            { id: 'irons_spellbooks:ancient_knowledge_fragment', count: 4 }
        ]
    }
];

// ============ STATE ============
const atmProcessing = {}; // "x,y,z,dim" -> { startTick, pedestals, turretPos, dim }

// ============ HELPERS ============

var atmGetPedestalItemId = (level, x, y, z) => {
    try {
        let block = level.getBlock(x, y, z);
        if (!block || block.id !== ATM_PEDESTAL) return null;
        let inv = block.inventory;
        if (!inv) return null;
        let stack = inv.getStackInSlot(0);
        if (!stack || stack.isEmpty()) return null;
        return stack.id;
    } catch (e) {
        return null;
    }
};

var atmClearPedestal = (level, x, y, z) => {
    try {
        let block = level.getBlock(x, y, z);
        if (!block) return;
        let inv = block.inventory;
        if (inv) inv.extractItem(0, 64, false);
        if (block.entity) block.entity.setChanged();
    } catch (e) {
        // Safe exception ignore
    }
};

var atmValidateStructure = (level, tx, ty, tz) => {
    let r = ATM_MACHINE_RADIUS;
    let found = {};
    let pedestals = [];

    for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dz = -r; dz <= r; dz++) {
                try {
                    let bid = level.getBlock(tx + dx, ty + dy, tz + dz).id;
                    if (bid === ATM_PEDESTAL) {
                        pedestals.push([tx + dx, ty + dy, tz + dz]);
                    }
                    for (let i = 0; i < ATM_REQUIRED_BLOCKS.length; i++) {
                        if (bid === ATM_REQUIRED_BLOCKS[i]) found[bid] = true;
                    }
                } catch (e) {
                    // Safe exception ignore
                }
            }
        }
    }

    // Check all required blocks present
    for (let i = 0; i < ATM_REQUIRED_BLOCKS.length; i++) {
        if (!found[ATM_REQUIRED_BLOCKS[i]]) return null;
    }
    if (pedestals.length < ATM_PEDESTAL_COUNT) return null;

    // Try to match a recipe: count items on pedestals
    for (let ri = 0; ri < ATM_RECIPES.length; ri++) {
        let recipe = ATM_RECIPES[ri];
        let matched = [];
        let itemCounts = {}; // track how many of each required input we found

        // Initialize required counts
        let needed = {};
        for (let inp = 0; inp < recipe.inputs.length; inp++) {
            needed[recipe.inputs[inp].id] = recipe.inputs[inp].count;
        }

        // Scan pedestals for matching items
        for (let pi = 0; pi < pedestals.length; pi++) {
            let p = pedestals[pi];
            let itemId = atmGetPedestalItemId(level, p[0], p[1], p[2]);
            if (itemId && needed[itemId] !== undefined) {
                if (!itemCounts[itemId]) itemCounts[itemId] = 0;
                if (itemCounts[itemId] < needed[itemId]) {
                    itemCounts[itemId]++;
                    matched.push(p);
                }
            }
        }

        // Verify all inputs satisfied
        let allSatisfied = true;
        for (let inp = 0; inp < recipe.inputs.length; inp++) {
            let req = recipe.inputs[inp];
            if (!itemCounts[req.id] || itemCounts[req.id] < req.count) {
                allSatisfied = false;
                break;
            }
        }

        if (allSatisfied && matched.length >= ATM_PEDESTAL_COUNT) {
            return { pedestals: matched, recipe: recipe };
        }
    }
    return null;
};

// ============ MAIN TICK ============
ServerEvents.tick(event => {
    let tick = event.server.tickCount;
    let server = event.server;

    // --- Process active machines every second ---
    if (tick % 20 === 0) {
        let keys = Object.keys(atmProcessing);
        for (let k = 0; k < keys.length; k++) {
            let key = keys[k];
            let m = atmProcessing[key];
            let elapsed = tick - m.startTick;
            let dim = m.dim;
            let tx = m.turretPos[0], ty = m.turretPos[1], tz = m.turretPos[2];

            // Get level from any player in this dimension
            let level = null;
            let players = server.playerList.players;
            for (let p = 0; p < players.size(); p++) {
                if (players.get(p).level.dimension.toString() === dim) {
                    level = players.get(p).level;
                    break;
                }
            }
            if (!level) continue;

            // Validate turret still exists
            try {
                if (level.getBlock(tx, ty, tz).id !== 'ars_technica:transmutation_turret') {
                    delete atmProcessing[key];
                    continue;
                }
            } catch (e) {
                delete atmProcessing[key];
                continue;
            }

            // Verify pedestals still have correct items for this recipe
            let allValid = true;
            let recipeInputIds = {};
            for (let ri = 0; ri < m.recipe.inputs.length; ri++) {
                recipeInputIds[m.recipe.inputs[ri].id] = true;
            }
            for (let i = 0; i < m.pedestals.length; i++) {
                let pp = m.pedestals[i];
                let pedItem = atmGetPedestalItemId(level, pp[0], pp[1], pp[2]);
                if (!pedItem || !recipeInputIds[pedItem]) {
                    allValid = false;
                    break;
                }
            }
            if (!allValid) {
                delete atmProcessing[key];
                server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty} ${tz} run playsound minecraft:block.beacon.deactivate master @a[distance=..32] ~ ~ ~ 1.0 0.5`);
                continue;
            }

            // === COMPLETE ===
            if (elapsed >= ATM_PROCESS_TICKS) {
                // Consume pedestal items
                for (let i = 0; i < m.pedestals.length; i++) {
                    let pp = m.pedestals[i];
                    atmClearPedestal(level, pp[0], pp[1], pp[2]);
                }
                // Spawn outputs below turret
                for (let i = 0; i < m.recipe.outputs.length; i++) {
                    let out = m.recipe.outputs[i];
                    for (let j = 0; j < out.count; j++) {
                        server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty} ${tz} run summon minecraft:item ~ ~-1 ~ {Item:{id:"${out.id}",count:1},PickupDelay:40}`);
                    }
                }
                // Completion effects
                server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty - 1} ${tz} run particle minecraft:flash ~ ~ ~ 0 0 0 0 1 force`);
                server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty - 1} ${tz} run particle minecraft:end_rod ~ ~ ~ 1 1 1 0.1 50 force`);
                server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty} ${tz} run playsound minecraft:ui.toast.challenge_complete master @a[distance=..32] ~ ~ ~ 1.0 1.0`);
                delete atmProcessing[key];
                continue;
            }

            // === PROCESSING PARTICLES ===
            for (let i = 0; i < m.pedestals.length; i++) {
                let pp = m.pedestals[i];
                server.runCommandSilent(`execute in ${dim} positioned ${pp[0]} ${pp[1] + 1} ${pp[2]} run particle minecraft:enchant ~ ~0.5 ~ 0.2 0.3 0.2 0.1 5 force`);
            }
            server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty} ${tz} run particle minecraft:end_rod ~ ~-0.5 ~ 0.3 0.5 0.3 0.02 3 force`);

            // Ambient sound every 5 seconds
            if (elapsed % 100 === 0) {
                server.runCommandSilent(`execute in ${dim} positioned ${tx} ${ty} ${tz} run playsound minecraft:block.conduit.ambient master @a[distance=..32] ~ ~ ~ 0.5 1.5`);
            }
        }
    }
});

// ============ ACTIVATION TRIGGER ============
// Right-click the earth_relay to start the transmutation
BlockEvents.rightClicked('ars_elemental:earth_relay', event => {
    try {
        let server = event.server;
        let level = event.level;
        if (level.clientSide) return;

        let relayX = event.block.x;
        let relayY = event.block.y;
        let relayZ = event.block.z;
        let dim = level.dimension.toString();
        let tick = server.tickCount;

        // Search for transmutation_turret nearby
        let r = ATM_MACHINE_RADIUS;
        for (let dx = -r; dx <= r; dx++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dz = -r; dz <= r; dz++) {
                    try {
                        let bx = relayX + dx, by = relayY + dy, bz = relayZ + dz;
                        if (level.getBlock(bx, by, bz).id !== 'ars_technica:transmutation_turret') continue;

                        let machineKey = `${bx},${by},${bz},${dim}`;
                        if (atmProcessing[machineKey]) continue;

                        let result = atmValidateStructure(level, bx, by, bz);
                        if (!result) continue;

                        // Start processing!
                        atmProcessing[machineKey] = {
                            startTick: tick,
                            turretPos: [bx, by, bz],
                            pedestals: result.pedestals,
                            recipe: result.recipe,
                            dim: dim
                        };

                        server.runCommandSilent(`execute in ${dim} positioned ${bx} ${by} ${bz} run playsound minecraft:block.beacon.activate master @a[distance=..32] ~ ~ ~ 1.0 0.5`);
                        server.runCommandSilent(`execute in ${dim} positioned ${bx} ${by} ${bz} run particle minecraft:enchant ~ ~-1 ~ 1.5 1 1.5 0.5 50 force`);

                        server.runCommandSilent(`execute in ${dim} positioned ${bx} ${by} ${bz} run immersivemessages sendcustom @a[distance=..32] {anchor:"CENTER_CENTER",color:"#3295d6ff",size:1.5,bold:1,obfuscate:1,typewriter:1,sound:1,slideup:1,slideoutdown:1,borderTop:"#FF55FF",borderBottom:"#5500AA"} 10 Transmutacao Arcana Iniciada `);
                        server.runCommandSilent(`execute in ${dim} positioned ${bx} ${by} ${bz} run immersivemessages sendcustom @a[distance=..32] {anchor:"CENTER_CENTER",color:"#a43aceff",size:1.0,italic:1,typewriter:1,sound:1,y:15.0,slideup:1,slideoutdown:1} 5 Transmutando: ${result.recipe.name}`);
                        return; // Only activate one machine per click
                    } catch (e) {
                        // Safe exception ignore
                    }
                }
            }
        }
    } catch (e) {
        // Safe exception ignore
    }
});

console.info('[Arcane Transmutation Machine] Loaded - right-click earth_relay to activate');
