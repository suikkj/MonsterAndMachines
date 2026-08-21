// Priority: 0
// Adiciona bedrock Ã  tag de minerÃ¡vel por picareta
// NecessÃ¡rio para que picaretas acelerem a quebra da bedrock

ServerEvents.tags('block', event => {
	event.add('minecraft:mineable/pickaxe', 'minecraft:bedrock')
	event.add('minecraft:needs_diamond_tool', 'minecraft:bedrock')
})

console.info('[Bedrock Tags] Bedrock adicionada Ã s tags: mineable/pickaxe, needs_diamond_tool')
