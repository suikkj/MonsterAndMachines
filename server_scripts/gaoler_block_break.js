// Priority: 0
// File: kubejs/server_scripts/gaoler_block_break.js
// Gaoler quebra blocos no caminho até o alvo usando EntityJS customGoal
// Não quebra obsidian/bedrock. Quebra sculk instantaneamente.
// Requer: EntityJS

// ============ HOISTED JAVA CLASSES ============
const GBB_BlockPos = Java.loadClass('net.minecraft.core.BlockPos');
const GBB_AABB = Java.loadClass('net.minecraft.world.phys.AABB');

// ============ CONFIGURAÇÃO ============
const G_BREAK_TICK_INTERVAL = 10;   // A cada 10 ticks (0.5s) tenta quebrar blocos
const G_SCAN_AHEAD = 4;             // Blocos à frente na direção do alvo
const G_SCAN_WIDTH = 1;             // Blocos laterais (1 = 3 de largura: -1, 0, +1)
const G_SCAN_HEIGHT_UP = 3;         // Blocos acima dos pés do Gaoler (Gaoler tem ~3 blocos de altura)
const G_SCAN_HEIGHT_DOWN = 1;       // Blocos abaixo dos pés (para cavar)

// ============ BLOCOS INQUERÁVEIS ============
const G_UNBREAKABLE_BLOCKS = {
    'minecraft:obsidian': true,
    'minecraft:crying_obsidian': true,
    'minecraft:bedrock': true,
    'minecraft:reinforced_deepslate': true,
    'minecraft:end_portal_frame': true,
    'minecraft:end_portal': true,
    'minecraft:nether_portal': true,
    'minecraft:command_block': true,
    'minecraft:chain_command_block': true,
    'minecraft:repeating_command_block': true,
    'minecraft:barrier': true,
    'minecraft:structure_block': true,
    'minecraft:jigsaw': true
};

// ============ BLOCOS SCULK (destruição instantânea) ============
const GBB_SCULK_BLOCKS = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true,
    'minecraft:calibrated_sculk_sensor': true
};

// ============ FUNÇÕES AUXILIARES ============

var g_classifyBlock = (level, pos) => {
    try {
        let block = level.getBlock(pos.getX(), pos.getY(), pos.getZ());
        if (!block) return 0;

        let blockId = block.id;

        if (blockId === 'minecraft:air' || blockId === 'minecraft:cave_air' || blockId === 'minecraft:void_air') return 0;
        if (G_UNBREAKABLE_BLOCKS[blockId]) return -1;
        if (GBB_SCULK_BLOCKS[blockId]) return 2;
        if (blockId === 'minecraft:water' || blockId === 'minecraft:lava') return 0;

        let nonSolid = ['torch', 'wall_torch', 'sign', 'banner', 'button', 'pressure_plate',
            'lever', 'redstone_wire', 'rail', 'carpet', 'candle', 'flower', 'grass', 'fern',
            'dead_bush', 'vine', 'glow_lichen', 'snow', 'light'];
        for (let i = 0; i < nonSolid.length; i++) {
            if (blockId.indexOf(nonSolid[i]) !== -1) return 0;
        }

        return 1;
    } catch (e) {
        return 0;
    }
};

var g_breakBlocksTowardTarget = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let wx = mob.getX();
    let wy = mob.getY();
    let wz = mob.getZ();
    let tx = target.getX();
    let ty = target.getY();
    let tz = target.getZ();

    let dx = tx - wx;
    let dy = ty - wy;
    let dz = tz - wz;
    let distH = Math.sqrt(dx * dx + dz * dz);

    let brokeAny = false;

    if (distH > 0.5) {
        let ndx = dx / distH;
        let ndz = dz / distH;

        let px = -ndz;
        let pz = ndx;

        for (let ahead = 1; ahead <= G_SCAN_AHEAD; ahead++) {
            let baseX = Math.floor(wx + ndx * ahead);
            let baseZ = Math.floor(wz + ndz * ahead);

            for (let w = -G_SCAN_WIDTH; w <= G_SCAN_WIDTH; w++) {
                let scanX = baseX + Math.floor(px * w);
                let scanZ = baseZ + Math.floor(pz * w);

                for (let h = -G_SCAN_HEIGHT_DOWN; h <= G_SCAN_HEIGHT_UP; h++) {
                    let scanY = Math.floor(wy) + h;
                    let pos = new GBB_BlockPos(scanX, scanY, scanZ);
                    let classification = g_classifyBlock(level, pos);

                    if (classification === 1 || classification === 2) {
                        try {
                            level.destroyBlock(pos, false);
                            brokeAny = true;
                        } catch (e) { }
                    }
                }
            }
            if (brokeAny) break;
        }
    }

    if (Math.abs(dy) > 1.5) {
        let dirY = dy > 0 ? 1 : -1;
        let startY = dirY > 0 ? Math.floor(wy) + G_SCAN_HEIGHT_UP + 1 : Math.floor(wy) - 1;

        for (let v = 0; v < 3; v++) {
            let vY = startY + (dirY * v);

            for (let vx = -1; vx <= 1; vx++) {
                for (let vz = -1; vz <= 1; vz++) {
                    let vPos = new GBB_BlockPos(Math.floor(wx) + vx, vY, Math.floor(wz) + vz);
                    let vClass = g_classifyBlock(level, vPos);

                    if (vClass === 1 || vClass === 2) {
                        try {
                            level.destroyBlock(vPos, false);
                            brokeAny = true;
                        } catch (e) { }
                    }
                }
            }

            if (brokeAny) break;
        }
    }

    return brokeAny;
};

