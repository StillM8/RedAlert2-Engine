import { usesSecretLabProduction } from "@/extensions/ares/AresSecretLabProduction";
/**
 * Builds the Ares AI context the built-in bot needs from the running game.
 *
 * Everything here is a pure read of live game state plus the AUTHORED rules
 * the content shipped. There is no wall clock, no unseeded randomness, and
 * no iteration-order dependence: the same game state always yields the same
 * context, so lockstep peers stay in sync.
 *
 * When the content authors none of the Ares data, every builder returns
 * `undefined` and the bot behaves exactly as it does today.
 */
import { GameApi, UnitData } from "../../../game-api";
import { ObjectType } from "@/engine/type/ObjectType";
import {
    aresPoweredByDependentValue,
    aresPoweredByProviderIsCritical,
    aresSecretLabExpectedValue,
    normalizeAresId,
    type AresBountyWeightingContext,
    type AresSecretLabBoonLike,
} from "@/extensions/ares/AresAiData";
import type { AresAttackWeightingContext } from "../mission/missions/squads/common";

/**
 * The bounty gates the AI needs, resolved once per pass.
 *
 * `bountyEnablers` and `ownedBuildingNames` come from the authored rules and
 * the AI's own buildings; the per-victim country gate is resolved lazily by
 * the caller because it differs per enemy house.
 */
export function buildAresBountyWeightingContext(
    game: GameApi,
    playerName: string,
): AresBountyWeightingContext | undefined {
    const general: any = game.getGeneralRules?.();
    const enablers: string[] = Array.isArray(general?.bountyEnablers) ? general.bountyEnablers : [];
    // The AI's own hunter types decide whether a bounty is collectable at
    // all. When no type of ours collects bounties, the whole feature is
    // inert for this AI and the context stays undefined.
    const hunter = buildAresBountyHunterContext(game, playerName);
    if (!hunter) {
        return undefined;
    }
    const ownedBuildingNames: string[] = [];
    for (const id of game.getVisibleUnits(playerName, "self", (rules: any) =>
        rules?.type === ObjectType.Building)) {
        const data = game.getGameObjectData(id);
        if (data?.name) {
            ownedBuildingNames.push(data.name);
        }
    }
    return {
        bountyEnablers: enablers,
        ownedBuildingNames: ownedBuildingNames.sort((a, b) => a.localeCompare(b, "en-US")),
    };
}

/**
 * The hunter-side bounty gate: does the AI's own unit type collect bounties?
 *
 * The runtime awards the bounty to the KILLER's TechnoType, so the AI only
 * chases bounties with a unit type that actually collects them.
 */
export function buildAresBountyHunterContext(
    game: GameApi,
    playerName: string,
): { hunterBounty?: any } | undefined {
    // Any of our own units may be the killer, so the hunter gate is the
    // union over the AI's own types: if ANY of them collects bounties, the
    // AI may send them after a bounty victim.
    let found: any;
    for (const id of game.getVisibleUnits(playerName, "self")) {
        const data = game.getGameObjectData(id);
        const bounty = (data?.rules as any)?.aresBounty;
        if (bounty?.enabled === true) {
            found = bounty;
            break;
        }
    }
    if (!found) {
        return undefined;
    }
    return { hunterBounty: found };
}

/**
 * The full Ares target-weighting context, or undefined when the content
 * authors none of it.
 */
export function buildAresAttackWeightingContext(
    game: GameApi,
    playerName: string,
): AresAttackWeightingContext | undefined {
    const bounty = buildAresBountyWeightingContext(game, playerName);
    const hunter = buildAresBountyHunterContext(game, playerName);
    const poweredBy = buildAresPoweredByResolver(game, playerName);
    if (!bounty && !hunter && !poweredBy) {
        return undefined;
    }
    return {
        // The game the weighting reads the world from, so the vehicle-hijack
        // check can ask whether a target can actually be taken.
        game,
        ...(hunter ?? {}),
        ...(bounty ? { bounty } : {}),
        ...(poweredBy ? { isCriticalPoweredByProvider: poweredBy } : {}),
        ...(poweredBy ? { poweredByDependentValue: buildAresPoweredByDependentValue(game, playerName) } : {}),
        resolveVictimBountyGates: (target: UnitData) => {
            const owner = target?.owner;
            if (!owner) {
                return {};
            }
            let allied = false;
            try {
                allied = game.areAlliedPlayers(playerName, owner);
            } catch {
                allied = false;
            }
            if (allied) {
                return { victimIsAllied: true };
            }
            return {};
        },
    };
}

/**
 * Ares PoweredBy, the other side: what a dependent unit is worth while its
 * power is cut.
 *
 * Ares shuts a dependent unit down when its last provider falls. A unit
 * that is already offline is not shooting back, so it is worth less to the
 * AI than a live one. The resolver reads the SAME authored `PoweredBy` list
 * and the SAME live provider state as the critical-provider resolver, so the
 * two can never disagree about what is powered.
 */
export function buildAresPoweredByDependentValue(
    game: GameApi,
    playerName: string,
): ((target: UnitData) => number) | undefined {
    const requirementsByOwner = collectAresPoweredByRequirements(game, playerName);
    if (requirementsByOwner.size === 0) {
        return undefined;
    }
    const providersByOwner = collectAresPoweredByProviders(game, playerName);
    return (target: UnitData): number => {
        const requirements = requirementsByOwner.get(target?.owner ?? "");
        if (!requirements) {
            return 0;
        }
        const providers = providersByOwner.get(target?.owner ?? "") ?? [];
        let value = 0;
        for (const requirement of requirements) {
            value += aresPoweredByDependentValue(
                { providers: requirement.providers, relation: "any" },
                providers,
            );
        }
        return value;
    };
}

