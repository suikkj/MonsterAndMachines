// ============================================================================
//  quest_locked_crafting.js  —  KubeJS 2101 (NeoForge 1.21.1)
//  Crafting bloqueado por progresso em FTB Quests
//
//  REGRA: um item de mod só pode ser CRAFTADO quando o jogador desbloqueou
//  (a quest ficou visível) a quest cujo objetivo é entregar esse mesmo item.
//  Não é preciso COMPLETAR a quest — basta desbloqueá-la (senão seria um loop
//  impossível de entregar o item).
//
//  - Itens do namespace minecraft: NÃO são bloqueados.
//  - Foco: quests das trilhas engenheiro / mago / guerreiro.
//  - Não bloqueia loot/comando (só o ato de craftar).
//  - Mensagem de bloqueio: apenas no chat.
//  - Cache de permissão por jogador, recalculado a cada 2s (40 ticks).
//
//  DEPENDÊNCIAS: FTB Quests (2101.1.x) + ftb-xmod-compat (binding KubeJS).
// ============================================================================

// ============================================================================
//  1) MAPA DE GATING:  item_travado -> id_hex_da_quest_que_o_entrega
//     (gerado a partir das quests atuais do servidor)
// ============================================================================
const QUEST_GATES = {
        'ars_nouveau:alteration_table': '29C8DA6AB62E06A3',
        'ars_nouveau:apprentice_spell_book': '778CB703712BCCD9',
        'ars_nouveau:arcane_core': '7A010FEF305C5109',
        'ars_nouveau:arcane_pedestal': '5A9CE15749E5D019',
        'ars_nouveau:arcanist_boots': '126C5E8D6D89060A',
        'ars_nouveau:arcanist_hood': '126C5E8D6D89060A',
        'ars_nouveau:arcanist_leggings': '126C5E8D6D89060A',
        'ars_nouveau:arcanist_robes': '126C5E8D6D89060A',
        'ars_nouveau:battlemage_boots': '0C697CA67F0CE0C9',
        'ars_nouveau:battlemage_hood': '0C697CA67F0CE0C9',
        'ars_nouveau:battlemage_leggings': '0C697CA67F0CE0C9',
        'ars_nouveau:battlemage_robes': '0C697CA67F0CE0C9',
        'ars_nouveau:blank_thread': '29C8DA6AB62E06A3',
        'ars_nouveau:dowsing_rod': '7ADB2ED7F4D9FD84',
        'ars_nouveau:enchanting_apparatus': '7A010FEF305C5109',
        'ars_nouveau:imbuement_chamber': '4A873E74833611EC',
        'ars_nouveau:magebloom_crop': '3900A9A2ECB1D3A2',
        'ars_nouveau:novice_spell_book': '75D26FBBF5811AFC',
        'ars_nouveau:red_archwood_log': '18FF047AE6550B65',
        'ars_nouveau:scribes_table': '3F9C9F557D11B686',
        'ars_nouveau:sorcerer_boots': '2ED4893CA6D8DB03',
        'ars_nouveau:sorcerer_hood': '2ED4893CA6D8DB03',
        'ars_nouveau:sorcerer_leggings': '2ED4893CA6D8DB03',
        'ars_nouveau:sorcerer_robes': '2ED4893CA6D8DB03',
        'ars_nouveau:source_gem': '73A8B81BCE0DB385',
        'ars_nouveau:source_jar': '18FF047AE6550B65',
        'ars_nouveau:volcanic_sourcelink': '18FF047AE6550B65',
        'block_factorys_bosses:ice_gauntlet': '2163E0A43929C4C9',
        'block_factorys_bosses:knight_boots': '5C419C70EEB7FF8C',
        'block_factorys_bosses:knight_chestplate': '5C419C70EEB7FF8C',
        'block_factorys_bosses:knight_helmet': '5C419C70EEB7FF8C',
        'block_factorys_bosses:knight_leggings': '5C419C70EEB7FF8C',
        'block_factorys_bosses:yeti_spawn_egg': '28A60334FD8F04C3',
        'cataclysm:abyss_eye': '170546ED0E587671',
        'cataclysm:abyssal_sacrifice': '170546ED0E587671',
        'cataclysm:desert_eye': '382962B39E2D4CC7',
        'cataclysm:mech_eye': '15CE92ACA64DB0A7',
        'cataclysm:sticky_gloves': '382962B39E2D4CC7',
        'cataclysm:storm_eye': '5687C3C151B78566',
        'create:andesite_casing': '73C4635E4EDC4D4E',
        'create:andesite_scaffolding': '731FE5B4FC1E6D38',
        'create:basin': '341716B8A5685E10',
        'create:brass_casing': '5C9BB2FBA82B9952',
        'create:brass_ingot': '0DB53E9F349454C2',
        'create:cardboard_boots': '49B5B326035ED365',
        'create:cardboard_chestplate': '49B5B326035ED365',
        'create:cardboard_helmet': '49B5B326035ED365',
        'create:cardboard_leggings': '49B5B326035ED365',
        'create:cardboard_sword': '49B5B326035ED365',
        'create:cart_assembler': '5C2F161E679DEF4D',
        'create:cogwheel': '3E79942CE2344294',
        'create:controller_rail': '5C2F161E679DEF4D',
        'create:deployer': '2C1FB11A91F633BC',
        'create:depot': '45601948B91E6CCB',
        'create:extendo_grip': '3E049B420B320FF7',
        'create:fluid_pipe': '731FE5B4FC1E6D38',
        'create:fluid_tank': '3612BE384C17084C',
        'create:gearbox': '45601948B91E6CCB',
        'create:large_cogwheel': '3E79942CE2344294',
        'create:large_water_wheel': '45601948B91E6CCB',
        'create:mechanical_crafter': '7BEDBFD13BF166F6',
        'create:mechanical_drill': '5C2F161E679DEF4D',
        'create:mechanical_mixer': '341716B8A5685E10',
        'create:mechanical_plough': '5C2F161E679DEF4D',
        'create:mechanical_press': '45601948B91E6CCB',
        'create:metal_girder': '731FE5B4FC1E6D38',
        'create:potato_cannon': '2FF0FB35DDCE7F97',
        'create:rotation_speed_controller': '7BEDBFD13BF166F6',
        'create:shaft': '3612BE384C17084C',
        'create:speedometer': '4ED883B217560E28',
        'create:steam_engine': '3612BE384C17084C',
        'create:stressometer': '4ED883B217560E28',
        'create:super_glue': '6D7D86AA100FE8C6',
        'create:vertical_gearbox': '45601948B91E6CCB',
        'create:wand_of_symmetry': '15406F3937F9DA86',
        'create:water_wheel': '3E79942CE2344294',
        'create:white_sail': '6D7D86AA100FE8C6',
        'create:windmill_bearing': '6D7D86AA100FE8C6',
        'create:zinc_block': '731FE5B4FC1E6D38',
        'create_hypertube:hypertube': '3F04085F680A4D2B',
        'create_hypertube:hypertube_accelerator': '3F04085F680A4D2B',
        'create_hypertube:hypertube_entrance': '3F04085F680A4D2B',
        'create_new_age:advanced_motor': '3C5922FA254C1E15',
        'create_new_age:advanced_motor_extension': '5138D010D4E37714',
        'create_new_age:advanced_solar_heating_plate': '3612BE384C17084C',
        'create_new_age:basic_motor': '7711C7D44E788C62',
        'create_new_age:basic_solar_heating_plate': '24424B49574D260A',
        'create_new_age:carbon_brushes': '7711C7D44E788C62',
        'create_new_age:electrical_connector': '7711C7D44E788C62',
        'create_new_age:fluxuated_magnetite': '5138D010D4E37714',
        'create_new_age:generator_coil': '7711C7D44E788C62',
        'create_new_age:heat_pipe': '24424B49574D260A',
        'create_new_age:heat_pump': '3612BE384C17084C',
        'create_new_age:heater': '3612BE384C17084C',
        'create_new_age:layered_magnet': '3C5922FA254C1E15',
        'create_new_age:magnetite_block': '7711C7D44E788C62',
        'create_new_age:overcharged_diamond_wire': '5138D010D4E37714',
        'create_new_age:overcharged_golden_wire': '3C5922FA254C1E15',
        'create_new_age:overcharged_iron_wire': '5AC0107597A59018',
        'create_new_age:redstone_magnet': '5AC0107597A59018',
        'create_new_age:reinforced_motor': '5138D010D4E37714',
        'create_new_age:stirling_engine': '24424B49574D260A',
        'createdieselgenerators:basin_lid': '3A72F871FF07EC7B',
        'createdieselgenerators:burner': '785CFC2FB70DE458',
        'createdieselgenerators:diesel_engine': '7C2DB45BFFC05E66',
        'createdieselgenerators:distillation_controller': '4DD02F4C0C3E1CAA',
        'createdieselgenerators:engine_silencer': '7C2DB45BFFC05E66',
        'createdieselgenerators:engine_turbocharger': '7C2DB45BFFC05E66',
        'createdieselgenerators:huge_diesel_engine': '43460F30C9842126',
        'createdieselgenerators:large_diesel_engine': '1D9BD27B2A4B2627',
        'createdieselgenerators:pumpjack_bearing': '731FE5B4FC1E6D38',
        'createdieselgenerators:pumpjack_crank': '731FE5B4FC1E6D38',
        'createdieselgenerators:pumpjack_head': '731FE5B4FC1E6D38',
        'createdieselgenerators:pumpjack_hole': '731FE5B4FC1E6D38',
        'creategoggles:goggle_diamond_helmet': '3F279A73E53871C4',
        'createnuclear:anti_radiation_boots': '2D5A619180803915',
        'createnuclear:yellow_anti_radiation_chestplate': '2D5A619180803915',
        'createnuclear:yellow_anti_radiation_helmet': '2D5A619180803915',
        'createnuclear:yellow_anti_radiation_leggings': '2D5A619180803915',
        'createoreexcavation:vein_finder': '3F279A73E53871C4',
        'cyberspace:terminal': '3B2EF543562FAE2A',
        'cyberspace:virtual_machine_casing': '7F7962941AE1C511',
        'cyberspace:virtual_machine_core': '7F7962941AE1C511',
        'deeperdarker:heart_of_the_deep': '6E474A41C27E0970',
        'deeperdarker:warden_boots': '10FFC46F6AE1E9A6',
        'deeperdarker:warden_chestplate': '10FFC46F6AE1E9A6',
        'deeperdarker:warden_helmet': '10FFC46F6AE1E9A6',
        'deeperdarker:warden_leggings': '10FFC46F6AE1E9A6',
        'discerning_the_eldritch:devourer_awakened': '10FFC46F6AE1E9A6',
        'disenchanting_table:disenchanting_table': '3587E56F50EF562D',
        'enchantinginfuser:advanced_enchanting_infuser': '6F5F191CCCB112B3',
        'enchantinginfuser:enchanting_infuser': '1E85356ED0C79D9C',
        'fdbosses:chesed_trophy': '20B3FFD332A707D2',
        'fdbosses:eye_of_malkuth': '46CDD729329CCAE6',
        'fdbosses:malkuth_trophy': '10E8DE3B5F7BACBA',
        'ftbquests:missing_item': '422FF9BC40BF1300',
        'immersive_aircraft:biplane': '082B87D9A513747E',
        'immersive_aircraft:gyrodyne': '58F344ACF982BFEC',
        'immersive_armors:steampunk_boots': '68A8F6A90B18A669',
        'immersive_armors:steampunk_chestplate': '68A8F6A90B18A669',
        'immersive_armors:steampunk_helmet': '68A8F6A90B18A669',
        'immersive_armors:steampunk_leggings': '68A8F6A90B18A669',
        'immersiveengineering:armor_faraday_boots': '4E3464CD3EFBAB27',
        'immersiveengineering:armor_faraday_chestplate': '4E3464CD3EFBAB27',
        'immersiveengineering:armor_faraday_helmet': '4E3464CD3EFBAB27',
        'immersiveengineering:armor_faraday_leggings': '4E3464CD3EFBAB27',
        'immersiveengineering:blastbrick': '54146588EC313FE6',
        'immersiveengineering:blastbrick_reinforced': '0AF3CECDAE5541F7',
        'immersiveengineering:capacitor_hv': '522C0FA9254657C2',
        'immersiveengineering:cloche': '040D0A848D045F18',
        'immersiveengineering:coil_mv': '522C0FA9254657C2',
        'immersiveengineering:cokebrick': '36C10AA4DDFD07D9',
        'immersiveengineering:component_electronic_adv': '522C0FA9254657C2',
        'immersiveengineering:conveyor_basic': '58FECC3A89BA31BA',
        'immersiveengineering:fluid_pump': '58FECC3A89BA31BA',
        'immersiveengineering:heavy_engineering': '0AF3CECDAE5541F7',
        'immersiveengineering:ingot_steel': '522C0FA9254657C2',
        'immersiveengineering:light_engineering': '0AF3CECDAE5541F7',
        'immersiveengineering:railgun': '2B8BD742CA3DB2BB',
        'immersiveengineering:rs_engineering': '0AF3CECDAE5541F7',
        'immersiveengineering:sheetmetal_iron': '58FECC3A89BA31BA',
        'immersiveengineering:sheetmetal_steel': '0AF3CECDAE5541F7',
        'immersiveengineering:slab_sheetmetal_steel': '0AF3CECDAE5541F7',
        'immersiveengineering:steel_fence': '608CB0C810B65F37',
        'immersiveengineering:steel_scaffolding_standard': '0AF3CECDAE5541F7',
        'immersiveengineering:storage_steel': '0AF3CECDAE5541F7',
        'immersiveengineering:voltmeter': '4ED883B217560E28',
        'immersiveengineering:wooden_grip': '522C0FA9254657C2',
        'irons_spellbooks:alchemist_cauldron': '133B4F2403B893EA',
        'irons_spellbooks:arcane_anvil': '4B90BD3AAF1264F8',
        'irons_spellbooks:blood_vial': '7B1B44B0A15437C5',
        'irons_spellbooks:diamond_spell_book': '1527F5A9BA002083',
        'irons_spellbooks:divine_pearl': '096966392AB5F021',
        'irons_spellbooks:evasion_elixir': '0D83B47ED8908D13',
        'irons_spellbooks:gold_spell_book': '4FCE2D2F48A6C0D0',
        'irons_spellbooks:greater_evasion_elixir': '40252B07A4F1A754',
        'irons_spellbooks:greater_invisibility_elixir': '005133BD1D8260A0',
        'irons_spellbooks:greater_oakskin_elixir': '18D0CDE167FB82F8',
        'irons_spellbooks:inscription_table': '3F9C9F557D11B686',
        'irons_spellbooks:invisibility_elixir': '67E06C57C9751BAF',
        'irons_spellbooks:iron_spell_book': '54FD47A201E3A42A',
        'irons_spellbooks:lightning_bottle': '1A4DBDF3FB0F5A92',
        'irons_spellbooks:magic_cloth': '3CF1768AC9512C28',
        'irons_spellbooks:netherite_spell_book': '6E474A41C27E0970',
        'irons_spellbooks:oakskin_elixir': '0F1EF6511A0916DF',
        'irons_spellbooks:pumpkin_boots': '702C07382615D730',
        'irons_spellbooks:pumpkin_chestplate': '702C07382615D730',
        'irons_spellbooks:pumpkin_helmet': '702C07382615D730',
        'irons_spellbooks:pumpkin_leggings': '702C07382615D730',
        'irons_spellbooks:ruined_book': '43C497DEBF724E46',
        'irons_spellbooks:scroll_forge': '3365DF943A086AD8',
        'irons_spellbooks:wizard_boots': '6D85AEEFCD9FAA36',
        'irons_spellbooks:wizard_chestplate': '6D85AEEFCD9FAA36',
        'irons_spellbooks:wizard_helmet': '6D85AEEFCD9FAA36',
        'irons_spellbooks:wizard_leggings': '6D85AEEFCD9FAA36',
        'iss_magicfromtheeast:bottle_of_souls': '647C75175105739B',
        'iss_magicfromtheeast:yin_yang_core': '5DC7AE12A30B5A64',
        'knightlib:empty_grail': '72709FB2B59CBAFF',
        'knightlib:great_chalice': '72709FB2B59CBAFF',
        'knightlib:great_essence': '0B439176A6FD8379',
        'knightlib:small_essence': '72709FB2B59CBAFF',
        'man_of_many_planes:scarlet_biplane': '4322829E037C2E5E',
        'pastel:creative_ink_assortment': '08DB9DE2DEF13C3F',
        'pipez:energy_pipe': '733820D35ECCEE1E',
        'pneumaticcraft:creative_upgrade': '7DE923A89DE4310A',
        'securitycraft:keypad': '4246490B253A0198',
        'securitycraft:keypad_barrel': '4246490B253A0198',
        'securitycraft:keypad_blast_furnace': '4246490B253A0198',
        'securitycraft:keypad_chest': '4246490B253A0198',
        'securitycraft:keypad_furnace': '4246490B253A0198',
        'securitycraft:keypad_smoker': '4246490B253A0198',
        'securitycraft:universal_block_reinforcer_lvl1': '0FD8C47DB603AFA4',
        'securitycraft:universal_block_remover': '0FD8C47DB603AFA4',
        'tempad:creative_chronometer': '7FDE81CC55CA581F',};

