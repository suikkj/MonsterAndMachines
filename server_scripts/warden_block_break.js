// Priority: 0
// File: kubejs/server_scripts/warden_block_break.js
// Warden quebra blocos no caminho até o alvo usando EntityJS customGoal
// Não quebra obsidian/bedrock. Quebra sculk instantaneamente.
// Requer: EntityJS

// ============ HOISTED JAVA CLASSES ============
const WBB_BlockPos = Java.loadClass('net.minecraft.core.BlockPos');
const WBB_AABB = Java.loadClass('net.minecraft.world.phys.AABB');
const WardenClass = Java.loadClass('net.minecraft.world.entity.monster.warden.Warden');

// ============ CONFIGURAÇÃO ============
const BREAK_TICK_INTERVAL = 10;   // A cada 10 ticks (0.5s) tenta quebrar blocos
const SCAN_AHEAD = 4;             // Blocos à frente na direção do alvo
const SCAN_WIDTH = 1;             // Blocos laterais (1 = 3 de largura: -1, 0, +1)
const SCAN_HEIGHT_UP = 3;         // Blocos acima dos pés do Warden (Warden tem ~3 blocos de altura)
const SCAN_HEIGHT_DOWN = 1;       // Blocos abaixo dos pés (para cavar)

// ============ BLOCOS INQUERÁVEIS ============
const UNBREAKABLE_BLOCKS = {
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
const WBB_SCULK_BLOCKS = {
    'minecraft:sculk': true,
    'minecraft:sculk_vein': true,
    'minecraft:sculk_catalyst': true,
    'minecraft:sculk_sensor': true,
    'minecraft:sculk_shrieker': true,
    'minecraft:calibrated_sculk_sensor': true
};

// ============ FUNÇÕES AUXILIARES ============

/**
 * Verifica se um bloco pode ser quebrado pelo Warden
 * @returns 0 = ignorar (ar/não-sólido), 1 = quebrar normal, 2 = sculk (instant), -1 = inquebrável
 */
var classifyBlock = (level, pos) => {
    try {
        // Usar API KubeJS nativa em vez de getBlockState + arch$registryName
        let block = level.getBlock(pos.getX(), pos.getY(), pos.getZ());
        if (!block) return 0;

        let blockId = block.id;

        // Ar: ignorar
        if (blockId === 'minecraft:air' || blockId === 'minecraft:cave_air' || blockId === 'minecraft:void_air') return 0;

        // Bloco inquebrável
        if (UNBREAKABLE_BLOCKS[blockId]) return -1;

        // Sculk: destruição instantânea
        if (WBB_SCULK_BLOCKS[blockId]) return 2;

        // Líquido (água, lava): ignorar
        if (blockId === 'minecraft:water' || blockId === 'minecraft:lava') return 0;

        // Blocos não-sólidos comuns: ignorar
        // (plantas, tochas, sinais, etc. - não bloqueiam passagem)
        let nonSolid = ['torch', 'wall_torch', 'sign', 'banner', 'button', 'pressure_plate',
            'lever', 'redstone_wire', 'rail', 'carpet', 'candle', 'flower', 'grass', 'fern',
            'dead_bush', 'vine', 'glow_lichen', 'snow', 'light'];
        for (let i = 0; i < nonSolid.length; i++) {
            if (blockId.indexOf(nonSolid[i]) !== -1) return 0;
        }

        // Tudo o resto: considerar sólido quebrável
        return 1;
    } catch (e) {
        return 0; // Em caso de erro, ignorar o bloco
    }
};

/**
 * Escaneia e quebra blocos entre o Warden e o alvo
 * Retorna true se quebrou pelo menos um bloco
 */
var breakBlocksTowardTarget = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;

    // Posição do Warden (pés)
    let wx = mob.getX();
    let wy = mob.getY();
    let wz = mob.getZ();

    // Posição do alvo
    let tx = target.getX();
    let ty = target.getY();
    let tz = target.getZ();

    // Vetor direção (horizontal)
    let dx = tx - wx;
    let dy = ty - wy;
    let dz = tz - wz;
    let distH = Math.sqrt(dx * dx + dz * dz);

    let brokeAny = false;

    // --- QUEBRA HORIZONTAL ---
    // Normalizar direção horizontal
    if (distH > 0.5) {
        let ndx = dx / distH;
        let ndz = dz / distH;

        // Vetor perpendicular para largura
        let px = -ndz;
        let pz = ndx;

        // Escanear blocos à frente
        for (let ahead = 1; ahead <= SCAN_AHEAD; ahead++) {
            let baseX = Math.floor(wx + ndx * ahead);
            let baseZ = Math.floor(wz + ndz * ahead);

            for (let w = -SCAN_WIDTH; w <= SCAN_WIDTH; w++) {
                let scanX = baseX + Math.floor(px * w);
                let scanZ = baseZ + Math.floor(pz * w);

                // Escanear na coluna vertical (altura do Warden)
                for (let h = -SCAN_HEIGHT_DOWN; h <= SCAN_HEIGHT_UP; h++) {
                    let scanY = Math.floor(wy) + h;
                    let pos = new WBB_BlockPos(scanX, scanY, scanZ);
                    let classification = classifyBlock(level, pos);

                    if (classification === 1 || classification === 2) {
                        // Quebrar o bloco (false = sem drops para evitar lag)
                        try {
                            level.destroyBlock(pos, false);
                            brokeAny = true;
                        } catch (e) {
                            // Silenciar erro de bloco protegido
                        }
                    }
                }
            }

            // Se quebrou algo nesta "fatia", parar para não destruir demais de uma vez
            if (brokeAny) break;
        }
    }

    // --- QUEBRA VERTICAL ---
    // Se o alvo está significativamente acima ou abaixo
    if (Math.abs(dy) > 1.5) {
        let dirY = dy > 0 ? 1 : -1;
        let startY = dirY > 0 ? Math.floor(wy) + SCAN_HEIGHT_UP + 1 : Math.floor(wy) - 1;

        for (let v = 0; v < 3; v++) {
            let vY = startY + (dirY * v);

            // Escanear 3x3 ao redor do Warden para caber
            for (let vx = -1; vx <= 1; vx++) {
                for (let vz = -1; vz <= 1; vz++) {
                    let vPos = new WBB_BlockPos(Math.floor(wx) + vx, vY, Math.floor(wz) + vz);
                    let vClass = classifyBlock(level, vPos);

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

/**
 * Verifica se há blocos sólidos entre o Warden e o alvo (simplificado)
 */
var hasObstacleToTarget = (mob) => {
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

    // Verificar se está perto o suficiente para não precisar quebrar
    if (distH < 2) return false;

    // Checar linha reta na altura dos pés e do corpo
    if (distH > 0.5) {
        let ndx = dx / distH;
        let ndz = dz / distH;

        for (let ahead = 1; ahead <= Math.min(SCAN_AHEAD, Math.floor(distH)); ahead++) {
            let checkX = Math.floor(wx + ndx * ahead);
            let checkZ = Math.floor(wz + ndz * ahead);

            // Checar pés e cabeça
            for (let h = 0; h <= 2; h++) {
                let pos = new WBB_BlockPos(checkX, Math.floor(wy) + h, checkZ);
                let cls = classifyBlock(level, pos);
                if (cls === 1 || cls === 2) return true;
            }
        }
    }

    // Checar verticalmente
    let dy = ty - wy;
    if (Math.abs(dy) > 1.5) {
        let dirY = dy > 0 ? 1 : -1;
        let checkY = dirY > 0 ? Math.floor(wy) + SCAN_HEIGHT_UP + 1 : Math.floor(wy) - 1;
        let pos = new WBB_BlockPos(Math.floor(wx), checkY, Math.floor(wz));
        let cls = classifyBlock(level, pos);
        if (cls === 1 || cls === 2) return true;
    }

    return false;
};

// ============ CONTADOR INTERNO DE TICKS ============
const breakTickCounters = {};

// ============ CONFIGURAÇÃO DE ESCALADA ============
const CLIMB_TICK_INTERVAL = 10;   // A cada 10 ticks (0.5s) tenta escalar
const CLIMB_HEIGHT_THRESHOLD = 2; // Diferença mínima de Y para ativar escalada
const CLIMB_STEP = 1;             // Blocos por step de escalada
const PILLAR_BREAK_RADIUS = 2;    // Raio para destruir base de pilares

// ============ SISTEMA DE ESCALADA DE PAREDES ============

/**
 * Escala paredes para alcançar o alvo acima.
 * Quebra blocos acima da cabeça, coloca sculk como scaffolding,
 * e teleporta o Warden para cima gradualmente.
 */
var climbTowardTarget = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let wx = mob.getX();
    let wy = mob.getY();
    let wz = mob.getZ();
    let tx = target.getX();
    let ty = target.getY();

    let dy = ty - wy;

    // Só escala se o alvo está significativamente acima
    if (dy < CLIMB_HEIGHT_THRESHOLD) return false;

    let bx = Math.floor(wx);
    let by = Math.floor(wy);
    let bz = Math.floor(wz);

    // Quebrar blocos acima do Warden (3 blocos de altura + 1 acima)
    let brokeAbove = false;
    for (let h = 3; h <= 5; h++) {
        for (let ox = -1; ox <= 1; ox++) {
            for (let oz = -1; oz <= 1; oz++) {
                let abovePos = new WBB_BlockPos(bx + ox, by + h, bz + oz);
                let cls = classifyBlock(level, abovePos);
                if (cls === 1 || cls === 2) {
                    try {
                        level.destroyBlock(abovePos, false);
                        brokeAbove = true;
                    } catch (e) { }
                }
            }
        }
    }

    // Colocar sculk embaixo como scaffolding (para não cair)
    try {
        let belowPos = new WBB_BlockPos(bx, by, bz);
        let belowState = level.getBlockState(belowPos);
        if (belowState.isAir()) {
            level.setBlockAndUpdate(belowPos, Block.getBlock('minecraft:sculk').defaultBlockState());
        }
    } catch (e) { }

    // Teleportar o Warden para cima
    try {
        mob.teleportTo(wx, wy + CLIMB_STEP, wz);
        mob.setDeltaMovement(0, 0.1, 0); // Pequeno impulso para evitar queda
        mob.setNoGravity(false); // Manter gravidade ativa
        mob.fallDistance = 0; // Resetar dano de queda
    } catch (e) { }

    return true;
};

/**
 * Destrói a base de pilares onde o jogador está parado.
 * Se o alvo está em cima de um pilar estreito, o Warden destrói a base.
 */
var destroyPillarBase = (mob) => {
    let target = mob.getTarget();
    if (!target) return false;

    let level = mob.level;
    let tx = Math.floor(target.getX());
    let ty = Math.floor(target.getY());
    let tz = Math.floor(target.getZ());
    let wy = Math.floor(mob.getY());

    // Só ativa se o alvo está acima
    if (ty - wy < 3) return false;

    // Destruir blocos na coluna abaixo do alvo
    let destroyed = false;
    for (let y = wy; y < ty; y++) {
        for (let ox = -PILLAR_BREAK_RADIUS; ox <= PILLAR_BREAK_RADIUS; ox++) {
            for (let oz = -PILLAR_BREAK_RADIUS; oz <= PILLAR_BREAK_RADIUS; oz++) {
                let pos = new WBB_BlockPos(tx + ox, y, tz + oz);
                let cls = classifyBlock(level, pos);
                if (cls === 1 || cls === 2) {
                    try {
                        level.destroyBlock(pos, false);
                        destroyed = true;
                    } catch (e) { }
                }
            }
        }
        // Limitar a 2 camadas por tick para não destruir demais de uma vez
        if (destroyed) return true;
    }

    return destroyed;
};

// ============ REGISTRAR GOAL: BLOCK BREAK ============
EntityJSEvents.addGoalSelectors('minecraft:warden', event => {
    event.customGoal(
        'warden_break_blocks',  // nome do goal
        2,                      // prioridade (alta, mas abaixo de 1 que é o WizardAttackGoal)

        // canUse: ativa se o Warden tem alvo e há obstáculo
        mob => {
            try {
                let target = mob.getTarget();
                if (!target) return false;
                if (!target.isAlive()) return false;
                return hasObstacleToTarget(mob);
            } catch (e) {
                return false;
            }
        },

        // canContinueToUse: continua enquanto há alvo vivo e obstáculos
        mob => {
            try {
                let target = mob.getTarget();
                if (!target) return false;
                if (!target.isAlive()) return false;
                return hasObstacleToTarget(mob);
            } catch (e) {
                return false;
            }
        },

        true,  // requiresUpdateEveryTick

        // start: inicializa contador
        mob => {
            let uuid = mob.getStringUuid();
            breakTickCounters[uuid] = 0;
        },

        // stop: limpa contador
        mob => {
            let uuid = mob.getStringUuid();
            delete breakTickCounters[uuid];
        },

        true,  // isInterruptable

        // tick: lógica principal de quebra
        mob => {
            try {
                let uuid = mob.getStringUuid();
                if (breakTickCounters[uuid] === undefined) {
                    breakTickCounters[uuid] = 0;
                }
                breakTickCounters[uuid]++;

                // Só quebra a cada BREAK_TICK_INTERVAL ticks
                if (breakTickCounters[uuid] % BREAK_TICK_INTERVAL !== 0) return;

                breakBlocksTowardTarget(mob);
            } catch (e) {
                console.error(`[Warden BlockBreak] Erro no tick: ${e}`);
            }
        }
    );
});

// ============ TICK: ESCALADA + ANTI-PILAR ============
// Roda via ServerEvents.tick para todos os Wardens ativos
let climbCounters = {};

ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;
    if (currentTick % CLIMB_TICK_INTERVAL !== 0) return;

    let players = server.playerList.players;
    for (let p = 0; p < players.size(); p++) {
        let wbbLevel = players.get(p).level;

        // Buscar todos os wardens na dimensão via entidades próximas ao jogador
        try {
            let player = players.get(p);
            let searchBox = new WBB_AABB(
                player.x - 64, player.y - 64, player.z - 64,
                player.x + 64, player.y + 64, player.z + 64
            );

            let wardens = wbbLevel.getEntitiesOfClass(WardenClass, searchBox);

            for (let i = 0; i < wardens.size(); i++) {
                let warden = wardens.get(i);
                if (!warden.isAlive()) continue;

                let target = warden.getTarget();
                if (!target) continue;
                if (!target.isAlive()) continue;

                let dy = target.getY() - warden.getY();

                // Se o alvo está acima: escalar
                if (dy >= CLIMB_HEIGHT_THRESHOLD) {
                    climbTowardTarget(warden);
                    destroyPillarBase(warden);
                }

                // Anti-fuga: se o Warden não se moveu em vários ticks, teleportar mais agressivamente
                let uuid = warden.getStringUuid();
                if (!climbCounters[uuid]) {
                    climbCounters[uuid] = { lastX: warden.getX(), lastY: warden.getY(), lastZ: warden.getZ(), stuckTicks: 0 };
                }

                let cc = climbCounters[uuid];
                let movedDist = Math.abs(warden.getX() - cc.lastX) + Math.abs(warden.getY() - cc.lastY) + Math.abs(warden.getZ() - cc.lastZ);

                if (movedDist < 0.5) {
                    cc.stuckTicks++;
                } else {
                    cc.stuckTicks = 0;
                }

                cc.lastX = warden.getX();
                cc.lastY = warden.getY();
                cc.lastZ = warden.getZ();

                // Se preso por 3+ segundos (6 checks), escalar agressivamente + destruir blocos ao redor
                if (cc.stuckTicks >= 6) {
                    // Destruir todos os blocos ao redor em 3x3x5
                    let bx = Math.floor(warden.getX());
                    let by = Math.floor(warden.getY());
                    let bz = Math.floor(warden.getZ());

                    for (let sx = -1; sx <= 1; sx++) {
                        for (let sz = -1; sz <= 1; sz++) {
                            for (let sy = -1; sy <= 5; sy++) {
                                let sPos = new WBB_BlockPos(bx + sx, by + sy, bz + sz);
                                let sCls = classifyBlock(wbbLevel, sPos);
                                if (sCls === 1 || sCls === 2) {
                                    try { wbbLevel.destroyBlock(sPos, false); } catch (e) { }
                                }
                            }
                        }
                    }

                    // Teleportar na direção do alvo
                    let tdx = target.getX() - warden.getX();
                    let tdz = target.getZ() - warden.getZ();
                    let tdy = target.getY() - warden.getY();
                    let tDist = Math.sqrt(tdx * tdx + tdz * tdz);

                    if (tDist > 0.5) {
                        let stepX = (tdx / tDist) * 2;
                        let stepZ = (tdz / tDist) * 2;
                        let stepY = tdy > 1 ? 2 : (tdy < -1 ? -1 : 0);
                        try {
                            warden.teleportTo(warden.getX() + stepX, warden.getY() + stepY, warden.getZ() + stepZ);
                            warden.fallDistance = 0;
                        } catch (e) { }
                    }

                    cc.stuckTicks = 0;
                }
            }
        } catch (e) { }
    }

    // Limpar counters de wardens mortos periodicamente
    if (currentTick % 1200 === 0) {
        climbCounters = {};
    }
});

console.info('[Warden BlockBreak] Goal de destruição de blocos + escalada de paredes registrado - Obsidian/Bedrock protegidos | Sculk destruído instantaneamente | Warden escala paredes.');
