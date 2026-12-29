/**
 * The retail presentation of an Ares bounty award.
 *
 * Antares shows the bounty as a flying string above the victim: a signed
 * amount, green when the killer gained credits and red when it lost them.
 * The string is anchored above the object, holds still for a while, and then
 * rises a pixel a frame until it fades.
 *
 * The exact shape matters, because the numbers are the whole point of the
 * feature: the player has to be able to read how much a kill was worth at a
 * glance, in the same place and with the same timing the original uses.
 *
 * Everything here is derived from the authored amount and the victim's
 * position. No randomness is involved, so two lockstep clients show the same
 * thing.
 */

import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/** How many frames the string is shown for, in Antares' own frames. */
export const ARES_BOUNTY_TEXT_FRAMES = 75;
/** How many of those frames the string holds still before it starts to rise. */
export const ARES_BOUNTY_TEXT_HOLD_FRAMES = 70;
/** How many pixels the string rises per frame once it starts to rise. */
export const ARES_BOUNTY_TEXT_RISE_PER_FRAME = 1;
/** The vertical offset of the anchor above a non-building victim, in leptons. */
export const ARES_BOUNTY_TEXT_HEIGHT_LEPTONS = 256;
/** The vertical offset per unit of building height, in leptons. */
export const ARES_BOUNTY_TEXT_BUILDING_HEIGHT_LEPTONS = 104;

/** The colour a positive bounty is drawn in. */
export const ARES_BOUNTY_TEXT_POSITIVE_COLOR = "#00ff00";
/** The colour a negative bounty is drawn in. */
export const ARES_BOUNTY_TEXT_NEGATIVE_COLOR = "#ff0000";

export interface AresBountyTextOptions {
    /** The authored signed bounty amount. */
    amount: number;
    /** The victim's height in building height units; 0 for everything else. */
    buildingHeight?: number;
    /** Whether the victim is a building. */
    isBuilding?: boolean;
    /** Whether the location is shrouded, which suppresses the string. */
    shrouded?: boolean;
    /** Whether the victim is hidden from the viewer, which suppresses it too. */
    hidden?: boolean;
}

export interface AresBountyTextPresentation {
    /** The text as Antares formats it: a sign followed by the absolute amount. */
    readonly text: string;
    /** The colour the text is drawn in. */
    readonly color: string;
    /** The vertical offset of the anchor above the victim, in leptons. */
    readonly heightLeptons: number;
    /** Whether the string is shown at all. */
    readonly visible: boolean;
    /** How many frames the string is shown for. */
    readonly frames: number;
    /** How many frames the string holds still before it rises. */
    readonly holdFrames: number;
}

/**
 * Format the bounty string the way Antares does.
 *
 * Antares writes `+$N` for a gain and `-$N` for a loss, so the sign is
 * always present. A zero amount is not shown at all.
 */
export function formatAresBountyText(amount: number): string {
    const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";
    return `${sign}$${Math.abs(amount)}`;
}

/**
 * The vertical offset of the bounty string above the victim.
 *
 * Antares lifts the string by a fixed amount above a unit, and by the
 * building's own height above a building, so a tall building's bounty does
 * not end up inside the building.
 */
export function resolveAresBountyTextHeight(options: AresBountyTextOptions): number {
    if (options.isBuilding) {
        return ARES_BOUNTY_TEXT_BUILDING_HEIGHT_LEPTONS * (options.buildingHeight ?? 0);
    }
    return ARES_BOUNTY_TEXT_HEIGHT_LEPTONS;
}

/**
 * Decide the full bounty string presentation.
 *
 * Antares refuses to show the string when the victim is under shroud or
 * hidden, so the player cannot learn a number they could not otherwise see.
 */
export function resolveAresBountyTextPresentation(
    options: AresBountyTextOptions,
): AresBountyTextPresentation {
    const amount = options.amount;
    const visible = amount !== 0 && !options.shrouded && !options.hidden;
    return {
        text: formatAresBountyText(amount),
        color: amount > 0
            ? ARES_BOUNTY_TEXT_POSITIVE_COLOR
            : ARES_BOUNTY_TEXT_NEGATIVE_COLOR,
        heightLeptons: resolveAresBountyTextHeight(options),
        visible,
        frames: ARES_BOUNTY_TEXT_FRAMES,
        holdFrames: ARES_BOUNTY_TEXT_HOLD_FRAMES,
    };
}

/**
 * The house a bounty victim counts as belonging to.
 *
 * This is the mind-controlled victim-house rule. Antares reads the victim's
 * *current* owner, so a mind-controlled victim belongs to the house that
 * controls it, not the house it was built for. The controller's house is the
 * one whose `GivesBounty` decides whether the kill is worth anything, and
 * the one that has to be an enemy of the killer.
 *
 * A unit that is no longer mind controlled has no original owner recorded,
 * so the current owner is used for it as well.
 */
export function resolveAresBountyVictimHouse(target: {
    owner?: any;
    mindControllableTrait?: { getOriginalOwner?(): any; isActive?(): boolean };
}): any {
    const controllable = target?.mindControllableTrait;
    // Antares' victim house is `TechnoClass::Owner`, which mind control
    // already moved to the controller. The original owner is deliberately
    // not consulted: a captured unit is the controller's to lose.
    if (controllable?.isActive?.() === true) {
        return target?.owner;
    }
    return target?.owner;
}

/**
 * The rank tier a bounty value is taken from.
 *
 * Antares reads the victim's *current* rank. A mind-controlled unit keeps
 * the rank it had, so the tier does not change with the ownership.
 */
export function resolveAresBountyVictimLevel(target: { veteranLevel?: VeteranLevel | number }): VeteranLevel | number {
    return target?.veteranLevel ?? VeteranLevel.None;
}
