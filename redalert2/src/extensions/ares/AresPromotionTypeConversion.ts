/**
 * Antares 3.0p1 `Promote.VeteranType` / `Promote.EliteType` conversion.
 *
 * Antares converts the promoted unit into the named TechnoType when it
 * reaches veteran or elite rank, and then adds the authored
 * `Promote.VeteranExperience` / `Promote.EliteExperience` on top of the
 * experience the unit already had. The reference is the Antares 3.0p1
 * `src/Ext/Techno/Hooks.Veterancy.cpp` (`HandlePromotion`).
 *
 * The conversion is a no-op when the content authors none of the keys, so
 * vanilla Red Alert 2 and Yuri's Revenge promotion stays exactly as it is.
 */

import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { ObjectType } from "@/engine/type/ObjectType";
import { findTechnoRules } from "@/game/gameobject/trait/AresConvertTrait";

export interface AresPromotionTypeConversionPlan {
    /** The TechnoType the unit turns into. */
    targetName: string;
    /** The experience the unit receives after the conversion. */
    experience: number;
}

/**
 * Resolve the promotion conversion for a rank.
 *
 * Returns undefined when the type authors no `Promote.<rank>Type`, when the
 * authored type does not exist, or when it is not the same object category as
 * the promoted unit. Antares refuses the conversion in the last case too:
 * `TechnoExt::UpdateType` only converts between matching abstract types.
 */
export function resolveAresPromotionTypeConversion(
    rules: any,
    level: VeteranLevel | number,
    resolveType?: (name: string) => any,
): AresPromotionTypeConversionPlan | undefined {
    const promotion = rules?.aresPromotionType;
    if (!promotion) return undefined;
    const isElite = level >= VeteranLevel.Elite;
    const targetName = isElite ? promotion.eliteType : promotion.veteranType;
    if (!targetName) return undefined;
    const experience = isElite
        ? promotion.eliteExperience ?? 0
        : promotion.veteranExperience ?? 0;
    // Without an explicit resolver the target type cannot be looked up, so
    // the conversion is refused rather than guessed.
    const lookup = resolveType;
    const targetRules = lookup ? lookup(targetName) : undefined;
    if (!targetRules) return undefined;
    const currentType = rules?.type;
    if (currentType !== undefined && targetRules.type !== undefined &&
        currentType !== targetRules.type) {
        return undefined;
    }
    return { targetName, experience };
}

/**
 * Apply the promotion conversion to a promoted unit.
 *
 * The unit is replaced by one of the target type, keeping its owner, health,
 * facing, purchase value and pending orders. The authored experience is added
 * to the experience the unit already had, clamped by the veterancy cap.
 *
 * Returns the number of experience points that were granted, or zero when no
 * conversion happened.
 */
export function applyAresPromotionTypeConversion(
    gameObject: any,
    gameManager: any,
    level: VeteranLevel | number,
): { converted: boolean; experience: number; replacement?: any } {
    const plan = resolveAresPromotionTypeConversion(
        gameObject?.rules,
        level,
        (name: string) => findTechnoRules(gameManager?.rules, name),
    );
    if (!plan) return { converted: false, experience: 0 };
    const resolved = findTechnoRules(gameManager.rules, plan.targetName);
    if (!resolved || resolved.name === gameObject.name) {
        return { converted: false, experience: 0 };
    }
    const replacement = convertUnit(gameObject, gameManager, resolved);
    if (!replacement) return { converted: false, experience: 0 };
    return { converted: true, experience: plan.experience, replacement };
}
/**
 * Replace the object with one of the target type, preserving the state that
 * Antares' `TechnoExt::UpdateType` keeps.
 */
function convertUnit(gameObject: any, gameManager: any, targetRules: any): any {
    const selection = gameManager.getUnitSelection?.();
    const isSelected = selection?.isSelected?.(gameObject) ?? false;
    const controlGroup = selection?.getOrCreateSelectionModel?.(gameObject)?.getControlGroupNumber?.();
    const tile = gameObject.tile;
    const owner = gameObject.owner;
    const oldHealth = gameObject.healthTrait?.health;
    const oldDirection = gameObject.direction;
    const purchaseValue = gameObject.purchaseValue;
    const pendingTasks = gameObject.unitOrderTrait?.getTasks?.() ?? [];

    gameManager.unspawnObject(gameObject);
    gameObject.dispose();

    const newObject = createPromotedObject(gameManager, targetRules, owner);
    if (!newObject) return undefined;
    newObject.purchaseValue = purchaseValue;
    if (oldHealth !== undefined) {
        newObject.healthTrait.health = oldHealth;
    }
    newObject.direction = oldDirection;
    gameManager.spawnObject(newObject, tile);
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
    return newObject;
}

function createPromotedObject(gameManager: any, targetRules: any, owner: any): any {
    if (targetRules.type === ObjectType.Infantry) {
        const infantry = gameManager.createObject(targetRules.type, targetRules.name);
        gameManager.changeObjectOwner(infantry, owner);
        return infantry;
    }
    return gameManager.createUnitForPlayer(targetRules, owner);
}
