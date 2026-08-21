// Teleportation delay in ticks (20 ticks = 1 second)
const TELEPORT_DELAY = 60;
const TARGET_DIMENSION = 'cyberspace:darknet_dimension';

// Track players attempting to teleport
const teleportingPlayers = {};

// Event triggered when a player right-clicks with an item
ItemEvents.rightClicked(event => {
    let { player, item } = event;

    // Check if the item is an Echo Shard
    if (item.id === 'minecraft:echo_shard') {
        let playerId = player.uuid.toString();
        let currentDim = player.level.dimension.toString();

        // Don't teleport if already in the target dimension
        if (currentDim === TARGET_DIMENSION) {
            player.setStatusMessage([Text.white("Você está no laboratório.")]);
            return;
        }

        // Initialize tracking for the player
        if (!teleportingPlayers[playerId]) {
            teleportingPlayers[playerId] = {
                ticksHeld: 0,
                startDim: currentDim
            };
            player.setStatusMessage([Text.darkRed("Indo para o Laboratório de Heinrich...")]);

            // Play initial sound
            player.playSound('minecraft:block.sculk_sensor.clicking', 1.0, 0.5);
        }
    }
});

// Event triggered every tick to process holding actions
PlayerEvents.tick(event => {
    let { player, level } = event;
    let playerId = player.uuid.toString();
    let isHoldingShard = player.mainHandItem.id === 'minecraft:echo_shard' || player.offHandItem.id === 'minecraft:echo_shard';
    let isChanneling = isHoldingShard;

    if (teleportingPlayers[playerId]) {
        if (isChanneling) {
            teleportingPlayers[playerId].ticksHeld++;

            // Feedback every second
            if (teleportingPlayers[playerId].ticksHeld === 20) {
                player.setStatusMessage([Text.darkRed("Conexão criada")]);
                player.playSound('minecraft:block.sculk.charge', 1.0, 0.8);
                level.spawnParticles('minecraft:sculk_soul', false, player.x, player.y + 1, player.z, 0.5, 0.5, 0.5, 10, 0.1);
            } else if (teleportingPlayers[playerId].ticksHeld === 40) {
                player.setStatusMessage([Text.darkRed("Andar 82.")]);
                player.playSound('minecraft:entity.warden.heartbeat', 1.0, 1.0);
                level.spawnParticles('minecraft:sculk_soul', false, player.x, player.y + 1, player.z, 0.5, 0.5, 0.5, 20, 0.2);
            }

            // Teleport threshold reached
            if (teleportingPlayers[playerId].ticksHeld >= TELEPORT_DELAY) {
                // Ensure we only teleport once per cycle
                teleportingPlayers[playerId].ticksHeld = 0;
                delete teleportingPlayers[playerId];

                performTeleport(player, event.server);
            }
        } else {
            // Player unequipped the shard
            if (teleportingPlayers[playerId].ticksHeld > 0) {
                player.setStatusMessage([Text.gray("Conexão perdida.")]);
            }
            delete teleportingPlayers[playerId];
        }
    }
});

