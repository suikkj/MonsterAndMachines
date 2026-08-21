// Priority: 0
// File: kubejs/server_scripts/sculk_tendril_damage.js
// Sculk tendrils deal thorn damage like cactus

// Sculk tendril blocks that deal damage (hashmap for O(1) lookup)
const TENDRIL_BLOCKS = {
    'deeperdarker:sculk_tendrils': true
};

// Damage amount (0.5 hearts = 1 damage)
const TENDRIL_DAMAGE = 1.0;

// Check interval in ticks (10 ticks = 0.5 seconds)
const CHECK_INTERVAL = 10;

PlayerEvents.tick(event => {
    let player = event.player;
    if (!player) return;
    if (player.isCreative() || player.isSpectator()) return;

    // Only check every CHECK_INTERVAL ticks (distributed per player via player.age)
    if (player.age % CHECK_INTERVAL !== 0) return;

    let level = player.level;
    if (level.clientSide) return;
    
    let pos = player.blockPosition();

    // Check block at feet and below
    let blockAt = level.getBlock(pos);
    let blockBelow = level.getBlock(pos.below());

    let inTendril = !!(TENDRIL_BLOCKS[blockAt.id] || TENDRIL_BLOCKS[blockBelow.id]);

    if (inTendril) {
        // Check for golden boots protection using native feetArmorItem
        let boots = player.feetArmorItem;
        if (boots && !boots.isEmpty() && boots.id === 'minecraft:golden_boots') {
            return; // Protected by golden boots
        }

        // Deal damage using server command - most reliable method
        event.server.runCommandSilent(`damage ${player.username} ${TENDRIL_DAMAGE} minecraft:cactus`);
    }
});
