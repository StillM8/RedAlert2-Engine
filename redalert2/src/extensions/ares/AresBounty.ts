import { ObjectType } from "@/engine/type/ObjectType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    resolveAresBountyVictimHouse,
    resolveAresBountyVictimLevel,
} from "@/extensions/ares/AresBountyPresentation";

export interface AresBountyTechnoRules {
    enabled: boolean;
    /** Undefined means use [AudioVisual] BountyDisplay at runtime. */
    display?: boolean;
    value: number;
    rookieValue: number;
    veteranValue: number;
    eliteValue: number;
}

export interface AresBountyGeneralRules {
    enablers: string[];
}

interface IniSectionLike {
    has(key: string): boolean;
    getBool(key: string, defaultValue?: boolean): boolean;
    getNumber(key: string, defaultValue?: number): number;
    getArray(key: string): string[];
}

const BOUNTY_KEYS = [
    "Bounty",
    "Bounty.Display",
    "Bounty.Value",
    "Bounty.RookieValue",
    "Bounty.VeteranValue",
    "Bounty.EliteValue",
] as const;

function normalizeNames(values: string[]): string[] {
    return values
        .map(value => value.trim())
        .filter(value => value.length > 0 && value.toLocaleLowerCase("en-US") !== "none");
}

/** Parse the [General] BountyEnablers list. An empty list means always enabled. */
export function parseAresBountyGeneralRules(section: IniSectionLike): AresBountyGeneralRules {
    return { enablers: normalizeNames(section.getArray("BountyEnablers")) };
}

/**
 * Parse the TechnoType bounty extension. The extension is absent when no
 * bounty key was authored, preserving the vanilla path for ordinary rules.
 */
export function parseAresBountyTechnoRules(section: IniSectionLike): AresBountyTechnoRules | undefined {
    if (!BOUNTY_KEYS.some(key => section.has(key))) {
        return undefined;
    }

    const value = section.getNumber("Bounty.Value", 0);
    return {
        enabled: section.getBool("Bounty"),
        display: section.has("Bounty.Display") ? section.getBool("Bounty.Display") : undefined,
        value,
        rookieValue: section.has("Bounty.RookieValue")
            ? section.getNumber("Bounty.RookieValue")
            : value,
        veteranValue: section.has("Bounty.VeteranValue")
            ? section.getNumber("Bounty.VeteranValue")
            : value,
        eliteValue: section.has("Bounty.EliteValue")
            ? section.getNumber("Bounty.EliteValue")
            : value,
    };
}

/** Select the authored bounty value without treating zero as an absent value. */
export function selectAresBountyValue(rules: AresBountyTechnoRules, level: VeteranLevel | number): number {
    if (level >= VeteranLevel.Elite) {
        return rules.eliteValue;
    }
    if (level >= VeteranLevel.Veteran) {
        return rules.veteranValue;
    }
    return rules.rookieValue;
}

export interface AresBountyPlayer {
    country?: { givesBounty?: boolean };
    credits: number;
    getOwnedObjectsByType?(type: ObjectType, includeLimbo?: boolean): Array<{ name?: string; rules?: { name?: string } }>;
    getOwnedObjectById?(id: any): unknown;
    /** The house's allies, by house index. */
    allies?: number[];
    /** The house's own index, used to look the victim up in the ally list. */
    arrayIndex?: number;
}

export interface AresBountyObject {
    id?: number;
    owner?: AresBountyPlayer;
    isSpawned?: boolean;
    isDestroyed?: boolean;
    isDisposed?: boolean;
    rules?: {
        aresBounty?: AresBountyTechnoRules;
        name?: string;
        /** Ares MissileSpawn: a missile shows its carrier's bounty instead. */
        missileSpawn?: boolean;
    };
    veteranLevel?: VeteranLevel | number;
    isTechno?(): boolean;
    mindControllableTrait?: { getOriginalOwner?(): AresBountyPlayer | undefined };
    /** The unit that spawned this one, used for the missile-spawn display. */
    spawnOwner?: AresBountyObject;
    /** The world position, used to place the bounty string. */
    position?: { worldPosition?: any; clone?(): any };
}

interface BountyGame {
    world?: {
        hasObjectId?(id: number): boolean;
        getObjectById?(id: number): unknown;
    };
    rules?: {
        general?: { bountyEnablers?: string[] };
        audioVisual?: { bountyDisplay?: boolean };
    };
    areFriendly?(source: AresBountyObject, target: AresBountyObject): boolean;
}

export interface AresBountyAward {
    player: AresBountyPlayer;
    source: AresBountyObject;
    target: AresBountyObject;
    amount: number;
    display: boolean;
    /**
     * The object that shows the amount. Ares redirects the display to the
     * spawn owner when the killer is a missile, because a missile is not
     * around long enough to show anything.
     */
    displayRecipient: AresBountyObject;
}

