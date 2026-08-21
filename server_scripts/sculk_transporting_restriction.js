// Priority: 0
// File: kubejs/server_scripts/sculk_transporting_restriction.js
// Sculk Emitter: only allowed players can CRAFT (others can use/hold)
// Sculk Transmitter: only allowed players can CRAFT or HOLD in inventory

const ALLOWED_PLAYERS = {
    '_Myos_': true,
    'suikkj': true,
    'dupcdugamer': true
};

// Emitter: crafting only restriction
const CRAFT_ONLY_RESTRICTED = {
    'sculktransporting:sculk_emitter': true,
    'mem_sculkapocalypse:void_cleaner': true
};

// Transmitter: full restriction (craft + inventory)
const FULL_RESTRICTED = {
    'sculktransporting:sculk_transmitter': true,
    'mem_sculkapocalypse:void_amplifier': true
};

PlayerEvents.inventoryChanged(event => {
    let player = event.player;
    if (!player) return;
    if (player.isCreative()) return;

    let item = event.item;
    if (!item) return;

    let itemId = item.id;
    let username = player.username;

    // If allowed player, skip all checks
    if (ALLOWED_PLAYERS[username]) return;

    // TRANSMITTER: Full block â€” nobody else can even hold it
    if (FULL_RESTRICTED[itemId]) {
        event.item.count = 0;
        player.setStatusMessage(Text.of("Apenas Arquivista e Kali podem possuir este item!").red().bold());
        player.playSound('minecraft:block.note_block.bass', 1.0, 0.5);
        return;
    }

    // EMITTER: Only block crafting
    if (CRAFT_ONLY_RESTRICTED[itemId]) {
        try {
            let menu = player.openInventory;
            if (!menu) return;

            let menuType = menu.getClass().getName();
            let isCrafting = menuType.includes('CraftingMenu') ||
                menuType.includes('InventoryMenu') ||
                menuType.includes('crafting');

            if (!isCrafting) return;
        } catch (e) {
            return;
        }

        event.item.count = 0;
        player.setStatusMessage(Text.of("Apenas Arquivista e Kali podem fabricar este item!").red().bold());
        player.playSound('minecraft:block.note_block.bass', 1.0, 0.5);
    }
});

console.info('[Sculk Transporting] Loaded â€” emitter: craft-restricted / transmitter: fully restricted');
