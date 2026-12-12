/**
 * Authored AI team discipline.
 *
 * The retail and Antares ai(md).ini team sections carry a small number of
 * behavioural keys that decide how a team fights rather than what it is made
 * of. The built-in bot previously ignored them, so a team authored as
 * suicidal or as pressing on through a lost fight was fought the same way as
 * every other team.
 *
 * The mapping is deliberately conservative: an absent key means the
 * documented default, and the default is the behaviour the bot already had.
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