var g_hasObstacleToTarget = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let wx = mob.getX();
    let wy = mob.getY();
    let wz = mob.getZ();
    let tx = target.getX();
    let ty = target.getY();
    let tz = target.getZ();

    let dx = tx - wx;
    let dz = tz - wz;
    let distH = Math.sqrt(dx * dx + dz * dz);

    if (distH < 2) return false;

    if (distH > 0.5) {
        let ndx = dx / distH;
        let ndz = dz / distH;

        for (let ahead = 1; ahead <= Math.min(G_SCAN_AHEAD, Math.floor(distH)); ahead++) {
            let checkX = Math.floor(wx + ndx * ahead);
            let checkZ = Math.floor(wz + ndz * ahead);

            for (let h = 0; h <= 2; h++) {
                let pos = new GBB_BlockPos(checkX, Math.floor(wy) + h, checkZ);
                let cls = g_classifyBlock(level, pos);
                if (cls === 1 || cls === 2) return true;
            }
        }
    }

    let dy = ty - wy;
    if (Math.abs(dy) > 1.5) {
        let dirY = dy > 0 ? 1 : -1;
        let checkY = dirY > 0 ? Math.floor(wy) + G_SCAN_HEIGHT_UP + 1 : Math.floor(wy) - 1;
        let pos = new GBB_BlockPos(Math.floor(wx), checkY, Math.floor(wz));
        let cls = g_classifyBlock(level, pos);
        if (cls === 1 || cls === 2) return true;
    }

    return false;
};

const g_breakTickCounters = {};

const G_CLIMB_TICK_INTERVAL = 10;
const G_CLIMB_HEIGHT_THRESHOLD = 2;
const G_CLIMB_STEP = 1;
const G_PILLAR_BREAK_RADIUS = 2;

var g_climbTowardTarget = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let wx = mob.getX();
    let wy = mob.getY();
    let wz = mob.getZ();
    let tx = target.getX();
    let ty = target.getY();

    let dy = ty - wy;

    if (dy < G_CLIMB_HEIGHT_THRESHOLD) return false;

    let bx = Math.floor(wx);
    let by = Math.floor(wy);
    let bz = Math.floor(wz);

    let brokeAbove = false;
    for (let h = 3; h <= 5; h++) {
        for (let ox = -1; ox <= 1; ox++) {
            for (let oz = -1; oz <= 1; oz++) {
                let abovePos = new GBB_BlockPos(bx + ox, by + h, bz + oz);
                let cls = g_classifyBlock(level, abovePos);
                if (cls === 1 || cls === 2) {
                    try {
                        level.destroyBlock(abovePos, false);
                        brokeAbove = true;
                    } catch (e) { }
                }
            }
        }
    }

    try {
        let belowPos = new GBB_BlockPos(bx, by, bz);
        let belowState = level.getBlockState(belowPos);
        if (belowState.isAir()) {
            level.setBlockAndUpdate(belowPos, Block.getBlock('minecraft:sculk').defaultBlockState());
        }
    } catch (e) { }

    try {
        mob.teleportTo(wx, wy + G_CLIMB_STEP, wz);
        mob.setDeltaMovement(0, 0.1, 0);
        mob.setNoGravity(false);
        mob.fallDistance = 0;
    } catch (e) { }

    return true;
};

var g_destroyPillarBase = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let tx = Math.floor(target.getX());
    let ty = Math.floor(target.getY());
    let tz = Math.floor(target.getZ());
    let wy = Math.floor(mob.getY());

    if (ty - wy < 3) return false;

    let destroyed = false;
    for (let y = wy; y < ty; y++) {
        for (let ox = -G_PILLAR_BREAK_RADIUS; ox <= G_PILLAR_BREAK_RADIUS; ox++) {
            for (let oz = -G_PILLAR_BREAK_RADIUS; oz <= G_PILLAR_BREAK_RADIUS; oz++) {
                let pos = new GBB_BlockPos(tx + ox, y, tz + oz);
                let cls = g_classifyBlock(level, pos);
                if (cls === 1 || cls === 2) {
                    try {
                        level.destroyBlock(pos, false);
                        destroyed = true;
                    } catch (e) { }
                }
            }
        }
        if (destroyed) return true;
    }

    return destroyed;
};

