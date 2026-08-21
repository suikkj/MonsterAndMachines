// Priority: 0
// Infection Stage System - Sistema de estágios de infecção apocalíptica
//
// Estágio 1: 15 dias | Estágio 2: 15 dias | Estágio 3: 8 dias
// Estágio 4: 5 dias  | Estágio 5: 2 dias  (estágio final)
//
// Comandos:
//   /infectionstage check              - Verifica seu próprio estágio (todos)
//   /infectionstage check <jogador>    - Verifica estágio de outro jogador (OP)
//   /infectionstage set <jogador> <1-5> - Define o estágio de um jogador (OP)
//   /infectionstage remove <jogador>   - Remove a infecção de um jogador (OP)

const IS_StringArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType');
const IntegerArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType');

// ============================================
// CONFIGURAÇÃO DE DURAÇÃO DOS ESTÁGIOS (em dias reais)
// ============================================

const INFECTION_STAGE_DURATION = {
    1: 15,  // 15 dias
    2: 15,  // 15 dias
    3: 8,   // 8 dias
    4: 5,   // 5 dias
    5: 2    // 2 dias (estágio final)
};

// ============================================
// MODIFICADORES POR JOGADOR
// ============================================
// 'multiply'      - multiplica a duração base pelo valor
// 'indeterminate' - o estágio nunca progride sozinho, apenas via /infectionstage set

const PLAYER_INFECTION_OVERRIDES = {
    'Cineraria_':   { type: 'multiply', value: 2 },     // Dobro do tempo
    'dupcdugamer':  { type: 'multiply', value: 0.5 },   // Metade do tempo (arredonda para cima)
    '_Myos_':       { type: 'indeterminate' }            // Apenas avança manualmente
};

// Milissegundos em um dia
const MS_PER_DAY = 86400000;
const MS_PER_HOUR = 3600000;
const MS_PER_MINUTE = 60000;

// ============================================
// FUNÇÕES DE PERSISTÊNCIA
// ============================================
// Usa chaves separadas com métodos tipados do CompoundTag (NBT)
// infection_stage_<nome> = int (1-5)
// infection_time_<nome>  = string (epoch ms como texto)

/**
 * Verifica se um jogador possui dados de infecção.
 */
function hasInfectionData(server, playerName) {
    let data = server.persistentData;
    return data.contains(`infection_stage_${playerName}`);
}

/**
 * Retorna os dados de infecção de um jogador.
 * Retorna null se o jogador não está infectado.
 */
function getInfectionData(server, playerName) {
    let data = server.persistentData;
    let stageKey = `infection_stage_${playerName}`;
    let timeKey = `infection_time_${playerName}`;

    if (!data.contains(stageKey)) {
        return null;
    }

    try {
        let stage = data.getInt(stageKey);
        let startTimeStr = data.getString(timeKey);
        let startTime = parseFloat(startTimeStr) || 0;

        if (stage < 1 || stage > 5) {
            console.warn(`[InfectionStage] Estágio inválido para ${playerName}: ${stage}`);
            return null;
        }

        return {
            stage: stage,
            startTime: startTime
        };
    } catch (e) {
        console.warn(`[InfectionStage] Erro ao ler dados de ${playerName}: ${e}`);
        return null;
    }
}

/**
 * Salva os dados de infecção de um jogador.
 * O startTime é armazenado como String porque Date.now() excede o limite de int NBT.
 */
function setInfectionData(server, playerName, stage, startTime) {
    let data = server.persistentData;
    let stageKey = `infection_stage_${playerName}`;
    let timeKey = `infection_time_${playerName}`;

    data.putInt(stageKey, stage);
    data.putString(timeKey, `${startTime}`);

    console.info(`[InfectionStage] Dados salvos para ${playerName}: estágio=${stage}, time=${startTime}`);
}

/**
 * Remove os dados de infecção de um jogador.
 */
function removeInfectionData(server, playerName) {
    let data = server.persistentData;
    let stageKey = `infection_stage_${playerName}`;
    let timeKey = `infection_time_${playerName}`;

    if (data.contains(stageKey)) {
        data.remove(stageKey);
    }
    if (data.contains(timeKey)) {
        data.remove(timeKey);
    }
}

/**
 * Retorna a duração base do estágio em milissegundos (sem modificadores de jogador).
 */
function getStageDurationMs(stage) {
    let days = INFECTION_STAGE_DURATION[stage];
    if (!days) return 0;
    return days * MS_PER_DAY;
}

/**
 * Retorna a duração do estágio em dias para um jogador específico,
 * aplicando os modificadores de PLAYER_INFECTION_OVERRIDES.
 * Retorna -1 se o jogador tem progressão indeterminada.
 */
