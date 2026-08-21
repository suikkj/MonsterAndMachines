// Priority: 0
// File: kubejs/server_scripts/otherside_radiation.js
// Otherside Dimension Radiation System
// Players without anti-radiation protection get radiation after 20 seconds
// Anti-radiation armor loses 1 durability every 5 minutes

// ============ CONFIGURATION ============
const OTHERSIDE_DIMENSION = 'deeperandarker:otherside';
const RADIATION_EFFECT = 'createnuclear:radiation';
const EXPOSURE_THRESHOLD_TICKS = 400;       // 20 seconds = 400 ticks
const ARMOR_DAMAGE_INTERVAL_TICKS = 6000;   // 5 minutes = 6000 ticks
const PLAYER_CHECK_INTERVAL = 20;           // Check every 20 ticks (1 second) for efficiency

// ============ ARMOR DEFINITIONS ============
// All valid colors for anti-radiation armor
const ARMOR_COLORS = [
    'white', 'orange', 'magenta', 'light_blue', 'yellow', 'green', 'pink',
    'dark_gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'red', 'black'
];

// Build lists of valid armor pieces
const VALID_HELMETS = [];
const VALID_CHESTPLATES = [];
const VALID_LEGGINGS = [];
const VALID_BOOTS = ['createnuclear:anti_radiation_boots'];

// Generate all color variants
for (let i = 0; i < ARMOR_COLORS.length; i++) {
    let color = ARMOR_COLORS[i];
    VALID_HELMETS.push(`createnuclear:${color}_anti_radiation_helmet`);
    VALID_CHESTPLATES.push(`createnuclear:${color}_anti_radiation_chestplate`);
    VALID_LEGGINGS.push(`createnuclear:${color}_anti_radiation_leggings`);
}

// ============ PLAYER TRACKING ============
const playerRadiationData = {};
// Structure: { "uuid": { exposureTicks: number, armorDamageTicks: number } }

// ============ HELPER FUNCTIONS ============

var isValidHelmet = (itemId) => {
    if (!itemId) return false;
    for (let i = 0; i < VALID_HELMETS.length; i++) {
        if (itemId === VALID_HELMETS[i]) return true;
    }
    return false;
};

var isValidChestplate = (itemId) => {
    if (!itemId) return false;
    for (let i = 0; i < VALID_CHESTPLATES.length; i++) {
        if (itemId === VALID_CHESTPLATES[i]) return true;
    }
    return false;
};

var isValidLeggings = (itemId) => {
    if (!itemId) return false;
    for (let i = 0; i < VALID_LEGGINGS.length; i++) {
        if (itemId === VALID_LEGGINGS[i]) return true;
    }
    return false;
};

var isValidBoots = (itemId) => {
    if (!itemId) return false;
    for (let i = 0; i < VALID_BOOTS.length; i++) {
        if (itemId === VALID_BOOTS[i]) return true;
    }
    return false;
};

var hasFullAntiRadiationArmor = (player) => {
    try {
        let helmet = player.headArmorItem;
        let chestplate = player.chestArmorItem;
        let leggings = player.legsArmorItem;
        let boots = player.feetArmorItem;

        let helmetId = helmet && !helmet.isEmpty() ? helmet.id : null;
        let chestplateId = chestplate && !chestplate.isEmpty() ? chestplate.id : null;
        let leggingsId = leggings && !leggings.isEmpty() ? leggings.id : null;
        let bootsId = boots && !boots.isEmpty() ? boots.id : null;

        return isValidHelmet(helmetId) &&
            isValidChestplate(chestplateId) &&
            isValidLeggings(leggingsId) &&
            isValidBoots(bootsId);
    } catch (e) {
        console.error(`[Otherside Radiation] Error checking armor: ${e}`);
        return false;
    }
};

var damageArmorPiece = (player, slot) => {
    try {
        let item = null;
        if (slot === 'head') item = player.headArmorItem;
        else if (slot === 'chest') item = player.chestArmorItem;
        else if (slot === 'legs') item = player.legsArmorItem;
        else if (slot === 'feet') item = player.feetArmorItem;

        if (item && !item.isEmpty()) {
            let newDamage = item.damageValue + 1;

            // Check if item should break
            if (newDamage >= item.maxDamage) {
                // Item breaks - set slot to empty
                if (slot === 'head') player.headArmorItem = Item.empty;
                else if (slot === 'chest') player.chestArmorItem = Item.empty;
                else if (slot === 'legs') player.legsArmorItem = Item.empty;
                else if (slot === 'feet') player.feetArmorItem = Item.empty;
            } else {
                // Apply damage and reatribuir ao slot para garantir persistÃªncia
                item.damageValue = newDamage;
                if (slot === 'head') player.headArmorItem = item;
                else if (slot === 'chest') player.chestArmorItem = item;
                else if (slot === 'legs') player.legsArmorItem = item;
                else if (slot === 'feet') player.feetArmorItem = item;
            }
        }
    } catch (e) {
        console.error(`[Otherside Radiation] Error damaging piece ${slot}: ${e}`);
    }
};