function performTeleport(player, server) {
    let px = Math.floor(player.x);
    // The flat world floor (sculk layer) is at Y=64.
    // Always teleport to Y=65 (one block above the floor) to avoid spawning inside solid blocks.
    let py = 65;
    let pz = Math.floor(player.z);

    player.setStatusMessage([Text.darkPurple("Atravessou para outra dimensão.")]);
    player.playSound('minecraft:entity.warden.sonic_boom', 1.0, 0.8);

    // 1. Build an Ancient City arrival room in the target dimension BEFORE teleporting
    // We must forceload the chunk first, otherwise fill/setblock commands will fail if the chunk is unloaded
    server.runCommandSilent(`execute in ${TARGET_DIMENSION} run forceload add ${px} ${pz}`);

    let cyberspace = server.getLevel(TARGET_DIMENSION);
    if (cyberspace) {
        // Room: 7x5 interior (9x7 outer), deepslate bricks walls/ceiling, sculk floor, soul lanterns

        // Floor (Deepslate Bricks)
        for (let x = px - 4; x <= px + 4; x++) {
            for (let z = pz - 3; z <= pz + 3; z++) {
                cyberspace.getBlock(x, py - 1, z).set('minecraft:deepslate_bricks');
            }
        }

        // Inner Floor (Sculk)
        for (let x = px - 3; x <= px + 3; x++) {
            for (let z = pz - 2; z <= pz + 2; z++) {
                cyberspace.getBlock(x, py - 1, z).set('minecraft:sculk');
            }
        }

        // Ceiling (deepslate bricks)
        for (let x = px - 4; x <= px + 4; x++) {
            for (let z = pz - 3; z <= pz + 3; z++) {
                cyberspace.getBlock(x, py + 4, z).set('minecraft:deepslate_bricks');
            }
        }

        // Outer walls (deepslate bricks)
        // West wall
        for (let y = py; y <= py + 3; y++) {
            for (let z = pz - 3; z <= pz + 3; z++) {
                cyberspace.getBlock(px - 4, y, z).set('minecraft:deepslate_bricks');
            }
        }

        // East wall
        for (let y = py; y <= py + 3; y++) {
            for (let z = pz - 3; z <= pz + 3; z++) {
                cyberspace.getBlock(px + 4, y, z).set('minecraft:deepslate_bricks');
            }
        }

        // North wall
        for (let y = py; y <= py + 3; y++) {
            for (let x = px - 4; x <= px + 4; x++) {
                cyberspace.getBlock(x, y, pz - 3).set('minecraft:deepslate_bricks');
            }
        }

        // South wall
        for (let y = py; y <= py + 3; y++) {
            for (let x = px - 4; x <= px + 4; x++) {
                cyberspace.getBlock(x, y, pz + 3).set('minecraft:deepslate_bricks');
            }
        }

        // Clear the interior air
        for (let x = px - 3; x <= px + 3; x++) {
            for (let y = py; y <= py + 3; y++) {
                for (let z = pz - 2; z <= pz + 2; z++) {
                    cyberspace.getBlock(x, y, z).set('minecraft:air');
                }
            }
        }

        // Soul lanterns in the four ceiling corners
        cyberspace.getBlock(px - 3, py + 4, pz - 2).set('minecraft:soul_lantern', { hanging: 'true' });
        cyberspace.getBlock(px + 3, py + 4, pz - 2).set('minecraft:soul_lantern', { hanging: 'true' });
        cyberspace.getBlock(px - 3, py + 4, pz + 2).set('minecraft:soul_lantern', { hanging: 'true' });
        cyberspace.getBlock(px + 3, py + 4, pz + 2).set('minecraft:soul_lantern', { hanging: 'true' });

        // Sculk vein decoration on the inner walls (individual placements)
        cyberspace.getBlock(px - 3, py + 1, pz).set('minecraft:sculk_vein', { west: 'true' });
        cyberspace.getBlock(px - 3, py + 2, pz - 1).set('minecraft:sculk_vein', { west: 'true' });
        cyberspace.getBlock(px + 3, py + 1, pz + 1).set('minecraft:sculk_vein', { east: 'true' });
        cyberspace.getBlock(px + 3, py + 2, pz).set('minecraft:sculk_vein', { east: 'true' });
    }

    // 2. Execute the teleport
    // Give player slow falling briefly to prevent any fall damage glitching during the cross-dimensional load
    player.potionEffects.add('minecraft:slow_falling', 100, 1, true, false);

    player.teleportTo(
        TARGET_DIMENSION,
        px + 0.5,
        py,
        pz + 0.5,
        player.yRot,
        player.xRot
    );

    // Remove forceload after teleporting
    server.runCommandSilent(`execute in ${TARGET_DIMENSION} run forceload remove ${px} ${pz}`);
}