function getPlayerStageDays(stage, playerName) {
    let baseDays = INFECTION_STAGE_DURATION[stage];
    if (!baseDays) return 0;

    let override = PLAYER_INFECTION_OVERRIDES[playerName];
    if (!override) return baseDays;

    if (override.type === 'indeterminate') return -1;

    if (override.type === 'multiply') {
        return Math.ceil(baseDays * override.value);
    }

    return baseDays;
}

/**
 * Retorna a duração do estágio em milissegundos para um jogador específico.
 * Retorna -1 se o jogador tem progressão indeterminada.
 */
function getPlayerStageDurationMs(stage, playerName) {
    let days = getPlayerStageDays(stage, playerName);
    if (days === -1) return -1;
    if (days <= 0) return 0;
    return days * MS_PER_DAY;
}

/**
 * Calcula o tempo restante no estágio atual em milissegundos.
 * Retorna valor negativo se o estágio já expirou.
 * Retorna Infinity se o jogador tem progressão indeterminada.
 */
function getTimeRemainingMs(infectionData, playerName) {
    let duration = getPlayerStageDurationMs(infectionData.stage, playerName);
    if (duration === -1) return Infinity;  // Indeterminado
    let now = Date.now();
    let elapsed = now - infectionData.startTime;
    return duration - elapsed;
}

/**
 * Formata milissegundos em uma string legível (X dias, Y horas, Z minutos).
 */
function formatTimeRemaining(ms) {
    if (ms <= 0) return '§cExpirado';

    let days = Math.floor(ms / MS_PER_DAY);
    let remaining = ms % MS_PER_DAY;
    let hours = Math.floor(remaining / MS_PER_HOUR);
    remaining = remaining % MS_PER_HOUR;
    let minutes = Math.floor(remaining / MS_PER_MINUTE);

    let parts = [];
    if (days > 0) parts.push(days + (days === 1 ? ' dia' : ' dias'));
    if (hours > 0) parts.push(hours + (hours === 1 ? ' hora' : ' horas'));
    if (minutes > 0) parts.push(minutes + (minutes === 1 ? ' minuto' : ' minutos'));

    if (parts.length === 0) return '§cMenos de 1 minuto';

    return parts.join(', ');
}

/**
 * Retorna a cor do estágio para formatação no chat.
 */
function getStageColor(stage) {
    switch (stage) {
        case 1: return '§a';   // Verde
        case 2: return '§e';   // Amarelo
        case 3: return '§6';   // Laranja/Dourado
        case 4: return '§c';   // Vermelho
        case 5: return '§4';   // Vermelho escuro
        default: return '§f';  // Branco
    }
}

/**
 * Retorna o nome descritivo do estágio.
 */
function getStageName(stage) {
    switch (stage) {
        case 1: return 'Infecção Inicial';
        case 2: return 'Infecção Moderada';
        case 3: return 'Infecção Avançada';
        case 4: return 'Infecção Severa';
        case 5: return 'Infecção Terminal';
        default: return 'Desconhecido';
    }
}

/**
 * Envia a mensagem de status de infecção para um jogador.
 */
function sendInfectionStatus(receiver, targetName, infectionData) {
    let stage = infectionData.stage;
    let color = getStageColor(stage);
    let name = getStageName(stage);
    let timeRemaining = getTimeRemainingMs(infectionData, targetName);
    let playerDays = getPlayerStageDays(stage, targetName);
    let isIndeterminate = (playerDays === -1);

    receiver.tell(Text.of('§8§m                                                §r'));
    receiver.tell(Text.of(`§5§l? INFECÇÃO §8| §f${targetName}`));
    receiver.tell(Text.of(''));
    receiver.tell(Text.of(`  §7Estágio: ${color}§l${stage} §8- ${color}${name}`));

    if (isIndeterminate) {
        receiver.tell(Text.of('  §7Duração do estágio: §d§lIndeterminado'));
    } else {
        receiver.tell(Text.of(`  §7Duração do estágio: §f${playerDays} dias`));
    }

    if (stage < 5) {
        if (isIndeterminate) {
            receiver.tell(Text.of('  §7Tempo restante: §d§l? Indeterminado'));
            receiver.tell(Text.of(`  §7Próximo estágio: ${getStageColor(stage + 1)}Estágio ${stage + 1} - ${getStageName(stage + 1)}`));
            receiver.tell(Text.of('  §8(Progressão apenas via comando)'));
        } else {
            receiver.tell(Text.of(`  §7Tempo restante: §f${formatTimeRemaining(timeRemaining)}`));
            receiver.tell(Text.of(`  §7Próximo estágio: ${getStageColor(stage + 1)}Estágio ${stage + 1} - ${getStageName(stage + 1)}`));
        }
    } else {
        if (isIndeterminate) {
            receiver.tell(Text.of('  §7Tempo restante: §d§l? Indeterminado'));
        } else {
            receiver.tell(Text.of(`  §7Tempo restante: §f${formatTimeRemaining(timeRemaining)}`));
        }
        receiver.tell(Text.of('  §4§l  ? Estágio final - não há próximo estágio.'));
    }

    receiver.tell(Text.of('§8§m                                                §r'));
}