/**
 * The authored `PoweredBy` requirements of every visible enemy unit.
 *
 * The requirements are grouped by the house that owns the unit, because only
 * a building of that house can be its provider.
 */
function collectAresPoweredByRequirements(
    game: GameApi,
    playerName: string,
): Map<string, { providers: string[] }[]> {
    const requirementsByOwner = new Map<string, { providers: string[] }[]>();
    for (const id of game.getVisibleUnits(playerName, "enemy")) {
        const data = game.getUnitData(id);
        const owner = data?.owner;
        if (!owner) {
            continue;
        }
        const poweredBy = (data?.rules as any)?.ares?.poweredBy;
        if (!poweredBy?.providers?.length) {
            continue;
        }
        let requirements = requirementsByOwner.get(owner);
        if (!requirements) {
            requirements = [];
            requirementsByOwner.set(owner, requirements);
        }
        requirements.push({ providers: [...poweredBy.providers] });
    }
    return requirementsByOwner;
}

/**
 * The live provider buildings of every visible enemy house.
 *
 * The list is sorted by building name, so it never depends on the query's
 * iteration order.
 */
function collectAresPoweredByProviders(
    game: GameApi,
    playerName: string,
): Map<string, { id: string; online: boolean }[]> {
    const providersByOwner = new Map<string, { id: string; online: boolean }[]>();
    for (const relation of ["enemy", "allied"] as const) {
        for (const id of game.getVisibleUnits(playerName, relation, (rules: any) =>
            rules?.type === ObjectType.Building)) {
            const data = game.getGameObjectData(id);
            const owner = (data as any)?.owner;
            const name = (data as any)?.name;
            if (!owner || !name) {
                continue;
            }
            let providers = providersByOwner.get(owner);
            if (!providers) {
                providers = [];
                providersByOwner.set(owner, providers);
            }
            providers.push({
                id: String(name),
                // A building is "online" while it is alive. The engine's own
                // provider check lives in AresTechnoRuntimeAdapters; the AI
                // uses the simpler alive test, which is a superset.
                online: (data as any)?.hitPoints === undefined || (data as any).hitPoints > 0,
            });
        }
    }
    for (const providers of providersByOwner.values()) {
        providers.sort((left, right) => left.id.localeCompare(right.id, "en-US"));
    }
    return providersByOwner;
}

/**
 * Ares PoweredBy: the resolver that answers "is this building the last
 * online provider of some enemy unit?".
 *
 * The AI has to know that killing such a building shuts the dependent unit
 * down, otherwise it wastes its units on the dependent rather than on the
 * provider that keeps it alive.
 *
 * The provider list and its online state come from the AUTHORED `PoweredBy`
 * list on the dependent unit and the live state of the owning house's
 * buildings, exactly as `AresPoweredByTrait` resolves them.
 */
export function buildAresPoweredByResolver(
    game: GameApi,
    playerName: string,
): ((target: UnitData) => boolean) | undefined {
    // Collect the authored provider requirements of every visible enemy
    // unit, grouped by the house that owns it. A content that authors no
    // `PoweredBy` list yields nothing, so the resolver is undefined and the
    // vanilla weighting is untouched.
    const requirementsByOwner = collectAresPoweredByRequirements(game, playerName);
    if (requirementsByOwner.size === 0) {
        return undefined;
    }
    const buildingsByOwner = collectAresPoweredByProviders(game, playerName);
    return (target: UnitData): boolean => {
        const targetId = normalizeAresId(target?.name);
        if (!targetId) {
            return false;
        }
        // Only the buildings of the house that OWNS the PoweredBy unit can
        // be its provider, so the requirements of one house never make a
        // building of another house look critical.
        const requirements = requirementsByOwner.get(target.owner ?? "") ?? [];
        const buildings = buildingsByOwner.get(target.owner ?? "") ?? [];
        for (const requirement of requirements) {
            if (aresPoweredByProviderIsCritical(
                { providers: requirement.providers, relation: "any" },
                buildings,
                targetId,
            )) {
                return true;
            }
        }
        return false;
    };
}

/**
 * The secret-lab bonus the AI expects from capturing a building.
 *
 * Only the historical explicitly opted-in engine payout has a cash-value
 * heuristic. Native production plans retain ordinary capturable-tech priority;
 * this heuristic never invents a cash or unit grant from a native plan list.
 */
export function buildAresSecretLabValue(
    game: GameApi,
    buildingRules: any,
): number {
    const general: any = game.getGeneralRules?.();
    const secretRules = general?.secretLabRules;
    if (!general?.legacySecretLabPayouts || !secretRules || !buildingRules?.secretLab || usesSecretLabProduction(buildingRules.secretLabProduction,general)) {
        return 0;
    }
    const boons: AresSecretLabBoonLike[] = Array.isArray(secretRules.boons)
        ? secretRules.boons.map((boon: any) => ({
            kind: String(boon?.kind ?? ""),
            argument: boon?.argument,
            number: boon?.number,
            id: boon?.id,
        }))
        : [];
    return aresSecretLabExpectedValue(boons);
}
