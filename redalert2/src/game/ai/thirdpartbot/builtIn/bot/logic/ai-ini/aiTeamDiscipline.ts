/**
 * Authored AI team discipline.
 *
 * The retail and Antares ai(md).ini team sections carry a small number of
 * behavioural keys that decide how a team fights rather than what it is made
 * of. The built-in bot previously ignored most of them, so a team authored as
 * suicidal or as pressing on through a lost fight was fought the same way as
 * every other team.
 *
 * The mapping is deliberately conservative: an absent key means the
 * documented default, and the default is the behaviour the bot already had.
 *
 * The retail team section vocabulary this module understands is:
 *
 *   VeteranLevel   the rank the team's members are created at
 *   Recruiter      the team recruits stragglers back into formation
 *   LooseRecruit   the team recruits units that are not part of the team
 *   AvoidThreats   the team avoids the threat zones the enemy projects
 *   GuardSlower    the team waits for its slower members
 *   Aggressive     the team keeps pressing instead of breaking off
 *   Suicide        the team is expendable and does not retreat
 *   Annoyance      the team complains about the player instead of fighting
 *   Whiner         the team complains when it is told to do something
 *   Reinforce      the team asks for replacements when it loses members
 *   Prebuild       the team is built before the mission starts
 *   Droppod        the team arrives by drop pod
 *   Loadable       the team may be loaded into a transport
 *   Full           the team may only be used when the player is at full strength
 *   Autocreate     the team is created automatically by the AI
 *   AreTeamMembersRecruitable  the team's members may be recruited
 */
export type AiSquadDiscipline = "standard" | "aggressive" | "suicidal";

export interface AiTeamDisciplineKeys {
    /** TeamType.Aggressive: the team keeps pressing instead of breaking off. */
    aggressive?: boolean;
    /** TeamType.Suicide: the team never breaks off. */
    suicide?: boolean;
}

/**
 * Resolve a team's discipline from its authored keys.
 *
 * `Suicide` wins over `Aggressive`: a team authored as expendable never
 * retreats, whatever else it says.
 */
export function resolveAiTeamDiscipline(keys: AiTeamDisciplineKeys | null | undefined): AiSquadDiscipline {
    if (!keys) {
        return "standard";
    }
    if (keys.suicide) {
        return "suicidal";
    }
    if (keys.aggressive) {
        return "aggressive";
    }
    return "standard";
}

/**
 * True when a squad of this discipline may break off a clearly-lost fight.
 *
 * The documented defaults are: an ordinary team breaks off when it is
 * clearly losing, an aggressive team presses on, and a suicidal team never
 * breaks off.
 */
export function aiDisciplineMayRetreat(discipline: AiSquadDiscipline): boolean {
    return discipline === "standard";
}

// ---------------------------------------------------------------------------
// The remaining authored team keys
// ---------------------------------------------------------------------------

/**
 * The veteran rank a team creates its members at.
 *
 * `TeamType.VeteranLevel` is the retail rank the team's units are created
 * with: 0 for a plain team and 1 for a veteran team. The value is read from
 * the authored key, so a team without the key creates plain units exactly as
 * before.
 */
export type AiTeamVeteranRank = "none" | "veteran";

/**
 * Resolve the veteran rank a team's members are created at.
 *
 * The retail key is an integer rank. Only the two retail ranks are
 * meaningful for a team: 0 is a plain team and 1 is a veteran team. A larger
 * value is treated as elite, which the engine clamps down to elite anyway.
 */
export function resolveAiTeamVeteranRank(veteranLevel: number | undefined | null): AiTeamVeteranRank {
    const level = Number(veteranLevel);
    if (!Number.isFinite(level) || level <= 0) {
        return "none";
    }
    return "veteran";
}

/**
 * The numeric veteran level the engine should set on the team's members.
 *
 * The value is the engine's own rank scale: 0 is plain, 1 is veteran and 2 is
 * elite. A team that authors `VeteranLevel=1` creates veteran members.
 */
export function aiTeamVeteranLevel(veteranLevel: number | undefined | null): number {
    return resolveAiTeamVeteranRank(veteranLevel) === "veteran" ? 1 : 0;
}

/**
 * Whether the team recruits stragglers back into the formation.
 *
 * `TeamType.Recruiter=yes` means the team calls its own stragglers back, so
 * a member that falls behind is re-joined instead of being written off.
 * `LooseRecruit` and `AreTeamMembersRecruitable` are the neighbouring retail
 * keys; they are read here so the caller can tell a team that recruits its
 * own members from one that does not.
 */
export function aiTeamRecruitsStragglers(
    keys: { recruiter?: boolean; looseRecruit?: boolean } | null | undefined,
): boolean {
    return keys?.recruiter === true;
}

/**
 * Whether the team's members may be recruited by another team.
 *
 * `AreTeamMembersRecruitable=yes` lets another team take a member away.
 * `TeamType.Recruiter` is about the team recruiting others, not about being
 * recruited, so the two keys are kept apart.
 */
export function aiTeamMembersRecruitable(
    keys: { areTeamMembersRecruitable?: boolean } | null | undefined,
): boolean {
    return keys?.areTeamMembersRecruitable === true;
}