// ============================================
// PROGRESSÃO AUTOMÁTICA DE ESTÁGIOS
// ============================================
// Verifica a cada 5 minutos (6000 ticks) se algum jogador deve avançar de estágio

let infectionCheckCounter = 0;

ServerEvents.tick(event => {
    infectionCheckCounter++;
    // Verificar a cada 5 minutos (6000 ticks)
    if (infectionCheckCounter < 6000) return;
    infectionCheckCounter = 0;

    let server = event.server;

    server.getPlayers().forEach(player => {
        let playerName = player.getName().getString();
        let infectionData = getInfectionData(server, playerName);

        if (!infectionData) return; // Jogador não está infectado

        // Jogadores com progressão indeterminada nunca avançam automaticamente
        let override = PLAYER_INFECTION_OVERRIDES[playerName];
        if (override && override.type === 'indeterminate') return;

        let timeRemaining = getTimeRemainingMs(infectionData, playerName);

        // Se o tempo expirou e não está no estágio 5, avançar
        if (timeRemaining <= 0 && infectionData.stage < 5) {
            let newStage = infectionData.stage + 1;
            setInfectionData(server, playerName, newStage, Date.now());

            let color = getStageColor(newStage);
            let name = getStageName(newStage);
            let newDays = getPlayerStageDays(newStage, playerName);

            player.tell(Text.of(''));
            player.tell(Text.of('§5§l? INFECÇÃO AVANÇOU ?'));
            player.tell(Text.of(`§7A infecção de §e${playerName}§7 progrediu para o ${color}§lEstágio ${newStage} §8- ${color}${name}`));

            if (newStage === 5) {
                player.tell(Text.of(`§4§l? ${playerName} atingiu o estágio final da infecção!`));
            } else {
                player.tell(Text.of(`§7Tempo neste estágio: §f${newDays} dias`));
            }

            player.tell(Text.of(''));
            console.info(`[InfectionStage] ${playerName} avançou para o Estágio ${newStage}`);
        }
    });
});

// ============================================
// COMANDO /infectionstage
// ============================================

