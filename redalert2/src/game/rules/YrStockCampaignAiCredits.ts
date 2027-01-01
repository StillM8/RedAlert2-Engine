import type { MapFile, MapFileHouse } from "@/data/MapFile";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { isMountedStockYrLegacyProfile, type YrAreaArmorProfile } from "./YrOrdinaryAreaArmorPolicy";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";

// Community-matched retail YR 1.001 (c2166a4), HouseClass::Read_INI:
// map-house Credits is expressed in hundreds. Non-player-control houses
// receive the initial amount directly. Human difficulty money deltas and
// legacy/extension formats are deliberately not interpreted in this slice.
export const YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY = "yr-stock-campaign-ai-credits-hundreds-v1" as const;
export type YrStockCampaignAiCreditsPolicy = "legacy" | typeof YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY;
export function resolveYrStockCampaignAiCreditsPolicy(profile: YrAreaArmorProfile|undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrStockCampaignAiCreditsPolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY : "legacy";
}
const normalized=(value: unknown)=>String(value??"").trim().toLocaleLowerCase("en-US");
const maxNativeCreditUnits=Math.floor(0x7fffffff/100);

/** Interpret only an explicitly authored, unambiguous nonhuman scenario
 * house during real local campaign initialization. Map metadata remains raw;
 * transport/lobby credits, trigger operands and all later money operations
 * are already ledger credits and are never multiplied. */
export function initialYrStockCampaignHouseCredits(
    policy: YrStockCampaignAiCreditsPolicy, map: MapFile, gameOpts: unknown,
    solo: boolean, humanHouse: Pick<MapFileHouse,"name"|"sectionName"|"index">|undefined, house: MapFileHouse, resolvedCountry: string,
): number|undefined {
    const legacy=house.credits;
    if(policy!==YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY||solo!==true||map.isCampaign!==true||
        !isOfflineSoloCampaignReplayOpts(gameOpts)||!humanHouse||humanHouse===house||
        house.playerControl!==false) return legacy;
    // A Basic.Player key must establish the unique actual map human; do not
    // interpret a fallback/ambiguous country alias or alternate launch as proof.
    const humanName=normalized(humanHouse.name), houseName=normalized(house.name),
        mapPlayer=normalized(map.player), country=normalized(resolvedCountry);
    if(!humanName||!houseName||!country||humanName===houseName||mapPlayer!==humanName||
        normalized(humanHouse.sectionName)!==humanName||normalized(house.sectionName)!==houseName||
        !map.houses.includes(humanHouse as MapFileHouse)||!map.houses.includes(house)||
        map.houses.filter(h=>normalized(h.name)===humanName||h.index===humanHouse.index).length!==1||
        map.houses.filter(h=>normalized(h.name)===houseName||h.index===house.index).length!==1||
        normalized(house.country)!==country||
        normalized(house.section?.getString?.("Country"))!==country) return legacy;
    const raw=house.section?.getString?.("Credits")?.trim();
    if(!raw||!(/^[1-9]\d*$/.test(raw))||typeof legacy!=="number"||!Number.isSafeInteger(legacy)||
        legacy<=0||legacy>maxNativeCreditUnits||String(legacy)!==raw) return legacy;
    return legacy*100;
}