var damageAllAntiRadiationArmor = (player) => {
    try {
        // Check each slot and damage if it's anti-radiation armor
        let helmet = player.headArmorItem;
        let chestplate = player.chestArmorItem;
        let leggings = player.legsArmorItem;
        let boots = player.feetArmorItem;

        if (helmet && !helmet.isEmpty() && isValidHelmet(helmet.id)) {
            damageArmorPiece(player, 'head');
        }
        if (chestplate && !chestplate.isEmpty() && isValidChestplate(chestplate.id)) {
            damageArmorPiece(player, 'chest');
        }
        if (leggings && !leggings.isEmpty() && isValidLeggings(leggings.id)) {
            damageArmorPiece(player, 'legs');
        }
        if (boots && !boots.isEmpty() && isValidBoots(boots.id)) {
            damageArmorPiece(player, 'feet');
        }
    } catch (e) {
        console.error(`[Otherside Radiation] Error damaging all armor: ${e}`);
    }
};

var applyRadiation = (player) => {
    try {
        // Apply radiation effect - duration 600 ticks (30 seconds), amplifier 0
        player.potionEffects.add(RADIATION_EFFECT, 600, 0, false, true);
    } catch (e) {
        console.error(`[Otherside Radiation] Error applying radiation: ${e}`);
    }
};

var isInOtherside = (player) => {
    try {
        let dimKey = player.level.dimension.toString();
        return dimKey.includes(OTHERSIDE_DIMENSION);
    } catch (e) {
        console.error(`[Otherside Radiation] Error checking dimension: ${e}`);
        return false;
    }
};

var getPlayerUUID = (player) => {
    try {
        return player.uuid.toString();
    } catch (e) {
        console.error(`[Otherside Radiation] Error getting UUID: ${e}`);
        return null;
    }
};

// ============ MAIN TICK EVENT ============
ServerEvents.tick(event => {
    let currentTick = event.server.tickCount;

    // Only do the full player check every PLAYER_CHECK_INTERVAL ticks
    // But accumulate ticks continuously
    if (currentTick % PLAYER_CHECK_INTERVAL !== 0) return;

    let server = event.server;
    let players = server.players; // In 1.20+, server.players is directly iterable
    let activePlayerUUIDs = {};

    players.forEach(player => {
        let uuid = getPlayerUUID(player);
        if (!uuid) return;

        // Players who are immune to radiation
        let IGNORED_PLAYERS = {
            "suikkj": true,
            "_Myos_": true
        };

        if (IGNORED_PLAYERS[player.username]) return;

        activePlayerUUIDs[uuid] = true;

        // Check if player is in the Otherside dimension
        if (!isInOtherside(player)) {
            // Player is not in Otherside - reset their data
            if (playerRadiationData[uuid]) {
                delete playerRadiationData[uuid];
            }
            return;
        }

        // Player IS in Otherside
        // Initialize tracking data if needed
        if (!playerRadiationData[uuid]) {
            playerRadiationData[uuid] = {
                exposureTicks: 0,
                armorDamageTicks: 0
            };
        }

        let data = playerRadiationData[uuid];
        let hasProtection = hasFullAntiRadiationArmor(player);

        if (hasProtection) {
            // Player has full protection - reset exposure, but accumulate armor damage time
            data.exposureTicks = 0;
            data.armorDamageTicks += PLAYER_CHECK_INTERVAL;  // Add ticks since last check

            // Check if armor should take damage (every 5 minutes)
            if (data.armorDamageTicks >= ARMOR_DAMAGE_INTERVAL_TICKS) {
                damageAllAntiRadiationArmor(player);
                data.armorDamageTicks = 0;
            }
        } else {
            // Player does NOT have full protection - accumulate exposure time
            data.exposureTicks += PLAYER_CHECK_INTERVAL;  // Add ticks since last check
            // Reset armor damage counter since not wearing full set
            data.armorDamageTicks = 0;

            // Check if player has been exposed long enough for radiation
            if (data.exposureTicks >= EXPOSURE_THRESHOLD_TICKS) {
                applyRadiation(player);
                // Keep applying radiation every check while unprotected
            }
        }
    });

    // Cleanup data for players who are no longer online
    let uuidsToRemove = [];
    for (let trackedUUID in playerRadiationData) {
        if (!activePlayerUUIDs[trackedUUID]) {
            uuidsToRemove.push(trackedUUID);
        }
    }
    for (let r = 0; r < uuidsToRemove.length; r++) {
        delete playerRadiationData[uuidsToRemove[r]];
    }
});

// ============ PLAYER LOGIN EVENT ============
// Reset data when player joins (in case of stale data)
PlayerEvents.loggedIn(event => {
    let player = event.player;
    let uuid = getPlayerUUID(player);
    if (uuid && playerRadiationData[uuid]) {
        delete playerRadiationData[uuid];
    }
});
