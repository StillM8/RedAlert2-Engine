import { resolveVehicleWaterBodyArt } from "@/extensions/ares/AresWaterImage";
import { IniFile } from '@/data/IniFile';
import { DataStream } from '@/data/DataStream';
import { Palette } from '@/data/Palette';
import { PcxFile } from '@/data/PcxFile';
import { OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import { ResourceType, theaterSpecificResources } from '@/engine/resourceConfigs';
import { Engine } from '@/engine/Engine';
import { TheaterType } from '@/engine/TheaterType';
import { ObjectArt, usesVoxelPresentation } from '@/game/art/ObjectArt';
import { sleep } from '@/util/time';
import { SideType, isYuriCountry } from '@/game/SideType';
import { Coords } from '@/game/Coords';
import { IsoCoords } from '@/engine/IsoCoords';
import { ObjectType } from '@/engine/type/ObjectType';
import { ImageFinder, MissingImageError } from '@/engine/ImageFinder';
import { ShpBuilder } from '@/engine/renderable/builder/ShpBuilder';
import { PipOverlay } from '@/engine/renderable/entity/PipOverlay';
import { CanvasSpriteBuilder } from '@/engine/renderable/builder/CanvasSpriteBuilder';
import { TileSets } from '@/game/theater/TileSets';
import { GameFactory } from '@/game/GameFactory';
import { TrailerSmokeFx } from '@/engine/renderable/fx/TrailerSmokeFx';
import { ShpAggregator } from '@/engine/renderable/builder/ShpAggregator';
import { BuildingShpHelper } from '@/engine/renderable/entity/building/BuildingShpHelper';
import { BuildingAnimArtProps } from '@/engine/renderable/entity/building/BuildingAnimArtProps';
import { isBetween } from '@/util/math';
import { MixFile } from '@/data/MixFile';
import { isIpad } from '@/util/userAgent';
import { GameOptRandomGen } from '@/game/gameopts/GameOptRandomGen';
import { DebugRenderable } from '@/engine/renderable/DebugRenderable';
import { MixinRules } from '@/game/ini/MixinRules';
import { isNotNullOrUndefined } from '@/util/typeGuard';
import { resolveLoadingTheme, resolveSideMixSelection, resolveSidePresentation, type SideDescriptor, type SidePresentation } from '@/extensions/ares/AresSides';
import { createAresPcxCameoAssetManifest, isAresPcxCameoSize, normalizeAresPcxCameos, type AresPcxCameoAssetManifest, type AresPcxCameoDefinition } from '@/extensions/ares/AresPcxCameos';
import { TextureUtils } from '@/engine/gfx/TextureUtils';
import { Rules } from '@/game/rules/Rules';
import { getCampaignSession, isCampaignGameOpts } from '@/game/gameopts/GameOpts';
import { assertOrdinaryNavalAiPolicy, hasOrdinaryNavalAiMarker, ordinaryNavalAiSupportedProfile, ordinaryNavalAiStandardMode } from "@/game/gameopts/OrdinaryNavalAiPolicy";
import { resolveCampaignLoadingBriefing } from '@/campaign/CampaignLoadingBriefing';
import { CampaignCatalogService } from '@/campaign/CampaignService';
import { resolveMountedStockRa2CampaignNext } from "@/campaign/StockRa2MapSelection";
// Bound speculative catalog-wide work; on-demand SHP builders already
// provide the same rendering path used when mobile skips this warm-up.
export const MAX_EAGER_MATCH_ART_TYPES = 1024;
export function shouldWarmMatchTextures(isMobile: boolean, buildingTypes: number, animationTypes: number): boolean {
    return !isMobile && buildingTypes + animationTypes <= MAX_EAGER_MATCH_ART_TYPES;
}
export class GameLoader {
    constructor(private appVersion: string, private workerHostApi: any, private cdnResourceLoader: any, private appResourceLoader: any, private rules: any, private gameModes: any, private sound: any, private iniLogger: any, private actionLogger: any, private speedCheat: any, private gameResConfig: any, private vxlGeometryPool: any, private buildingImageDataCache: any, private debugBotIndex: any, private devMode: boolean) { }
    async load(gameId: string, timestamp: number, gameOptions: any, mapFile: any, playerName: string, isSinglePlayer: boolean, loadingScreenApi: any, cancellationToken?: any): Promise<any> {
        await Engine.prepareMatchContent();
        const loadingPlayerInfos = this.resolveLoadingPlayerInfos(gameId, timestamp, gameOptions);
        const missionBriefing = resolveCampaignLoadingBriefing(gameOptions, mapFile, isSinglePlayer,
            scenario => new CampaignCatalogService(Engine.vfs, Engine.getActiveProfile()).getLoadingMission(scenario));
        if (missionBriefing !== undefined)
            loadingScreenApi.start(loadingPlayerInfos, gameOptions.mapTitle, playerName, missionBriefing);
        else
            loadingScreenApi.start(loadingPlayerInfos, gameOptions.mapTitle, playerName);
        try {
            this.workerHostApi?.warmUpPool?.();
            return await this.doLoad(gameId, timestamp, gameOptions, mapFile, playerName, isSinglePlayer, loadingScreenApi, cancellationToken);
        }
        finally {
            this.workerHostApi?.dispose?.();
        }
    }
    private resolveLoadingPlayerInfos(gameId: string, timestamp: number, gameOptions: any): any[] {
        const randomGen = GameOptRandomGen.factory(gameId, timestamp);
        const generatedColors = randomGen.generateColors(gameOptions);
        // The menu's injected Rules object predates deferred profile layers.
        // Resolve random countries from the same refreshed rules snapshot that
        // will be passed into GameFactory.
        const generatedCountries = randomGen.generateCountries(gameOptions, new Rules(Engine.getRules()));
        return gameOptions.humanPlayers.map((player: any) => ({
            ...player,
            colorId: generatedColors.get(player) ?? player.colorId,
            countryId: generatedCountries.get(player) ?? player.countryId,
        }));
    }
    private async doLoad(gameId: string, timestamp: number, gameOptions: any, mapFile: any, playerName: string, isSinglePlayer: boolean, loadingScreenApi: any, cancellationToken?: any): Promise<any> {
        if (!Engine.vfs) {
            throw new Error('Virtual File System not initialized');
        }
        // The boot path mounts only the profile's canonical override layer so
        // the menu can appear without parsing every large expansion MIX. A
        // match needs the complete content graph before theater/game setup;
        // GameLoader.load prepared and refreshed it before resolving options.
        await Engine.prepareMatchContent();
        this.clearStaticCaches();
        this.buildingImageDataCache.clear();
        try {
            if (!Engine.getActiveMod()) {
                await this.loadFestiveAssets(cancellationToken);
            }
        }
        catch (error) {
            if (error instanceof OperationCanceledError)
                throw error;
            console.error("Couldn't load festive assets", error);
        }
        await this.loadTheater(mapFile.theaterType, cancellationToken, (percent) => loadingScreenApi.onLoadProgress((percent / 100) * 30));
        await sleep(1);
        const botsLib = await this.loadBotsLib();
        if (!this.devMode && botsLib.version !== this.appVersion) {
            throw new Error(`Bot library version mismatch. Expected ${this.appVersion}, but got ${botsLib.version}`);
        }
        const { game, theater } = await this.createGame(gameId, timestamp, gameOptions, mapFile, isSinglePlayer, botsLib);
        let hudSide = SideType.GDI;
        let sideDescriptor: SideDescriptor | undefined;
        let sidePresentation: SidePresentation = resolveSidePresentation(undefined, hudSide);
        let useYuriArt = false;
        let localPlayer: any;
        if (playerName) {
            localPlayer = game.resolveLocalPlayerForSession(playerName);
            if (!localPlayer.isObserver) {
                const yuri = isYuriCountry(localPlayer.country);
                sideDescriptor = game.rules.sideRegistry?.resolve(localPlayer.country.sideId ?? localPlayer.country.name);
                hudSide = sideDescriptor
                    ? game.rules.sideRegistry.toLegacySide(sideDescriptor.id)
                    : localPlayer.country.side === SideType.GDI ? SideType.GDI : SideType.Nod;
                sidePresentation = resolveSidePresentation(sideDescriptor, hudSide, yuri);
                sidePresentation = {
                    ...sidePresentation,
                    loadingTheme: resolveLoadingTheme(sideDescriptor, localPlayer.country),
                };
                useYuriArt = sidePresentation.useYuriFileNames;
                console.info('[GameLoader] Local presentation', {
                    country: localPlayer.country?.name,
                    side: localPlayer.country?.side,
                    sideId: localPlayer.country?.sideId,
                    sidebarMixFileIndex: sidePresentation.sidebarMixFileIndex,
                    presentationId: sidePresentation.id,
                    hudLayout: sidePresentation.hudLayout,
                    hudSide,
                    yuri,
                    engine: Engine.getActiveEngine(),
                });
            }
        }
        let cdnResources: any;
        if (this.gameResConfig.isCdn()) {
            cdnResources = await this.cdnResourceLoader.loadResources([
                ResourceType.Sounds,
                ...(resolveSideMixSelection(sideDescriptor, hudSide, isYuriCountry(localPlayer?.country)).mixFileIndex === 1
                    ? [ResourceType.EvaAlly, ResourceType.UiAlly]
                    : [ResourceType.EvaSov, ResourceType.UiSov]),
                ResourceType.Cameo,
            ], cancellationToken, (percent) => loadingScreenApi.onLoadProgress(30 + (percent / 100) * 15));
        }
        if (cdnResources) {
            Engine.vfs.addArchive(new MixFile(new DataStream(cdnResources.pop(ResourceType.Cameo))), this.cdnResourceLoader.getResourceFileName(ResourceType.Cameo));
            await Engine.vfs.addMixFile('cameocd.mix');
        }
        await this.loadHudSideImages(cdnResources, hudSide, sideDescriptor, useYuriArt);
        // Side mixes may contain both legacy SHP cameos and Ares PCX assets;
        // collect after mounting them so optional PCXs are not missed.
        const cameoFilenames = this.collectCameoFileNames(game);
        loadingScreenApi.onLoadProgress(40);
        await sleep(1);
        if (cdnResources) {
            const soundResources = [
                ResourceType.Sounds,
                hudSide === SideType.GDI ? ResourceType.EvaAlly : ResourceType.EvaSov,
            ];
            for (const resourceType of soundResources) {
                Engine.vfs.addArchive(new MixFile(new DataStream(cdnResources.pop(resourceType))), this.cdnResourceLoader.getResourceFileName(resourceType));
            }
            await Engine.vfs.addBagFile('audio.bag');
        }
        loadingScreenApi.onLoadProgress(45);
        await sleep(1);
        const isMobile = /iPhone|Android|CrOS|Windows Phone|webOS/i.test(navigator.userAgent) || isIpad();
        if (!isMobile) {
            console.time('Load sounds');
            await this.prepareSounds(cancellationToken, (percent) => loadingScreenApi.onLoadProgress(45 + (percent / 100) * 15));
            console.timeEnd('Load sounds');
        }
        loadingScreenApi.onLoadProgress(60);
        await sleep(1);
        const buildingTypes = game.rules.buildingRules.size;
        const animationTypes = game.rules.animationNames.size;
        if (shouldWarmMatchTextures(isMobile, buildingTypes, animationTypes)) {
            const images = Engine.getImages();
            const imageFinder = new ImageFinder(images as any, theater);
            console.time('Load textures');
            await this.prepareTextures(game.rules, game.art, mapFile, imageFinder, cancellationToken, (percent) => loadingScreenApi.onLoadProgress(60 + (percent / 100) * 10));
            console.timeEnd('Load textures');
        }
        else if (!isMobile) {
            console.info("[GameLoader] Deferring texture warm-up for large match art catalog", { buildingTypes, animationTypes });
        }
        loadingScreenApi.onLoadProgress(70);
        await sleep(1);
        console.time('Load voxels');
        await this.prepareVxlGeometries(game.rules, game.art, game.map, Engine.getVoxels(), cancellationToken, (percent) => loadingScreenApi.onLoadProgress(70 + (percent / 100) * 20));
        console.timeEnd('Load voxels');
        await sleep(1);
        cancellationToken?.throwIfCancelled();
        IsoCoords.init({
            x: 0,
            y: (game.map.mapBounds.getFullSize().width * Coords.getWorldTileSize()) / 2,
        });
        game.init(localPlayer);
        cancellationToken?.throwIfCancelled();
        loadingScreenApi.onLoadProgress(95);
        await sleep(1);
        const campaignSession = getCampaignSession(gameOptions);
        const campaign = isCampaignGameOpts(gameOptions) || Boolean(mapFile.isCampaign)
            ? {
                session: campaignSession,
                theme: String(mapFile.theme ?? "").trim(),
                ...(game.getStockRa2MapSelectionState().alternateNextScenario === false ? {
                    nextScenario: game.nextScenario, altNextScenario: game.altNextScenario, alternateNextScenario: false,
                } : {
                    nextScenario: String(mapFile.nextScenario ?? "").trim() || campaignSession?.nextScenario || "",
                    altNextScenario: String(mapFile.altNextScenario ?? "").trim() || campaignSession?.altNextScenario || "",
                }),
                endOfGame: Boolean(mapFile.endOfGame || campaignSession?.endOfGame),
                skipScore: Boolean(mapFile.skipScore || campaignSession?.skipScore),
                oneTimeOnly: Boolean(mapFile.oneTimeOnly || campaignSession?.oneTimeOnly),
                ignoreGlobalAITriggers: Boolean(mapFile.ignoreGlobalAITriggers || campaignSession?.ignoreGlobalAITriggers),
                fixedAlliance: Boolean(mapFile.specialFlags?.fixedAlliance || campaignSession?.fixedAlliance),
                globalVariables: campaignSession?.globalVariables,
            }
            : undefined;
        return {
            game,
            theater,
            hudSide,
            sideDescriptor,
            sidePresentation,
            useYuriArt,
            cameoFilenames,
            campaign,
            campaignState: campaign,
        };
    }
    private collectCameoFileNames(game: any): AresPcxCameoAssetManifest {
        const filenames: string[] = [];
        const pcxDefinitions: AresPcxCameoDefinition[] = [];
        const objects = [
            ...game.rules.buildingRules.values(),
            ...game.rules.infantryRules.values(),
            ...game.rules.vehicleRules.values(),
            ...game.rules.aircraftRules.values(),
        ];
        for (const obj of objects) {
            if (game.art.hasObject(obj.name, obj.type)) {
                const artObj = game.art.getObject(obj.name, obj.type);
                filenames.push(artObj.cameo + '.shp');
                filenames.push(artObj.altCameo + '.shp');
                pcxDefinitions.push(normalizeAresPcxCameos({
                    cameoPcx: artObj.art?.getString?.('CameoPCX'),
                    altCameoPcx: artObj.art?.getString?.('AltCameoPCX'),
                    cameo: artObj.cameo,
                    altCameo: artObj.altCameo,
                }));
            }
        }
        for (const superWeapon of game.rules.superWeaponRules.values()) {
            if (superWeapon.sidebarImage?.length) {
                filenames.push(superWeapon.sidebarImage + '.shp');
            }
            pcxDefinitions.push(normalizeAresPcxCameos({
                sidebarPcx: superWeapon.sidebarPcx ?? superWeapon.ares?.sidebarPcx,
                sidebarImage: superWeapon.sidebarImage,
            }));
        }
        const filteredFilenames = filenames.filter(filename => Engine.getImages().has(filename));
        return createAresPcxCameoAssetManifest(
            [...new Set(filteredFilenames)],
            pcxDefinitions,
            (filename) => {
                try {
                    if (!Engine.vfs.fileExists(filename)) return false;
                    const pcx = new PcxFile(Engine.vfs.openFile(filename));
                    return isAresPcxCameoSize(pcx.width, pcx.height);
                } catch {
                    return false;
                }
            },
        );
    }
    private async prepareSounds(cancellationToken?: any, onProgress?: (percent: number) => void): Promise<void> {
        // No decoder pool means there is no work to schedule. In particular,
        // don't open and retain every listed WAV before noticing this.
        if (!this.workerHostApi?.concurrency) {
            return;
        }
        const soundFiles = new Set<any>();
        for (const soundSpec of this.sound.soundSpecs.getAll()) {
            for (const soundName of soundSpec.sounds) {
                const wavFile = this.sound.getWavFile(soundName);
                if (wavFile && wavFile.isRawImaAdpcm()) {
                    soundFiles.add(wavFile);
                }
            }
        }
        let processed = 0;
        const total = soundFiles.size;
        if (total > 0) {
            const sortedFiles = [...soundFiles].sort((a, b) => a.getRawData().length - b.getRawData().length);
            const concurrency = this.workerHostApi.concurrency;
            try {
                for (let i = 0; i < concurrency; i++) {
                    this.workerHostApi.queueTask(async (worker) => {
                        while (sortedFiles.length && !cancellationToken?.isCancelled()) {
                            const file = sortedFiles.pop()!;
                            const rawData = file.getRawData();
                            const decodedData = await worker.decodeWav(rawData);
                            file.setData(decodedData);
                            processed++;
                            const progress = (processed / total) * 100;
                            if (Math.floor(progress) % 10 === 0) {
                                onProgress?.((processed / total) * 100);
                            }
                        }
                    });
                }
                await Promise.resolve();
                await this.workerHostApi.waitForTasks?.();
                cancellationToken?.throwIfCancelled();
            }
            catch (error) {
                if (error instanceof OperationCanceledError)
                    throw error;
                console.error(error);
            }
        }
    }
    private async loadTheater(theaterType: TheaterType, cancellationToken?: any, onProgress?: (percent: number) => void): Promise<void> {
        if (this.gameResConfig.isCdn()) {
            const theaterResources = theaterSpecificResources.get(theaterType);
            if (!theaterResources) {
                throw new Error(`Unhandled theater type ${TheaterType[theaterType]}`);
            }
            const resourceTypes = [
                ResourceType.BuildGen,
                ResourceType.Anims,
                ResourceType.Vxl,
                ...theaterResources,
            ];
            const resources = await this.cdnResourceLoader.loadResources(resourceTypes, cancellationToken, (percent) => onProgress?.((percent / 100) * 60));
            for (const resourceType of resourceTypes) {
                Engine.vfs.addArchive(new MixFile(new DataStream(resources.pop(resourceType))), this.cdnResourceLoader.getResourceFileName(resourceType));
            }
        }
        else {
            onProgress?.(100);
        }
    }
    private async createGame(gameId: string, timestamp: number, gameOptions: any, mapFile: any, isSinglePlayer: boolean, botsLib: any): Promise<{
        game: any;
        theater: any;
    }> {
        // Campaigns use the profile rules plus scenario overrides, never a multiplayer playlist.
        const campaign = isCampaignGameOpts(gameOptions) || Boolean(mapFile.isCampaign);
        if (hasOrdinaryNavalAiMarker(gameOptions)) {
            assertOrdinaryNavalAiPolicy(gameOptions, isSinglePlayer && !campaign &&
                ordinaryNavalAiSupportedProfile(Engine.getActiveProfile().id, Engine.getActiveMod(),
                    Engine.getNpatchEdition(), Engine.getPhobosEdition()) &&
                ordinaryNavalAiStandardMode(gameOptions.gameMode,this.gameModes.getById(gameOptions.gameMode)));
        }
        const rulesIni = campaign ? new IniFile() : Engine.getIni(this.gameModes.getById(gameOptions.gameMode).rulesOverride);
        const mixinRulesInis = (campaign ? [] : MixinRules.getTypes(gameOptions))
            .map(type => Engine.mixinRulesFileNames.get(type))
            .filter(isNotNullOrUndefined)
            .map(fileName => Engine.getIni(fileName));
        const theater = await Engine.loadTheater(mapFile.theaterType);
        ObjectArt.inSnowTheater = mapFile.theaterType === TheaterType.Snow;
        ObjectArt.alternateTheaterSuffix = theater.settings.newTheaterChar;
        const activeEngine = Engine.getActiveEngine();
        const theaterSettings = Engine.getTheaterSettings(activeEngine, mapFile.theaterType);
        const theaterIni = Engine.getTheaterIni(activeEngine, mapFile.theaterType);
        const tileSets = new TileSets(theaterIni);
        tileSets.loadTileData(Engine.getTileData(), theaterSettings.extension);
        // A mounted installation can contain a stale spawn.ini from another
        // native launch. Ordinary solo, campaign, LAN and replay loads must
        // use only this match's caller-provided options. Explicit recorded
        // CnCNet metadata remains intact; the read-only inspector is separate.
        const game = GameFactory.create(mapFile, tileSets, Engine.getRules(), Engine.getArt(), Engine.getAi(), rulesIni, mixinRulesInis, gameId, timestamp, gameOptions, this.gameModes, isSinglePlayer, botsLib, this.iniLogger, this.speedCheat, this.debugBotIndex, this.actionLogger, Engine.getMultiEngineerPolicy(), Engine.getNpatchEdition(), Engine.getPhobosEdition(), filename => Engine.vfs.fileExists(filename), Engine.getYrAreaArmorProfile());
        const mapSelectionFile = isSinglePlayer && campaign ? Engine.getStockRa2MapSelectionFile() : undefined;
        if (mapSelectionFile && Engine.vfs) {
            const next = resolveMountedStockRa2CampaignNext(new IniFile(mapSelectionFile), Engine.vfs, mapFile,
                gameOptions, game.getSoloCampaignHuman());
            if (next && !game.endOfGame && !game.oneTimeOnly) game.configureStockRa2MapSelection(next);
        }
        return { game, theater };
    }
    private async loadBotsLib(): Promise<any> {
        try {
            const botsLib = await (window as any).SystemJS.import('@chronodivide/sp-bots');
            return botsLib;
        }
        catch (error) {
            return { version: this.appVersion };
        }
    }
    private async loadHudSideImages(cdnResources?: any, hudSide: SideType = SideType.GDI, sideDescriptor?: SideDescriptor, useYuriArt = false): Promise<void> {
        if (!Engine.vfs)
            throw new Error('VFS is not initialized');
        const sideMixSelection = resolveSideMixSelection(sideDescriptor, hudSide, useYuriArt);
        const sideMixFiles = [
            sideMixSelection.baseMixFile,
            sideMixSelection.expansionMixFile,
            sideMixSelection.compatibilityMixFile,
        ];
        Engine.unloadSideMixData(sideMixFiles);
        for (const mixFile of sideMixFiles) {
            Engine.vfs.removeArchive(mixFile);
        }
        if (cdnResources) {
            const resourceType = sideMixSelection.mixFileIndex === 1 ? ResourceType.UiAlly : ResourceType.UiSov;
            const fileName = this.cdnResourceLoader.getResourceFileName(resourceType);
            if (fileName.toLocaleLowerCase() !== sideMixSelection.baseMixFile) {
                throw new Error(`Side mix file name "${fileName}" mismatch`);
            }
            Engine.vfs.addArchive(new MixFile(new DataStream(cdnResources.pop(resourceType))), fileName);
        }
        else {
            // The side archive may be a loose file or a nested archive; VFS
            // resolves both without profile-specific import logic.
            await Engine.vfs.loadNestedMixFile(sideMixSelection.baseMixFile);
            if (await Engine.vfs.loadNestedMixFile(sideMixSelection.expansionMixFile)) {
                // radary.shp is painted against its own purple palette, which
                // sits in the same mix under a hash whose original filename is
                // lost. Seed it under an alias so the HUD can pick it up.
                const YURI_RADAR_PAL_HASH = 0x0b8d57c4;
                if (sideMixSelection.useYuriFileNames) {
                    const sideArchive: any = Engine.vfs.getArchive(sideMixSelection.expansionMixFile);
                    if (sideArchive?.containsHash?.(YURI_RADAR_PAL_HASH)) {
                        const palFile = sideArchive.openFileByHash(YURI_RADAR_PAL_HASH, 'radary.pal');
                        Engine.getPalettes().set('radary.pal', new Palette(palFile.getBytes()));
                    }
                }
            }
            await Engine.vfs.loadNestedMixFile(sideMixSelection.compatibilityMixFile);
        }
        Engine.markSideMixDataLoaded(sideMixFiles);
    }
    private async prepareTextures(rules: any, art: any, mapFile: any, imageFinder: ImageFinder, cancellationToken?: any, onProgress?: (percent: number) => void): Promise<void> {
        const buildingShpHelper = new BuildingShpHelper(imageFinder);
        const shpAggregator = new ShpAggregator();
        const animationShpFiles = new Set<string>();
        let lastProgressTime = performance.now();
        const structuresOnMap = new Set<string>();
        for (const structure of mapFile.structures) {
            structuresOnMap.add(structure.name);
        }
        const buildingsToLoad: string[] = [];
        for (const [name, building] of rules.buildingRules) {
            if (structuresOnMap.has(name) || building.techLevel !== -1) {
                buildingsToLoad.push(name);
            }
        }
        let processed = 0;
        const total = buildingsToLoad.length + rules.animationNames.size;
        for (const buildingName of buildingsToLoad) {
            cancellationToken?.throwIfCancelled();
            const now = performance.now();
            if (now - lastProgressTime > 1000) {
                lastProgressTime = now;
                onProgress?.((processed / total) * 100);
                await sleep(0);
            }
            processed++;
            if (!this.buildingImageDataCache.has(buildingName) && art.hasObject(buildingName, ObjectType.Building)) {
                const artObject = art.getObject(buildingName, ObjectType.Building);
                if (!artObject.demandLoad) {
                    const animProps = new BuildingAnimArtProps();
                    animProps.read(artObject.art, art);
                    for (const animList of animProps.getAll().values()) {
                        for (const anim of animList) {
                            animationShpFiles.add(anim.name);
                        }
                    }
                    try {
                        const mainShp = imageFinder.findByObjectArt(artObject);
                        const bibShp = artObject.bibShape
                            // Bibs are part of the same building art family. Ares
                            // NewTheater must therefore resolve the bib through
                            // the same second-letter/fallback rules as the main
                            // SHP; otherwise one missing legacy name aborts the
                            // entire building aggregate during preload.
                            ? imageFinder.find(
                                artObject.bibShape,
                                artObject.useTheaterExtension,
                                artObject.useNewTheaterArt,
                            )
                            : undefined;
                        const animShps = buildingShpHelper.collectAnimShpFiles(animProps as any, artObject);
                        const frameInfos = buildingShpHelper.getShpFrameInfos(artObject, mainShp, bibShp, animShps as any);
                        const aggregatedShp = shpAggregator.aggregate([...frameInfos.values()], `agg_${buildingName}.shp`);
                        this.buildingImageDataCache.set(buildingName, aggregatedShp);
                        ShpBuilder.prepareTexture(aggregatedShp.file);
                    }
                    catch (error) {
                        if (error instanceof MissingImageError) {
                            continue;
                        }
                        throw error;
                    }
                }
            }
        }
        for (const animName of rules.animationNames) {
            cancellationToken?.throwIfCancelled();
            const now = performance.now();
            if (now - lastProgressTime > 1000) {
                lastProgressTime = now;
                onProgress?.((processed / total) * 100);
                await sleep(0);
            }
            processed++;
            if (!animationShpFiles.has(animName) && art.hasObject(animName, ObjectType.Animation)) {
                const animation = art.getAnimation(animName);
                try {
                    const shpFile = imageFinder.findByObjectArt(animation);
                    ShpBuilder.prepareTexture(shpFile);
                }
                catch (error) {
                    if (error instanceof MissingImageError) {
                        continue;
                    }
                    throw error;
                }
            }
        }
    }
    private async prepareVxlGeometries(rules: any, art: any, gameMap: any, voxels: any, cancellationToken?: any, onProgress?: (percent: number) => void): Promise<void> {
        if (!this.workerHostApi || !this.workerHostApi.concurrency) {
            return;
        }
        const objectsToLoad = new Set([
            ...rules.vehicleRules.values(),
            ...rules.aircraftRules.values(),
            ...rules.buildingRules.values(),
        ].filter(obj => (obj.techLevel !== -1 || obj.spawned) && art.hasObject(obj.name, obj.type)));
        for (const building of rules.buildingRules.values()) {
            if (building.freeUnit) {
                if (rules.hasObject(building.freeUnit, ObjectType.Vehicle)) {
                    const freeUnit = rules.getObject(building.freeUnit, ObjectType.Vehicle);
                    objectsToLoad.add(freeUnit);
                }
            }
            if (building.undeploysInto && rules.hasObject(building.undeploysInto, ObjectType.Vehicle)) {
                objectsToLoad.add(rules.getObject(building.undeploysInto, ObjectType.Vehicle));
            }
        }
        for (const techno of gameMap.getInitialMapObjects().technos) {
            if ((techno.isVehicle() || techno.isAircraft()) && rules.hasObject(techno.name, techno.type)) {
                objectsToLoad.add(rules.getObject(techno.name, techno.type));
            }
        }
        const vxlFiles = new Map<string, any>();
        for (const obj of objectsToLoad) {
            const artObj = art.getObject(obj.name, obj.type);
            if (usesVoxelPresentation(artObj) || (obj.type === ObjectType.Building && obj.turretAnimIsVoxel)) {
                const imageName = artObj.imageName.toLowerCase();
                const filesToAdd: string[] = [];
                if (obj.type !== ObjectType.Building) {
                    filesToAdd.push(`${imageName}.vxl`);
                    const waterBody = resolveVehicleWaterBodyArt(rules, art, obj, artObj);
                    if (waterBody) filesToAdd.push(`${waterBody.art.imageName.toLowerCase()}.vxl`);
                    if (obj.spawns && obj.noSpawnAlt) {
                        filesToAdd.push(`${imageName}wo.vxl`);
                    }
                    if (obj.harvester && obj.unloadingClass && rules.hasObject(obj.unloadingClass, ObjectType.Vehicle)) {
                        const unloadingUnit = rules.getObject(obj.unloadingClass, ObjectType.Vehicle);
                        filesToAdd.push(`${unloadingUnit.imageName.toLowerCase()}.vxl`);
                    }
                    if (obj.turret) {
                        for (let i = 0; i < obj.turretCount; ++i) {
                            filesToAdd.push(`${imageName}tur${i || ''}.vxl`);
                        }
                        const barrelFile = `${imageName}barl.vxl`;
                        if (voxels.has(barrelFile)) {
                            filesToAdd.push(barrelFile);
                        }
                    }
                }
                else if (obj.turretAnimIsVoxel) {
                    const turretFile = `${obj.turretAnim.toLowerCase()}.vxl`;
                    filesToAdd.push(turretFile);
                    const barrelFile = turretFile.replace('tur', 'barl');
                    if (voxels.has(barrelFile)) {
                        filesToAdd.push(barrelFile);
                    }
                }
                for (const filename of filesToAdd) {
                    const vxlFile = voxels.get(filename);
                    if (vxlFile) {
                        vxlFiles.set(filename, vxlFile);
                    }
                }
            }
        }
        let loaded = 0;
        const filesToGenerate: Array<[
            string,
            any
        ]> = [];
        for (const [filename, vxlFile] of vxlFiles) {
            cancellationToken?.throwIfCancelled();
            if (await this.vxlGeometryPool.loadFromStorage(vxlFile, filename)) {
                loaded++;
                onProgress?.((loaded / vxlFiles.size) * 100);
            }
            else {
                filesToGenerate.push([filename, vxlFile]);
            }
        }
        if (filesToGenerate.length > 0) {
            filesToGenerate.sort((a, b) => b[1].voxelCount - a[1].voxelCount);
            const concurrency = this.workerHostApi.concurrency;
            const modelQuality = this.vxlGeometryPool.getModelQuality();
            const persistTasks: Array<() => void> = [() => this.vxlGeometryPool.clearOtherModStorage()];
            try {
                for (let i = 0; i < concurrency; i++) {
                    this.workerHostApi.queueTask(async (worker) => {
                        while (filesToGenerate.length && !cancellationToken?.isCancelled()) {
                            const [filename, vxlFile] = filesToGenerate.pop()!;
                            const geometry = await worker.generateVxlGeometry(vxlFile, modelQuality);
                            persistTasks.push(() => this.vxlGeometryPool.persistToStorage(vxlFile, filename, geometry));
                            loaded++;
                            onProgress?.((loaded / vxlFiles.size) * 100);
                        }
                    });
                }
                await this.workerHostApi.waitForTasks();
                cancellationToken?.throwIfCancelled();
            }
            catch (error) {
                if (error instanceof OperationCanceledError)
                    throw error;
                console.error(error);
                console.warn('Failed to pre-load VXL geometries. Skipping.');
            }
            await Promise.all(persistTasks.map(task => task())).catch(error => console.warn('Failed to persist VXL geometry cache', [error]));
        }
    }
    private async loadFestiveAssets(cancellationToken?: any): Promise<void> {
        const now = new Date();
        const month = now.getMonth() + 1;
        const day = now.getDate();
        let festiveResource: ResourceType | undefined;
        if ((month === 10 && isBetween(day, 24, 31)) || (month === 11 && isBetween(day, 1, 6))) {
            festiveResource = ResourceType.HalloweenMix;
        }
        else if (month === 12 && isBetween(day, 16, 31)) {
            festiveResource = ResourceType.XmasMix;
        }
        if (festiveResource !== undefined) {
            // The festive mixes are retail game files: they live in the game
            // installation, not among the engine's own resources. The
            // installation is read through the file system layer, so the
            // mix is opened from there and added to the virtual file system.
            const fileName = this.appResourceLoader.getResourceFileName(festiveResource);
            if (!Engine.vfs.hasArchive(fileName)) {
                const file = await Engine.vfs.openFileWithRfs(fileName);
                if (file) {
                    const mixFile = new MixFile(new DataStream(file.getBytes()));
                    Engine.vfs.addArchive(mixFile, fileName);
                }
                else {
                    // A content that does not ship the festive mix simply
                    // has none, which is not a fault.
                    console.log(`The installation has no ${fileName}; the festive content is skipped.`);
                }
            }
        }
    }
    clearStaticCaches(): void {
        PipOverlay.clearCaches();
        ShpBuilder.clearCaches();
        DebugRenderable.clearCaches();
        CanvasSpriteBuilder.clearCaches();
        TrailerSmokeFx.clearTextureCache();
        TextureUtils.clearCache();
    }
}
