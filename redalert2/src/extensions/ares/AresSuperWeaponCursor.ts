/**
 * The cursor a superweapon shows while the player is aiming it.
 *
 * Ares lets a superweapon name two cursors: `Cursor` for the case where the
 * weapon can be fired at the hovered cell, and `NoCursor` for the case where
 * it cannot. The name is looked up in the engine's cursor table, so an
 * authored cursor the engine cannot draw leaves the vanilla pointer alone
 * rather than blanking the mouse.
 *
 * The two-stage dependent path needs this too: a `SW.PostDependent` weapon
 * has a dependent, and the dependent is what actually fires at the cell the
 * player picks. Antares shows the *dependent's* cursor while aiming, because
 * the dependent is the weapon that lands.
 */

import { PointerType } from "@/engine/type/PointerType";
import { resolveAresCursorPointerType } from "@/extensions/ares/AresCursors";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";

/** The pointer types the engine uses for the vanilla superweapons. */
const POINTER_TYPE_BY_SUPER_WEAPON: ReadonlyMap<SuperWeaponType, PointerType> = new Map([
    [SuperWeaponType.MultiMissile, PointerType.Nuke],
    [SuperWeaponType.LightningStorm, PointerType.Storm],
    [SuperWeaponType.IronCurtain, PointerType.Iron],
    [SuperWeaponType.ChronoSphere, PointerType.Chrono],
    [SuperWeaponType.ChronoWarp, PointerType.Chrono],
    [SuperWeaponType.AmerParaDrop, PointerType.Para],
    [SuperWeaponType.ParaDrop, PointerType.Para],
    [SuperWeaponType.PsychicDominator, PointerType.Nuke],
    [SuperWeaponType.GeneticConverter, PointerType.Nuke],
    [SuperWeaponType.PsychicReveal, PointerType.Storm],
    [SuperWeaponType.ForceShield, PointerType.Iron],
    [SuperWeaponType.SpyPlane, PointerType.Storm],
]);

export interface AresSuperWeaponCursorRules {
    /** The authored `Cursor` name. */
    swCursor?: string;
    /** The authored `NoCursor` name. */
    swNoCursor?: string;
    /** The superweapon's numeric type, used for the vanilla fallback. */
    type?: SuperWeaponType | number;
}

/**
 * The pointer a superweapon shows while the player aims it.
 *
 * An authored `Cursor` name wins over the vanilla per-type pointer. An
 * authored name the engine cannot draw is ignored, so the vanilla pointer
 * stays in place rather than the mouse going blank.
 */
export function resolveAresSuperWeaponCursor(
    rules: AresSuperWeaponCursorRules | undefined,
): PointerType | undefined {
    const authored = resolveAresCursorPointerType(rules?.swCursor);
    if (authored !== undefined) {
        return authored;
    }
    if (rules?.type === undefined) {
        return undefined;
    }
    return POINTER_TYPE_BY_SUPER_WEAPON.get(rules.type as SuperWeaponType);
}

/**
 * The pointer a superweapon shows when it cannot be fired at the hovered
 * cell.
 *
 * Ares names this `NoCursor`. When the content does not name one, the
 * enabled pointer is kept: the engine has no separate "cannot fire here"
 * shape for every weapon, and an unknown pointer would leave the player
 * without any feedback at all.
 */
export function resolveAresSuperWeaponNoCursor(
    rules: AresSuperWeaponCursorRules | undefined,
    fallback: PointerType | undefined,
): PointerType | undefined {
    const authored = resolveAresCursorPointerType(rules?.swNoCursor);
    if (authored !== undefined) {
        return authored;
    }
    return fallback;
}
