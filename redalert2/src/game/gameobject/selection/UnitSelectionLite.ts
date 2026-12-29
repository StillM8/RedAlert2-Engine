import { isNpatchDyingInfantry } from "@/extensions/npatch/DyingInfantrySelection";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import { GameObject } from '../GameObject';
export class UnitSelectionLite {
    private player: any;
    private selectedUnits: Set<GameObject>;
    constructor(player: any) {
        this.player = player;
        this.selectedUnits = new Set();
    }
    private edition?: NpatchEdition;
    update(units: GameObject[], edition?: NpatchEdition): void {
        this.edition = edition;
        if (edition === "extended-169") units = units.filter(unit => !isNpatchDyingInfantry(edition,unit));
        const enemyUnit = [...units].reverse().find(unit => unit.owner !== this.player);
        if (enemyUnit) {
            units = [enemyUnit];
        }
        this.selectedUnits.clear();
        for (const unit of units) {
            if (unit.rules.selectable) {
                this.selectedUnits.add(unit);
            }
        }
    }
    /** Raw order-context membership, including its original insertion order.
     * The later order admission and isSelected checks still own filtering. */
    getOrderedUnitIds(): number[] {
        return [...this.selectedUnits].map(unit => unit.id);
    }
    getSelectedUnits(): GameObject[] {
        return [...this.selectedUnits].filter(unit => !unit.isDestroyed && !unit.isCrashing);
    }
    isSelected(unit: GameObject): boolean {
        return this.selectedUnits.has(unit) && !isNpatchDyingInfantry(this.edition,unit);
    }
}
