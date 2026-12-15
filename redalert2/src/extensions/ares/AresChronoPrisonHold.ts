/**
 * The Ares Chrono Prison hold state the bot can see.
 *
 * Ares lets a weapon abduct an enemy unit into the shooter's hold instead of
 * killing it. The runtime decides that with the pure decision adapter in
 * `AresChronoPrisonRuntime`, but the decision needs three facts the bot does
 * not have: how much room the shooter's hold has left, whether the victim
 * would fit at all, and what happens to a victim whose hold is full.
 *
 * This module is the AI-side view of that state. It reads the live transport
 * hold and the authored rules, and answers the two questions the bot has to
 * ask before it spends a unit on an abduction:
 *
 *  - "Can this weapon still take a victim of this size?" — the transport
 *    capacity and the victim's size, exactly as Antares checks them in
 *    `WeaponTypeExt::ExtData::Abduct`.
 *  - "What happens to a victim that does not fit?" — Antares leaves the
 *    victim on the map and lets the ordinary damage path run, so the bot must
 *    not treat the shot as a capture.
 *
 * Every accessor is a pure read of live state plus authored rules: no wall
 * clock, no unseeded randomness, no iteration-order dependence.
 */
import type { AresAbductorWeapon } from "@/extensions/ares/AresChronoPrisonAiEligibility";

/**
 * The live hold of an abducting transport.
 *
 * The engine's `TransportTrait` reports the occupied and maximum capacity in
 * passenger-size units. The interface is deliberately narrow so the AI can
 * read the hold without knowing the trait.
 */
export interface AresAbductionHoldLike {
    /** The passengers currently in the hold. */
    units?: readonly any[];
    /** The passenger-size capacity already used. */
    getOccupiedCapacity?(): number;
    /** The passenger-size capacity the hold has in total. */
    getMaxCapacity?(): number;
}

/**
 * The authored size of a TechnoType.
 *
 * Antares compares `TargetType->Size` against the attacker's
 * `AttackerType->SizeLimit` and against the free room in the hold.
 */
export interface AresAbductionSizeLike {
    /** TechnoType.Size. */
    size?: number;
    /** TechnoType.SizeLimit. */
    sizeLimit?: number;
}

/**
 * The unit an abduction is attempted from.
 *
 * The hold lives on the unit's transport trait, while the size limit lives
 * on its TechnoType rules, so both are read here.
 */
export interface AresAbductionAttackerLike {
    transportTrait?: AresAbductionHoldLike | null;
    rules?: AresAbductionSizeLike | null;
}

/** The hold facts of one abducting transport. */
export interface AresAbductionHoldState {
    /** The passenger-size capacity the hold has in total. */
    readonly capacity: number;
    /** The passenger-size capacity already used. */
    readonly occupied: number;
    /** The passenger-size capacity still free. */
    readonly available: number;
    /** The largest victim the transport's own type accepts at all. */
    readonly sizeLimit: number;
    /** The number of passengers in the hold. */
    readonly passengerCount: number;
}

/**
 * Read the hold state of an abducting transport.
 *
 * The engine's transport trait is the source of truth. A transport that does
 * not expose one (a building that garrisons, for instance) reports a zero
 * capacity, which makes every abduction of it ineligible rather than
 * accidentally eligible.
 */
export function readAresAbductionHoldState(
    attacker: AresAbductionAttackerLike | AresAbductionHoldLike | null | undefined,
): AresAbductionHoldState {
    const hold = (attacker as AresAbductionAttackerLike | null | undefined)?.transportTrait ??
        (attacker as AresAbductionHoldLike | null | undefined);
    const rules = (attacker as AresAbductionAttackerLike | null | undefined)?.rules;
    const units = hold?.units;
    const occupied = typeof hold?.getOccupiedCapacity === "function"
        ? hold.getOccupiedCapacity()
        : Array.isArray(units) ? units.length : 0;
    const capacity = typeof hold?.getMaxCapacity === "function"
        ? hold.getMaxCapacity()
        : 0;
    const sizeLimit = Number.isFinite(rules?.sizeLimit) ? (rules?.sizeLimit as number) : 0;
    return {
        capacity,
        occupied,
        available: Math.max(0, capacity - occupied),
        sizeLimit,
        passengerCount: Array.isArray(units) ? units.length : 0,
    };
}

