// Priority: 0
// File: kubejs/server_scripts/gaoler_spells.js
// Adiciona spellcasting ao Gaoler usando EntityJS + KubeJS Iron's Spells
// Requer: entityjs, irons_spellbooks, irons_spells_js

const GS_WizardAttackGoal = Java.loadClass('io.redspace.ironsspellbooks.entity.mobs.goals.WizardAttackGoal')

const g_loadedSpells = [];
const g_skippedSpells = [];

var g_safeSpellOf = (spellId, spellName) => {
    try {
        let spell = Spell.of(spellId);
        if (spell == null) {
            g_skippedSpells.push(`${spellName} (${spellId})`);
            return null;
        }
        g_loadedSpells.push(spellName);
        return spell;
    } catch (e) {
        g_skippedSpells.push(`${spellName} (${spellId})`);
        return null;
    }
}

const G_ATTACK_SPELL_DEFINITIONS = [
    { id: 'irons_spellbooks:eldritch_blast', name: 'Eldritch Blast' },
    { id: 'irons_spellbooks:void_tentacles', name: 'Void Tentacles' },
    { id: 'irons_spellbooks:sculk_tentacles', name: 'Sculk Tentacles' },
    { id: 'irons_spellbooks:wither_skull', name: 'Wither Skull' },
    { id: 'irons_spellbooks:sonic_boom', name: 'Sonic Boom' },
    { id: 'irons_spellbooks:fang_strike', name: 'Fang Strike' },
    { id: 'irons_spellbooks:devour', name: 'Devour' },
];

const G_DEFENSE_SPELL_DEFINITIONS = [
    { id: 'irons_spellbooks:abyssal_shroud', name: 'Abyssal Shroud' },
    { id: 'irons_spellbooks:root', name: 'Root' },
    { id: 'irons_spellbooks:slow', name: 'Slow' },
];

const G_MOVEMENT_SPELL_DEFINITIONS = [
    { id: 'irons_spellbooks:blood_step', name: 'Blood Step' },
];

const G_SUPPORT_SPELL_DEFINITIONS = [];

const GAOLER_ATTACK_SPELLS = G_ATTACK_SPELL_DEFINITIONS
    .map(s => g_safeSpellOf(s.id, s.name))
    .filter(s => s != null);

const GAOLER_DEFENSE_SPELLS = G_DEFENSE_SPELL_DEFINITIONS
    .map(s => g_safeSpellOf(s.id, s.name))
    .filter(s => s != null);

const GAOLER_MOVEMENT_SPELLS = G_MOVEMENT_SPELL_DEFINITIONS
    .map(s => g_safeSpellOf(s.id, s.name))
    .filter(s => s != null);

const GAOLER_SUPPORT_SPELLS = G_SUPPORT_SPELL_DEFINITIONS
    .map(s => g_safeSpellOf(s.id, s.name))
    .filter(s => s != null);

// ============ REGISTRAR GOAL SELECTOR ============
EntityJSEvents.addGoalSelectors('discerning_the_eldritch:gaoler', event => {
    event.arbitraryGoal(1, entity => {
        // Multiplicador de velocidade 1.2, tempo de cast 80 ticks (4 segundos) -> Mais rápido que warden
        return new GS_WizardAttackGoal(entity, 1.2, 80)
            .setSpells(
                GAOLER_ATTACK_SPELLS,
                GAOLER_DEFENSE_SPELLS,
                GAOLER_MOVEMENT_SPELLS,
                GAOLER_SUPPORT_SPELLS
            )
    })
})

if (g_loadedSpells.length > 0) {
    console.info(`[Gaoler Spells] Carregado com sucesso: ${g_loadedSpells.join(', ')}`);
}
