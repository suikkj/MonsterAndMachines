// Priority: 0
// File: kubejs/server_scripts/profatalk.js
// Comando /profatalk â€” envia mensagens estilizadas usando Immersive Messages
// Uso: /profatalk as <modelo> to <jogador> <tempo> <mensagem>
// Modelos: janus, violetta, ele, profano

// ============ GLOBAL CLASS CACHING ============
const PT_StringArgumentType = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType');
const PT_IntegerArgumentType = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType');
const PT_EntityArgument = Java.loadClass('net.minecraft.commands.arguments.EntityArgument');

// ============ PRESETS DE MENSAGEM ============
const PROFATALK_PRESETS = {
    janus: {
        // Azul com background, typewriter, som
        buildCommand: (player, time, message) => 
            `immersivemessages sendcustom ${player} {color:blue,background:2,typewriter:1,sound:1,size:1,anchor:CENTER_CENTER,y:15.0} ${time} ${message}`
    },
    violetta: {
        // Roxo sem background, typewriter, som
        buildCommand: (player, time, message) => 
            `immersivemessages sendcustom ${player} {color:"#6c22bf",background:0,typewriter:1,sound:1,anchor:CENTER_CENTER,y:15.0} ${time} ${message}`
    },
    ele: {
        // Mensagem comum (sem estilo especial)
        buildCommand: (player, time, message) => 
            `immersivemessages send ${player} ${time} ${message}`
    },
    profano: {
        // Vermelho escuro sem background, typewriter, som (mesmo layout da Violetta)
        buildCommand: (player, time, message) => 
            `immersivemessages sendcustom ${player} {color:"#6e0000",typewriter:1,sound:1,anchor:CENTER_CENTER,y:15.0} ${time} ${message}`
    }
};

/**
 * ConstrÃ³i a cadeia: to <jogador> <tempo> <mensagem...>
 */
var buildToChain = (Commands, presetName) => {
    return Commands.literal('to')
        .then(
            Commands.argument('target', PT_EntityArgument.player())
                .then(
                    Commands.argument('time', PT_IntegerArgumentType.integer(1, 120))
                        .then(
                            Commands.argument('message', PT_StringArgumentType.greedyString())
                                .executes(ctx => executeProfatalk(ctx, presetName))
                        )
                )
        );
};

/**
 * Executa o comando /profatalk
 */
var executeProfatalk = (ctx, presetName) => {
    try {
        let targetPlayer = PT_EntityArgument.getPlayer(ctx, 'target');
        let time = PT_IntegerArgumentType.getInteger(ctx, 'time');
        let message = PT_StringArgumentType.getString(ctx, 'message');

        let preset = PROFATALK_PRESETS[presetName];
        if (!preset) {
            ctx.source.sendFailure(Text.literal(`Â§c[ProfaTalk] Modelo desconhecido: ${presetName}`));
            return 0;
        }

        let playerName = targetPlayer.getGameProfile().getName();
        let command = preset.buildCommand(playerName, time, message);

        // Executar o comando via servidor
        let server = ctx.source.getServer();
        server.runCommandSilent(command);

        ctx.source.sendSuccess(
            Text.literal(`Â§a[ProfaTalk] Â§7Mensagem enviada como Â§e${presetName}Â§7 para Â§b${playerName}Â§7: Â§f${message}`),
            false
        );

        console.info(`[ProfaTalk] ${presetName} -> ${playerName}: ${message}`);
        return 1;
    } catch (e) {
        ctx.source.sendFailure(Text.literal(`Â§c[ProfaTalk] Erro: ${e}`));
        console.error(`[ProfaTalk] Erro ao executar: ${e}`);
        return 0;
    }
};

// ============ REGISTRAR COMANDO ============
ServerEvents.commandRegistry(event => {
    let Commands = event.commands;

    event.register(
        Commands.literal('profatalk')
            .requires(src => src.hasPermission(2))
            .then(
                Commands.literal('as')
                    // Modelo: janus, violetta, ele, profano
                    .then(Commands.literal('janus').then(buildToChain(Commands, 'janus')))
                    .then(Commands.literal('violetta').then(buildToChain(Commands, 'violetta')))
                    .then(Commands.literal('ele').then(buildToChain(Commands, 'ele')))
                    .then(Commands.literal('profano').then(buildToChain(Commands, 'profano')))
            )
    );
});

console.info('[ProfaTalk] Comando /profatalk registrado â€” Modelos: janus, violetta, ele, profano');

