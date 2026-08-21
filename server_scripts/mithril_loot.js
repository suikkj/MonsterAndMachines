// Priority: 0
// Mithril Ore - Drop imediato quando quebrado com picareta de diamante ou melhor

// Usar evento de bloco quebrado para drop instantÃ¢neo
BlockEvents.broken(event => {
    let block = event.block
    let blockId = block.id

    // Verifica se Ã© mithril ore
    if (blockId !== 'irons_spellbooks:mithril_ore' && blockId !== 'irons_spellbooks:deepslate_mithril_ore') {
        return
    }

    let player = event.player
    if (!player) return

    // Verifica a ferramenta
    let tool = player.mainHandItem
    if (!tool || tool.isEmpty()) return

    let toolId = tool.getId()

    // Aceita picareta de diamante ou netherite
    let isValidTool = toolId === 'minecraft:diamond_pickaxe' ||
        toolId === 'minecraft:netherite_pickaxe' ||
        toolId.includes('diamond_pickaxe') ||
        toolId.includes('netherite_pickaxe')

    if (isValidTool) {
        // Dropa o minÃ©rio imediatamente
        block.popItem('irons_spellbooks:raw_mithril')
    }
})

console.info('[Mithril Loot] Configured: instant drop with diamond/netherite pickaxe')
