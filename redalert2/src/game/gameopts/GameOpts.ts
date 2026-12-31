import type { CnCNetMatchSession } from "@/network/cncnet/CnCNetSession";
import type { CampaignLaunch as CatalogCampaignLaunch, CampaignDifficultyValue } from "@/campaign/CampaignTypes";

export interface CampaignSession {
    campaignId?: string;
    battleId?: string;
    missionId?: string;
    scenario?: string;
    mapName?: string;
    mapFile?: string;
    playerHouse?: string;
    side?: number | string;
    sideName?: string;
    playerName?: string;
    difficulty?: number | string;
    buildOffAlly?: boolean;
    globalVariables?: Record<string, boolean | number>;
    alternateStartLocation?: boolean;
    alternateNextScenario?: boolean;
    nextScenario?: string;
    altNextScenario?: string;
    endOfGame?: boolean;
    skipScore?: boolean;
    oneTimeOnly?: boolean;
    ignoreGlobalAITriggers?: boolean;
    fixedAlliance?: boolean;
    [key: string]: unknown;
}
export interface CampaignLaunchOptions extends CampaignSession {
    session?: CampaignSession;
}
export type CampaignGameOptions = CatalogCampaignLaunch | CampaignLaunchOptions | CampaignSession;
export type CampaignLaunch = CatalogCampaignLaunch | CampaignLaunchOptions;
export type CampaignRuntimeSession = CampaignSession;
function isLaunchLike(value: Record<string, any>): boolean {
    return value.kind === "campaign-launch" ||
        (typeof value.battleId === "string" && typeof value.mapFile === "string" && typeof value.scenario === "string");
}
function sessionFromLaunch(value: Record<string, any>): CampaignSession {
    return {
        ...value,
        campaignId: value.campaignId ?? value.battleId,
        missionId: value.missionId ?? value.scenario,
        mapName: value.mapName ?? value.mapFile,
        playerHouse: value.playerHouse ?? value.sideName ?? (typeof value.side === "string" ? value.side : undefined),
        difficulty: value.difficulty,
        nextScenario: value.nextScenario,
        altNextScenario: value.altNextScenario,
    };
}
export function getCampaignSession(value: unknown): CampaignSession | undefined {
    if (value === true) {
        return {};
    }
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const candidate = value as Record<string, any>;
    if (isLaunchLike(candidate)) {
        return sessionFromLaunch(candidate);
    }
    const nested = candidate.campaignLaunch ?? candidate.session ?? candidate.campaignSession ?? candidate.campaign;
    if (nested && typeof nested === "object") {
        const nestedSession = getCampaignSession(nested);
        return nestedSession ? { ...nestedSession, ...candidate } : undefined;
    }
    if (candidate.campaignId || candidate.battleId || candidate.missionId || candidate.playerHouse ||
        candidate.scenario || candidate.nextScenario || candidate.altNextScenario) {
        return candidate as CampaignSession;
    }
    return undefined;
}
export function isCampaignGameOpts(value: unknown): boolean {
    if (value === true) {
        return true;
    }
    if (!value || typeof value !== "object") {
        return false;
    }
    const candidate = value as Record<string, any>;
    return Boolean(
        candidate.isCampaign ||
        candidate.campaignLaunch ||
        candidate.campaign ||
        candidate.campaignSession ||
        isLaunchLike(candidate) ||
        getCampaignSession(candidate.session),
    );
}
export function isHumanPlayerInfo(info: any): boolean {
    return Boolean(info && typeof info === "object" && "name" in info);
}
export enum AiDifficulty {
    Brutal = 0,
    Medium = 1,
    Easy = 2,
    MediumSea = 3,
    Normal = 4,
    Custom = 5,
}
export interface HumanPlayerInfo {
    name: string;
    countryId: number;
    colorId: number;
    startPos: number;
    teamId: number;
}
export interface AiPlayerInfo {
    difficulty: AiDifficulty;
    customBotId?: string;
    countryId: number;
    colorId: number;
    startPos: number;
    teamId: number;
}
/** Explicit offline imported launch diplomacy, in canonical PlayerList order.
 * It is independent of dynamic alliance permission and ordinary lobby teams. */
export interface CnCNetInitialAllianceSetup {
    version: 1;
    allowChanges: boolean;
    roster: {name:string;ai:boolean}[];
    pairs: [number,number][];
}
export interface GameOpts {
    gameMode: number;
    gameSpeed: number;
    credits: number;
    unitCount: number;
    shortGame: boolean;
    superWeapons: boolean;
    buildOffAlly: boolean;
    mcvRepacks: boolean;
    cratesAppear: boolean;
    hostTeams?: boolean;
    destroyableBridges: boolean;
    multiEngineer: boolean;
    noDogEngiKills: boolean;
    mapName: string;
    mapTitle: string;
    mapDigest: string;
    /** Effective selected map identity for offline Phobos -Include games. */
    phobosEffectiveMapDigest?: string;
    /** Only newly admitted offline skirmish recordings use the prepared
     * simulation content identity. Unmarked legacy/network records retain
     * their original shell hash admission policy. */
    offlineSkirmishContentIdentity?: "prepared-v1";
    /** New unmodded Standard solo matches only. Omitted legacy recordings
     * retain the previous deterministic AI policy. */
    ordinaryNavalAi?: "coastal-v1" | "coastal-v2";
    /** New LAN-only authoritative ordered command-selection hash and exact
     * host launch seed. These are paired; historical records omit both. */
    lanCanonicalOrderHash?: "ordered-v1";
    lanSeedMillis?: number;
    mapSizeBytes: number;
    maxSlots: number;
    mapOfficial: boolean;
    humanPlayers: HumanPlayerInfo[];
    aiPlayers: (AiPlayerInfo | undefined)[];
    campaign?: CampaignGameOptions | boolean;
    session?: CampaignSession;
    campaignSession?: CampaignSession;
    isCampaign?: boolean;
    /** Selected difficulty for authored mission trigger masks. Legacy
     * record headers may omit this option; absence keeps normal behavior. */
    difficulty?: CampaignDifficultyValue;
    /** Newly launched stock solo mission team objective instructions and
     * the scoped explicit transport program. Missing in historical recordings
     * means those programs remain unsupported. */
    stockTeamObjectiveScripts?: true;
    /**
     * The C&C Net session the match is played in, read from the
     * `spawn.ini` the C&C Net client writes beside the game.
     */
    cncNetSession?: CnCNetMatchSession;
    cncNetInitialAlliances?: CnCNetInitialAllianceSetup;
    unknown?: string;
}
