import { isCampaignGameOpts, type GameOpts } from "./GameOpts";
import { OBS_COUNTRY_ID } from "./constants";

/** Explicit, local single-human campaign replay, not a network-marked or
 * inferred legacy session. Recorded options must establish this scope. */
export function isOfflineSoloCampaignReplayOpts(value: unknown): boolean {
    if (!value || typeof value !== "object" || !isCampaignGameOpts(value)) return false;
    const opts = value as Partial<GameOpts>;
    const human = Array.isArray(opts.humanPlayers) && opts.humanPlayers.length === 1 ? opts.humanPlayers[0] : undefined;
    return !opts.cncNetSession && !opts.cncNetInitialAlliances &&
        !!human && typeof human.name === "string" && !!human.name.trim() && human.countryId !== OBS_COUNTRY_ID;
}