// ============================================================================
//  2) CONFIG
// ============================================================================
const CACHE_DURATION_TICKS = 40;   // 2 segundos (20 ticks/s)
const ENABLED = true;              // mude para false para desativar tudo

// ============================================================================
//  3) ACESSO AO FTB QUESTS (via Java.loadClass)
//     API verificada no jar ftb-quests 2101.1.24 do servidor real
// ============================================================================
const TeamData       = Java.loadClass('dev.ftb.mods.ftbquests.quest.TeamData');
const ServerQuestFile= Java.loadClass('dev.ftb.mods.ftbquests.quest.ServerQuestFile');

// Cache do arquivo de quests (resolvido uma vez)
let questFileRef = null;
function getQuestFile() {
    if (questFileRef !== null) return questFileRef;
    try {
        const opt = ServerQuestFile.getInstance();
        if (opt && opt.isPresent()) {
            questFileRef = opt.get();
            return questFileRef;
        }
    } catch (e) { console.error('[QuestLock] Falha ao obter ServerQuestFile: ' + e); }
    return null;
}

// Converte o id hex da quest (ex: "73C4635E4EDC4D4E") para o objeto Quest
const questObjCache = {};   // hex -> Quest object
function getQuestObject(hex) {
    if (questObjCache[hex] !== undefined) return questObjCache[hex];
    const file = getQuestFile();
    if (!file) { questObjCache[hex] = null; return null; }
    try {
        const id = java.lang.Long.parseLong(hex, 16);
        const q = file.getQuest(id);
        questObjCache[hex] = q;
        return q;
    } catch (e) {
        questObjCache[hex] = null;
        return null;
    }
}

