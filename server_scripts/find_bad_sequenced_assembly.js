// ============================================================================
//  find_bad_sequenced_assembly.js   â€”  KubeJS server script (1.21.1 / KubeJS 2101)
//  Diagnoses the Create 6.0.10 crash:
//    IndexOutOfBoundsException: Index 0 out of bounds for length 0
//    at SequencedRecipe.initFromSequencedAssembly(SequencedRecipe.java:49)
//
//  WHY THIS WORKS: ServerEvents.recipes runs BEFORE vanilla RecipeManager
//  parses the JSON, i.e. before the crash. Anything logged here is visible in
//  latest.log even though the server dies moments later.
//
//  Create 6.0 routes each entry of a sequence step's "ingredients" array
//  through Codec.either(SIZED_FLUID_INGREDIENT, Ingredient.CODEC).
//  Only the RIGHT (item) side lands in the NonNullList that
//  initFromSequencedAssembly does .set(0, ...) on. A step whose entries ALL
//  land on the fluid side => empty list => index 0 out of bounds.
// ============================================================================

// Set to a namespace string (e.g. 'create_optical') to delete that mod's
// sequenced assemblies for a bisect run. null = diagnose only.
const REMOVE_NAMESPACE = null;
// Set true to nuke ALL sequenced assemblies (confirms the crash family).
const REMOVE_ALL = false;

ServerEvents.recipes(event => {
    let log = s => console.log('[SEQASM] ' + s);
    log('==== scanning create:sequenced_assembly recipes ====');

    let perNamespace = {};
    let total = 0;
    let flagged = [];

    // does this ingredients[] entry land on the ITEM side of the either?
    function isItemSide(e) {
        if (!e || !e.isJsonObject()) return true; // strings/arrays => item ingredient
        let o = e.getAsJsonObject();
        // legacy Create fluid forms (FluidIngredientOld): type=fluid_stack|fluid_tag
        if (o.has('type')) {
            let t = o.get('type').getAsString();
            if (t === 'fluid_stack' || t === 'fluid_tag') return false;
            // NeoForge fluid ingredient types are only tried when "type" is present.
            // A neoforge:* typed entry with no item-ish key can be swallowed as fluid.
            if (t.indexOf('neoforge:') === 0) {
                if (o.has('fluid') || o.has('amount')) return false;
                if (o.has('children')) {
                    // compound: fluid side wins only if EVERY child is fluid-parseable
                    let arr = o.get('children').getAsJsonArray();
                    let allFluidish = arr.size() > 0;
                    for (let i = 0; i < arr.size(); i++) {
                        let c = arr.get(i);
                        if (!c.isJsonObject() || c.getAsJsonObject().has('item')) { allFluidish = false; break; }
                    }
                    if (allFluidish) return false;
                }
            }
        }
        if (o.has('fluid') || o.has('fluid_tag')) return false;
        return true;
    }

    event.forEachRecipe({ type: 'create:sequenced_assembly' }, recipe => {
        let id = String(recipe.getId());
        let ns = id.split(':')[0];
        perNamespace[ns] = (perNamespace[ns] || 0) + 1;
        total++;

        try {
            let json = recipe.json;
            if (!json || !json.has('sequence')) { flagged.push(id + '  (NO sequence field)'); return; }
            let seq = json.get('sequence');
            if (!seq.isJsonArray() || seq.getAsJsonArray().size() === 0) {
                flagged.push(id + '  (EMPTY sequence)'); return;
            }
            let arr = seq.getAsJsonArray();
            for (let i = 0; i < arr.size(); i++) {
                let step = arr.get(i).getAsJsonObject();
                let stype = step.has('type') ? step.get('type').getAsString() : '?';
                if (!step.has('ingredients')) {
                    flagged.push(id + '  step' + i + ' (' + stype + ') MISSING ingredients'); continue;
                }
                let ings = step.get('ingredients');
                if (!ings.isJsonArray()) {
                    flagged.push(id + '  step' + i + ' (' + stype + ') ingredients not an array'); continue;
                }
                let ia = ings.getAsJsonArray();
                let items = 0;
                for (let k = 0; k < ia.size(); k++) if (isItemSide(ia.get(k))) items++;
                if (items === 0) {
                    flagged.push(id + '  step' + i + ' (' + stype + ') ZERO ITEM-SIDE INGREDIENTS -> '
                        + ings.toString());
                    event.remove({ id: recipe.getId() });
                }
            }
        } catch (e) {
            flagged.push(id + '  (inspect error: ' + e + ')');
        }

        if (REMOVE_ALL || (REMOVE_NAMESPACE && ns === REMOVE_NAMESPACE)) {
            event.remove({ id: recipe.getId() });
        }
    });

    log('total sequenced_assembly recipes: ' + total);
    log('--- per namespace (use these for a bisect) ---');
    Object.keys(perNamespace).sort().forEach(k => log('   ' + k + ' = ' + perNamespace[k]));
    log('--- SUSPECTS (' + flagged.length + ') ---');
    if (flagged.length === 0) log('   none detected by static inspection');
    flagged.forEach(f => log('   !! ' + f));
    log('==== scan complete ====');
});
