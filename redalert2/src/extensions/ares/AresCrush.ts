import { selectAresPromotableValue } from "./AresTechnoUnitRules";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { Warhead } from "@/game/Warhead";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/**
 * Antares 3.0p1 `CrushDamage.*` and `CrushDamage.Warhead`.
 *
 * The reference is Antares' src/Ext/Techno/Hooks.cpp
 * (UnitClass_CrushCell_CrushDamage):
 *
 *     auto const pWarhead = pExt->CrushDamageWarhead.Get(
 *         RulesClass::Instance->C4Warhead);
 *     auto damage = pExt->CrushDamage.Get(pTechno);
 *     if(pWarhead && damage) {
 *         pThis->ReceiveDamage(&damage, 0, pWarhead, nullptr, false, false, nullptr);
 *     }
 *
 * So the *victim* type carries the crush damage: `CrushDamage` is the extra
 * damage the victim takes when it is crushed, and `CrushDamage.Warhead`
 * selects the warhead that delivers it. The retail default warhead is the
 * C4 warhead.
 */
export function resolveAresCrushDamage(
    victimRules: { aresUnit?: { crush?: { damage: { rookie: number; veteran: number; elite: number } } } } | undefined,
    victimLevel: number | undefined,
): number {
    const damage = victimRules?.aresUnit?.crush?.damage;
    if (!damage) {
        return 0;
    }
    const rank = victimLevel === undefined
        ? VeteranLevel.None
        : victimLevel;
    return selectAresPromotableValue(damage, rank);
}

/**
 * Apply the authored crush damage to the victim. The damage is delivered
 * with the authored warhead, or the retail C4 warhead when none is named.
 */
export function applyAresCrushDamage(
    victim: any,
    crusher: any,
    gameState: any,
): void {
    const damage = resolveAresCrushDamage(victim.rules, victim.veteranTrait?.veteranLevel);
    if (damage <= 0) {
        return;
    }
    const warheadName = victim.rules?.aresUnit?.crush?.warhead;
    let warheadRules: any;
    try {
        warheadRules = warheadName
            ? gameState.rules.getWarhead(warheadName)
            : gameState.rules.getWarhead(gameState.rules.combatDamage.c4Warhead);
    }
    catch {
        return;
    }
    if (!warheadRules) {
        return;
    }
    const warhead = new Warhead(warheadRules);
    const target = gameState.createTarget?.(victim, victim.tile);
    if (!target) {
        return;
    }
    warhead.detonate(
        gameState,
        damage,
        victim.tile,
        victim.position?.tileElevation ?? 0,
        victim.position?.worldPosition,
        victim.zone ?? ZoneType.Ground,
        CollisionType.None,
        target,
        { player: crusher.owner, obj: crusher } as any,
        false,
        undefined,
        0,
    );
}
