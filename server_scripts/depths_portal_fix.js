// Priority: 0
// ============================================================
// DEPTHS PORTAL FIX - Pastel Mod
// ============================================================
// O mod Pastel verifica getMinBuildHeight() (-256 no nosso servidor)
// para criar o portal Depths. A bedrock natural fica na Y=-64.
// Este script faz o portal funcionar na Y=-64 (bedrock real).
//
// PARTE 1: Cria o portal quando pastel:ruin é quebrado na Y=-64
// PARTE 2: Reloca o jogador e o portal ao retornar do Deeper Down
// ============================================================

// === CONFIGURAÇÃO ===
const DEPTHS_BEDROCK_Y = -64;           // Camada real de bedrock no Overworld
const DEPTHS_RETURN_Y = -62;            // Y do jogador ao retornar (2 acima do portal, igual ao mod)
const DEPTHS_MIN_BUILD = -256;          // getMinBuildHeight() do nosso servidor
const DEPTHS_PORTAL_BLOCK = 'pastel:deeper_down_portal';
const DEPTHS_RUIN_BLOCK = 'pastel:ruin';
const DEPTHS_DIMENSION = 'pastel:deeper_down';

// ============================================================
// PARTE 1: Interceptar a quebra do ruin na Y=-64
// ============================================================
// No código original (RuinBlock.java onRemove):
//   if (world.dimension() == Level.OVERWORLD && pos.getY() == world.getMinBuildHeight())
//       world.setBlock(pos, DEEPER_DOWN_PORTAL, ...)
//
// Como getMinBuildHeight() retorna -256 e não -64, o portal nunca
// é criado. Nós detectamos a quebra e criamos manualmente.
// ============================================================

BlockEvents.broken(DEPTHS_RUIN_BLOCK, event => {
	let block = event.block;
	let pos = block.pos;
	let level = event.level;

	// Só funciona no Overworld
	if (level.dimension != 'minecraft:overworld') return;

	// Só na camada de bedrock natural
	if (pos.y !== DEPTHS_BEDROCK_Y) return;

	// Verificar se o ruin tem conversion diferente de NONE
	// (ruin com conversion=NONE é ruin colocado manualmente, não gera portal)
	let state = block.blockState;
	if (state.hasProperty('conversion')) {
		let conversion = String(state.getValue('conversion')).toLowerCase();
		if (conversion === 'none') return;
	}

	let x = pos.x;
	let y = pos.y;
	let z = pos.z;

	// O onRemove do mod vai executar mas NÃO vai criar o portal (porque -64 != -256)
	// Então agendamos a criação do portal 1 tick depois, quando o bloco já foi removido
	event.server.scheduleInTicks(1, { x: x, y: y, z: z }, callback => {
		let overworld = callback.server.getLevel('minecraft:overworld');
		if (overworld) {
			overworld.getBlock(callback.data.x, callback.data.y, callback.data.z).set(DEPTHS_PORTAL_BLOCK, { up: 'false' });
			console.info(`[Depths Portal Fix] Portal Depths criado na Y=${callback.data.y} em (${callback.data.x}, ${callback.data.z})`);
		}
	});
});

// ============================================================
// PARTE 2: Corrigir retorno do Deeper Down para o Overworld
// ============================================================
// No código original (DeeperDownPortalBlock.java entityInside):
//   BlockPos portalPos = new BlockPos(pos.getX(), targetWorld.getMinBuildHeight(), pos.getZ());
//   // Cria portal no Overworld na Y=-256
//   // Teleporta entidade para portalPos.above(2) = Y=-254
//
// Nós detectamos quando o jogador chega do Deeper Down e:
// 1. Relocamos o jogador para Y=-62 (2 acima da bedrock em -64)
// 2. Removemos o portal errado em Y=-256
// 3. Colocamos o portal correto em Y=-64
// ============================================================

// Processar relocalização e detectar mudança de dimensão no tick do jogador
PlayerEvents.tick(event => {
	let player = event.player;
	let pData = player.persistentData;

	// 1. Checar flag de retorno pendente (agendado no tick anterior)
	if (pData.getBoolean('depths_return_pending')) {
		// Só processar se estiver no Overworld
		let dim = String(player.level.dimension);
		if (dim.indexOf('overworld') !== -1) {
			// Remover flag imediatamente para não repetir
			pData.putBoolean('depths_return_pending', false);

			let targetX = pData.getInt('depths_return_x');
			let targetZ = pData.getInt('depths_return_z');
			let server = event.server;
			let overworld = server.getLevel('minecraft:overworld');
			if (overworld) {
				// A. Remover portal errado na Y=-256 (criado pelo mod)
				overworld.getBlock(targetX, DEPTHS_MIN_BUILD, targetZ).set('minecraft:air');

				// B. Colocar portal correto na Y=-64 (bedrock real)
				overworld.getBlock(targetX, DEPTHS_BEDROCK_Y, targetZ).set(DEPTHS_PORTAL_BLOCK, { up: 'false' });

				// C. Garantir espaço para o jogador acima do portal (limpar bloco 3x3x3 acima do portal)
				for (let x = targetX - 1; x <= targetX + 1; x++) {
					for (let y = DEPTHS_BEDROCK_Y + 1; y <= DEPTHS_BEDROCK_Y + 3; y++) {
						for (let z = targetZ - 1; z <= targetZ + 1; z++) {
							overworld.getBlock(x, y, z).set('minecraft:air');
						}
					}
				}

				// D. Teleportar jogador para posição correta (2 blocos acima do portal, igual ao mod)
				player.teleportTo(
					'minecraft:overworld',
					targetX + 0.5,
					DEPTHS_RETURN_Y,
					targetZ + 0.5,
					player.yRot,
					player.xRot
				);

				// E. Dar slow falling para evitar dano de queda (5 segundos, amplificador 0, sem partículas)
				player.potionEffects.add('minecraft:slow_falling', 100, 0, true, false);

				console.info(`[Depths Portal Fix] ${player.username} relocado para Y=${DEPTHS_RETURN_Y} em (${targetX}, ${targetZ})`);
			}
		}
	}

	// 2. Detectar mudança de dimensão para agendar retorno do Deeper Down
	let currentDim = String(player.level.dimension);
	let lastDim = pData.getString('depths_last_dim');

	if (!lastDim) {
		pData.putString('depths_last_dim', currentDim);
	} else if (lastDim !== currentDim) {
		// Atualizar dimensão anterior
		pData.putString('depths_last_dim', currentDim);

		// Se veio do Deeper Down para o Overworld
		if (lastDim.indexOf(DEPTHS_DIMENSION) !== -1 && currentDim.indexOf('overworld') !== -1) {
			let px = Math.floor(player.x);
			let pz = Math.floor(player.z);

			pData.putBoolean('depths_return_pending', true);
			pData.putInt('depths_return_x', px);
			pData.putInt('depths_return_z', pz);

			console.info(`[Depths Portal Fix] ${player.username} retornou do Deeper Down (detecção via tick), relocalização agendada para o próximo tick`);
		}
	}
});

console.info('[Depths Portal Fix] Script carregado - Portal Depths funciona na Y=-64 (bedrock natural)');
