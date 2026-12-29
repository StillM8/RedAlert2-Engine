/**
 * The retail team keys that the bot had parsed but not acted on.
 *
 * The retail and Antares `ai(md).ini` team sections carry a small number of
 * keys about how a team is brought into the fight and how it behaves once it
 * is there:
 *
 *   Loadable     the team may be loaded into a transport
 *   Full         the team may only be used when the player is at full strength
 *   Autocreate   the AI creates the team automatically
 *   Prebuild     the team is built before the mission starts
 *   Droppod      the team arrives by drop pod
 *   Reinforce    the team asks for replacements when it loses members
 *   Annoyance    the team complains about the player instead of fighting
 *   Whiner       the team complains when it is told to do something
 *
 * The keys were parsed and carried, but nothing acted on them, so a team
 * authored with them behaved exactly like any other. This module is the one
 * place where each key turns into a decision, and the decisions are made
 * from the derived behaviour rather than from the raw keys.
 *
 * The invariant is the same as everywhere else in the additive layer: a team
 * that authors none of these keys behaves exactly as it did before.
 */
import type { AiTeamType } from "./aiTriggerDb";
import {
    resolveAiTeamBehaviour,
    type AiTeamBehaviour,
    type AiTeamBehaviourKeys,
} from "./aiTeamDiscipline";

/**
 * The team keys the decisions are made from.
 */
export function aiTeamDecisionKeysOf(teamType: AiTeamType | null | undefined): AiTeamBehaviourKeys {
    if (!teamType) {
        return {};
    }
    return {
        takeVehicles: (teamType as any).takeVehicles === true,
        garrisonStructure: (teamType as any).garrisonStructure === true,
        veteranLevel: teamType.veteranLevel,
        recruiter: teamType.recruiter,
        looseRecruit: teamType.looseRecruit,
        areTeamMembersRecruitable: teamType.areTeamMembersRecruitable,
        avoidThreats: teamType.avoidThreats,
        guardSlower: teamType.guardSlower,
        aggressive: teamType.aggressive,
        suicide: teamType.suicide,
        annoyance: teamType.annoyance,
        whiner: teamType.whiner,
        reinforce: teamType.reinforce,
        prebuild: teamType.prebuild,
        droppod: teamType.droppod,
        loadable: teamType.loadable,
        full: teamType.full,
        autocreate: teamType.autocreate,
    };
}

/** What the bot does with a team's authored keys. */
export interface AiTeamDecisions {
    /**
     * The team may be loaded into a transport.
     *
     * `TeamType.Loadable=yes` lets the squad's infantry ride in a transport
     * it has, rather than walking the whole way.
     */
    readonly mayBeLoaded: boolean;
    /**
     * The team may only be used when the player is at full strength.
     */
    readonly requiresFullStrength: boolean;
    /**
     * The AI creates the team automatically.
     */
    readonly createdAutomatically: boolean;
    /**
     * The team is built before the mission starts.
     */
    readonly builtInAdvance: boolean;
    /**
     * The team arrives by drop pod.
     */
    readonly arrivesByDropPod: boolean;
    /**
     * The team asks for replacements when it loses members.
     */
    readonly requestsReinforcements: boolean;
    /**
     * The team's members are vehicle thieves.
     *
     * The Ares team script's Take Vehicles action turns the team's infantry
     * into vehicle thieves, so they hijack the vehicles they meet rather
     * than garrison them.
     */
    readonly takesVehicles: boolean;
    /**
     * The team's members garrison a structure.
     *
     * The Ares team script's Garrison Structure action makes the team's
     * members garrison a structure rather than hijack one.
     */
    readonly garrisonsStructure: boolean;
    /**
     * The team's members complain when they are given an order.
     *
     * The retail `TeamType.Whiner` makes a team member invoke the AI's
     * base-attacked response when its base is attacked, so it turns back to
     * defend rather than staying with its squad.
     */
    readonly whines: boolean;
    /**
     * The team complains about the player instead of fighting.
     */
    readonly complains: boolean;
    /**
     * The team complains when it is told to do something.
     */
    readonly complainsAboutOrders: boolean;
}

/**
 * The decisions a team's authored keys lead to.
 *
 * The defaults are the retail defaults for a team that authors none of the
 * keys, so a vanilla `ai(md).ini` team behaves exactly as the bot did before.
 */
export function resolveAiTeamDecisions(
    keys: AiTeamBehaviourKeys | null | undefined,
): AiTeamDecisions {
    const authored = keys ?? {};
    return {
        mayBeLoaded: authored.loadable === true,
        requiresFullStrength: authored.full === true,
        createdAutomatically: authored.autocreate === true,
        builtInAdvance: authored.prebuild === true,
        arrivesByDropPod: authored.droppod === true,
        requestsReinforcements: authored.reinforce === true,
        takesVehicles: authored.takeVehicles === true,
        garrisonsStructure: authored.garrisonStructure === true,
        whines: authored.whiner === true,
        complains: authored.annoyance === true,
        complainsAboutOrders: authored.whiner === true,
    };
}

/**
 * The decisions of an authored team.
 *
 * A team the trigger database does not know yields the default decisions,
 * which are the decisions the bot had before the keys were consumed.
 */
export function resolveAiTeamDecisionsOf(
    teamType: AiTeamType | null | undefined,
): AiTeamDecisions {
    return resolveAiTeamDecisions(aiTeamDecisionKeysOf(teamType));
}

/**
 * Whether the team may be used given how strong the player is.
 *
 * `TeamType.Full=yes` reserves the team for a player who is not behind, so
 * a team that is behind does not get it.
 */
export function aiTeamIsUsable(
    teamType: AiTeamType | null | undefined,
    atFullStrength: boolean,
): boolean {
    if (!resolveAiTeamDecisionsOf(teamType).requiresFullStrength) {
        return true;
    }
    return atFullStrength;
}
