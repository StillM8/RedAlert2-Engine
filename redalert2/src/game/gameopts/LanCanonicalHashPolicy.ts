import { OBS_COUNTRY_ID } from "./constants";
import { isCampaignGameOpts } from "./GameOpts";
import { hasSkirmishReplayContentMarker } from "./SkirmishReplayOpts";

/** Explicit new LAN/replay policy. The old local HUD checksum in unmarked
 * recordings remains legacy; it cannot be reconstructed by guessing clicks. */
export const LAN_CANONICAL_ORDER_HASH = "ordered-v1" as const;
export const LAN_CANONICAL_HASH_IDENTITY_SUFFIX = "|lan-order-selection-ordered-v1";

export function composeLanCanonicalHashIdentity(contentIdentity: string): string {
    return contentIdentity + LAN_CANONICAL_HASH_IDENTITY_SUFFIX;
}

export function hasLanCanonicalHashMarker(value: unknown): boolean {
    return !!value && typeof value === "object" &&
        (Object.prototype.hasOwnProperty.call(value, "lanCanonicalOrderHash") ||
            Object.prototype.hasOwnProperty.call(value, "lanSeedMillis"));
}

export function isLanSeedMillis(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 &&
        Math.floor(value / 1000) <= 0xffffffff;
}

/** The paired option and exact map identity must belong to an original
 * non-campaign LAN roster. Neither an imported native match nor an old solo
 * replay is upgraded by resemblance to a LAN match. */
export function isCanonicalLanHashOpts(value: unknown): value is {
    lanCanonicalOrderHash: typeof LAN_CANONICAL_ORDER_HASH; lanSeedMillis: number;
} {
    if (!value || typeof value !== "object" || !hasLanCanonicalHashMarker(value) ||
        isCampaignGameOpts(value) || hasSkirmishReplayContentMarker(value) ||
        Object.prototype.hasOwnProperty.call(value, "ordinaryNavalAi")) return false;
    const opts = value as Record<string, any>;
    const humans = Array.isArray(opts.humanPlayers) ? Array.from(opts.humanPlayers) : [];
    return Object.prototype.hasOwnProperty.call(opts, "lanCanonicalOrderHash") &&
        Object.prototype.hasOwnProperty.call(opts, "lanSeedMillis") &&
        opts.lanCanonicalOrderHash === LAN_CANONICAL_ORDER_HASH && isLanSeedMillis(opts.lanSeedMillis) &&
        opts.cncNetSession === undefined && opts.cncNetInitialAlliances === undefined &&
        opts.phobosEffectiveMapDigest === undefined && humans.length >= 2 &&
        humans.every((human: any) => !!human && typeof human.name === "string" && !!human.name.trim()) &&
        new Set(humans.map((human: any) => human.name)).size === humans.length &&
        typeof opts.mapName === "string" && !!opts.mapName.trim() &&
        typeof opts.mapDigest === "string" && /^[0-9a-f]{1,8}$/.test(opts.mapDigest) &&
        Number.isSafeInteger(opts.mapSizeBytes) && opts.mapSizeBytes > 0;
}

/** Fresh actual descriptor and game creation must agree on the *unrounded*
 * original host timestamp. No historical seed remainder is inferred. */
export function assertCanonicalLanLaunch(opts: unknown, timestamp: unknown): asserts opts is {
    lanCanonicalOrderHash: typeof LAN_CANONICAL_ORDER_HASH; lanSeedMillis: number;
} {
    if (!isCanonicalLanHashOpts(opts) || !isLanSeedMillis(timestamp) || opts.lanSeedMillis !== timestamp) {
        throw new Error("Invalid canonical LAN hash or launch seed marker");
    }
}

/** Replays serialize whole-second header time and the exact host seed in
 * existing GameOpts JSON. Marked LAN recordings are histories, not save
 * snapshots: a canonical command-context snapshot codec is not qualified. */
