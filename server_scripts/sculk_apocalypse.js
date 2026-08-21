// Priority: 0
// File: kubejs/server_scripts/sculk_apocalypse.js
// Sculk apocalypse mechanics: debuffs, radiation, golden boots protection
// Uses native APIs for effects and damage to reduce GC bloat and TPS lag

// All sculk-type blocks that trigger the mechanics (hashmap for fast lookup)
const SCULK_BLOCKS_AP = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true
};

// Boots that protect from sculk effects
const PROTECTIVE_BOOTS_AP = {
    'minecraft:golden_boots': true,
    'createnuclear:anti_radiation_boots': true,
    'immersive_armors:steampunk_boots': true
};

// Debuffs to apply (one random per cycle)
const SCULK_DEBUFFS_AP = [
    'minecraft:darkness',
    'minecraft:wither',
    'minecraft:slowness'
];

// Players who are immune to sculk apocalypse penalties (hoisted globally)
const IGNORED_PLAYERS = {
    "suikkj": true,
    "_Myos_": true
};

// Grace period when stepping off sculk (in ticks, 40 = 2 seconds)
const OFF_SCULK_GRACE_PERIOD_AP = 40;

// Boot damage per cycle (how many durability points)
const BOOT_DAMAGE_PER_CYCLE = 1;

// How often boots take damage (every N successful ticks on sculk)
// 60 cycles Ã- 10 ticks = 600 ticks = 30 seconds
const BOOT_DAMAGE_FREQUENCY = 60;

PlayerEvents.tick(event => {
    let player = event.player;
    if (!player) return;
    if (player.isCreative() || player.isSpectator()) return;

    // Check every 10 ticks (~0.5 seconds)
    if (player.tickCount % 10 !== 0) return;

    let username = player.username;
    if (IGNORED_PLAYERS[username]) return;

    let level = player.level;
    if (level.clientSide) return;

    let server = event.server;
    let pos = player.blockPosition();

    // Check if standing on any sculk block
    let onSculk = false;
    try {
        let blockBelow = level.getBlock(pos.x, pos.y - 1, pos.z);
        let blockAt = level.getBlock(pos.x, pos.y, pos.z);

        let belowId = blockBelow ? blockBelow.id : '';
        let atId = blockAt ? blockAt.id : '';

        if (SCULK_BLOCKS_AP[belowId] || SCULK_BLOCKS_AP[atId]) {
            onSculk = true;
        }
    } catch (e) {
        console.error(`[Sculk Apocalypse] Error checking blocks: ${e}`);
        return;
    }

    // Check for protective boots
    let hasProtectiveBoots = false;
    try {
        let bootsItem = player.feetArmorItem;
        if (bootsItem && !bootsItem.isEmpty()) {
            let bootsId = bootsItem.id || '';
            if (PROTECTIVE_BOOTS_AP[bootsId]) {
                hasProtectiveBoots = true;
            }
        }
    } catch (e) {
        console.error(`[Sculk Apocalypse] Error checking boots: ${e}`);
    }

    if (onSculk) {
        // Reset off-sculk timer
        player.persistentData.putLong('lastOffSculkTime', 0);

        if (hasProtectiveBoots) {
            // === PROTECTIVE BOOTS: No debuffs, but damage boots ===
            let bootsTimer = player.persistentData.getInt('bootsTimer') || 0;
            bootsTimer++;

            if (bootsTimer >= BOOT_DAMAGE_FREQUENCY) {
                bootsTimer = 0;
                try {
                    let boots = player.feetArmorItem;
                    if (boots && !boots.isEmpty()) {
                        boots.damageValue = boots.damageValue + BOOT_DAMAGE_PER_CYCLE;
                        if (boots.damageValue >= boots.maxDamage) {
                            // Boots break!
                            player.feetArmorItem = Item.empty;
                            player.setStatusMessage(Text.of("Suas botas foram destruÃ­das pelo sculk!").red().bold());
                            player.playSound('minecraft:entity.item.break', 1.0, 1.0);
                        }
                    }
                } catch (bootErr) {
                    console.error(`[Sculk Apocalypse] Error modifying item durability: ${bootErr}`);
                }
            }
            player.persistentData.putInt('bootsTimer', bootsTimer);

            // Clear debuffs natively
            for (let i = 0; i < SCULK_DEBUFFS_AP.length; i++) {
                try {
                    if (player.hasEffect(SCULK_DEBUFFS_AP[i])) {
                        server.runCommandSilent(`effect clear ${player.username} ${SCULK_DEBUFFS_AP[i]}`);
                    }
                } catch (errClear) {
                    console.error(`[Sculk Apocalypse] Error clearing effect ${SCULK_DEBUFFS_AP[i]}: ${errClear}`);
                }
            }

            // Reset radiation timer
            player.persistentData.putInt('timeOnSculk', 0);

        } else {
            // === NO PROTECTIVE BOOTS: Apply Debuffs natively ===

            // Check if player already has any sculk debuff active
            let hasAnyDebuff = false;
            for (let j = 0; j < SCULK_DEBUFFS_AP.length; j++) {
                try {
                    if (player.hasEffect(SCULK_DEBUFFS_AP[j])) {
                        hasAnyDebuff = true;
                        break;
                    }
                } catch (e3) {
                    console.error(`[Sculk Apocalypse] Error checking player effect: ${e3}`);
                }
            }

            if (!hasAnyDebuff) {
                // Apply random debuff natively (duration 200 ticks = 10s, amp 0, ambient false, visible particles false)
                let randomIdx = Math.floor(Math.random() * SCULK_DEBUFFS_AP.length);
                let effectId = SCULK_DEBUFFS_AP[randomIdx];
                try {
                    player.potionEffects.add(effectId, 200, 0, false, false);
                } catch (errAdd) {
                    console.error(`[Sculk Apocalypse] Error adding effect ${effectId}: ${errAdd}`);
                }
            }

            // Radiation Timer
            let timeOnSculk = player.persistentData.getInt('timeOnSculk') || 0;
            timeOnSculk++;
            player.persistentData.putInt('timeOnSculk', timeOnSculk);

            if (timeOnSculk >= 360) {
                try {
                    player.potionEffects.add('createnuclear:radiation', 200, 0, false, false);
                } catch (errRad) {
                    console.error(`[Sculk Apocalypse] Error adding radiation: ${errRad}`);
                }
            }

            // Reset boots timer
            player.persistentData.putInt('bootsTimer', 0);
        }
    } else {
        // Not on Sculk - Check grace period before resetting
        let lastOffTime = player.persistentData.getLong('lastOffSculkTime');

        if (lastOffTime === 0) {
            player.persistentData.putLong('lastOffSculkTime', server.tickCount);
        } else {
            let ticksOffSculk = server.tickCount - lastOffTime;

            if (ticksOffSculk > OFF_SCULK_GRACE_PERIOD_AP) {
                player.persistentData.putInt('timeOnSculk', 0);
                player.persistentData.putInt('bootsTimer', 0);

                for (let k = 0; k < SCULK_DEBUFFS_AP.length; k++) {
                    try {
                        if (player.hasEffect(SCULK_DEBUFFS_AP[k])) {
                            server.runCommandSilent(`effect clear ${player.username} ${SCULK_DEBUFFS_AP[k]}`);
                        }
                    } catch (errClear) {
                        console.error(`[Sculk Apocalypse] Error clearing effect ${SCULK_DEBUFFS_AP[k]}: ${errClear}`);
                    }
                }
            }
        }
    }
});

console.info('[Sculk Apocalypse] Loaded â?" sculk debuffs (via native APIs) and boot damage active');