export interface AresBountyTransaction extends AresBountyAward {
    /** Credits held before the deterministic transaction. */
    creditsBefore: number;
    /** Credits held after the deterministic transaction. */
    creditsAfter: number;
    /** The signed amount actually applied after the zero-credit floor. */
    appliedAmount: number;
}

function hasBountyEnabler(player: AresBountyPlayer, game: BountyGame): boolean {
    const enablers = game.rules?.general?.bountyEnablers ?? [];
    if (enablers.length === 0) {
        return true;
    }

    const expected = new Set(enablers.map(name => name.toLocaleLowerCase("en-US")));
    return (player.getOwnedObjectsByType?.(ObjectType.Building, true) ?? []).some(object => {
        const name = object.rules?.name ?? object.name;
        return !!name && expected.has(name.toLocaleLowerCase("en-US"));
    });
}

/** At destruction Ares reads the actual attacker's current Owner. A
 * delayed impact still carries its launch-side player for ordinary scoring,
 * damage and replay; only the bounty transaction follows a verified live
 * source. Retain the existing credited player for stale/unresolved sources. */
function resolveAresBountyPayee(game: BountyGame, source: AresBountyObject,
    creditedPlayer: AresBountyPlayer): AresBountyPlayer {
    const id = source.id;
    const owner = source.owner;
    return typeof id === "number" && Number.isSafeInteger(id) && id >= 0 && source.isTechno?.() === true &&
        source.isSpawned === true && !source.isDestroyed && !source.isDisposed &&
        game.world?.hasObjectId?.(id) === true && game.world?.getObjectById?.(id) === source &&
        owner?.getOwnedObjectById?.(id) === source
        ? owner : creditedPlayer;
}

/**
 * Resolve an eligible bounty without mutating credits. Keeping resolution
 * separate lets the simulation apply the award and publish the presentation
 * event from the same deterministic decision.
 *
 * The victim house is the victim's *current* owner, which is what Antares
 * reads. A mind-controlled victim therefore belongs to the house that
 * controls it: that house's `GivesBounty` decides whether the kill is worth
 * anything, and it is the house the killer has to be hostile to.
 */
export function resolveAresBountyAward(game: BountyGame, killer: any, target: AresBountyObject): AresBountyAward | undefined {
    const source = killer?.obj as AresBountyObject | undefined;
    const creditedPlayer = killer?.player as AresBountyPlayer | undefined;
    if (!source || !creditedPlayer || !target?.isTechno?.()) {
        return undefined;
    }

    const player = resolveAresBountyPayee(game, source, creditedPlayer);
    const hunterRules = source.rules?.aresBounty;
    if (!hunterRules?.enabled || !hasBountyEnabler(player, game)) {
        return undefined;
    }

    const victimOwner = resolveAresBountyVictimHouse(target);
    if (!victimOwner || victimOwner === player || victimOwner.country?.givesBounty === false) {
        return undefined;
    }
    if (game.areFriendly?.({ owner: player }, { owner: victimOwner }) ?? false) {
        return undefined;
    }

    const value = selectAresBountyValue(target.rules?.aresBounty ?? {
        enabled: false,
        value: 0,
        rookieValue: 0,
        veteranValue: 0,
        eliteValue: 0,
    }, resolveAresBountyVictimLevel(target));
    return {
        player,
        source,
        target,
        amount: value,
        display: hunterRules.display ?? game.rules?.audioVisual?.bountyDisplay ?? false,
        displayRecipient: resolveAresBountyDisplayRecipient(source),
    };
}

/**
 * The object that shows the bounty amount.
 *
 * Ares shows the amount on the killer, unless the killer is a missile: a
 * missile is not around long enough to show anything, so its carrier shows
 * the amount instead.
 */
export function resolveAresBountyDisplayRecipient(source: AresBountyObject): AresBountyObject {
    if (source?.rules?.missileSpawn === true && source.spawnOwner) {
        return source.spawnOwner;
    }
    return source;
}

export function applyAresBountyAward(award: AresBountyAward): AresBountyTransaction {
    const { player, amount } = award;
    const creditsBefore = player.credits;
    const creditsAfter = Math.max(0, creditsBefore + amount);
    player.credits = creditsAfter;
    return {
        ...award,
        creditsBefore,
        creditsAfter,
        appliedAmount: creditsAfter - creditsBefore,
    };
}

/**
 * Award bounty through the same source shape used by Game.destroyObject().
 * Returns the signed amount applied, or zero when the kill is not eligible.
 */
export function awardAresBounty(game: BountyGame, killer: any, target: AresBountyObject): number {
    const award = resolveAresBountyAward(game, killer, target);
    return award ? applyAresBountyAward(award).appliedAmount : 0;
}