ServerEvents.commandRegistry(event => {
    let Commands = event.commands;

    event.register(
        Commands.literal('infectionstage')

            // ?????????????????????????????????????
            // /infectionstage check - Qualquer jogador pode verificar seu próprio estágio
            // ?????????????????????????????????????
            .then(Commands.literal('check')
                .executes(ctx => {
                    let source = ctx.getSource();
                    let player = source.getPlayer();

                    if (!player) {
                        source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'));
                        return 0;
                    }

                    let playerName = player.getName().getString();
                    let infectionData = getInfectionData(player.server, playerName);

                    if (!infectionData) {
                        player.tell(Text.of('§a[Infecção] §fVocê não está infectado.'));
                        return 1;
                    }

                    sendInfectionStatus(player, playerName, infectionData);
                    return 1;
                })

                // ?????????????????????????????????????
                // /infectionstage check <jogador> - Apenas OP pode verificar outro jogador
                // ?????????????????????????????????????
                .then(Commands.argument('target', IS_StringArg.word())
                    .requires(src => src.hasPermission(2))
                    .executes(ctx => {
                        let source = ctx.getSource();
                        let player = source.getPlayer();
                        let targetName = IS_StringArg.getString(ctx, 'target');

                        if (!player) {
                            source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'));
                            return 0;
                        }

                        let infectionData = getInfectionData(player.server, targetName);

                        if (!infectionData) {
                            player.tell(Text.of(`§a[Infecção] §f${targetName} não está infectado.`));
                            return 1;
                        }

                        sendInfectionStatus(player, targetName, infectionData);
                        return 1;
                    })
                )
            )

            // ?????????????????????????????????????
            // /infectionstage set <jogador> <1-5> - Apenas OP
            // ?????????????????????????????????????
            .then(Commands.literal('set')
                .requires(src => src.hasPermission(2))
                .then(Commands.argument('target', IS_StringArg.word())
                    .then(Commands.argument('stage', IntegerArg.integer(1, 5))
                        .executes(ctx => {
                            let source = ctx.getSource();
                            let player = source.getPlayer();
                            let targetName = IS_StringArg.getString(ctx, 'target');
                            let stage = IntegerArg.getInteger(ctx, 'stage');

                            if (!player) {
                                source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'));
                                return 0;
                            }

                            // Definir a infecção com o tempo atual como início do estágio
                            setInfectionData(player.server, targetName, stage, Date.now());

                            let color = getStageColor(stage);
                            let name = getStageName(stage);
                            player.tell(Text.of(`§5[Infecção] §fInfecção de §e${targetName}§f definida para ${color}§lEstágio ${stage} §8- ${color}${name}`));
                            let setDays = getPlayerStageDays(stage, targetName);
                            if (setDays === -1) {
                                player.tell(Text.of('§7Duração: §d§lIndeterminado §7(progressão apenas via comando)'));
                            } else {
                                player.tell(Text.of(`§7Duração: §f${setDays} dias a partir de agora.`));
                            }

                            // Notificar o jogador alvo se estiver online
                            let targetPlayer = player.server.getPlayer(targetName);
                            if (targetPlayer) {
                                targetPlayer.tell(Text.of(''));
                                targetPlayer.tell(Text.of('§5§l? INFECÇÃO ATUALIZADA ?'));
                                targetPlayer.tell(Text.of(`§7A infecção de §e${targetName}§7 foi definida para ${color}§lEstágio ${stage} §8- ${color}${name}`));
                                let notifyDays = getPlayerStageDays(stage, targetName);
                                if (notifyDays === -1) {
                                    targetPlayer.tell(Text.of('§7Tempo neste estágio: §d§l? Indeterminado'));
                                } else {
                                    targetPlayer.tell(Text.of(`§7Tempo neste estágio: §f${notifyDays} dias`));
                                }
                                targetPlayer.tell(Text.of(''));
                            }

                            console.info(`[InfectionStage] ${player.getName().getString()} definiu infecção de ${targetName} para Estágio ${stage}`);
                            return 1;
                        })
                    )
                )
            )

            // ?????????????????????????????????????
            // /infectionstage remove <jogador> - Apenas OP
            // ?????????????????????????????????????
            .then(Commands.literal('remove')
                .requires(src => src.hasPermission(2))
                .then(Commands.argument('target', IS_StringArg.word())
                    .executes(ctx => {
                        let source = ctx.getSource();
                        let player = source.getPlayer();
                        let targetName = IS_StringArg.getString(ctx, 'target');

                        if (!player) {
                            source.sendFailure(Text.of('§cApenas jogadores podem usar este comando.'));
                            return 0;
                        }

                        let infectionData = getInfectionData(player.server, targetName);

                        if (!infectionData) {
                            player.tell(Text.of(`§a[Infecção] §f${targetName} não está infectado.`));
                            return 1;
                        }

                        removeInfectionData(player.server, targetName);
                        player.tell(Text.of(`§a[Infecção] §fInfecção de §e${targetName}§a removida com sucesso.`));

                        // Notificar o jogador alvo se estiver online
                        let targetPlayer = player.server.getPlayer(targetName);
                        if (targetPlayer) {
                            targetPlayer.tell(Text.of(''));
                            targetPlayer.tell(Text.of('§a§l? INFECÇÃO REMOVIDA ?'));
                            targetPlayer.tell(Text.of(`§fA infecção de §e${targetName}§f foi curada.`));
                            targetPlayer.tell(Text.of(''));
                        }

                        console.info(`[InfectionStage] ${player.getName().getString()} removeu infecção de ${targetName}`);
                        return 1;
                    })
                )
            )
    );

    console.info('[InfectionStage] Commands registered');
});

// ============================================
// NOTIFICAÇÃO AO LOGAR
// ============================================

PlayerEvents.loggedIn(event => {
    let player = event.player;
    let playerName = player.getName().getString();
    let server = player.server;

    server.scheduleInTicks(40, () => {
        let infectionData = getInfectionData(server, playerName);
        if (!infectionData) return;

        // Jogadores com progressão indeterminada não avançam offline
        let loginOverride = PLAYER_INFECTION_OVERRIDES[playerName];
        let isIndeterminatePlayer = (loginOverride && loginOverride.type === 'indeterminate');

        // Verificar se precisa avançar de estágio enquanto estava offline
        if (!isIndeterminatePlayer) {
            let timeRemaining = getTimeRemainingMs(infectionData, playerName);
            while (timeRemaining <= 0 && infectionData.stage < 5) {
                // Calcular quanto tempo sobrou após expirar este estágio
                let newStage = infectionData.stage + 1;
                let newStartTime = infectionData.startTime + getPlayerStageDurationMs(infectionData.stage, playerName);

                setInfectionData(server, playerName, newStage, newStartTime);
                infectionData = { stage: newStage, startTime: newStartTime };
                timeRemaining = getTimeRemainingMs(infectionData, playerName);

                console.info(`[InfectionStage] ${playerName} avançou offline para Estágio ${newStage}`);
            }
        }

        // Exibir status ao jogador
        sendInfectionStatus(player, playerName, infectionData);
    });
});

console.info('[InfectionStage] System loaded - /infectionstage check | set | remove');
