// Priority: 0
// File: kubejs/server_scripts/gaoler_buff.js
// Gaoler Reforçado: 5000 HP, Dano 90, status superiores ao Warden, e foca jogadores

// ============ CONFIGURAÇÃO ============
const G_MAX_HEALTH = 5000;   // HP total (O mesmo do warden buffado, pois 5000 já é massivo)
const G_MOVEMENT_SPEED = 0.60;   // Velocidade (Mais rápido que o warden 0.55)
const G_ATTACK_DAMAGE = 90;     // Dano melee (Conforme solicitado)
const G_ATTACK_KNOCKBACK = 5.0;    // Knockback brutal (Maior que warden)
const G_FOLLOW_RANGE = 80;     // Perseguição agressiva (Maior alcance)
const G_ARMOR = 40;     // Redução de dano por armor (Maior que warden)
const G_ARMOR_TOUGHNESS = 30;     // Toughness adicional (Maior que warden)

const G_TERROR_RADIUS_SQ = 40 * 40;  // Raio² da aura de terror (40 blocos)
const G_TERROR_INTERVAL = 40;       // Verificar a cada 2 segundos (40 ticks)

// ============ RASTREAMENTO DE GAOLERS VIVOS ============
// { "dim:uuid": { x, y, z, dim } }
const activeGaolers = {};

// ============ SPAWN: APLICA TODOS OS BUFFS ============
EntityEvents.spawned('discerning_the_eldritch:gaoler', event => {
    let gaoler = event.entity;
    if (!gaoler) return;

    let dimKey = gaoler.level.dimension.toString();
    let uuid = gaoler.uuid.toString();

    activeGaolers[`${dimKey}:${uuid}`] = {
        uuid: uuid,
        dim: dimKey
    };

    // Verificar se já foi buffado (evita re-aplicação ao carregar chunk)
    if (gaoler.persistentData.getBoolean('gaoler_buffed')) {
        return;
    }

    try {
        let server = gaoler.level.getServer();

        // Delay de 1 tick para AttributeFix processar os limites de atributos
        server.scheduleInTicks(1, () => {
            try {
                if (!gaoler.isAlive()) return;

                gaoler.getAttribute('minecraft:generic.max_health').setBaseValue(G_MAX_HEALTH);
                gaoler.getAttribute('minecraft:generic.movement_speed').setBaseValue(G_MOVEMENT_SPEED);
                gaoler.getAttribute('minecraft:generic.attack_damage').setBaseValue(G_ATTACK_DAMAGE);
                gaoler.getAttribute('minecraft:generic.attack_knockback').setBaseValue(G_ATTACK_KNOCKBACK);
                gaoler.getAttribute('minecraft:generic.follow_range').setBaseValue(G_FOLLOW_RANGE);
                gaoler.getAttribute('minecraft:generic.armor').setBaseValue(G_ARMOR);
                gaoler.getAttribute('minecraft:generic.armor_toughness').setBaseValue(G_ARMOR_TOUGHNESS);

                // Curar para o máximo
                gaoler.heal(G_MAX_HEALTH);

                // Marcar como buffado
                gaoler.persistentData.putBoolean('gaoler_buffed', true);

                console.info(`[Gaoler Buff] Gaoler spawnado com buffs completos. HP: ${gaoler.getHealth()}/${G_MAX_HEALTH}`);
            } catch (innerErr) {
                console.error(`[Gaoler Buff] Erro ao aplicar atributos (delayed): ${innerErr}`);
            }
        });
    } catch (e) {
        console.error(`[Gaoler Buff] Erro ao agendar buffs: ${e}`);
    }
});

// ============ MORTE: REMOVE DO TRACKER ============
EntityEvents.death('discerning_the_eldritch:gaoler', event => {
    try {
        let gaoler = event.entity;
        if (!gaoler) return;
        let dimKey = gaoler.level.dimension.toString();
        let uuid = gaoler.uuid.toString();
        delete activeGaolers[`${dimKey}:${uuid}`];
    } catch (e) { }
});

// ============ AURA DE TERROR & AGGRO FORÇADO ============
// Força o Gaoler a mirar em jogadores e aplica efeitos piores que o Warden
ServerEvents.tick(event => {
    let server = event.server;
    let currentTick = server.tickCount;
    if (currentTick % G_TERROR_INTERVAL !== 0) return;

    if (Object.keys(activeGaolers).length === 0) return;

    let players = server.players;
    players.forEach(player => {
        if (player.isCreative() || player.isSpectator()) return;

        try {
            let dimKey = player.level.dimension.toString();
            let px = player.x;
            let py = player.y;
            let pz = player.z;

            let terrorized = false;

            for (let key in activeGaolers) {
                let g = activeGaolers[key];
                if (g.dim !== dimKey) continue;

                let gaolerEntity = null;
                try {
                    gaolerEntity = player.level.getEntity(Utils.uuid(g.uuid));
                } catch (ue) { }

                if (!gaolerEntity) {
                    delete activeGaolers[key];
                    continue;
                }

                let dx = px - gaolerEntity.x;
                let dy = py - gaolerEntity.y;
                let dz = pz - gaolerEntity.z;
                let distSq = dx * dx + dy * dy + dz * dz;

                // Identifica jogador e ataca (Se não estiver já focando em alguém válido ou se o alvo não é o jogador atual e ele tá perto)
                if (distSq <= G_FOLLOW_RANGE * G_FOLLOW_RANGE) {
                    let currentTarget = gaolerEntity.getTarget();
                    if (!currentTarget || !currentTarget.isAlive() || (!currentTarget.isPlayer() && distSq < 1000)) {
                        gaolerEntity.setTarget(player);
                    }
                }

                if (distSq <= G_TERROR_RADIUS_SQ) {
                    terrorized = true;
                }
            }

            if (terrorized) {
                player.potionEffects.add('minecraft:darkness', 80, 0, false, false);
                player.potionEffects.add('minecraft:slowness', 80, 2, false, false); // Slowness 3 (level 2) - Pior que o warden
                player.potionEffects.add('minecraft:weakness', 80, 1, false, false); // Weakness 2 (level 1) - Gaoler enfraquece a força do jogador
            }
        } catch (e) {
            console.error(`[Gaoler Buff] Erro na aura de terror: ${e}`);
        }
    });
});

console.info('[Gaoler Buff] Carregado - 5000 HP | Speed 0.60 | Dano 90 | Aura de Terror aprimorada.');
