// Priority: 0
// File: kubejs/server_scripts/fix_missing_mod_recipes.js
// Remove receitas que causam crash IndexOutOfBoundsException no Create
// pois referenciam itens de mods não instalados (twilightforest, oritech, arsdelight, archwood_good)
// Sem esse script o servidor falha com: "Failed to load datapacks, can't proceed with server load"

ServerEvents.recipes(event => {

    // === createoritechcompat ===
    // Usa oritech:biomass e oritech:fluxite/platinum_nugget que não existem
    event.remove({ id: 'createoritechcompat:crushing/biomass' });
    event.remove({ id: 'createoritechcompat:crushing/biomass_from_packed_wheat' });
    event.remove({ id: 'createoritechcompat:splashing/crushed_raw_planitnum' });

    // === delightfulcreators - twilightforest compat ===
    // Usa twilightforest:firefly e twilightforest:raw_meef que não existem
    event.remove({ id: 'delightfulcreators:cooking_fallback/dungeonsdelight/integration/twilightforest/cooking/misc/meef_wellington' });

    // === letsdocompat - arsdelight compat ===
    // Usa arsdelight:neutralized_lightchee_jam e archwood_good:lightchee_pod que não existem
    event.remove({ id: 'letsdocompat:farm_and_charm/cooking/neutralized_lightchee_jam' });

    // === Receitas com item ID inválido (cataclysm_rise) ===
    // Formato de item antigo {"item":"mod:id"} ao invés de {"id":"mod:id"}
    event.remove({ id: 'cataclysm_rise:knight_eye' });

    // === shieldexp - item não registrado ===
    event.remove({ id: 'shieldexp:griefer_shield' });

    console.info('[fix_missing_mod_recipes] Receitas problemáticas removidas - servidor deve carregar sem crash fatal.');
});
