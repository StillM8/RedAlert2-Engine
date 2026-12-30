import { isPreparedOfflineSkirmishReplayOpts } from "./SkirmishReplayOpts";
import { AiDifficulty, type GameOpts } from "./GameOpts";
import { GameModeType } from "@/game/ini/GameModeType";
import { hasLanCanonicalHashMarker } from "./LanCanonicalHashPolicy";

/** Built-in ordinary coastal production is a new-game policy, not a global
 * bot behavior change. Historical replay/save records omit this option and
 * must keep their original autonomous AI decisions. */
export const ORDINARY_NAVAL_AI_POLICY = "coastal-v1" as const;
export const ORDINARY_NAVAL_AI_IDENTITY_SUFFIX = "|ordinary-naval-ai-coastal-v1";
export const ORDINARY_COASTAL_YARD_AI_POLICY = "coastal-v2" as const;
export const ORDINARY_COASTAL_YARD_AI_IDENTITY_SUFFIX = "|ordinary-naval-ai-coastal-v2";

export function isOrdinaryNavalAiPolicy(value: unknown): value is typeof ORDINARY_NAVAL_AI_POLICY | typeof ORDINARY_COASTAL_YARD_AI_POLICY {
    return value === ORDINARY_NAVAL_AI_POLICY || value === ORDINARY_COASTAL_YARD_AI_POLICY;
}
export function hasOrdinaryCoastalYardAiPolicy(opts: unknown): boolean {
    return hasOrdinaryNavalAiMarker(opts) && (opts as GameOpts).ordinaryNavalAi === ORDINARY_COASTAL_YARD_AI_POLICY;
}
// This is a simulation policy namespace, not a change to the stock engine's
// global prepared graph fingerprint or the independent LAN hash protocol.
// Older same-version clients compare the bare graph and must reject marked
// records rather than silently reconstructing the older autonomous bot.
export function composeOrdinaryNavalAiReplayIdentity(baseIdentity: string, opts: unknown): string {
    if (!hasOrdinaryNavalAiMarker(opts)) return baseIdentity;
    assertOrdinaryNavalAiPolicy(opts as GameOpts,true);
    if (typeof baseIdentity !== "string" || !baseIdentity.trim()) throw new Error("Prepared naval AI content identity unavailable");
    return baseIdentity + (hasOrdinaryCoastalYardAiPolicy(opts)
        ? ORDINARY_COASTAL_YARD_AI_IDENTITY_SUFFIX : ORDINARY_NAVAL_AI_IDENTITY_SUFFIX);
}
// The shipped mpmodescd.ini [Battle] Standard lobby has ID 1. ID 0
// appears only in older authored fixtures; Team Game 9 is also Battle.
export const ORDINARY_NAVAL_AI_STANDARD_MODE = 1;
export function ordinaryNavalAiStandardMode(modeId: unknown, mode: {id?:number;type?:number;mapFilter?:string}|undefined): boolean {
    return modeId === ORDINARY_NAVAL_AI_STANDARD_MODE && mode?.id === ORDINARY_NAVAL_AI_STANDARD_MODE &&
        mode.type === GameModeType.Battle && mode.mapFilter?.toLowerCase() === "standard";
}

export function hasOrdinaryNavalAiMarker(value: unknown): boolean {
    return !!value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "ordinaryNavalAi");
}

export function ordinaryNavalAiSupportedProfile(profile: string, activeMod: string | undefined,
    npatch: string, phobos: string): boolean {
    return (profile === "ra2" || profile === "yr") && !activeMod && npatch === "none" && phobos === "none";
}

export function canUseOrdinaryNavalAi(value: unknown): boolean {
    if (!isPreparedOfflineSkirmishReplayOpts(value) || hasLanCanonicalHashMarker(value)) return false;
    const opts = value as GameOpts;
    const ai = Array.isArray(opts.aiPlayers) ? opts.aiPlayers.filter(Boolean) : [];
    return opts.gameMode === ORDINARY_NAVAL_AI_STANDARD_MODE && ai.length > 0 &&
        ai.every(info => [AiDifficulty.Brutal,AiDifficulty.Medium,AiDifficulty.Easy,AiDifficulty.MediumSea,AiDifficulty.Normal]
            .includes(info!.difficulty) && info!.customBotId === undefined) &&
        opts.cncNetSession === undefined && opts.cncNetInitialAlliances === undefined &&
        opts.phobosEffectiveMapDigest === undefined;
}

/** Do not mark saved/loaded matches retroactively, including old prepared
 * offline records. Validate a loaded marker against both caller and record. */
export function resolveOrdinaryNavalAiOptions(opts: GameOpts, savedOpts: unknown, fresh: boolean,
    admittedOfflineStock: boolean): GameOpts {
    const marked = hasOrdinaryNavalAiMarker(opts), savedMarked = hasOrdinaryNavalAiMarker(savedOpts);
    if (marked || savedMarked) {
        if ((fresh && savedMarked) || !admittedOfflineStock || !canUseOrdinaryNavalAi(opts) ||
            (marked && !isOrdinaryNavalAiPolicy(opts.ordinaryNavalAi)) ||
            (!fresh && (!marked || !savedMarked || (savedOpts as GameOpts).ordinaryNavalAi !== opts.ordinaryNavalAi))) {
            throw new Error("Invalid ordinary naval AI policy marker");
        }
    }
    if (fresh && admittedOfflineStock && canUseOrdinaryNavalAi(opts)) {
        return { ...opts, ordinaryNavalAi: ORDINARY_COASTAL_YARD_AI_POLICY };
    }
    return opts;
}

export function assertOrdinaryNavalAiPolicy(opts: GameOpts, admittedStockStandardSolo: boolean): void {
    if (hasOrdinaryNavalAiMarker(opts) && (!admittedStockStandardSolo || !canUseOrdinaryNavalAi(opts) ||
        !isOrdinaryNavalAiPolicy(opts.ordinaryNavalAi))) {
        throw new Error("Invalid ordinary naval AI policy marker");
    }
}