// A quest está VISÍVEL (desbloqueada) para o jogador?
function isQuestUnlocked(player, hex) {
    const q = getQuestObject(hex);
    if (!q) return true; // se não consegui resolver, não bloqueia (fail-open)
    try {
        const td = TeamData.get(player);
        if (!td) return true;
        return td.isVisible(q);
    } catch (e) {
        return true;
    }
}

// ============================================================================
//  4) CACHE DE PERMISSÃO POR JOGADOR (recalculado a cada 2s)
//     unlockCache[uuid][hex] = { value: bool, tick: nº do tick em que foi calculado }
// ============================================================================
const unlockCache = {};
const cacheResetTick = {};   // uuid -> tick do último reset global

function cachedIsUnlocked(player, hex, currentTick) {
    const uuid = player.getUuid ? player.getUuid().toString() : String(player.getId());
    if (!cacheResetTick[uuid] || currentTick - cacheResetTick[uuid] >= CACHE_DURATION_TICKS) {
        cacheResetTick[uuid] = currentTick;
        if (!unlockCache[uuid]) unlockCache[uuid] = {};
    }
    const c = unlockCache[uuid][hex];
    if (c && currentTick - c.tick < CACHE_DURATION_TICKS) {
        return c.value;
    }
    const value = isQuestUnlocked(player, hex);
    unlockCache[uuid][hex] = { value: value, tick: currentTick };
    return value;
}

