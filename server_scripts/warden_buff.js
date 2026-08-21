// Priority: 0
// File: kubejs/server_scripts/warden_buff.js
// Warden Reforçado: 5000 HP, 2x mais rápido, dano massivo, e aura de terror

// ============ CONFIGURAÇÃO ============
const W_MAX_HEALTH = 5000;   // HP total
const W_MOVEMENT_SPEED = 0.55;   // Velocidade (~83% maior que o vanilla 0.3)
const W_ATTACK_DAMAGE = 60;     // Dano melee (vanilla hard: 45)
const W_ATTACK_KNOCKBACK = 4.0;    // Knockback brutal
const W_FOLLOW_RANGE = 64;     // Perseguição agressiva (vanilla: 16)
const W_ARMOR = 30;     // Redução de dano por armor
const W_ARMOR_TOUGHNESS = 20;     // Toughness adicional (~50% redução total)

const TERROR_RADIUS_SQ = 30 * 30;  // Raio² da aura de terror (30 blocos)
const TERROR_INTERVAL = 40;       // Verificar a cada 2 segundos (40 ticks)

// Machine-spawned Warden lifetime (5 minutes)
const WARDEN_MACHINE_LIFETIME = 6000;  // 5 minutes in ticks

// ============ RASTREAMENTO DE WARDENS VIVOS ============
// { "dim:uuid": { x, y, z, dim } }
const activeWardens = {};

// ============ SPAWN: APLICA TODOS OS BUFFS ============
// Usa flag persistentData para evitar re-aplicação ao carregar chunk
// Usa delay de 1 tick para garantir que AttributeFix já processou os limites
EntityEvents.spawned('minecraft:warden', event => {
    let warden = event.entity;
    if (!warden) return;

    // Registrar no tracker independente de já ter buffs (tracker é volátil em memória)
    let dimKey = warden.level.dimension.toString();
    let uuid = warden.uuid.toString();

    // Detectar se é um Warden spawnado pelo sistema de máquinas Create
    let isMachineSpawned = false;
    try {
        isMachineSpawned = warden.getTags().contains('machine_spawned');
    } catch (e) { }

    activeWardens[`${dimKey}:${uuid}`] = {
        uuid: uuid,
        dim: dimKey,
        machineSpawned: isMachineSpawned,
        spawnTick: warden.level.getServer().tickCount,
        despawnWarned: false
    };

    if (isMachineSpawned) {
        console.info('[Warden Buff] Warden de máquinas Create detectado - será despawnado em 5 minutos.');
    }

    // Verificar se já foi buffado (evita re-aplicação ao carregar chunk)
    if (warden.persistentData.getBoolean('warden_buffed')) {
        console.info('[Warden Buff] Warden já buffado, apenas re-registrado no tracker.');
        return;
    }

    try {
        let server = warden.level.getServer();

        // Delay de 1 tick para AttributeFix processar os limites de atributos
        server.scheduleInTicks(1, () => {
            try {
                // Verificar se o warden ainda existe
                if (!warden.isAlive()) return;

                // Aplicar atributos usando getAttribute().setBaseValue()
                warden.getAttribute('minecraft:generic.max_health').setBaseValue(W_MAX_HEALTH);
                warden.getAttribute('minecraft:generic.movement_speed').setBaseValue(W_MOVEMENT_SPEED);
                warden.getAttribute('minecraft:generic.attack_damage').setBaseValue(W_ATTACK_DAMAGE);
                warden.getAttribute('minecraft:generic.attack_knockback').setBaseValue(W_ATTACK_KNOCKBACK);
                warden.getAttribute('minecraft:generic.follow_range').setBaseValue(W_FOLLOW_RANGE);
                warden.getAttribute('minecraft:generic.armor').setBaseValue(W_ARMOR);
                warden.getAttribute('minecraft:generic.armor_toughness').setBaseValue(W_ARMOR_TOUGHNESS);

                // Curar para o máximo - heal() respeita o max_health atual sem clipar
                warden.heal(W_MAX_HEALTH);

                // Marcar como buffado para não re-aplicar ao carregar chunk
                warden.persistentData.putBoolean('warden_buffed', true);

                console.info(`[Warden Buff] Warden spawnado com buffs completos. HP: ${warden.getHealth()}/${W_MAX_HEALTH}`);
            } catch (innerErr) {
                console.error(`[Warden Buff] Erro ao aplicar atributos (delayed): ${innerErr}`);
            }
        });
    } catch (e) {
        console.error(`[Warden Buff] Erro ao agendar buffs: ${e}`);
    }
});