/**
 * Whether the transport can take a victim of the given size.
 *
 * Antares rejects the abduction when the victim is bigger than the
 * transport's own size limit, or bigger than the room left in the hold. A
 * transport with no hold at all cannot take anything.
 */
export function aresAbductionHoldAccepts(
    hold: AresAbductionHoldState,
    victimSize: number,
): boolean {
    if (!Number.isFinite(victimSize) || victimSize < 0) {
        return false;
    }
    if (hold.capacity <= 0) {
        return false;
    }
    if (victimSize > hold.sizeLimit) {
        return false;
    }
    return victimSize <= hold.available;
}

/**
 * What happens to a victim that does not fit into the hold.
 *
 * Antares leaves the victim on the map and lets the ordinary damage path
 * run: the shot kills the victim instead of capturing it. The bot has to
 * know that, otherwise it would think a full hold still yields a prisoner.
 */
export type AresAbductionDisposal =
    /** The victim fits and is taken into the hold. */
    | "abducted"
    /** The victim is too big for the transport's size limit. */
    | "too-large"
    /** The hold has no room left, so the victim is killed instead. */
    | "hold-full"
    /** The transport has no hold at all. */
    | "no-hold";

/**
 * Decide what an abduction attempt does with the victim.
 *
 * The decision is the disposal side of the runtime's eligibility decision,
 * made visible to the bot so it can tell a capture from a kill.
 */
export function resolveAresAbductionDisposal(
    hold: AresAbductionHoldState,
    victimSize: number,
): AresAbductionDisposal {
    if (!Number.isFinite(victimSize) || victimSize < 0) {
        return "too-large";
    }
    if (hold.capacity <= 0) {
        return "no-hold";
    }
    if (victimSize > hold.sizeLimit) {
        return "too-large";
    }
    if (victimSize > hold.available) {
        return "hold-full";
    }
    return "abducted";
}

/**
 * The whole abduction picture for one attacker/victim pair.
 *
 * This is what the bot consumes: the eligibility gates it already knows
 * about (immunity, health) plus the transport-capacity and disposal side it
 * could not see before.
 */
export interface AresAbductionOutcome {
    /** True when the shot captures the victim instead of killing it. */
    readonly captures: boolean;
    /** What happens to the victim. */
    readonly disposal: AresAbductionDisposal;
    /** The room the hold has left, in passenger-size units. */
    readonly availableCapacity: number;
    /** The size of the victim, in passenger-size units. */
    readonly victimSize: number;
}

/**
 * The abduction outcome for an attacker/victim pair.
 *
 * The caller supplies the eligibility decision it already made (the health
 * gates and the immunity gate); this function adds the transport-capacity
 * and disposal side that the runtime applies.
 */
export function resolveAresAbductionOutcome(
    attacker: AresAbductionAttackerLike | null | undefined,
    victimSize: number,
    eligible: boolean,
): AresAbductionOutcome {
    const hold = readAresAbductionHoldState(attacker);
    const disposal = resolveAresAbductionDisposal(hold, victimSize);
    return {
        captures: eligible && disposal === "abducted",
        disposal: eligible ? disposal : "too-large",
        availableCapacity: hold.available,
        victimSize: Number.isFinite(victimSize) ? victimSize : 0,
    };
}

/**
 * Whether the bot should still spend a shot on an abduction.
 *
 * A weapon whose hold is full cannot take another victim, so the shot is
 * wasted on a kill the bot could have made with any other weapon. The bot
 * therefore stops preferring abduction once the hold is full.
 *
 * The check reads the authored weapon payload, so a content that authors no
 * `Abductor=yes` never reaches it.
 */
export function aresAbductorHoldIsUsable(
    weapon: AresAbductorWeapon | null | undefined,
    attacker: AresAbductionAttackerLike | null | undefined,
): boolean {
    if (!weapon?.abductor) {
        return false;
    }
    const hold = readAresAbductionHoldState(attacker);
    if (hold.capacity <= 0) {
        return false;
    }
    // A hold with room left is usable; a completely full one is not.
    return hold.available > 0;
}
