// Priority: 0
// Torna a bedrock quebrÃ¡vel
// destroySpeed = 300 (obsidian = 50 para comparaÃ§Ã£o)
//
// Tempos aproximados:
// Picareta de netherite (sem encantamentos):  ~15 minutos
// Picareta de diamante (sem encantamentos):   ~18 minutos
// Netherite + EficiÃªncia V:                   ~2.5 minutos
// Netherite + EficiÃªncia V + Pressa II:       ~1.5 minutos
// Sem ferramenta adequada:                    ImpossÃ­vel (requiresTool = true)

BlockEvents.modification(event => {
	event.modify('minecraft:bedrock', block => {
		block.destroySpeed = 300.0          // 6x mais duro que obsidiana (50)
		block.explosionResistance = 3600000.0  // MantÃ©m resistÃªncia alta a explosÃµes
		block.requiresTool = true           // Requer picareta para minerar
	})
})

console.info('[Bedrock Breakable] Bedrock configurada: destroySpeed=300, requer picareta')