// ============ MORTE: REMOVE DO TRACKER ============
EntityEvents.death('minecraft:warden', event => {
    try {
        let warden = event.entity;
        if (!warden) return;
        let dimKey = warden.level.dimension.toString();
        let uuid = warden.uuid.toString();
        delete activeWardens[`${dimKey}:${uuid}`];
    } catch (e) { }
});

// ============ AURA DE TERROR ============
// Jogadores próximos a qualquer Warden ativo recebem Darkness + Slowness
ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;
    if (currentTick % TERROR_INTERVAL !== 0) return;

    // Se não há wardens ativos, não faz nada
    if (Object.keys(activeWardens).length === 0) return;

    // === DESPAWN CHECK for machine-spawned Wardens ===
    let despawnKeys = [];
    for (let dKey in activeWardens) {
        let wd = activeWardens[dKey];
        if (!wd.machineSpawned) continue;

        let elapsed = currentTick - wd.spawnTick;

        // Despawn after 5 minutes
        if (elapsed >= WARDEN_MACHINE_LIFETIME) {
            try {
                // Find the warden entity to get its position for the message
                let despawnLevel = null;
                for (let otherPlayer of server.players) {
                    if (otherPlayer.level.dimension.toString() === wd.dim) {
                        despawnLevel = otherPlayer.level;
                        break;
                    }
                }

                if (despawnLevel) {
                    let wardenToDespawn = null;
                    try {
                        wardenToDespawn = despawnLevel.getEntity(Utils.uuid(wd.uuid));
                    } catch (ue) { }

                    if (wardenToDespawn && wardenToDespawn.isAlive()) {
                        let wx = Math.floor(wardenToDespawn.x);
                        let wy = Math.floor(wardenToDespawn.y);
                        let wz = Math.floor(wardenToDespawn.z);

                        // Despawn effects natively
                        despawnLevel.spawnParticles('minecraft:sculk_soul', true, wx + 0.5, wy + 1.0, wz + 0.5, 1.0, 2.0, 1.0, 40, 0.02);
                        despawnLevel.playSound(null, wx, wy, wz, 'minecraft:entity.warden.dig', 'hostile', 2.0, 0.5);

                        // Despawn message: "A Profanidade procurará você novamente"
                        server.runCommandSilent(
                            `execute in ${wd.dim} positioned ${wx} ${wy} ${wz} run immersivemessages sendcustom @a[distance=..64] {anchor:4,background:1,typewriter:1,color:"#0689a0ff",italic:1,slideoutdown:1} 5 A Profanidade procurará você novamente`
                        );

                        // Remove the warden
                        wardenToDespawn.kill();
                        console.info('[Warden Buff] Machine-spawned Warden despawnado após 5 minutos.');
                    }
                }
            } catch (despawnErr) {
                console.error(`[Warden Buff] Erro ao despawnar Warden: ${despawnErr}`);
            }
            despawnKeys.push(dKey);
        }
    }
    for (let dk = 0; dk < despawnKeys.length; dk++) {
        delete activeWardens[despawnKeys[dk]];
    }

    // === TERROR AURA ===
    let players = server.players;
    players.forEach(player => {
        if (player.isCreative() || player.isSpectator()) return;

        try {
            let dimKey = player.level.dimension.toString();
            let px = player.x;
            let py = player.y;
            let pz = player.z;

            let terrorized = false;

            for (let key in activeWardens) {
                let w = activeWardens[key];
                if (w.dim !== dimKey) continue;

                // Buscar entidade pelo UUID para pegar posição atual
                let wardenEntity = null;
                try {
                    wardenEntity = player.level.getEntity(Utils.uuid(w.uuid));
                } catch (ue) { }

                if (!wardenEntity) {
                    // Warden sumiu (morreu sem disparo do evento) - remover do tracker
                    delete activeWardens[key];
                    continue;
                }

                let dx = px - wardenEntity.x;
                let dy = py - wardenEntity.y;
                let dz = pz - wardenEntity.z;
                let distSq = dx * dx + dy * dy + dz * dz;

                if (distSq <= TERROR_RADIUS_SQ) {
                    terrorized = true;
                    break;
                }
            }

            if (terrorized) {
                player.potionEffects.add('minecraft:darkness', 60, 0, false, false);
                player.potionEffects.add('minecraft:slowness', 60, 1, false, false);
            }
        } catch (e) {
            console.error(`[Warden Buff] Erro na aura de terror: ${e}`);
        }
    });
});

console.info('[Warden Buff] Carregado - 5000 HP | Speed 0.55 | Dano 60 | Aura de Terror ativa (30 blocos).');
