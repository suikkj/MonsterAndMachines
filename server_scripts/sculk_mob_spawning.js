// Priority: 0
// File: kubejs/server_scripts/sculk_mob_spawning.js
// Dense sculk zones spawn hostile mobs near players
// More sculk = higher spawn chance. Extended exposure can spawn a Warden.

// ============ CONFIGURATION ============
const MOB_SCAN_INTERVAL = 100;          // Check every 10 seconds (200 ticks)
const MOB_SCAN_RADIUS = 8;              // Radius to count sculk blocks
const SCULK_DENSITY_THRESHOLD = 30;     // Minimum sculk blocks to trigger spawning
const BASE_SPAWN_CHANCE = 0.05;         // 5% chance per check when threshold met
const WARDEN_TIME_THRESHOLD = 12000;    // 10 minutes (12000 ticks) for Warden spawn chance
const WARDEN_SPAWN_CHANCE = 0.02;       // 2% chance per check after threshold
const GOLD_BOOTS_REDUCTION = 0.5;       // 50% reduction with golden boots

// Mobs that can spawn in sculk zones
const SCULK_MOBS = [
    { id: 'minecraft:silverfish', weight: 10 },
    { id: 'minecraft:endermite', weight: 10 },
    { id: 'minecraft:cave_spider', weight: 10 },
    { id: 'deeperdarker:sculk_leech', weight: 25 },
    { id: 'deeperdarker:sculk_jaw', weight: 18 },
    { id: 'deeperdarker:sculk_centipede', weight: 18 },
    { id: 'deeperdarker:sculk_snapper', weight: 12 },
    { id: 'deeperdarker:shriek_worm', weight: 10 },
    { id: 'deeperdarker:shattered', weight: 20 },
    { id: 'minecraft:creeper', weight: 10 }
];

// Calculate total weight for weighted random selection (modern ES6 reduce)
const TOTAL_WEIGHT = SCULK_MOBS.reduce((sum, mob) => sum + mob.weight, 0);

// ============ HELPER FUNCTIONS ============
var getRandomMob = () => {
    let roll = Math.random() * TOTAL_WEIGHT;
    let cumulative = 0;
    for (let i = 0; i < SCULK_MOBS.length; i++) {
        cumulative += SCULK_MOBS[i].weight;
        if (roll <= cumulative) {
            return SCULK_MOBS[i].id;
        }
    }
    return SCULK_MOBS[0].id;
};

var countSculkBlocks = (level, centerX, centerY, centerZ, radius) => {
    let count = 0;
    let samples = 50;

    for (let s = 0; s < samples; s++) {
        let rx = Math.floor((Math.random() * radius * 2) - radius);
        let ry = Math.floor((Math.random() * radius * 2) - radius);
        let rz = Math.floor((Math.random() * radius * 2) - radius);

        try {
            let block = level.getBlock(centerX + rx, centerY + ry, centerZ + rz);
            if (block && (block.id === 'minecraft:sculk' || block.id === 'minecraft:sculk_vein')) {
                count++;
            }
        } catch (e) { }
    }

    // Extrapolate from samples to estimated total
    let totalBlocks = (radius * 2 + 1) * (radius * 2 + 1) * 7; // approximate volume
    return Math.floor((count / samples) * totalBlocks);
};

var hasGoldenBoots = (player) => {
    try {
        let boots = player.feetArmorItem;
        if (boots && !boots.isEmpty()) {
            let id = boots.id;
            if (id === 'minecraft:golden_boots' ||
                id === 'createnuclear:anti_radiation_boots' ||
                id === 'immersive_armors:steampunk_boots') {
                return true;
            }
        }
    } catch (e) { }
    return false;
};

// ============ MAIN TICK EVENT ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % MOB_SCAN_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.players;

    players.forEach(player => {
        if (player.isCreative() || player.isSpectator()) return;

        let level = player.level;
        if (level.clientSide) return;

        let pos = player.blockPosition();
        let dimKey = level.dimension.toString();

        // Count sculk density around player
        let density = countSculkBlocks(level, pos.x, pos.y, pos.z, MOB_SCAN_RADIUS);

        if (density < SCULK_DENSITY_THRESHOLD) {
            // Not dense enough â€” reset time tracker
            player.persistentData.putInt('sculkZoneTime', 0);
            return;
        }

        // Track time in sculk zone
        let timeInZone = player.persistentData.getInt('sculkZoneTime') || 0;
        timeInZone += MOB_SCAN_INTERVAL;
        player.persistentData.putInt('sculkZoneTime', timeInZone);

        // Calculate spawn chance
        let spawnChance = BASE_SPAWN_CHANCE;
        if (hasGoldenBoots(player)) {
            spawnChance *= GOLD_BOOTS_REDUCTION;
        }

        // Higher density = higher chance
        let densityMultiplier = Math.min(density / SCULK_DENSITY_THRESHOLD, 3.0);
        spawnChance *= densityMultiplier;

        // Roll for regular mob spawn
        if (Math.random() < spawnChance) {
            let mobId = getRandomMob();

            // Spawn at random nearby position
            let spawnX = pos.x + Math.floor((Math.random() * 10) - 5);
            let spawnZ = pos.z + Math.floor((Math.random() * 10) - 5);
            let spawnY = pos.y;

            // Find valid spawn position (surface)
            try {
                for (let sy = spawnY + 3; sy >= spawnY - 3; sy--) {
                    let groundBlock = level.getBlock(spawnX, sy, spawnZ);
                    let aboveBlock = level.getBlock(spawnX, sy + 1, spawnZ);
                    if (groundBlock && groundBlock.id !== 'minecraft:air' &&
                        aboveBlock && aboveBlock.id === 'minecraft:air') {
                        spawnY = sy + 1;
                        break;
                    }
                }

                server.runCommandSilent(`execute in ${dimKey} run summon ${mobId} ${spawnX} ${spawnY} ${spawnZ}`);

                // Sculk particles natively
                level.spawnParticles('minecraft:sculk_charge_pop', true, spawnX + 0.5, spawnY + 0.5, spawnZ + 0.5, 0.5, 0.5, 0.5, 10, 0.01);
            } catch (e) { }
        }

        // Check for Warden / Gaoler spawn (only after extended time)
        if (timeInZone >= WARDEN_TIME_THRESHOLD) {
            let wardenChance = WARDEN_SPAWN_CHANCE;
            if (hasGoldenBoots(player)) {
                wardenChance *= GOLD_BOOTS_REDUCTION;
            }

            if (Math.random() < wardenChance) {
                let wardenX = pos.x + Math.floor((Math.random() * 16) - 8);
                let wardenZ = pos.z + Math.floor((Math.random() * 16) - 8);

                try {
                    // Spawns Gaoler
                    let threatMob = 'discerning_the_eldritch:gaoler';
                    server.runCommandSilent(`execute in ${dimKey} run summon ${threatMob} ${wardenX} ${pos.y} ${wardenZ}`);

                    player.setStatusMessage(Text.of("Uma presença antiga surge das sombras...").darkPurple().bold());

                    // Reset timer after apex predator spawn
                    player.persistentData.putInt('sculkZoneTime', 0);
                } catch (e) { }
            }
        }
    });
});

console.info('[Sculk Mob Spawning] Loaded â€” dense sculk zones will spawn hostile mobs');
