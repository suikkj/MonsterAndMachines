// ============================================
// Brass Block - Create Compacting Recipe
// Ensures brass_block can be crafted via Create's
// mechanical press + basin (compacting)
// ============================================

ServerEvents.recipes(event => {
    // Create Compacting: 9 Brass Ingots -> Brass Block
    event.recipes.create.compacting(
        'create:brass_block',
        ['9x create:brass_ingot']
    ).id('kubejs:brass_block_compacting')
})