export function canonicalLanReplaySeed(opts: unknown, seconds: unknown, worldState?: unknown, extensionState?: unknown): number | undefined {
    if (!hasLanCanonicalHashMarker(opts)) return undefined;
    if (!isCanonicalLanHashOpts(opts) || typeof seconds !== "number" || !Number.isSafeInteger(seconds) ||
        seconds < 0 || seconds > 0xffffffff || Math.floor(opts.lanSeedMillis / 1000) !== seconds ||
        worldState !== undefined || extensionState !== undefined) {
        throw new Error("Invalid canonical LAN replay hash, exact seed or snapshot marker");
    }
    return opts.lanSeedMillis;
}

/** Match actions address exact Player names. Reject ambiguous, sparse or
 * reordered slot assignments before admitting new marked LAN commands. */
export function assertCanonicalLanAssignments(opts: unknown, assignments: unknown, localPeerId?: string, localPlayerName?: string): void {
    if (!isCanonicalLanHashOpts(opts) || !Array.isArray(assignments)) {
        throw new Error("Invalid canonical LAN human assignments");
    }
    const {humanPlayers, maxSlots} = opts as any;
    const visibleSlots = maxSlots + (humanPlayers[0].countryId === OBS_COUNTRY_ID ? 1 : 0);
    const rows = Array.from(assignments);
    if (!Number.isSafeInteger(maxSlots) || maxSlots < 2 || !Number.isSafeInteger(visibleSlots) ||
        rows.length !== humanPlayers.length || !rows.every(row => !!row &&
            typeof row.peerId === "string" && !!row.peerId.trim() && typeof row.name === "string" &&
            Number.isSafeInteger(row.slotIndex) && row.slotIndex >= 0 && row.slotIndex < visibleSlots) ||
        new Set(rows.map(row => row.peerId)).size !== rows.length ||
        new Set(rows.map(row => row.slotIndex)).size !== rows.length ||
        !rows.slice().sort((a,b) => a.slotIndex-b.slotIndex).every((row,index) => row.name === humanPlayers[index].name) ||
        ((localPeerId !== undefined || localPlayerName !== undefined) &&
            !rows.some(row => row.peerId === localPeerId && row.name === localPlayerName))) {
        throw new Error("Invalid canonical LAN human assignments");
    }
}

/** Only new marked histories get the strict complete-global-terminal contract.
 * At every recorded checkpoint verify the existing full game hash, not just
 * the canonical command-context component. No historical hash is invented. */
export function canonicalLanReplayHistory(replay: {
    gameOpts?: unknown; gameTimestamp?: unknown; finishedTick?: unknown;
    actionRecords?: unknown; hashCheckpoints?: unknown;
    worldState?: unknown; extensionState?: unknown;
}): number | undefined {
    const seed = canonicalLanReplaySeed(replay.gameOpts, replay.gameTimestamp, replay.worldState, replay.extensionState);
    if (seed === undefined) return undefined;
    const end = replay.finishedTick;
    const checkpoints = replay.hashCheckpoints;
    const actions = replay.actionRecords;
    const uint = (value: unknown, max: number): value is number => typeof value === "number" &&
        Number.isSafeInteger(value) && value >= 0 && value <= max;
    if (!uint(end,0xffffffff) || end === 0 || !Array.isArray(checkpoints) ||
        checkpoints.length !== Math.floor((end-1)/300)+2 || !Array.isArray(actions) ||
        !Array.from(checkpoints).every((cp,index) => !!cp &&
            cp.tick === (index === checkpoints.length-1 ? end : index*300) && uint(cp.hash,0xffffffff))) {
        throw new Error("Invalid canonical LAN replay checkpoint or committed terminal frontier");
    }
    let previous = -1;
    for (const action of actions) {
        if (!action || !uint(action.tick,end-1) || action.tick < previous ||
            !uint(action.playerId,255) || !uint(action.actionType,255) || !(action.data instanceof Uint8Array)) {
            throw new Error("Invalid canonical LAN replay action history");
        }
        previous = action.tick;
    }
    return seed;
}
