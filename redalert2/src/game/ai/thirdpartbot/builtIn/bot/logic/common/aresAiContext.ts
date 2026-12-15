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
        ...(hunter ?? {}),
        ...(bounty ? { bounty } : {}),
        ...(poweredBy ? { isCriticalPoweredByProvider: poweredBy } : {}),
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
    const requirementsByOwner = new Map<string, { providers: string[] }[]>();
    const buildingsByOwner = new Map<string, { id: string; online: boolean }[]>();
    for (const id of game.getVisibleUnits(playerName, "enemy")) {
        const data = game.getUnitData(id);
        const owner = data?.owner;
        if (!owner) {
            continue;
        }
        let buildings = buildingsByOwner.get(owner);
        if (!buildings) {
            buildings = [];
            buildingsByOwner.set(owner, buildings);
        }
        buildings.push({
            id: String(data!.name),
            // A building is "online" while it is alive. The engine's own
            // provider check lives in AresTechnoRuntimeAdapters; the AI uses
            // the simpler alive test, which is a superset: a suppressed
            // provider is still a building worth destroying.
            online: (data as any)?.hitPoints === undefined || (data as any).hitPoints > 0,
        });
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
    if (requirementsByOwner.size === 0) {
        return undefined;
    }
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
 * Ares rolls ONE boon from `SecretLab.PossibleBoons` at capture time, so the
 * honest AI-side measure is the EXPECTED value of the authored list. Zero
 * means the content authors no usable boon, and the AI then has no reason to
 * detour for the lab.
 */
export function buildAresSecretLabValue(
    game: GameApi,
    buildingRules: any,
): number {
    const general: any = game.getGeneralRules?.();
    const secretRules = general?.secretLabRules;
    if (!secretRules || !buildingRules?.secretLab) {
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