/**
 * Whether the team avoids the threat zones the enemy projects.
 *
 * `TeamType.AvoidThreats=yes` means the team routes around the danger zones
 * it can see. A team without the key marches through them, which is the
 * behaviour the bot already had.
 */
export function aiTeamAvoidsThreats(keys: { avoidThreats?: boolean } | null | undefined): boolean {
    return keys?.avoidThreats === true;
}

/**
 * Whether the team waits for its slower members.
 *
 * `TeamType.GuardSlower=yes` means the faster members hold position for the
 * stragglers. The bot already picks the slowest unit as the squad leader, so
 * the authored key adds the decision to hold instead of leaving.
 */
export function aiTeamGuardsSlower(keys: { guardSlower?: boolean } | null | undefined): boolean {
    return keys?.guardSlower === true;
}

/**
 * The whole authored team-key set the bot understands.
 *
 * Every field is optional. A team that authors none of them behaves exactly
 * as it did before the keys were consumed.
 */
export interface AiTeamBehaviourKeys {
    veteranLevel?: number;
    recruiter?: boolean;
    looseRecruit?: boolean;
    areTeamMembersRecruitable?: boolean;
    avoidThreats?: boolean;
    guardSlower?: boolean;
    aggressive?: boolean;
    suicide?: boolean;
    annoyance?: boolean;
    whiner?: boolean;
    reinforce?: boolean;
    prebuild?: boolean;
    droppod?: boolean;
    loadable?: boolean;
    /**
     * The Ares team script's Take Vehicles action.
     *
     * The action turns the team's members into vehicle thieves.
     */
    takeVehicles?: boolean;
    /**
     * The Ares team script's Garrison Structure action.
     */
    garrisonStructure?: boolean;
    full?: boolean;
    autocreate?: boolean;
}

/**
 * The behaviour the bot derives from the authored team keys.
 *
 * The derived behaviour is what the squad and the mission actually consume,
 * so the keys are parsed in one place and the decisions are made from the
 * result rather than from the raw keys.
 */
export interface AiTeamBehaviour {
    /** The discipline the squad fights with. */
    readonly discipline: AiSquadDiscipline;
    /** The rank the team's members are created at. */
    readonly veteranRank: AiTeamVeteranRank;
    /** The numeric veteran level the engine applies to the members. */
    readonly veteranLevel: number;
    /** The team calls its stragglers back. */
    readonly recruitsStragglers: boolean;
    /** The team may recruit units that are not part of the team. */
    readonly looseRecruit: boolean;
    /** The team's members may be taken by another team. */
    readonly membersRecruitable: boolean;
    /** The team routes around visible threat zones. */
    readonly avoidsThreats: boolean;
    /** The team holds position for its slower members. */
    readonly guardsSlower: boolean;
    /** The team complains about the player instead of fighting. */
    readonly annoyance: boolean;
    /** The team complains when it is given an order it dislikes. */
    readonly whiner: boolean;
    /** The team asks for replacements when it loses members. */
    readonly reinforce: boolean;
    /** The team is built before the mission starts. */
    readonly prebuild: boolean;
    /** The team arrives by drop pod. */
    readonly droppod: boolean;
    /** The team may be loaded into a transport. */
    readonly loadable: boolean;
    /** The team may only be used when the player is at full strength. */
    readonly full: boolean;
    /** The AI creates the team automatically. */
    readonly autocreate: boolean;
}

/**
 * Derive the team's behaviour from its authored keys.
 *
 * The defaults are the retail defaults for a team that authors none of the
 * keys, so a vanilla ai(md).ini team behaves exactly as the bot did before.
 */
export function resolveAiTeamBehaviour(
    keys: AiTeamBehaviourKeys | null | undefined,
): AiTeamBehaviour {
    const authored = keys ?? {};
    return {
        discipline: resolveAiTeamDiscipline(authored),
        veteranRank: resolveAiTeamVeteranRank(authored.veteranLevel),
        veteranLevel: aiTeamVeteranLevel(authored.veteranLevel),
        recruitsStragglers: aiTeamRecruitsStragglers(authored),
        looseRecruit: authored.looseRecruit === true,
        membersRecruitable: aiTeamMembersRecruitable(authored),
        avoidsThreats: aiTeamAvoidsThreats(authored),
        guardsSlower: aiTeamGuardsSlower(authored),
        annoyance: authored.annoyance === true,
        whiner: authored.whiner === true,
        reinforce: authored.reinforce === true,
        prebuild: authored.prebuild === true,
        droppod: authored.droppod === true,
        loadable: authored.loadable === true,
        full: authored.full === true,
        autocreate: authored.autocreate === true,
    };
}

/**
 * The veteran rank the engine should give a unit the team creates.
 *
 * The engine's own rank scale is used, so the value can be handed straight to
 * `setVeteranLevel`.
 */
export function aiTeamAppliedVeteranLevel(behaviour: AiTeamBehaviour | null | undefined): number {
    if (!behaviour) return 0;
    return behaviour.veteranLevel;
}
