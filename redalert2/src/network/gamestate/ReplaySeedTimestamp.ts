import {isCampaignGameOpts} from "@/game/gameopts/GameOpts";
import { canonicalLanReplaySeed } from "@/game/gameopts/LanCanonicalHashPolicy";

// Only read the fields common to live and replay-wire option shapes.
interface ReplaySeedOpts {
    humanPlayers?: readonly { name?: unknown }[];
    aiPlayers?: readonly unknown[];
    cncNetSession?: unknown;
    cncNetInitialAlliances?: unknown;
    lanCanonicalOrderHash?: unknown;
    lanSeedMillis?: unknown;
}

/** Replay headers store whole seconds. The offline skirmish lobby reserves
 * game ID "0" and uses second-aligned milliseconds for launch and save-load.
 * Other session identifiers and network-marked recordings keep their existing
 * seed convention; do not guess from the numeric magnitude of the header. */
export function replaySeedTimestamp(gameId:string, seconds:number, opts:ReplaySeedOpts):number {
    const exactLanSeed = canonicalLanReplaySeed(opts, seconds);
    if (exactLanSeed !== undefined) return exactLanSeed;
    const human=Array.isArray(opts?.humanPlayers) && opts.humanPlayers.length===1 ? opts.humanPlayers[0] : undefined;
    return gameId==="0" && !!human && typeof human.name==="string" && !!human.name.trim() &&
        Array.isArray(opts.aiPlayers) && opts.aiPlayers.some(Boolean) &&
        !isCampaignGameOpts(opts) && !opts.cncNetSession && !opts.cncNetInitialAlliances
        ? seconds*1000 : seconds;
}
