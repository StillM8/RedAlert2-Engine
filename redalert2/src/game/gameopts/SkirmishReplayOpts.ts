import { isCampaignGameOpts, type GameOpts } from "./GameOpts";

export const SKIRMISH_PREPARED_CONTENT_IDENTITY = "prepared-v1" as const;

/** Explicitly distinguish new local skirmish recordings from older replays:
 * one human alone is not evidence that a match was offline. */
export function hasSkirmishReplayContentMarker(value: unknown): boolean {
    return !!value && typeof value === "object" && "offlineSkirmishContentIdentity" in value;
}

/** Only the admitted local solo game writer may add the marker; callers must
 * check the actual session, not infer it from the options or human count. */
export function canRecordOfflineSkirmishReplayOpts(value: unknown): boolean {
    if (!value || typeof value !== "object" || isCampaignGameOpts(value)) return false;
    const opts = value as Partial<GameOpts>;
    const human = Array.isArray(opts.humanPlayers) && opts.humanPlayers.length === 1 ? opts.humanPlayers[0] : undefined;
    return !opts.cncNetSession && !opts.cncNetInitialAlliances &&
        !!human && typeof human.name === "string" && !!human.name.trim();
}

export function isPreparedOfflineSkirmishReplayOpts(value: unknown): boolean {
    if (!canRecordOfflineSkirmishReplayOpts(value)) return false;
    const opts = value as Partial<GameOpts>;
    return opts.offlineSkirmishContentIdentity === SKIRMISH_PREPARED_CONTENT_IDENTITY &&
        typeof opts.mapDigest === "string" && !!opts.mapDigest.trim();
}