// ============ REGISTRAR GOAL ============
EntityJSEvents.addGoalSelectors('discerning_the_eldritch:gaoler', event => {
    event.customGoal(
        'gaoler_break_blocks',
        2,
        mob => {
            try {
                let target = mob.getTarget();
                if (!target || !target.isAlive()) return false;
                return g_hasObstacleToTarget(mob);
            } catch (e) { return false; }
        },
        mob => {
            try {
                let target = mob.getTarget();
                if (!target || !target.isAlive()) return false;
                return g_hasObstacleToTarget(mob);
            } catch (e) { return false; }
        },
        true,
        mob => { g_breakTickCounters[mob.getStringUuid()] = 0; },
        mob => { delete g_breakTickCounters[mob.getStringUuid()]; },
        true,
        mob => {
            try {
                let uuid = mob.getStringUuid();
                if (g_breakTickCounters[uuid] === undefined) {
                    g_breakTickCounters[uuid] = 0;
                }
                g_breakTickCounters[uuid]++;

                if (g_breakTickCounters[uuid] % G_BREAK_TICK_INTERVAL !== 0) return;

                g_breakBlocksTowardTarget(mob);
            } catch (e) {
                console.error(`[Gaoler BlockBreak] Erro no tick: ${e}`);
            }
        }
    );
});

// ============ TICK: ESCALADA + ANTI-PILAR ============
let g_climbCounters = {};

ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;
    if (currentTick % G_CLIMB_TICK_INTERVAL !== 0) return;

    let players = server.playerList.players;
    for (let p = 0; p < players.size(); p++) {
        let wbbLevel = players.get(p).level;

        try {
            let player = players.get(p);
            let searchBox = new GBB_AABB(
                player.x - 64, player.y - 64, player.z - 64,
                player.x + 64, player.y + 64, player.z + 64
            );

            // Filtrar apenas o Gaoler (sem usar classe Java por segurança)
            let allEntities = wbbLevel.getEntitiesWithin(searchBox);
            let gaolers = [];
            for (let i = 0; i < allEntities.size(); i++) {
                let ent = allEntities.get(i);
                if (ent && ent.type === 'discerning_the_eldritch:gaoler') {
                    gaolers.push(ent);
                }
            }

            for (let i = 0; i < gaolers.length; i++) {
                let gaoler = gaolers[i];
                if (!gaoler.isAlive()) continue;

                let target = gaoler.getTarget();
                if (!target || !target.isAlive()) continue;

                let dy = target.getY() - gaoler.getY();

                if (dy >= G_CLIMB_HEIGHT_THRESHOLD) {
                    g_climbTowardTarget(gaoler);
                    g_destroyPillarBase(gaoler);
                }

                let uuid = gaoler.getStringUuid();
                if (!g_climbCounters[uuid]) {
                    g_climbCounters[uuid] = { lastX: gaoler.getX(), lastY: gaoler.getY(), lastZ: gaoler.getZ(), stuckTicks: 0 };
                }

                let cc = g_climbCounters[uuid];
                let movedDist = Math.abs(gaoler.getX() - cc.lastX) + Math.abs(gaoler.getY() - cc.lastY) + Math.abs(gaoler.getZ() - cc.lastZ);

                if (movedDist < 0.5) {
                    cc.stuckTicks++;
                } else {
                    cc.stuckTicks = 0;
                }

                cc.lastX = gaoler.getX();
                cc.lastY = gaoler.getY();
                cc.lastZ = gaoler.getZ();

                if (cc.stuckTicks >= 6) {
                    let bx = Math.floor(gaoler.getX());
                    let by = Math.floor(gaoler.getY());
                    let bz = Math.floor(gaoler.getZ());

                    for (let sx = -1; sx <= 1; sx++) {
                        for (let sz = -1; sz <= 1; sz++) {
                            for (let sy = -1; sy <= 5; sy++) {
                                let sPos = new GBB_BlockPos(bx + sx, by + sy, bz + sz);
                                let sCls = g_classifyBlock(wbbLevel, sPos);
                                if (sCls === 1 || sCls === 2) {
                                    try { wbbLevel.destroyBlock(sPos, false); } catch (e) { }
                                }
                            }
                        }
                    }

                    let tdx = target.getX() - gaoler.getX();
                    let tdz = target.getZ() - gaoler.getZ();
                    let tdy = target.getY() - gaoler.getY();
                    let tDist = Math.sqrt(tdx * tdx + tdz * tdz);

                    if (tDist > 0.5) {
                        let stepX = (tdx / tDist) * 2;
                        let stepZ = (tdz / tDist) * 2;
                        let stepY = tdy > 1 ? 2 : (tdy < -1 ? -1 : 0);
                        try {
                            gaoler.teleportTo(gaoler.getX() + stepX, gaoler.getY() + stepY, gaoler.getZ() + stepZ);
                            gaoler.fallDistance = 0;
                        } catch (e) { }
                    }

                    cc.stuckTicks = 0;
                }
            }
        } catch (e) { }
    }

    if (currentTick % 1200 === 0) {
        g_climbCounters = {};
    }
});

console.info('[Gaoler BlockBreak] Goal de destruição de blocos registrado.');
