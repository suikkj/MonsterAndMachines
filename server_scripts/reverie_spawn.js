// Priority: 1000
// File: kubejs/server_scripts/reverie_spawn.js
// Reverie Dimension - Spawn System
//
// Forces new players to spawn in the Reverie dimension (central island).
// Also handles respawn: if player dies without a set respawn point,
// they return to the Reverie central island.
//
// The Reverie replaces the Overworld as the starting dimension.

const REVERIE_DIM = 'kubejs:reverie';
const REVERIE_SPAWN_X = 0;
const REVERIE_SPAWN_Y = 75;
const REVERIE_SPAWN_Z = 0;

// ============ FIRST LOGIN ============
// Teleport new players directly into the Reverie on first join

PlayerEvents.loggedIn(event => {
    let player = event.player;
    if (!player) return;

    let data = player.persistentData;

    // Only trigger for truly new players (never visited the Reverie)
    if (data.getBoolean('reverie_initialized')) return;
    data.putBoolean('reverie_initialized', true);

    // Schedule 5 ticks so the player is fully loaded before teleport
    event.server.scheduleInTicks(5, () => {
        let targetPlayer = event.server.getPlayer(player.uuid);
        if (!targetPlayer) return;

        // Teleport to the central Reverie island
        targetPlayer.teleportTo(
            REVERIE_DIM,
            REVERIE_SPAWN_X,
            REVERIE_SPAWN_Y,
            REVERIE_SPAWN_Z,
            0.0,
            0.0
        );

        // Welcome message
        targetPlayer.tell(
            Text.of('Voce acorda num silencio profundo...')
                .blue()
                .italic()
        );
    });
});

// ============ RESPAWN HANDLING ============
// If a player dies without a bed/anchor set, respawn in the Reverie

PlayerEvents.respawned(event => {
    let player = event.player;
    if (!player) return;
    if (event.conqueredEnd) return; // vanilla end portal back to overworld

    let dim = player.level.dimension.toString();

    // If they respawned outside the Reverie and have no set spawn point,
    // redirect them back to the Reverie central island
    if (dim !== REVERIE_DIM) {
        let data = player.persistentData;

        // Only redirect if no custom spawn was set (bed/respawn anchor)
        if (!data.contains('SpawnX')) {
            event.server.scheduleInTicks(3, () => {
                let targetPlayer = event.server.getPlayer(player.uuid);
                if (!targetPlayer) return;
                targetPlayer.teleportTo(
                    REVERIE_DIM,
                    REVERIE_SPAWN_X,
                    REVERIE_SPAWN_Y,
                    REVERIE_SPAWN_Z,
                    0.0,
                    0.0
                );
            });
        }
    }
});
