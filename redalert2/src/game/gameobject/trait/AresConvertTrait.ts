import { NotifyTick } from "./interface/NotifyTick";
import { GameSpeed } from "@/game/GameSpeed";
import { LandType } from "@/game/type/LandType";
import { ObjectType } from "@/engine/type/ObjectType";

/**
 * Ares/Antares type conversion.
 *
 * A type may name another type it turns into:
 *
 * - `Convert.Water` — while the unit is over water.
 * - `Convert.Land` — while the unit is over land.
 * - `Convert.Script` — when a team script converts the unit's type.
 *
 * The water and land halves are amphibious: a type that names either half
 * swaps to the water one only while it is actually over water or beach and
 * not riding a bridge, and to the land one in every other case.
 *
 * `Convert.Deploy` is handled by the deployer trait, because the conversion
 * happens when the deploy animation completes.
 */
export class AresConvertTrait implements NotifyTick {
    /** Ticks to wait before another conversion is allowed. */
    private cooldownTicks = 0;

    constructor(
        private readonly gameObject: any,
    ) {}

    [NotifyTick.onTick](gameObject: any, context: any): void {
        if (this.cooldownTicks > 0) {
            this.cooldownTicks--;
            return;
        }
        const convert = gameObject.rules?.aresAntaresType?.convert;
        if (!convert) {
            return;
        }
        const targetName = this.resolveAmphibiousTarget(gameObject, convert);
        if (!targetName || targetName === gameObject.name) {
            return;
        }
        if (this.convert(gameObject, targetName, context)) {
            this.cooldownTicks = GameSpeed.BASE_TICKS_PER_SECOND;
        }
    }

    /**
     * The amphibious target type for this object right now, if any.
     */
    private resolveAmphibiousTarget(gameObject: any, convert: any): string | undefined {
        if (!convert.water && !convert.land) {
            return undefined;
        }
        // A bridge does not count as water.
        if (gameObject.onBridge) {
            return convert.land;
        }
        const landType = gameObject.tile?.landType;
        if (landType !== LandType.Water && landType !== LandType.Beach) {
            return convert.land;
        }
        return convert.water;
    }

    /**
     * Replace the object with one of the target type.
     *
     * Returns false when the conversion is not possible right now, so the
     * caller can try again later rather than losing the unit.
     */
    private convert(gameObject: any, targetName: string, context: any): boolean {
        const game = context;
        const rules = game?.rules;
        if (!rules) {
            return false;
        }
        const targetRules = findTechnoRules(rules, targetName);
        if (!targetRules || targetRules.name === gameObject.name) {
            return false;
        }
        const selection = game.getUnitSelection?.();
        const isSelected = selection?.isSelected?.(gameObject) ?? false;
        const controlGroup = selection?.getOrCreateSelectionModel?.(gameObject)?.getControlGroupNumber?.();
        const tile = gameObject.tile;
        const owner = gameObject.owner;
        const oldHealth = gameObject.healthTrait?.health;
        const oldDirection = gameObject.direction;
        const purchaseValue = gameObject.purchaseValue;
        const pendingTasks = gameObject.unitOrderTrait?.getTasks?.() ?? [];

        game.unspawnObject(gameObject);
        gameObject.dispose();

        const newObject = createConvertedObject(game, targetRules, owner);
        if (!newObject) {
            return false;
        }
        newObject.purchaseValue = purchaseValue;
        if (oldHealth !== undefined) {
            newObject.healthTrait.health = oldHealth;
        }
        newObject.direction = oldDirection;
        game.spawnObject(newObject, tile);
        // Move the pending orders onto the new type, the way a morph does.
        for (const task of pendingTasks) {
            newObject.unitOrderTrait?.addTask?.(task);
        }
        if (isSelected) {
            selection.addToSelection(newObject);
        }
        if (controlGroup !== undefined) {
            selection.addUnitsToGroup(controlGroup, [newObject], false);
        }
        gameObject.replacedBy = newObject;
        return true;
    }

    /**
     * Convert this object into the type named by `Convert.Script`.
     *
     * The team script conversion is driven by the trigger action, which
     * reaches the trait through this entry point.
     */
    convertForScript(targetName: string, context: any): boolean {
        const convert = this.gameObject.rules?.aresAntaresType?.convert;
        if (!convert?.script || convert.script !== targetName) {
            return false;
        }
        return this.convert(this.gameObject, targetName, context);
    }

    /**
     * Convert this object into the type it deploys into.
     *
     * Ares' `Convert.Deploy` names the type a simple-deployer becomes once
     * its deploy completed.
     */
    convertOnDeploy(targetName: string, context: any): boolean {
        const convert = this.gameObject.rules?.aresAntaresType?.convert;
        if (!convert?.deploy || convert.deploy !== targetName) {
            return false;
        }
        return this.convert(this.gameObject, targetName, context);
    }
}

/**
 * Find a TechnoType's rules by name across the techno type registries.
 */
export function findTechnoRules(rules: any, name: string): any {
    const registries = [
        rules.infantryRules,
        rules.vehicleRules,
        rules.aircraftRules,
    ];
    for (const registry of registries) {
        const found = registry?.get?.(name);
        if (found) {
            return found;
        }
    }
    return undefined;
}

/**
 * Create the object a conversion turns into.
 */
export function createConvertedObject(game: any, targetRules: any, owner: any): any {
    if (targetRules.type === ObjectType.Infantry) {
        const infantry = game.createObject(targetRules.type, targetRules.name);
        game.changeObjectOwner(infantry, owner);
        return infantry;
    }
    return game.createUnitForPlayer(targetRules, owner);
}
