import type { CampaignMissionDefinition } from "./CampaignTypes";
import { isUnresolvedCampaignTextLabel } from "./CampaignCsfResolver";
import { getCampaignLaunch } from "./CampaignLaunch";
import { isCampaignGameOpts } from "@/game/gameopts/GameOpts";

function scenarioKey(value: unknown): string | undefined {
    return typeof value === "string" && value.trim()
        ? value.trim().replace(/\\/g, "/").replace(/^\.\//, "").toLocaleLowerCase("en-US")
        : undefined;
}

/** Presentation only: the actual selected map, not the campaign's first
 * scenario, decides which authored mission is shown. A missing unresolved
 * CSF label is not useful prose; preserve a genuine explicit empty briefing
 * (no text), and otherwise retain the existing country fallback. */
export function resolveCampaignLoadingBriefing(
    gameOptions: any,
    mapFile: {isCampaign?: boolean},
    isSinglePlayer: boolean,
    loadMission: (scenario:string) => CampaignMissionDefinition | undefined,
): string | undefined {
    if (!isSinglePlayer || gameOptions?.cncNetSession || (!isCampaignGameOpts(gameOptions) && !mapFile?.isCampaign))
        return undefined;
    const key = scenarioKey(gameOptions?.mapName);
    if (!key) return undefined;
    let mission: CampaignMissionDefinition | undefined;
    try { mission = loadMission(gameOptions.mapName); }
    catch { /* Optional presentation must not prevent the mission from opening. */ }
    if (!mission) {
        const saved = getCampaignLaunch(gameOptions)?.campaign?.mission;
        if (scenarioKey(saved?.mapFile) === key) mission = saved;
    }
    if (scenarioKey(mission?.mapFile) !== key) return undefined;
    const text = mission?.briefing;
    if (!text || typeof text.value !== "string") return undefined;
    if (isUnresolvedCampaignTextLabel(text)) return undefined;
    return text.value;
}
