ServerEvents.recipes(event => {
    console.log("Scanning for broken sequenced assembly recipes...");
    event.forEachRecipe({ type: 'create:sequenced_assembly' }, recipe => {
        try {
            let json = recipe.json;
            if (json && json.has('sequence')) {
                let sequence = json.get('sequence');
                if (sequence && sequence.isJsonArray()) {
                    let arr = sequence.getAsJsonArray();
                    let bad = false;
                    for (let i = 0; i < arr.size(); i++) {
                        let step = arr.get(i).getAsJsonObject();
                        if (!step.has('ingredients')) {
                            bad = true;
                            break;
                        }
                        let ings = step.get('ingredients');
                        if (ings.isJsonArray() && ings.getAsJsonArray().size() == 0) {
                            bad = true;
                            break;
                        }
                    }
                    if (bad) {
                        console.log("FOUND BROKEN SEQUENCED ASSEMBLY: " + recipe.getId());
                        event.remove({ id: recipe.getId() });
                    }
                } else if (!sequence) {
                    console.log("FOUND BROKEN SEQUENCED ASSEMBLY (no sequence): " + recipe.getId());
                    event.remove({ id: recipe.getId() });
                }
            }
        } catch (e) {
            console.log("Error checking recipe: " + recipe.getId() + " - " + e);
        }
    });
    console.log("Finished scanning sequenced assemblies.");
});
