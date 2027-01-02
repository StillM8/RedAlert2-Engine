import { hasStockRa2MapSelectionArchive, STOCK_RA2_MAP_SELECTION_FILE, STOCK_RA2_MAP_SELECTION_MARKER } from "@/campaign/StockRa2MapSelection";
import { YR_ORDINARY_ORE_PURIFIER_MARKER } from "@/game/rules/YrOrdinaryOrePurifierPolicy";
import { YR_ORDINARY_NAVAL_CARGO_DEATH_MARKER } from "@/game/rules/YrOrdinaryNavalCargoDeathPolicy";
import {YR_ORDINARY_PAID_AIRCRAFT_REPAIR_POLICY} from "@/game/rules/YrOrdinaryPaidAircraftRepairPolicy";
import { YR_ORDINARY_DERIVED_INFANTRY_STANCE_MARKER } from "@/game/rules/YrOrdinaryDerivedInfantryStancePolicy";
import { YR_ORDINARY_NONCRAWLING_INFANTRY_POLICY } from "@/game/rules/YrOrdinaryNonCrawlingInfantryPolicy";
import { YR_ORDINARY_GROUND_DEPOT_REPAIR_POLICY } from "@/game/rules/YrOrdinaryGroundDepotRepairIdentity";
import { YR_STOCK_CAMPAIGN_LAND_CLEARED_POLICY } from "@/game/rules/YrStockCampaignLandClearedIdentity";
import { YR_STOCK_CAMPAIGN_NAVY_CLEARED_POLICY } from "@/game/rules/YrStockCampaignNavyClearedIdentity";
import { YR_STOCK_CAMPAIGN_BUILDINGS_CLEARED_POLICY } from "@/game/rules/YrStockCampaignBuildingsClearedPolicy";
import { YR_STOCK_CAMPAIGN_PAID_INFANTRY_ADJACENT_TAIL_POLICY } from "@/game/rules/YrStockCampaignPaidInfantryAdjacentTailPolicy";
import { YR_STOCK_CAMPAIGN_BUILD_INFANTRY_POLICY } from "@/game/rules/YrStockCampaignBuildInfantryPolicy";
import { YR_STOCK_CAMPAIGN_BATTLE_BUNKER_POLICY } from "@/game/rules/YrStockCampaignBattleBunkerPolicy";
import { YR_STOCK_CAMPAIGN_SPY_WAYPOINT_POLICY } from "@/game/rules/YrStockCampaignSpyWaypointPolicy";
import { YR_STOCK_CAMPAIGN_ATTACK_BUILDING_WAYPOINT_POLICY } from "@/game/rules/YrStockCampaignAttackBuildingWaypointPolicy";
import { YR_STOCK_CAMPAIGN_ATTACK_WAYPOINT_POLICY } from "@/game/rules/YrStockCampaignAttackWaypointPolicy";
import {YR_STOCK_CAMPAIGN_PAID_AI_DEMAND_POLICY} from "@/game/rules/YrStockCampaignPaidAiDemandPolicy";
import {resolveYrStockCampaignAiCreditsPolicy,YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY} from "@/game/rules/YrStockCampaignAiCredits";
import {resolveYrOrdinaryLowPowerPolicy,YR_ORDINARY_LOW_POWER_POLICY} from "@/game/rules/YrOrdinaryLowPowerPolicy";
import {resolveYrOrdinaryAirReturnPolicy,YR_ORDINARY_AIR_RETURN_POLICY} from "@/game/rules/YrOrdinaryAirReturnPolicy";
import {resolveYrOrdinaryExactVeteranPolicy,YR_ORDINARY_EXACT_VETERAN_POLICY} from "@/game/rules/YrOrdinaryExactVeteranPolicy";
import {resolveYrOrdinaryTechGroundHealPolicy,YR_ORDINARY_TECH_GROUND_HEAL_POLICY} from "@/game/rules/YrOrdinaryTechGroundHealPolicy";
import {resolveYrStockTriggerOutcomePolicy,YR_STOCK_TRIGGER_OUTCOME_POLICY} from "@/game/rules/YrStockTriggerOutcomePolicy";
import {resolveYrOrdinaryMedicTargetPolicy,YR_ORDINARY_MEDIC_TARGET_POLICY} from "@/game/rules/YrOrdinaryMedicTargetPolicy";
import {resolveYrOrdinaryInfantryPronePolicy,YR_ORDINARY_INFANTRY_PRONE_POLICY} from "@/game/rules/YrOrdinaryInfantryPronePolicy";
import {resolveYrOrdinaryBuildingRepairFeePolicy,YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY} from "@/game/rules/YrOrdinaryBuildingRepairFeePolicy";
import { resolveYrOrdinaryIncomeStartupPolicy,YR_ORDINARY_INCOME_STARTUP_POLICY } from "@/game/rules/YrOrdinaryIncomeStartupPolicy";
import { MapDigest } from "./MapDigest";
import { composeLanCanonicalHashIdentity } from "@/game/gameopts/LanCanonicalHashPolicy";
import { assertOrdinaryNavalAiPolicy, composeOrdinaryNavalAiReplayIdentity, hasOrdinaryNavalAiMarker,
    ordinaryNavalAiSupportedProfile, ordinaryNavalAiStandardMode } from "@/game/gameopts/OrdinaryNavalAiPolicy";
