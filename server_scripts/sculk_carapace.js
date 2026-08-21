// Priority: 0
// File: kubejs/server_scripts/sculk_carapace.js
// Dense sculk zones evolve sculk blocks into sculk_carapace
// Carapace is nearly indestructible but has NO explosion resistance

// ============ CONFIGURATION ============
const CARAPACE_CHECK_INTERVAL = 600;     // Check every 30 seconds (600 ticks)
const CARAPACE_SAMPLES_PER_PLAYER = 8;   // Positions to sample per player
const CARAPACE_SCAN_RADIUS = 24;         // How far to scan around player
const NEIGHBOR_THRESHOLD = 5;            // Minimum sculk neighbors to evolve
const CARAPACE_CHANCE = 0.2;            // 2% chance per qualifying block per check

// What sculk block becomes carapace
const CARAPACE_BLOCK = 'minecraft:reinforced_deepslate';  // Using reinforced_deepslate as carapace

const SC_VEGETATION_KEYWORDS = [
    'grass', 'flower', 'fern', 'rose', 'tulip', 'orchid', 'dandelion', 'poppy', 
    'allium', 'bluet', 'daisy', 'cornflower', 'lily', 'sunflower', 'lilac', 
    'peony', 'sapling', 'mushroom', 'spore_blossom', 'sweet_berry_bush', 'azalea'
];

var SC_isVegetation = (blockId) => {
    if (!blockId) return false;
    let id = blockId.toLowerCase();
    if (id.indexOf('sculk') !== -1) return false;
    for (let i = 0; i < SC_VEGETATION_KEYWORDS.length; i++) {
        if (id.indexOf(SC_VEGETATION_KEYWORDS[i]) !== -1) return true;
    }
    return false;
};

// Sculk blocks that count as neighbors
const SCULK_NEIGHBORS = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true
};

// ============ HELPER FUNCTIONS ============
var countSculkNeighbors = (level, x, y, z) => {
    let count = 0;
    let offsets = [
        [0, -1, 0], [0, 1, 0],
        [1, 0, 0], [-1, 0, 0],
        [0, 0, 1], [0, 0, -1]
    ];

    for (let i = 0; i < offsets.length; i++) {
        let o = offsets[i];
        try {
            let neighbor = level.getBlock(x + o[0], y + o[1], z + o[2]);
            if (neighbor && (SCULK_NEIGHBORS[neighbor.id] || neighbor.id === CARAPACE_BLOCK)) {
                count++;
            }
        } catch (e) { }
    }

    return count;
};

// ============ MAIN TICK EVENT ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;
    if (currentTick % CARAPACE_CHECK_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.players;

    players.forEach(player => {
        if (player.isCreative() || player.isSpectator()) return;

        let level = player.level;
        if (level.clientSide) return;

        let playerPos = player.blockPosition();

        // Sample random positions
        for (let s = 0; s < CARAPACE_SAMPLES_PER_PLAYER; s++) {
            let rx = Math.floor((Math.random() * CARAPACE_SCAN_RADIUS * 2) - CARAPACE_SCAN_RADIUS);
            let rz = Math.floor((Math.random() * CARAPACE_SCAN_RADIUS * 2) - CARAPACE_SCAN_RADIUS);
            let ry = Math.floor((Math.random() * CARAPACE_SCAN_RADIUS * 2) - CARAPACE_SCAN_RADIUS);

            let checkX = playerPos.x + rx;
            let checkY = playerPos.y + ry;
            let checkZ = playerPos.z + rz;

            try {
                let block = level.getBlock(checkX, checkY, checkZ);
                if (!block) continue;

                // Only sculk can evolve into carapace
                if (block.id !== 'minecraft:sculk') continue;

                // Count sculk neighbors
                let neighbors = countSculkNeighbors(level, checkX, checkY, checkZ);
                if (neighbors < NEIGHBOR_THRESHOLD) continue;

                // Roll for evolution
                if (Math.random() > CARAPACE_CHANCE) continue;

                // Evolve to carapace!
                block.set(CARAPACE_BLOCK);

                // Clean up floating vegetation on top of carapace block
                try {
                    let aboveBlock = level.getBlock(checkX, checkY + 1, checkZ);
                    if (aboveBlock && SC_isVegetation(aboveBlock.id)) {
                        aboveBlock.set('minecraft:air');
                    }
                } catch (err) { }

                // Evolution particles & sounds natively
                level.spawnParticles('minecraft:sculk_charge_pop', true, checkX + 0.5, checkY + 0.5, checkZ + 0.5, 0.3, 0.3, 0.3, 5, 0.01);
                level.playSound(null, checkX, checkY, checkZ, 'minecraft:block.sculk_catalyst.bloom', 'master', 0.3, 0.5);

            } catch (e) { }
        }
    });
});

console.info('[Sculk Carapace] Loaded â€” dense sculk zones can evolve into reinforced deepslate (carapace)');