// ============================================================================
//  5) NOME LEGÍVEL DO ITEM (fallback para mensagem)
// ============================================================================
function friendlyItemName(id) {
    // tenta nome registrado do item; fallback: capitaliza o path
    try {
        const item = Item.of(id);
        if (item && item.getDisplayName().getString) {
            const nm = item.getDisplayName().getString();
            if (nm && nm.length > 0) return nm;
        }
    } catch (e) {}
    const path = id.split(':').pop().replace(/_/g, ' ');
    return path.charAt(0).toUpperCase() + path.slice(1);
}

// ============================================================================
//  6) BLOQUEIO DE CRAFT
// ============================================================================
ItemEvents.crafted(event => {
    if (!ENABLED) return;
    const server = event.server;
    const currentTick = server.tickCount;

    const stack = event.item;
    if (!stack) return;
    let id = null;
    try { id = stack.id ? String(stack.id) : stack.getId().toString(); }
    catch (e) { return; }

    const questHex = QUEST_GATES[id];
    if (!questHex) return; // item não é travado

    const player = event.player || event.entity;
    if (!player) return;

    if (cachedIsUnlocked(player, questHex, currentTick)) return; // liberado

    // BLOQUEADO: cancela o craft
    try { event.cancel(); } catch (e) {}

    // Mensagem no chat
    const itemName = friendlyItemName(id);
    player.tell('§c\u2716 Item bloqueado§r §8\u00bb§r §f' + itemName);
    player.tell('§7Complete as quests anteriores da trilha para desbloquear este craft.§r');
    player.tell('§7[Quest: §e' + questHex + '§7]§r');
});

// ============================================================================
//  7) BOOT LOG
// ============================================================================
console.info('[QuestLock] quest_locked_crafting.js carregado. ' + Object.keys(QUEST_GATES).length + ' itens travados por quest.');