import type { GameOpts } from "@/game/gameopts/GameOpts";
import { resolvePhobosInclude, resolvePhobosInheritance } from "@/extensions/phobos/IniOptions";
import { resolvePhobosEdition, type PhobosEdition } from "@/extensions/phobos/MissionVariables";
import { resolveNpatchEdition, type NpatchEdition } from "@/extensions/npatch/Edition";
import { ThemeAudioFiles } from "./sound/ThemeAudioFiles";
import { IniFile } from '../data/IniFile';
import { ShpFile } from '../data/ShpFile';
import { VxlFile } from '../data/VxlFile';
import { TmpFile } from '../data/TmpFile';
import { Palette } from '../data/Palette';
import { Theater } from './Theater';
import { TheaterType } from './TheaterType';
import { version as appVersion } from '../version';
import { VirtualFileSystem } from '../data/vfs/VirtualFileSystem';
import { ResourceLayer } from '../data/vfs/ResourceLayer';
import { RealFileSystem } from '../data/vfs/RealFileSystem';
import { LazyResourceCollection } from './LazyResourceCollection';
import { WavFile } from '../data/WavFile';
import { LazyAsyncResourceCollection } from './LazyAsyncResourceCollection';
import { Mp3File } from '../data/Mp3File';
import { mixDatabase, sideBarCdFiles, sideBarFiles } from './mixDatabase';
import { GameResSource } from './gameRes/GameResSource';
import { Crc32 } from '../data/Crc32';
import { GameModes } from '../game/ini/GameModes';
import { IniSourceLoader, PhobosIncludeError } from './IniSourceLoader';
import * as stringUtils from '../util/string';
import { MapList } from './MapList';
import { VirtualFile } from '../data/vfs/VirtualFile';
import { HvaFile } from '../data/HvaFile';
import { MixinRulesType } from '../game/ini/MixinRulesType';
import { AppLogger } from '../util/logger';
import { GAME_PROFILES, type GameProfileDescriptor } from './GameProfile';
import { resolveYrOrdinaryAreaArmorPolicy, YR_ORDINARY_AREA_ARMOR_POLICY, type YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { resolveYrOrdinaryNavalFloatBeachPolicy, YR_ORDINARY_NAVAL_FLOATBEACH_POLICY } from "@/game/rules/YrOrdinaryNavalFloatBeachPolicy";
import { resolveYrOrdinaryNavalRepairFundsPolicy, YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY, YR_ORDINARY_NAVAL_REPAIR_STEP_MARKER } from "@/game/rules/YrOrdinaryNavalRepairFundsPolicy";
import { resolveYrOrdinaryAircraftRearmPriorityPolicy, YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY } from "@/game/rules/YrOrdinaryAircraftRearmPriorityPolicy";
import { resolveYrOrdinaryFactoryPlantResalePolicy, YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY } from "@/game/rules/YrOrdinaryFactoryPlantResalePolicy";
import {resolveYrOrdinaryHospitalTreatmentPolicy,YR_ORDINARY_HOSPITAL_TREATMENT_POLICY} from "@/game/rules/YrOrdinaryHospitalTreatmentPolicy";
import { resolveYrOrdinaryNavalUnnaturalPolicy, YR_ORDINARY_NAVAL_UNNATURAL_POLICY } from "@/game/rules/YrOrdinaryNavalUnnaturalPolicy";
import { gamePathKey } from './GamePath';
import { mergeAresBountyRuleLayer, mergeAresProfileRuleLayer } from '@/extensions/ares/AresBountyRulesLayer';
import { readMultiEngineerPolicy, type MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
type AppLoggerType = typeof AppLogger;
interface TheaterSettings {
    type: TheaterType;
    theaterIni: string;
    mixes: string[];
    extension: string;
    newTheaterChar: string;
    isoPaletteName: string;
    unitPaletteName: string;
    overlayPaletteName: string;
    libPaletteName: string;
}
interface VfsLogger {
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}
export enum EngineType {
    AutoDetect = 0,
    TiberianSun = 1,
    Firestorm = 2,
    RedAlert2 = 3,
    YurisRevenge = 4
}
export class Engine {
    public static readonly UI_ANIM_SPEED = 2;
    public static rfsSettings = {
        menuVideoFileName: "ra2ts_l.bik",
        menuVideoFileNameYr: "ra2ts_l_yr.bik",
        splashImgFileName: "glsl.png",
        mapDir: "maps",
        modDir: "mods",
        musicDir: "music",
        tauntsDir: "Taunts",
        cacheDir: "cache",
        replayDir: "replays",
    };
    public static supportedMapTypes = ["mpr", "map"];
    public static images = new LazyResourceCollection((file) => new ShpFile(file));
    public static voxels = new LazyResourceCollection((file) => new VxlFile(file));
    public static voxelAnims = new LazyResourceCollection((file) => new HvaFile(file));
    public static sounds = new LazyResourceCollection((file) => new WavFile(file));
    public static themes = new LazyAsyncResourceCollection((file) => new Mp3File(file), false);
    public static taunts = new LazyAsyncResourceCollection(async (file) => new WavFile(file instanceof File
        ? new Uint8Array(await file.arrayBuffer())
        : file.getBytes()));
    public static iniFiles = new LazyResourceCollection((file) => new IniFile(file));
    public static tileData = new LazyResourceCollection((file) => new TmpFile(file));
    public static palettes = new LazyResourceCollection((file) => new Palette(file));
    public static theaters = new Map<TheaterType, Theater>();
    public static theaterSettings = new Map<EngineType, TheaterSettings[]>()
        .set(EngineType.RedAlert2, [
        {
            type: TheaterType.Temperate,
            theaterIni: "temperat.ini",
            mixes: ["isotemp.mix", "temperat.mix", "tem.mix"],
            extension: ".tem",
            newTheaterChar: "T",
            isoPaletteName: "isotem.pal",
            unitPaletteName: "unittem.pal",
            overlayPaletteName: "temperat.pal",
            libPaletteName: "libtem.pal",
        },
        {
            type: TheaterType.Snow,
            theaterIni: "snow.ini",
            mixes: ["isosnow.mix", "snow.mix", "sno.mix"],
            extension: ".sno",
            newTheaterChar: "A",
            isoPaletteName: "isosno.pal",
            unitPaletteName: "unitsno.pal",
            overlayPaletteName: "snow.pal",
            libPaletteName: "libsno.pal",
        },
        {
            type: TheaterType.Urban,
            theaterIni: "urban.ini",
            mixes: ["isourb.mix", "urb.mix", "urban.mix"],
            extension: ".urb",
            newTheaterChar: "U",
            isoPaletteName: "isourb.pal",
            unitPaletteName: "uniturb.pal",
            overlayPaletteName: "urban.pal",
            libPaletteName: "liburb.pal",
        },
    ])
        .set(EngineType.YurisRevenge, [
        {
            type: TheaterType.Temperate,
            theaterIni: "temperatmd.ini",
            mixes: [
                "isotemp.mix",
                "isotemmd.mix",
                "temperat.mix",
                "tem.mix",
            ],
            extension: ".tem",
            newTheaterChar: "T",
            isoPaletteName: "isotem.pal",
            unitPaletteName: "unittem.pal",
            overlayPaletteName: "temperat.pal",
            libPaletteName: "libtem.pal",
        },
        {
            type: TheaterType.Snow,
            theaterIni: "snowmd.ini",
            mixes: [
                "isosnomd.mix",
                "snowmd.mix",
                "isosnow.mix",
                "snow.mix",
                "sno.mix",
            ],
            extension: ".sno",
            newTheaterChar: "A",
            isoPaletteName: "isosno.pal",
            unitPaletteName: "unitsno.pal",
            overlayPaletteName: "snow.pal",
            libPaletteName: "libsno.pal",
        },
        {
            type: TheaterType.Urban,
            theaterIni: "urbanmd.ini",
            mixes: ["isourbmd.mix", "isourb.mix", "urb.mix", "urban.mix"],
            extension: ".urb",
            newTheaterChar: "U",
            isoPaletteName: "isourb.pal",
            unitPaletteName: "uniturb.pal",
            overlayPaletteName: "urban.pal",
            libPaletteName: "liburb.pal",
        },
        {
            type: TheaterType.NewUrban,
            theaterIni: "urbannmd.ini",
            mixes: [
                "isoubnmd.mix",
                "isoubn.mix",
                "ubn.mix",
                "urbann.mix",
            ],
            extension: ".ubn",
            newTheaterChar: "N",
            isoPaletteName: "isoubn.pal",
            unitPaletteName: "unitubn.pal",
            overlayPaletteName: "urbann.pal",
            libPaletteName: "libubn.pal",
        },
        {
            type: TheaterType.Desert,
            theaterIni: "desertmd.ini",
            mixes: [
                "isodesmd.mix",
                "desert.mix",
                "des.mix",
                "isodes.mix",
            ],
            extension: ".des",
            newTheaterChar: "D",
            isoPaletteName: "isodes.pal",
            unitPaletteName: "unitdes.pal",
            overlayPaletteName: "desert.pal",
            libPaletteName: "libdes.pal",
        },
        {
            type: TheaterType.Lunar,
            theaterIni: "lunarmd.ini",
            mixes: ["isolunmd.mix", "isolun.mix", "lun.mix", "lunar.mix"],
            extension: ".lun",
            newTheaterChar: "L",
            isoPaletteName: "isolun.pal",
            unitPaletteName: "unitlun.pal",
            overlayPaletteName: "lunar.pal",
            libPaletteName: "liblun.pal",
        },
    ]);
    public static customRulesFileName = "rulescd.ini";
    public static customArtFileName = "artcd.ini";
    public static customMpModesFileName = "mpmodescd.ini";
    public static shroudFileName = "shroud.shp";
    public static mixinRulesFileNames = new Map<MixinRulesType, string>().set(MixinRulesType.NoDogEngiKills, "nodogengikills.ini");
    private static activeMod?: string;
    private static activeProfile: GameProfileDescriptor = GAME_PROFILES.ra2;
    private static loadedSideMixNames = new Set<string>();
    private static modHash?: number;
    private static gameResSource?: GameResSource;
    public static rfs?: RealFileSystem;
    private static iniSourceLoader?: IniSourceLoader;
    public static vfs?: VirtualFileSystem;
    public static art?: IniFile;
    public static rules?: IniFile;
    public static ai?: IniFile;
    public static activeTheater?: Theater;
    private static mapList?: MapList;
    private static mapListGameModes?: GameModes;
    private static mapListLoadPromise?: Promise<MapList>;
    private static mapListLoadScheduled = false;
    private static loadedMapListFiles = new Set<string>();
    private static matchContentPromise?: Promise<void>;
    private static matchContentEpoch = 0;
    private static preparedVfsGeneration?: number;
    private static invalidateMatchContent(): void {
        this.matchContentEpoch++;
        this.matchContentPromise = undefined;
        this.preparedVfsGeneration = undefined;
    }
    static getVersion(): string {
        return appVersion.split(".").slice(0, 2).join(".");
    }
    static getModHash(): number {
        if (this.modHash === undefined) {
            throw new Error("Rules must be loaded first");
        }
        return this.modHash;
    }
    /** The installed RA2 archive uses mapsel.ini, not the YR/legacy catalog aliases. */
    static getStockRa2MapSelectionFile(): VirtualFile | undefined {
        if ((this.gameResSource !== GameResSource.Local && this.gameResSource !== GameResSource.Archive) ||
            this.activeProfile.id !== "ra2" || this.activeProfile.engine !== EngineType.RedAlert2 ||
            this.getActiveEngine() !== EngineType.RedAlert2 || this.getActiveMod() ||
            this.activeProfile.extensionRuntime || !hasStockRa2MapSelectionArchive(this.vfs)) return undefined;
        return this.vfs.openFile(STOCK_RA2_MAP_SELECTION_FILE);
    }
    static getActiveMod(): string | undefined {
        return this.activeMod;
    }
    static getYrAreaArmorProfile(): YrAreaArmorProfile {
        const profile = this.getActiveProfile();
        return Object.freeze({id: profile.id, engine: profile.engine,
            extensionRuntime: profile.extensionRuntime, activeEngine: this.getActiveEngine(), activeMod: this.getActiveMod()});
    }
    /**
     * Deterministic identity of the effective simulation content.
     *
     * Combines the effective-INI content hash (rules/art/ai + includes +
     * theater + mp-modes overrides + engine version), the active profile, the
     * selected mod name, and the extension runtime so that:
     *
     * This is a best-effort compatibility fingerprint, not proof that every
     * simulation input is covered (and CRC32 can collide). It can change when
     * deferred archives are mounted. Callers must not treat a pre-mount value
     * as a finalized multiplayer or replay identity; see CONTENT_LOADING_WORKPLAN.
     */
    static getContentIdentity(): string {
        const modHash = this.getModHash().toString(16);
        return composeContentIdentity(modHash, this.activeProfile.id, this.activeMod, this.activeProfile.extensionRuntime);
    }
    /** Network selection-checksum protocol is separate from ordinary offline
     * content identity. Old peers cannot join a new LAN room; unchanged solo
     * or legacy replay fingerprints are not invalidated by this suffix. */
    static getLanMatchContentIdentity(): string {
        return composeLanCanonicalHashIdentity(this.getContentIdentity());
    }
    /** Derive a replay-specific identity ONLY for the validated new ready-yard
     * policy. Call with the prepared base graph, never a prior replay hash;
     * ordinary legacy/campaign and independent marked LAN identities pass through. */
    static resolveOrdinaryNavalAiReplayIdentity(baseIdentity: string, opts: unknown): string {
        if (!hasOrdinaryNavalAiMarker(opts)) return baseIdentity;
        const options=opts as GameOpts;
        assertOrdinaryNavalAiPolicy(options,ordinaryNavalAiSupportedProfile(this.getActiveProfile().id,this.getActiveMod(),
            this.getNpatchEdition(),this.getPhobosEdition()) &&
            ordinaryNavalAiStandardMode(options.gameMode,this.getMpModes().getAll().find(mode=>mode.id===options.gameMode)));
        return composeOrdinaryNavalAiReplayIdentity(baseIdentity,opts);
    }
    private static phobosInclude=false;
    static getPhobosInclude():boolean {
        return this.getPhobosEdition()!=="none" && this.phobosInclude;
    }
    private static phobosInheritance=false;
    static getPhobosInheritance():boolean {
        return this.getPhobosEdition()!=="none" && this.phobosInheritance;
    }
    private static phobosEdition: PhobosEdition = "none";
    static getPhobosEdition(): PhobosEdition {
        return this.getActiveEngine() === EngineType.YurisRevenge ? this.phobosEdition : "none";
    }
    private static npatchEdition: NpatchEdition = "none";
    static getNpatchEdition(): NpatchEdition {
        return this.getActiveEngine() === EngineType.YurisRevenge ? this.npatchEdition : "none";
    }
    static setActiveMod(modName: string | undefined, extensions: readonly string[] = []): void {
        const edition = modName ? resolveNpatchEdition(extensions) : "none";
        const phobosEdition = modName ? resolvePhobosEdition(extensions) : "none";
        const inheritance=!!modName && resolvePhobosInheritance(extensions);
        const include=!!modName && resolvePhobosInclude(extensions);
        if(this.phobosInheritance!==inheritance || this.phobosInclude!==include) {
            this.invalidateMatchContent();
            this.modHash=undefined;
            this.phobosInheritance=inheritance;
            this.phobosInclude=include;
        }
        if (this.phobosEdition !== phobosEdition) this.modHash = undefined;
        if (this.activeMod !== modName || this.phobosEdition !== phobosEdition || this.npatchEdition !== edition) this.invalidateMatchContent();
        this.activeMod = modName;
        if (this.npatchEdition !== edition) this.modHash = undefined;
        this.npatchEdition = edition;
        this.phobosEdition = phobosEdition;
    }
    static initGameResSource(source: GameResSource): void {
        this.gameResSource = source;
    }
    static isGameResCdn(): boolean {
        return this.gameResSource === GameResSource.Cdn;
    }
    static async initRfs(rootHandle: FileSystemDirectoryHandle): Promise<RealFileSystem> {
        // These directories are application-managed namespaces, not part of
        // the immutable base game. The selected mod and map roots are mounted
        // explicitly later in GameRes; excluding their root copies prevents
        // unrelated installed mods from being discovered during VFS scans.
        const rfsInstance = (this.rfs = new RealFileSystem({
            excludedRootDirectories: [
                this.rfsSettings.modDir,
                this.rfsSettings.mapDir,
                this.rfsSettings.cacheDir,
                this.rfsSettings.replayDir,
                this.rfsSettings.musicDir,
                this.rfsSettings.tauntsDir,
            ],
        }));
        rfsInstance.addRootDirectoryHandle(rootHandle);
        return rfsInstance;
    }
    static async initVfs(rfsInstance: RealFileSystem | undefined, logger: VfsLogger, profile: GameProfileDescriptor = GAME_PROFILES.ra2): Promise<VirtualFileSystem> {
        this.activeProfile = profile;
        this.vfs = new VirtualFileSystem(rfsInstance, logger);
        this.invalidateMatchContent();
        this.iniSourceLoader = new IniSourceLoader(this.vfs,()=>this.getPhobosInheritance(),()=>this.getPhobosInclude());
        this.iniFiles.setVfs(this.vfs);
        this.palettes.setVfs(this.vfs);
        this.images.setVfs(this.vfs);
        this.voxels.setVfs(this.vfs);
        this.voxelAnims.setVfs(this.vfs);
        this.tileData.setVfs(this.vfs);
        this.sounds.setVfs(this.vfs);
        // The converted retail library belongs to this installation, not the
        // previous mount. Loose/mod sounds are resolved through the active VFS.
        this.themes.clearAll();
        this.themes.setDir(undefined);
        const musicDir = await rfsInstance?.findDirectory(this.rfsSettings.musicDir);
        if (musicDir) this.themes.setDir(musicDir.getNativeHandle());
        const tauntsDir = await this.rfs?.findDirectory(this.rfsSettings.tauntsDir);
        this.taunts.setDir(tauntsDir?.getNativeHandle());
        return this.vfs;
    }
    /**
     * Mount the profile's deferred gameplay layers before any match-time rules
     * validation. The menu intentionally uses a lightweight rules snapshot;
     * once the complete profile graph is available, refresh the effective
     * INIs so map validation and GameFactory see the same content.
     */
    static async prepareMatchContent(): Promise<void> {
        if (!this.vfs) {
            throw new Error("File system not initialized");
        }
        if (this.matchContentPromise && this.preparedVfsGeneration !== undefined &&
            this.preparedVfsGeneration !== this.vfs.getContentGeneration()) {
            this.invalidateMatchContent();
        }
        if (!this.matchContentPromise) {
            const vfs = this.vfs;
            const profile = this.getActiveProfile();
            const engine = this.getActiveEngine();
            const mod = this.getActiveMod();
            const epoch = this.matchContentEpoch;
            const loadPromise = (async () => {
                await vfs.loadDeferredExtraMixFiles(engine, profile);
                // A profile/VFS change while mounting must not publish rules for
                // a different content graph or clear its pending preparation.
                if (this.matchContentEpoch !== epoch || this.vfs !== vfs || this.getActiveProfile() !== profile || this.getActiveEngine() !== engine || this.getActiveMod() !== mod) {
                    throw new Error("Match content changed during preparation; retry with the active profile");
                }
                this.loadRules();
                this.preparedVfsGeneration = vfs.getContentGeneration();
            })();
            const guardedPromise = loadPromise.catch((error) => {
                if (this.matchContentPromise === guardedPromise) {
                    this.matchContentPromise = undefined;
                }
                throw error;
            });
            this.matchContentPromise = guardedPromise;
        }
        await this.matchContentPromise;
    }
    /** Deferred local map containers may also supply hashable simulation
     * INIs. Finalize their archive precedence on an explicit LAN or offline
     * replay/match entry, never during general shell boot. */
    static async prepareLocalMatchContentIdentity(): Promise<string> {
        const vfs = this.vfs, engine = this.getActiveEngine(), profile = this.getActiveProfile(), mod = this.getActiveMod();
        if (!vfs) throw new Error("File system not initialized");
        const changed = () => this.vfs !== vfs || this.getActiveEngine() !== engine ||
            this.getActiveProfile() !== profile || this.getActiveMod() !== mod;
        if (!this.isGameResCdn()) await vfs.loadDeferredMapArchives(engine, profile);
        if (changed()) throw new Error("Local match content changed during preparation");
        await this.prepareMatchContent();
        if (changed()) throw new Error("Local match content changed during preparation");
        return this.getContentIdentity();
    }
    static async prepareLanMatchContentIdentity(): Promise<string> {
        return composeLanCanonicalHashIdentity(await this.prepareLocalMatchContentIdentity());
    }
    static async prepareCampaignReplayContentIdentity(): Promise<string> {
        return this.prepareLocalMatchContentIdentity();
    }
    static supportsTheater(theaterType: TheaterType): boolean {
        const currentEngine = this.getActiveEngine();
        return (this.theaterSettings.get(currentEngine)?.some((setting) => setting.type === theaterType) || false);
    }
    static getTheaterSettings(engineType: EngineType, theaterType: TheaterType): TheaterSettings {
        const settingsForEngine = this.theaterSettings.get(engineType);
        if (!settingsForEngine) {
            throw new Error(`Unknown engineType "${EngineType[engineType]}"`);
        }
        const specificSetting = settingsForEngine.find((setting) => setting.type === theaterType);
        if (!specificSetting) {
            throw new Error(`Unsupported theater "${TheaterType[theaterType]}" for engine "${EngineType[engineType]}"`);
        }
        return specificSetting;
    }
    static async loadTheater(theaterType: TheaterType): Promise<Theater> {
        if (!this.rules || !this.art) {
            throw new Error("Rules and art should be loaded first");
        }
        if (this.gameResSource === undefined) {
            throw new Error("No gameResSource is set");
        }
        const currentEngine = this.getActiveEngine();
        let theaterInstance: Theater | undefined;
        const settings = this.getTheaterSettings(currentEngine, theaterType);
        if (this.gameResSource !== GameResSource.Cdn && this.vfs) {
            for (const mixName of settings.mixes) {
                await this.vfs.addMixFile(mixName);
            }
        }
        if (this.theaters.has(theaterType)) {
            theaterInstance = this.theaters.get(theaterType)!;
        }
        else {
            const theaterIniFile = this.getTheaterIni(currentEngine, theaterType);
            const tileDataCollection = this.getTileData();
            theaterInstance = Theater.factory(theaterType, theaterIniFile, settings, tileDataCollection, this.palettes);
            this.theaters.set(theaterType, theaterInstance);
        }
        this.activeTheater = theaterInstance;
        return theaterInstance;
    }
    static unloadTheater(theaterType: TheaterType): void {
        if (this.vfs) {
            const currentEngine = this.getActiveEngine();
            const settings = this.getTheaterSettings(currentEngine, theaterType);
            for (const mixName of settings.mixes) {
                this.vfs.removeArchive(mixName);
            }
        }
    }
    static markSideMixDataLoaded(mixFileNames: readonly string[]): void {
        for (const mixFileName of mixFileNames) {
            this.loadedSideMixNames.add(mixFileName.toLocaleLowerCase("en-US"));
        }
    }
    static unloadSideMixData(mixFileNames: readonly string[] = []): void {
        const sideMixNames = new Set([
            "sidec01.mix",
            "sidec02.mix",
            "sidec01md.mix",
            "sidec02md.mix",
            "sidec01cd.mix",
            "sidec02cd.mix",
            ...this.loadedSideMixNames,
            ...mixFileNames.map((name) => name.toLocaleLowerCase("en-US")),
        ]);
        for (const mixFileName of sideMixNames) {
            const mixInfo = mixDatabase.get(mixFileName);
            const fallbackEntries = mixFileName.endsWith("cd.mix") ? sideBarCdFiles : sideBarFiles;
            for (const entryName of mixInfo ?? (mixFileName.startsWith("sidec") ? fallbackEntries : [])) {
                const extension = entryName.split('.').pop()?.toLowerCase();
                (extension === "pal" ? this.palettes : this.images).clear(entryName);
            }
            this.vfs?.removeArchive(mixFileName);
        }
        this.loadedSideMixNames.clear();
        // These Yuri resources are hash-only entries in sidec02md.mix and
        // are loaded under aliases by GameLoader.
        this.images.clear("radary.shp");
        this.palettes.clear("radary.pal");
    }
    static getTheaterIni(engineType: EngineType, theaterType: TheaterType): IniFile {
        const base = this.getTheaterSettings(engineType, theaterType).theaterIni;
        return this.getIni(this.resolveTheaterIniName(engineType, base));
    }
    private static resolveTheaterIniName(engineType: EngineType, base: string): string {
        // Theater settings already contain the engine suffix. Resolve only the
        // active content profile's optional alias, never append another "md".
        return this.activeProfile.engine === engineType ? this.getFileNameVariant(base) : base;
    }
    /** Prefer lightweight rules for the shell. A declared Phobos dependency may
     * only be available in deferred archives: retry exactly once on that error,
     * never replace a malformed/incomplete effective source with raw input. */
    static async prepareShellRules():Promise<void> {
        try { this.loadRules(); }
        catch(error) {
            if(!this.getPhobosInclude() || !(error instanceof PhobosIncludeError) || error.code!=="PHOBOS_INCLUDE_MISSING") throw error;
            await this.prepareMatchContent();
        }
    }

    static loadRules(): void {
        const rulesFileName = this.getFileNameVariant("rules.ini");
        const artFileName = this.getFileNameVariant("art.ini");
        const aiFileName = this.getFileNameVariant("ai.ini");
        const baseRulesFileName = this.getEngineBaseFileName("rules.ini");
        const baseArtFileName = this.getEngineBaseFileName("art.ini");
        const baseAiFileName = this.getEngineBaseFileName("ai.ini");
        const rulesBase = this.getRequiredIni(baseRulesFileName);
        const artBase = this.getRequiredIni(baseArtFileName);
        const aiBase = this.getRequiredIni(baseAiFileName);
        const rulesProfile = this.getRequiredIni(rulesFileName);
        const artProfile = this.getRequiredIni(artFileName);
        const aiProfile = this.getRequiredIni(aiFileName);
        const rulesCustom = this.getRequiredIni(this.customRulesFileName);
        const artCustom = this.getRequiredIni(this.customArtFileName);
        // A profile such as Mental Omega supplies an override INI while still
        // depending on the retail YR definitions. Merge in this order so
        // profile content wins without making vanilla RA2/YR pay for it.
        const art = artBase.clone();
        if (artFileName !== baseArtFileName) {
            art.mergeWith(artProfile);
        }
        art.mergeWith(artCustom);
        const rules = rulesBase.clone();
        const ordinaryCrushRankReset = this.getNpatchEdition() === "none" && this.getPhobosEdition() === "none";
        if (rulesFileName !== baseRulesFileName) {
            mergeAresProfileRuleLayer(rules, rulesProfile, this.activeProfile.replaceRuleSections, ordinaryCrushRankReset);
        }
        mergeAresBountyRuleLayer(rules, rulesCustom, ordinaryCrushRankReset);
        const ai = aiBase.clone();
        if (aiFileName !== baseAiFileName) {
            ai.mergeWith(aiProfile);
        }
        // Publish a coherent rules snapshot only after every merge and hash
        // operation succeeds. A failed preparation may be retried.
        const modHash = this.computeModHash();
        this.art = art;
        this.rules = rules;
        this.ai = ai;
        this.modHash = modHash;
    }
    static computeModHash(): number {
        if (!this.vfs)
            throw new Error("VFS not initialized");
        const filesToHash: string[] = [
            this.customRulesFileName,
            this.customArtFileName,
            this.customMpModesFileName,
            this.shroudFileName,
            this.getFileNameVariant("rules.ini"),
            this.getFileNameVariant("art.ini"),
            this.getFileNameVariant("ai.ini"),
            ...Array.from(this.mixinRulesFileNames.values()),
        ];
        // Profiles can layer separate retail INIs under their own overrides.
        // Hash those inputs as well: differing base rules/art/AI can alter the
        // merged match even when the profile files themselves are identical.
        for (const baseName of ["rules.ini", "art.ini", "ai.ini"]) {
            const engineName = this.getEngineBaseFileName(baseName);
            if (engineName !== this.getFileNameVariant(baseName)) {
                filesToHash.push(engineName);
            }
        }
        const currentEngine = this.getActiveEngine();
        const theaterSettingsForEngine = this.theaterSettings.get(currentEngine);
        if (!theaterSettingsForEngine) {
            throw new Error(`Unsupported engineType "${EngineType[currentEngine]}"`);
        }
        for (const setting of theaterSettingsForEngine) {
            // theaterSettings are already engine-specific (YR entries carry the
            // "md" names) — re-applying the variant suffix produces *mdmd.ini.
            filesToHash.push(this.resolveTheaterIniName(currentEngine, setting.theaterIni));
        }
        const mpModes = this.getMpModes();
        for (const mode of mpModes.getAll()) {
            // Mode-specific INIs are optional overlays. A partial or modded
            // import must still boot the shared multiplayer shell when one
            // mode's override is absent; the lobby will use the base rules for
            // that mode until the content provider supplies the file.
            if (mode.rulesOverride && this.vfs.fileExists(mode.rulesOverride)) {
                filesToHash.push(mode.rulesOverride);
            }
            else if (mode.rulesOverride) {
                console.warn(`Skipping missing optional multiplayer mode rules "${mode.rulesOverride}" while hashing content.`);
            }
        }
        const crc = new Crc32();
        for (const fileName of filesToHash) {
            if (!this.vfs.fileExists(fileName)) {
                throw new Error(`File ${fileName} not found for hashing`);
            }
            const effective = this.iniSourceLoader?.loadEffectiveIni(fileName);
            crc.append(effective
                ? stringUtils.binaryStringToUint8Array(effective.ini.toString())
                : this.vfs.openFile(fileName).getBytes());
        }
        // This formerly cosmetic UI setting now affects simulation. Hash its effective
        // meaning for modded releases, without changing unchanged vanilla identities.
        // DockUnload art and map/rules overrides use the shared refinery path, even without a named mod.
        // The lobby computes this before it can know what a map overrides; do not admit old occupancy semantics.
        crc.append(stringUtils.binaryStringToUint8Array("|refinery-occupancy-v1"));
        // Fixed and global Secret Lab plans are available on unnamed profiles and map overrides.
        crc.append(stringUtils.binaryStringToUint8Array("|secret-lab-plans-v1"));
        // A map may specify no operator, or require one before an armed building can fire, without a named mod.
        crc.append(stringUtils.binaryStringToUint8Array("|operator-none-v1:building-fire-v1"));
        // Nonstandard land-factory footprints also occur in unnamed map overrides.
        crc.append(stringUtils.binaryStringToUint8Array("|factory-exit-geometry-v1"));
        // A live stock Scatter order has a canonical parent task descriptor.
        crc.append(stringUtils.binaryStringToUint8Array("|player-ground-scatter-v1"));
        // Mobile spotlight range and facing can change map events on unnamed authored maps.
        crc.append(stringUtils.binaryStringToUint8Array("|mobile-spotlight-v2"));
        // The explicit player Scatter stationary Drive turn has a v2 parent descriptor.
        crc.append(stringUtils.binaryStringToUint8Array("|player-ground-scatter-turn-v1"));
        // Map-authored tunnel networks affect ownership, limbo state and deterministic ordering.
        crc.append(stringUtils.binaryStringToUint8Array("|house-tunnel-networks-v1"));
        // The shared map trigger now completes its disposal and remaining actions.
        crc.append(stringUtils.binaryStringToUint8Array("|scripted-house-loss-v1"));
        // Map-authored negative assault values no longer block ordinary garrison entry.
        crc.append(stringUtils.binaryStringToUint8Array("|garrison-negative-assault-v1"));
        // Map-local assault and gunner fields can independently change orders and combat.
        crc.append(stringUtils.binaryStringToUint8Array("|garrison-hostile-assault-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|gunner-empty-rearm-v1"));
        // Strict settled ordinary garrisons restore their actual entrant-derived primary.
        crc.append(stringUtils.binaryStringToUint8Array("|settled-garrison-primary-checkpoint-v1"));
        // Money crates change the wallet even with stock rules and no named mod.
        crc.append(stringUtils.binaryStringToUint8Array("|money-crate-additive-v1"));
        // A destroyed transport releases all pending approaches, including non-first riders.
        crc.append(stringUtils.binaryStringToUint8Array("|transport-destroy-queue-v1"));
        // Authored trigger references use the same case-folding as the loader.
        crc.append(stringUtils.binaryStringToUint8Array("|trigger-reference-case-v1"));
        // Attached animation regeneration uses the signed deterministic damage path.
        crc.append(stringUtils.binaryStringToUint8Array("|attached-animation-regeneration-v1"));
        // Positive authored recharge minutes become whole simulation frames.
        crc.append(stringUtils.binaryStringToUint8Array("|positive-superweapon-recharge-frames-v1"));
        // Powered charge-drain and live Battery ledger affect game simulation in every profile.
        crc.append(stringUtils.binaryStringToUint8Array("|powered-charge-drain-v1"));
        // Campaign production is independent of persisted skirmish-only superweapon options.
        crc.append(stringUtils.binaryStringToUint8Array("|campaign-shell-isolation-v1"));
        // Authored object and cell tags bind by case-insensitive opaque INI identity.
        crc.append(stringUtils.binaryStringToUint8Array("|authored-tag-identity-v1"));
        // Authored infantry sharing a tile bind to their actual tagged subcell.
        crc.append(stringUtils.binaryStringToUint8Array("|authored-infantry-subcell-tag-v1"));
        // Solo campaign selections are authoritative recorded input, not local UI hash.
        crc.append(stringUtils.binaryStringToUint8Array("|campaign-selection-action-v1"));
        // Strict solo campaign checkpoints preserve exact replay-matched pending owner changes.
        crc.append(stringUtils.binaryStringToUint8Array("|pending-campaign-owner-proof-v1"));
        // Exact authored campaign trigger house names precede runtime display aliases.
        crc.append(stringUtils.binaryStringToUint8Array("|authored-campaign-trigger-house-v1"));
        // Authored campaign map ownership and solo UI identity precede colliding display names.
        crc.append(stringUtils.binaryStringToUint8Array("|authored-campaign-map-house-v1"));
        // Strict pending terminal infantry death pairs use separate exact replay proof.
        crc.append(stringUtils.binaryStringToUint8Array("|pending-campaign-infantry-death-proof-v1"));
        // Explicit future solo selection checkpoint and assigned airport descent compatibility.
        crc.append(stringUtils.binaryStringToUint8Array("|pending-solo-campaign-selection-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|assigned-airport-descent-checkpoint-v1"));
        // Canonical explicit solo local actor for ordinary action admission.
        crc.append(stringUtils.binaryStringToUint8Array("|solo-campaign-ordinary-action-identity-v1"));
        // Organic parasite damage waits for the shared vehicle rocking cycle in all editions.
        crc.append(stringUtils.binaryStringToUint8Array("|organic-parasite-rocking-cadence-v1"));
        // Scripted solo outcomes use the canonical authored human and resolved target slot.
        crc.append(stringUtils.binaryStringToUint8Array("|solo-campaign-outcome-identity-v1"));
        // Automatic solo defeat is authored-human simulation state, independent of replay UI actor.
        crc.append(stringUtils.binaryStringToUint8Array("|solo-campaign-automatic-defeat-v1"));
        // Named armor targeting permissions independently override multiplier-derived defaults.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-independent-armor-flags-v1"));
        // Independent armor targeting modes retain requested eligibility through deferred retaliation.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-independent-armor-mode-runtime-v1"));
        // Building destruction uses the current owner side for authored ordinary crew.
        crc.append(stringUtils.binaryStringToUint8Array("|building-survivor-side-v1"));
        // Explicit Ares pilot rules also opt in outside the Ares profile.
        crc.append(stringUtils.binaryStringToUint8Array("|grounded-technician-pilot-v1"));
        // Exact action-replay catch-up during explicit first ground boarding.
        crc.append(stringUtils.binaryStringToUint8Array("|player-ground-transport-approach-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|player-ground-garrison-approach-v1"));
        // Generated collectible payout and exact expiry affect all simulation profiles.
        crc.append(stringUtils.binaryStringToUint8Array("|generated-crate-origin-v2"));
        // Map-authored fake lifetime and teleporter reservation policy both change shared simulations.
        crc.append(stringUtils.binaryStringToUint8Array("|map-fake-discovery-v1:chrono-harvester-reservation-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|player-engineer-repair-approach-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|map-gate-passage-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|player-neutral-capture-approach-v2"));
        crc.append(stringUtils.binaryStringToUint8Array("|self-healing-pulse-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|paid-infantry-default-exit-v3"));
        crc.append(stringUtils.binaryStringToUint8Array("|self-healing-percent-cap-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|paid-vehicle-default-moving-exit-v2"));
        crc.append(stringUtils.binaryStringToUint8Array("|initial-payload-entry-filter-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|paid-infantry-default-postclear-exit-v2"));
        crc.append(stringUtils.binaryStringToUint8Array("|ares-bounty-impact-owner-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|paid-vehicle-default-postclear-exit-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ares-harvester-no-refinery-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|self-healing-combat-checkpoint-v2"));
        crc.append(stringUtils.binaryStringToUint8Array("|player-ordinary-approach-movement-witness-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ares-country-ai-powerplants-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-naval-paid-ready-hold-v5"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-ore-unload-wait-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ares-low-power-degrade-v3"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-depot-repair-clock-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-apply-damage-v2"));
        // A real ordinary paid Building now has a canonical active task graph.
        // Its active hash differs from old unclassified closure checkpoints.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-building-buildup-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-building-buildup-normal-ai-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-cell-script-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|player-neutral-ground-garrison-approach-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-ore-gather-wait-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-ore-gather-second-cycle-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-easy-neutral-garrison-approach-v2"));
        // Persisted regular trait identifiers are independent of bundle class names.
        crc.append(stringUtils.binaryStringToUint8Array("|stable-regular-world-trait-keys-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-refinery-staging-recovery-v1"));
        // An ordinary paid infantry delivery can retry a statically invalidated exit.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-blocked-infantry-exit-retry-v1"));
        // Health/repair updates the live positive-generator ledger, including EMP-suppressed nominal output.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-positive-generator-health-output-v1"));
        // An explicit reactor ExtraPower changes the authored energy-occupant bonus.
        crc.append(stringUtils.binaryStringToUint8Array("|yr-bio-reactor-extra-power-v1"));
        // A surviving ordinary energy host refreshes its power after an occupant's death.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-energy-occupant-death-power-v1"));
        // Kill attribution on the Ares urban-combat route receives the concrete fired Weapon.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-uc-concrete-fired-weapon-v1"));
        // An ordinary positive generator leaves the ledger on temporal warp and re-registers on release.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-positive-generator-temporal-warp-output-v1"));
        // Map-authored ordinary unanimated simple tracked deployment retains facing in the shared simulation.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-simple-ground-unanimated-deploy-dir-v1"));
        // Shared authored ordinary stealth and crate behavior changes.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-stealth-conditions-v1"));
        // Explicit ordinary-building crew substitution and captured ownership provenance;
        // v2 holds the existing raw LeaveRubble retained-shell path outside this slice.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-building-crew-v2"));
        // Ordinary direct crush backlash and rank-layer reset.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-crush-backlash-rank-layer-v1"));
        // Ordinary explicit prerequisite-list count caps stale authored alternatives.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-prerequisite-list-count-v1"));
        // Preserve compatible seeded slot identity when AI country weights are authored.
        crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-ai-random-country-weight-v1"));
        // Ordinary explicit CivilianEnemy changes passive acquisition only
        // in the implicit Ares-compatible profile, not selected alternate editions.
        if (this.getNpatchEdition() === "none" && this.getPhobosEdition() === "none") {
            crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-civilian-enemy-v1"));
            // Ordinary autonomous expansion defers to real paid construction;
            // v2 also observes coastal last-resort Add actions after the queue pass.
            crc.append(stringUtils.binaryStringToUint8Array("|ordinary-ai-conyard-pack-admission-v2"));
            // Ordinary explicit stationary self-cloak now also applies to Wheel.
            crc.append(stringUtils.binaryStringToUint8Array("|ares-ordinary-wheel-cloakstop-v1"));
        }
        const engineerPolicy = this.getMultiEngineerPolicy();
        if (resolveYrOrdinaryAreaArmorPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_AREA_ARMOR_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_AREA_ARMOR_POLICY));
        if (resolveYrOrdinaryNavalFloatBeachPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_NAVAL_FLOATBEACH_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_NAVAL_FLOATBEACH_POLICY));
        if (resolveYrOrdinaryNavalRepairFundsPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY));
        if (resolveYrOrdinaryAircraftRearmPriorityPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY));
        if (resolveYrOrdinaryFactoryPlantResalePolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY));
        if(resolveYrOrdinaryHospitalTreatmentPolicy(this.getYrAreaArmorProfile(),engineerPolicy,this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_HOSPITAL_TREATMENT_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_HOSPITAL_TREATMENT_POLICY));
        if (resolveYrOrdinaryNavalUnnaturalPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_NAVAL_UNNATURAL_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_NAVAL_UNNATURAL_POLICY));
        if (resolveYrOrdinaryIncomeStartupPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_INCOME_STARTUP_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_INCOME_STARTUP_POLICY));
        if(resolveYrOrdinaryBuildingRepairFeePolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY));
        if(resolveYrOrdinaryInfantryPronePolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_INFANTRY_PRONE_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_INFANTRY_PRONE_POLICY));
        if(resolveYrOrdinaryMedicTargetPolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_MEDIC_TARGET_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_MEDIC_TARGET_POLICY));
        if(resolveYrStockTriggerOutcomePolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_STOCK_TRIGGER_OUTCOME_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_TRIGGER_OUTCOME_POLICY));
        if (resolveYrOrdinaryNavalRepairFundsPolicy(this.getYrAreaArmorProfile(), engineerPolicy,
            this.getNpatchEdition(), this.getPhobosEdition()) === YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|" + YR_ORDINARY_NAVAL_REPAIR_STEP_MARKER));
        if(resolveYrOrdinaryTechGroundHealPolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_TECH_GROUND_HEAL_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_TECH_GROUND_HEAL_POLICY));
        if(resolveYrOrdinaryExactVeteranPolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_EXACT_VETERAN_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_EXACT_VETERAN_POLICY));
        if(resolveYrOrdinaryAirReturnPolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_AIR_RETURN_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_AIR_RETURN_POLICY));
        if(resolveYrOrdinaryLowPowerPolicy(this.getYrAreaArmorProfile(),engineerPolicy,
            this.getNpatchEdition(),this.getPhobosEdition())===YR_ORDINARY_LOW_POWER_POLICY)
            crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_LOW_POWER_POLICY));
        if(resolveYrStockCampaignAiCreditsPolicy(this.getYrAreaArmorProfile(),engineerPolicy,this.getNpatchEdition(),this.getPhobosEdition())===YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY)
            {
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_PAID_AI_DEMAND_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_ATTACK_WAYPOINT_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_ATTACK_BUILDING_WAYPOINT_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_SPY_WAYPOINT_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_BATTLE_BUNKER_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_BUILD_INFANTRY_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_PAID_INFANTRY_ADJACENT_TAIL_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_BUILDINGS_CLEARED_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_NAVY_CLEARED_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_STOCK_CAMPAIGN_LAND_CLEARED_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_GROUND_DEPOT_REPAIR_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_NONCRAWLING_INFANTRY_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_DERIVED_INFANTRY_STANCE_MARKER));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_PAID_AIRCRAFT_REPAIR_POLICY));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_NAVAL_CARGO_DEATH_MARKER));
                crc.append(stringUtils.binaryStringToUint8Array("|"+YR_ORDINARY_ORE_PURIFIER_MARKER));
            }
        if (engineerPolicy !== "legacy") crc.append(stringUtils.binaryStringToUint8Array("|multi-engineer-v1:" + engineerPolicy));
        if (this.getNpatchEdition() !== "none") crc.append(stringUtils.binaryStringToUint8Array("|npatch-v53:" + this.getNpatchEdition()));
        // #169 direct ordinary radiation immunity admission is a pure
        // NPatch-only rule; retain the existing v53 mixed profile stream.
        if (this.getNpatchEdition() === "extended-169" && this.getPhobosEdition() === "none")
            crc.append(stringUtils.binaryStringToUint8Array("|npatch-ordinary-radiation-target-immunity-v1"));
        if(this.getPhobosInclude()) crc.append(stringUtils.binaryStringToUint8Array("|phobos-include-v1"));
        if (this.getPhobosInheritance()) crc.append(stringUtils.binaryStringToUint8Array("|phobos-inheritance-v1"));
        if (this.getPhobosEdition() !== "none") crc.append(stringUtils.binaryStringToUint8Array("|phobos-named-effects-v7:impact-money-v2:impact-vision-v1:mind-release-v1:disguise-release-v1:parasite-removal-v1:control-range-v1:default-disguise-v1:no-manual-move-v1:disguise-speed-v1:multi-control-fifo-v1:protection-damage-v1:nonprovocative-v1:damage-decloak-v1:initial-strength-v1:force-weapon-disguised-v1:exclude-factory-bonus-v1:organic-protection-disposition-v1:power-plant-enhancer-v1:factory-plant-filter-v1:ground-dock-repair-v1:own-grinder-filter-v1:campaign-redeploy-v1:campaign-action510-v2:terrain-access-v1:build-limit-group-v2:deploy-ammo-unlock-v1:spawn-veterancy-floor-v1"));
        if (this.getPhobosEdition() === "0.4.0.2" && this.getNpatchEdition() === "none")
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-deploy-ammo-delta-v1"));
        if (this.getPhobosEdition() === "0.4.0.2" && this.getNpatchEdition() === "none")
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-secondary-fallback-v1"));
        if (this.getPhobosEdition() === "0.4.0.2" && this.getNpatchEdition() === "none") {
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-direct-target-masks-v2"));
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-airstrike-admission-v1"));
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-rearm-delay-v1"));
        }
        if (this.getPhobosEdition() === "0.4.0.2")
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-free-mcv-threshold-v1"));
        if (this.getPhobosEdition() === "0.4.0.2")
            crc.append(stringUtils.binaryStringToUint8Array("|phobos-ordinary-wheel-terrain-access-v1"));
        if (this.getPhobosEdition() !== "none") crc.append(stringUtils.binaryStringToUint8Array("|phobos-integer-vars-v2:" + this.getPhobosEdition()));
        // Physical aircraft queue capacity loss refunds a removed paid front across profiles.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-aircraft-capacity-refund-v1"));
        // New explicit ordinary stock solo team boarding changes the prepared
        // deterministic graph; old same-version runtimes must not resume it.
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-transport-script-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-infantry-deploy-script-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-waypoint-loop-script-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-timed-guard-script-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-wait-fully-loaded-v1"));
        crc.append(stringUtils.binaryStringToUint8Array("|stock-team-delete-members-v1"));
        // Paid depot pulses debit only when a whole HP can be restored, in every profile.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-paid-depot-no-zero-hp-debit-v1"));
        // Explicit ore-return targets that no longer admit the harvester recover in every profile.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-refinery-stale-force-target-v1"));
        // Failed building entry approaches finish instead of blocking a live actor, in every profile.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-building-entry-failed-approach-v1"));
        // Voluntary passenger evacuation checks the eighth direction in every profile.
        crc.append(stringUtils.binaryStringToUint8Array("|ordinary-transport-eighth-evacuation-direction-v1"));
        // The actual mounted RA2 map-selection graph now determines the
        // campaign terminal route. Old same-version identities cannot replay it.
        const stockRa2MapSelection = this.getStockRa2MapSelectionFile();
        if (stockRa2MapSelection) {
            crc.append(stringUtils.binaryStringToUint8Array("|" + STOCK_RA2_MAP_SELECTION_MARKER + "|"));
            crc.append(stockRa2MapSelection.getBytes());
        }
        crc.append(stringUtils.binaryStringToUint8Array(this.getVersion()));
        return crc.get();
    }
    static getRules(): IniFile {
        if (!this.rules)
            throw new Error("Rules must be loaded first");
        return this.rules;
    }
    static getArt(): IniFile {
        if (!this.art)
            throw new Error("Art must be loaded first");
        return this.art;
    }
    static getAi(): IniFile {
        if (!this.ai)
            throw new Error("AI must be loaded first");
        return this.ai;
    }
    static getFileNameVariant(baseFileName: string): string {
        return this.activeProfile.resolveCanonicalFile(baseFileName, (filename) =>
            this.vfs?.fileExists(filename) || this.iniFiles.has(filename));
    }
    private static getEngineBaseFileName(baseFileName: string): string {
        const currentEngine = this.getActiveEngine();
        if (currentEngine === EngineType.YurisRevenge) {
            return baseFileName.replace(/\.([^.]+)$/, `md.$1`);
        }
        if (currentEngine === EngineType.RedAlert2) {
            return baseFileName;
        }
        throw new Error("Unsupported engine type " + EngineType[currentEngine]);
    }
    static getMpModes(): GameModes {
        return new GameModes(this.getIni(this.customMpModesFileName), (fileName: string) => this.getIni(fileName));
    }
    static getMultiEngineerPolicy(): MultiEngineerPolicy {
        if (this.getActiveEngine() !== EngineType.YurisRevenge) return "legacy";
        const file = this.getFileNameVariant("ui.ini");
        const settings = this.vfs?.fileExists(file) ? this.getIni(file).getSection("UISettings") : undefined;
        return readMultiEngineerPolicy(true, this.activeProfile.extensionRuntime, settings);
    }
    static getUiIni(): IniFile {
        const uiIniFileName = this.getFileNameVariant("ui.ini");
        return this.getIni(uiIniFileName);
    }
    static getSoundIni(): IniFile {
        const profileSoundFileName = this.getFileNameVariant("sound.ini");
        const engineSoundFileName = this.getEngineBaseFileName("sound.ini");
        const profileSoundIni = this.getIni(profileSoundFileName);
        if (profileSoundFileName === engineSoundFileName) {
            return profileSoundIni;
        }
        return this.getIni(engineSoundFileName).clone().mergeWith(profileSoundIni);
    }
    static getIni(fileName: string): IniFile {
        const effective = this.iniSourceLoader?.loadEffectiveIni(fileName);
        if (effective) {
            return effective.ini;
        }
        const iniFile = this.iniFiles.get(fileName);
        if (!iniFile) {
            console.warn(`INI file "${fileName}" not found, returning empty INI file`);
            return new IniFile();
        }
        return this.getPhobosInheritance() ? iniFile.clone().setPhobosInheritance(true) : iniFile;
    }
    static getRequiredIni(fileName: string): IniFile {
        if (!this.vfs?.fileExists(fileName)) {
            const resolution = this.vfs?.explain(fileName);
            const owners = resolution?.shadowed.length
                ? ` Shadowed candidates: ${resolution.shadowed.map((candidate) => candidate.archive).join(", ")}.`
                : "";
            throw new Error(`Required INI file "${fileName}" is not available in the mounted resource layers.${owners}`);
        }
        return this.getIni(fileName);
    }
    /** Preserve an unmodified map and never reuse filename-only cached map data.
     * A multiplayer transfer currently attests only its root bytes, not arbitrary
     * sibling INIs, so refuse dependency-bearing maps for network launch. */
    static materializeProfileMap(file:VirtualFile, allowExternalMapDependencies:boolean):VirtualFile {
        if(!this.hasProfileMapDependencies(file)) return file;
        if(!allowExternalMapDependencies) throw new PhobosIncludeError("PHOBOS_INCLUDE_NETWORK","multiplayer map dependencies are not verified");
        if(!this.iniSourceLoader) throw new PhobosIncludeError("PHOBOS_INCLUDE_MISSING","no mounted INI sources");
        const effective=this.iniSourceLoader.loadProvidedIni(file).ini;
        // VirtualFile's INI reader uses a byte string, not a UTF-8 text decoder.
        return VirtualFile.fromBytes(stringUtils.binaryStringToUint8Array(effective.toString()),file.filename);
    }

    private static hasProfileMapDependencies(file:VirtualFile):boolean {
        if(!this.getPhobosInclude()) return false;
        const raw=file.readAsString();
        if(!/^\s*\[\s*\$Include\s*\](?:\s*(?:[;#]|\/\/).*)?\s*$/im.test(raw)) return false;
        const refs=new IniFile(raw).getSection("$Include");
        return !!refs && [...refs.entries.values()].some(v=>Array.isArray(v) || !!v.trim());
    }

    /** Only a selected map that declares local dependencies needs deferred archives for preview. */
    static async prepareSelectedProfileMap(file:VirtualFile):Promise<VirtualFile> {
        if(!this.hasProfileMapDependencies(file)) return file;
        await this.prepareMatchContent();
        return this.materializeProfileMap(file,true);
    }

    static prepareProfileMapInput(file:VirtualFile, singlePlayer:boolean, expected?:{digest?:unknown;rawDigest?:unknown}):{input:VirtualFile;effectiveDigest?:string} {
        const input=this.materializeProfileMap(file,singlePlayer);
        const effectiveDigest=input!==file ? MapDigest.compute(input) : undefined;
        if(expected && expected.digest!==effectiveDigest) throw new Error("Included map content differs from the saved match");
        if(expected && effectiveDigest!==undefined && expected.rawDigest!==undefined && expected.rawDigest!==MapDigest.compute(file)) throw new Error("Selected map content differs from the saved match");
        return {input,effectiveDigest};
    }
    static getIniSourceLoader(): IniSourceLoader | undefined {
        return this.iniSourceLoader;
    }
    private static getConfiguredMapListFiles(): readonly string[] {
        const profileFiles = this.activeProfile.multiplayerMapListFiles;
        return profileFiles?.length
            ? profileFiles
            : [this.getFileNameVariant("missions.pkt")];
    }
    private static loadConfiguredMapLists(mapList: MapList): number {
        let loaded = 0;
        for (const fileName of this.getConfiguredMapListFiles()) {
            const key = gamePathKey(fileName);
            if (this.loadedMapListFiles.has(key)) {
                loaded++;
                continue;
            }
            if (!this.iniFiles.has(fileName)) {
                console.warn(`Map list file "${fileName}" not found, skipping`);
                continue;
            }
            mapList.addFromIni(this.getIni(fileName));
            this.loadedMapListFiles.add(key);
            loaded++;
        }
        return loaded;
    }
    private static isExcludedFromMultiplayerMapDiscovery(fileName: string): boolean {
        const fileKey = gamePathKey(fileName);
        return (this.activeProfile.nonMultiplayerMapRoots ?? []).some((root) => {
            const rootKey = gamePathKey(root);
            return fileKey === rootKey || fileKey.startsWith(rootKey + "/");
        });
    }
    private static createBaseMapList(): MapList {
        const gameModes = this.mapListGameModes ??= this.getMpModes();
        const mapList = new MapList(gameModes);
        this.loadConfiguredMapLists(mapList);
        return mapList;
    }
    private static isInstalledStockMapCatalog(): boolean {
        return (this.gameResSource === GameResSource.Local || this.gameResSource === GameResSource.Archive)
            && !this.getActiveMod()
            && (this.activeProfile.id === "ra2" || this.activeProfile.id === "yr")
            && !this.activeProfile.multiplayerMapListFiles?.length;
    }
    /** The bundled RA2 catalog intentionally includes CDN maps and can hide
     * the installed game's own missions.pkt. On an unmodded imported game,
     * keep configured metadata for exact overlaps, supplement with the
     * mounted stock catalog, and only offer locally resolvable catalog maps.
     * Neither map loading nor gameplay content identity changes. */
    private static async reconcileInstalledStockMapCatalog(mapList: MapList, gameModes: GameModes): Promise<MapList> {
        const vfs = this.vfs!;
        const stock = new MapList(gameModes);
        for (const filename of this.getConfiguredMapListFiles()) {
            // The mounted candidates are highest precedence first. Build the
            // stock supplement lower to higher so stock layers retain their
            // ordinary precedence among themselves.
            const sources = vfs.findMountedFileSources(filename).filter(source =>
                source.descriptor.source === "game" &&
                source.descriptor.layer <= ResourceLayer.Expansion &&
                !source.descriptor.campaignOnly).reverse();
            for (const source of sources) {
                try {
                    stock.addFromIni(new IniFile(source.archive.openFile(source.path)));
                } catch (error) {
                    console.warn(`[Engine] Couldn't read installed catalog "${filename}" in "${source.descriptor.filename}"`, error);
                }
            }
        }
        // Existing deferred maps have already been mounted. Do not open
        // map bodies/download remote maps just to build a picker list. Loose
        // user maps are discovered/merged by the existing pass below, before
        // the stock supplement may fill a genuinely missing catalog identity.
        const unavailable = new Set(await Promise.all([...mapList.getAll(), ...stock.getAll()].filter(map => map.official).map(async map =>
            await vfs.hasLooseOrMountedFile(map.fileName) ? undefined : gamePathKey(map.fileName))));
        mapList.retain(map => !map.official || !unavailable.has(gamePathKey(map.fileName)));
        return stock.retain(map => !unavailable.has(gamePathKey(map.fileName)));
    }
    private static async populateMapList(): Promise<MapList> {
        if (!this.vfs)
            throw new Error("File system not initialized");
        const combinedMapList = this.mapList ?? (this.mapList = this.createBaseMapList());
        const gameModes = this.mapListGameModes ??= this.getMpModes();
        const explicitMapLists = this.activeProfile.multiplayerMapListFiles ?? [];
        const explicitMapListReady = explicitMapLists.some((fileName) =>
            this.loadedMapListFiles.has(gamePathKey(fileName)));
        // A declared catalog is already sufficient for the map browser. The
        // match loader mounts deferred gameplay archives before simulation;
        // making Skirmish mount them too turns a map lookup into gigabytes of
        // unrelated I/O. Preserve legacy discovery when no catalog is ready.
        if (!explicitMapListReady) {
            await this.vfs.loadDeferredExtraMixFiles(this.getActiveEngine(), this.getActiveProfile());
            this.loadConfiguredMapLists(combinedMapList);
        }
        // A profile-declared multiplayer catalog is authoritative for the
        // lobby. Do not synchronously mount every standalone MMX/YRO map pack
        // just to rediscover entries that are already in that catalog. Loose
        // custom maps are still scanned below, and the selected map is loaded
        // through MapFileLoader when it is needed.
        if (!explicitMapListReady) {
            await this.vfs.loadDeferredMapArchives(this.getActiveEngine(), this.getActiveProfile());
        }
        for (const archiveName of this.vfs.listArchives()) {
            const pktFileName = archiveName.toLowerCase().replace(/\.[^.]+$/, "") + ".pkt";
            if (this.vfs.fileExists(pktFileName)) {
                combinedMapList.addFromIni(this.getPhobosInclude() ? this.getRequiredIni(pktFileName) : new IniFile(this.vfs.openFile(pktFileName)));
            }
        }
        const installedStockCatalog = this.isInstalledStockMapCatalog()
            ? await this.reconcileInstalledStockMapCatalog(combinedMapList, gameModes) : undefined;
        const localMapList = new MapList(gameModes);
        let cataloguedMapsSkipped = 0;
        let excludedMapsSkipped = 0;
        let parsedLooseMaps = 0;
        if (this.rfs) {
            // RFS can contain the base game, an active mod directory, and a
            // user map directory. Scan every registered directory so maps
            // shipped by mods appear in the lobby alongside the bundled map
            // manifests.
            for (const entry of await this.vfs.listRfsFileEntries()) {
                const entryName = entry.path;
                const effectiveEntryName = entry.effectivePath;
                const lowerEntryName = effectiveEntryName.toLocaleLowerCase("en-US");
                try {
                    if (this.isExcludedFromMultiplayerMapDiscovery(effectiveEntryName)) {
                        excludedMapsSkipped++;
                        continue;
                    }
                    if (lowerEntryName.endsWith(".pkt")) {
                        if (this.loadedMapListFiles.has(gamePathKey(effectiveEntryName))) {
                            continue;
                        }
                        const fileData = await this.rfs.openFile(entryName, true);
                        if (fileData) {
                            localMapList.addFromIni(this.getPhobosInclude() && this.iniSourceLoader ? this.iniSourceLoader.loadProvidedIni(VirtualFile.fromBytes(fileData.getBytes(),effectiveEntryName)).ini : new IniFile(fileData));
                        }
                    }
                    else if (this.supportedMapTypes.some((type) => lowerEntryName.endsWith("." + type))) {
                        if (combinedMapList.getByName(effectiveEntryName)) {
                            cataloguedMapsSkipped++;
                            continue;
                        }
                        const fileData = await this.rfs.openFile(entryName, true);
                        if (fileData) {
                            localMapList.addFromMapFile(this.materializeProfileMap(VirtualFile.fromBytes(fileData.getBytes(), effectiveEntryName),true));
                            parsedLooseMaps++;
                        }
                    }
                }
                catch (e) {
                    console.warn(`Couldn't read file "${entryName}" from RFS`, e);
                }
            }
        }
        console.info(`[Engine] Map discovery reused ${cataloguedMapsSkipped} catalog entries, ` +
            `parsed ${parsedLooseMaps} uncatalogued maps, and excluded ${excludedMapsSkipped} non-multiplayer files.`);
        localMapList.sortByName();
        combinedMapList.mergeWith(localMapList);
        if (installedStockCatalog) combinedMapList.mergeMissingFrom(installedStockCatalog);
        this.mapList = combinedMapList;
        return combinedMapList;
    }
    static async loadMapList(): Promise<MapList> {
        if (!this.mapListLoadPromise) {
            const loadPromise = this.populateMapList();
            this.mapListLoadPromise = loadPromise.catch((error) => {
                this.mapListLoadPromise = undefined;
                throw error;
            });
        }
        return this.mapListLoadPromise;
    }
    static getTileData(): LazyResourceCollection<TmpFile> {
        return this.tileData;
    }
    static getImages(): LazyResourceCollection<ShpFile> {
        return this.images;
    }
    static getVoxels(): LazyResourceCollection<VxlFile> {
        return this.voxels;
    }
    static getVoxelAnims(): LazyResourceCollection<HvaFile> {
        return this.voxelAnims;
    }
    static getPalettes(): LazyResourceCollection<Palette> {
        return this.palettes;
    }
    static getSounds(): LazyResourceCollection<WavFile> {
        return this.sounds;
    }
    static getThemes(): ThemeAudioFiles {
        return new ThemeAudioFiles(this.vfs, this.themes);
    }
    static getTaunts(): LazyAsyncResourceCollection<WavFile> {
        return this.taunts;
    }
    private static activeEngine: EngineType = EngineType.RedAlert2;
    static setActiveEngine(engineType: EngineType): void {
        if (engineType !== EngineType.RedAlert2 && engineType !== EngineType.YurisRevenge) {
            throw new Error(`Unsupported engine type ${EngineType[engineType]}`);
        }
        if (this.activeEngine !== engineType) this.invalidateMatchContent();
        this.activeEngine = engineType;
        console.log(`[Engine] Active engine: ${EngineType[engineType]}`);
    }
    static getActiveEngine(): EngineType {
        return this.activeEngine;
    }
    static getMenuVideoFileName(): string {
        return this.activeEngine === EngineType.YurisRevenge
            ? this.rfsSettings.menuVideoFileNameYr
            : this.rfsSettings.menuVideoFileName;
    }
    static getActiveProfile(): GameProfileDescriptor {
        return this.activeProfile;
    }
    static getLastTheaterType(): TheaterType | undefined {
        return this.activeTheater?.type;
    }
    static async getCacheDir(): Promise<FileSystemDirectoryHandle | undefined> {
        try {
            return await this.getOrCreateDir(this.rfsSettings.cacheDir, true);
        }
        catch (e) {
            console.error("Couldn't get cache directory", e);
            return undefined;
        }
    }
    static async getReplayDir(): Promise<FileSystemDirectoryHandle | undefined> {
        const currentMod = this.getActiveMod();
        if (currentMod) {
            const modDirRoot = await this.getModDir();
            const modSpecificDir = await modDirRoot?.getDirectoryHandle(currentMod, {
                create: true,
            });
            return await modSpecificDir?.getDirectoryHandle(this.rfsSettings.replayDir, { create: true });
        }
        return await this.getOrCreateDir(this.rfsSettings.replayDir);
    }
    static async getModDir(): Promise<FileSystemDirectoryHandle | undefined> {
        return await this.getOrCreateDir(this.rfsSettings.modDir);
    }
    static async getMapDir(): Promise<FileSystemDirectoryHandle | undefined> {
        return await this.getOrCreateDir(this.rfsSettings.mapDir);
    }
    static async getOrCreateDir(dirName: string, isPrivate: boolean = false): Promise<FileSystemDirectoryHandle | undefined> {
        const rootDir = this.rfs?.getRootDirectory();
        if (rootDir) {
            const nativeRootDirHandle = rootDir.getNativeHandle();
            if (nativeRootDirHandle) {
                return await nativeRootDirHandle.getDirectoryHandle(dirName, { create: true });
            }
            else {
                return await rootDir.getOrCreateDirectoryHandle(dirName, isPrivate);
            }
        }
        return undefined;
    }
    static getMapList(): MapList | undefined {
        if (!this.vfs) {
            return this.mapList;
        }
        if (!this.mapList) {
            this.mapList = this.createBaseMapList();
        }
        if (!this.mapListLoadScheduled && !this.mapListLoadPromise) {
            this.mapListLoadScheduled = true;
            const startDeferredLoad = () => {
                this.mapListLoadScheduled = false;
                void this.loadMapList().catch((error) => {
                    console.warn("[Engine] Deferred map-list initialization failed:", error);
                });
            };
            const requestIdleCallback = (globalThis as any).requestIdleCallback;
            if (typeof requestIdleCallback === "function") {
                requestIdleCallback(startDeferredLoad, { timeout: 1000 });
            }
            else {
                globalThis.setTimeout(startDeferredLoad, 0);
            }
        }
        return this.mapList;
    }
    static destroy(): void {
        this.invalidateMatchContent();
        this.activeTheater = undefined;
        this.activeMod = undefined;
        this.npatchEdition = "none";
        this.modHash = undefined;
        this.mapListLoadPromise = undefined;
        this.mapListLoadScheduled = false;
        this.mapListGameModes = undefined;
        this.mapList = undefined;
        this.loadedMapListFiles.clear();
        this.rfs = undefined;
        this.vfs = undefined;
        this.art = undefined;
        this.iniFiles.clearAll();
        this.images.clearAll();
        this.palettes.clearAll();
        this.rules = undefined;
        this.ai = undefined;
        this.theaters.clear();
        this.tileData.clearAll();
        this.voxels.clearAll();
        this.voxelAnims.clearAll();
        this.sounds.clearAll();
        this.themes.clearAll();
        this.taunts.clearAll();
    }
}

/**
 * Compose the deterministic content identity string used to gate
 * multiplayer matches, replays, and background-resume checkpoints.
 *
 * Exported separately from Engine so the format can be verified without
 * constructing the browser-coupled engine state.
 */
export function composeContentIdentity(
    modHash: string,
    profileId: string,
    activeMod: string | undefined,
    extensionRuntime: string | undefined,
): string {
    const modName = activeMod ? `mod:${activeMod}` : "mod:none";
    const runtime = extensionRuntime ?? "none";
    return `${modHash}.${profileId}.${modName}.${runtime}`;
}
