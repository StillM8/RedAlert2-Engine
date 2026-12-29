/**
 * Consumption of the authored AI team keys.
 *
 * The retail and Antares ai(md).ini team sections carry a small number of
 * behavioural keys. The bot now derives a concrete behaviour from them, and
 * this module is the single place where that derivation lives so the mission,
 * the squad and the tests cannot drift apart.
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
 * The team keys the behaviour is derived from.
 *
 * The trigger database parses the whole retail team section, so the raw
 * `AiTeamType` is the source of truth. The helper below maps it onto the
 * subset the bot consumes.
 */
export function aiTeamBehaviourKeysOf(teamType: AiTeamType | null | undefined): AiTeamBehaviourKeys {
    if (!teamType) {
        return {};
    }
    return {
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
        takeVehicles: (teamType as any).takeVehicles === true,
        garrisonStructure: (teamType as any).garrisonStructure === true,
        full: teamType.full,
        autocreate: teamType.autocreate,
    };
}

/**
 * The behaviour of an authored team.
 *
 * A team the trigger database does not know yields the default behaviour,
 * which is the behaviour the bot had before the keys were consumed.
 */
export function resolveAiTeamBehaviourOf(teamType: AiTeamType | null | undefined): AiTeamBehaviour {
    return resolveAiTeamBehaviour(aiTeamBehaviourKeysOf(teamType));
}

/**
 * The rank the team's members are created at.
 *
 * `TeamType.VeteranLevel` is the retail rank of the team's units. Only the
 * retail ranks are meaningful for a team: 0 is a plain team and 1 is a
 * veteran team.
 */
export function aiTeamVeteranRankOf(teamType: AiTeamType | null | undefined): number {
    return resolveAiTeamBehaviourOf(teamType).veteranLevel;
}

/**
 * Whether the team calls its stragglers back.
 *
 * `TeamType.Recruiter=yes` means the team re-joins a member that fell behind
 * instead of writing it off. The bot's squad already pulls a far-away member
 * back towards the centre of mass; the recruiter key decides whether a member
 * that CANNOT catch up is abandoned or held for.
 */
export function aiTeamRecruitsStragglersOf(teamType: AiTeamType | null | undefined): boolean {
    return resolveAiTeamBehaviourOf(teamType).recruitsStragglers;
}

/**
 * Whether the team avoids the threat zones the enemy projects.
 *
 * `TeamType.AvoidThreats=yes` means the team routes around the danger it can
 * see. The bot already reacts to the hazards it knows about (Firestorm walls,
 * Ivan bombs); the key decides whether the squad keeps its distance from the
 * enemy threat zones in general.
 */
export function aiTeamAvoidsThreatsOf(teamType: AiTeamType | null | undefined): boolean {
    return resolveAiTeamBehaviourOf(teamType).avoidsThreats;
}

/**
 * Whether the team waits for its slower members.
 *
 * `TeamType.GuardSlower=yes` means the faster members hold position for the
 * stragglers. The bot already leads with the slowest ground unit, so the key
 * decides whether the squad may leave a member behind when it cannot catch
 * up.
 */
export function aiTeamGuardsSlowerOf(teamType: AiTeamType | null | undefined): boolean {
    return resolveAiTeamBehaviourOf(teamType).guardsSlower;
}
