import {resolveYrStockCampaignAiCreditsPolicy,initialYrStockCampaignHouseCredits,type YrStockCampaignAiCreditsPolicy} from "./rules/YrStockCampaignAiCredits";
import {resolveYrOrdinaryLowPowerPolicy} from "./rules/YrOrdinaryLowPowerPolicy";
import {resolveYrOrdinaryAirReturnPolicy} from "./rules/YrOrdinaryAirReturnPolicy";
import {resolveYrOrdinaryExactVeteranPolicy} from "./rules/YrOrdinaryExactVeteranPolicy";
import {resolveYrOrdinaryTechGroundHealPolicy} from "./rules/YrOrdinaryTechGroundHealPolicy";
import {resolveYrStockTriggerOutcomePolicy,stockYrTriggerCountryTypes} from "./rules/YrStockTriggerOutcomePolicy";
import {resolveYrOrdinaryMedicTargetPolicy} from "./rules/YrOrdinaryMedicTargetPolicy";
import {resolveYrOrdinaryInfantryPronePolicy,YR_ORDINARY_INFANTRY_PRONE_POLICY} from "./rules/YrOrdinaryInfantryPronePolicy";
import {resolveYrOrdinaryBuildingRepairFeePolicy} from "./rules/YrOrdinaryBuildingRepairFeePolicy";
import { resolveYrOrdinaryIncomeStartupPolicy } from "./rules/YrOrdinaryIncomeStartupPolicy";
import {PhobosCampaignRedeployState} from "@/extensions/phobos/CampaignRedeployState";
import { resolvePhobosCampaignRedeploy } from "@/extensions/phobos/CampaignRedeploy";
import { PhobosInnateEffects } from "@/extensions/phobos/InnateEffects";
import { PhobosMissionVariables, type PhobosEdition } from "@/extensions/phobos/MissionVariables";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { resolveCampaignPlayerHouse } from "@/campaign/CampaignPlayerHouse";
import { Rules } from './rules/Rules';
import { Art, type ArtResourceExists } from './art/Art';
import { IniFile } from '../data/IniFile';
import { Country } from './Country';
import { multiplayerStartHouseIndex } from "./trigger/HouseReference";
import { ObjectFactory } from './gameobject/ObjectFactory';
import { GameModeType } from './ini/GameModeType';
import { World } from './World';
import { GameMap } from './GameMap';
import { GameOpts } from './gameopts/GameOpts';
import { hasLanCanonicalHashMarker, assertCanonicalLanLaunch } from "./gameopts/LanCanonicalHashPolicy";
import { assertOrdinaryNavalAiPolicy, hasOrdinaryNavalAiMarker, ordinaryNavalAiStandardMode } from "./gameopts/OrdinaryNavalAiPolicy";
import { OBS_COUNTRY_ID, RANDOM_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_START_POS } from './gameopts/constants';
import { isNotNullOrUndefined } from '../util/typeGuard';
import { Alliances } from './Alliances';
import { PlayerList } from './PlayerList';
import { UnitSelection } from './gameobject/selection/UnitSelection';
import { BoxedVar } from '../util/BoxedVar';
import { PlayerFactory } from './player/PlayerFactory';
import { PowerTrait } from './trait/PowerTrait';
import { SellTrait } from './trait/SellTrait';
import { RadarTrait } from './trait/RadarTrait';
import { ProductionTrait } from './trait/ProductionTrait';
import { MapShroudTrait } from './trait/MapShroudTrait';
import { Game } from './Game';
import { MapRadiationTrait } from './trait/MapRadiationTrait';
import { ActionFactory } from './action/ActionFactory';
import { ActionFactoryReg } from './action/ActionFactoryReg';
import { SuperWeaponsTrait } from './trait/SuperWeaponsTrait';
import { AresDegradeTrait } from './trait/AresDegradeTrait';
import { SharedDetectDisguiseTrait } from './trait/SharedDetectDisguiseTrait';
import { SharedDetectCloakTrait } from './trait/SharedDetectCloakTrait';
import { CrateGeneratorTrait } from './trait/CrateGeneratorTrait';
import { StalemateDetectTrait } from './trait/StalemateDetectTrait';
import { GameOptSanitizer } from './gameopts/GameOptSanitizer';
import { GameOptRandomGen } from './gameopts/GameOptRandomGen';
import { MapLightingTrait } from './trait/MapLightingTrait';
import { Prng } from './Prng';
import { Ai } from './ai/Ai';
import { BotFactory } from './bot/BotFactory';
import { BotManager } from './BotManager';
import { getCampaignSession, isCampaignGameOpts, isHumanPlayerInfo } from './gameopts/GameOpts';
import type { CampaignSession, CnCNetInitialAllianceSetup } from './gameopts/GameOpts';
import { TheaterType } from '@/engine/TheaterType';
import { resolveMultiEngineerMode, type MultiEngineerPolicy } from "./rules/MultiEngineerPolicy";
import { resolveYrOrdinaryAreaArmorPolicy, type YrAreaArmorProfile } from "./rules/YrOrdinaryAreaArmorPolicy";
import { resolveYrOrdinaryNavalFloatBeachPolicy } from "./rules/YrOrdinaryNavalFloatBeachPolicy";
import { resolveYrOrdinaryNavalRepairFundsPolicy } from "./rules/YrOrdinaryNavalRepairFundsPolicy";
import { resolveYrOrdinaryAircraftRearmPriorityPolicy } from "./rules/YrOrdinaryAircraftRearmPriorityPolicy";
import { resolveYrOrdinaryFactoryPlantResalePolicy } from "./rules/YrOrdinaryFactoryPlantResalePolicy";
import { resolveYrOrdinaryHospitalTreatmentPolicy } from "./rules/YrOrdinaryHospitalTreatmentPolicy";
import { resolveYrOrdinaryNavalUnnaturalPolicy } from "./rules/YrOrdinaryNavalUnnaturalPolicy";
import { mergeAresBountyRuleLayer } from '@/extensions/ares/AresBountyRulesLayer';
interface GameMode {
    type: number;
    id?: number;
    mapFilter?: string;
}
interface GameModeRegistry {
    getById(modeId: number): GameMode;
}
interface PlayerInfo {
    countryId: string;
    colorId: string;
    startPos: number;
    name?: string;
}
interface HumanPlayerInfo extends PlayerInfo {
    name: string;
}
interface AiPlayerInfo extends PlayerInfo {
    difficulty: string;
    customBotId?: string;
}
interface GameCreationOptions {
    artOverrides?: IniFile;
    specialFlags: string[];
}
interface StartingLocations {
    [key: number]: any;
}
interface MultiplayerCountry {
    id: string;
    name: string;
}
interface CampaignPlayerOptions {
    name: string;
    country: Country;
    house: any;
    isAi: boolean;
    startLocation?: { x: number; y: number };
    startIndex?: number;
}
export class GameFactory {
    static create(gameOptions: GameCreationOptions, mapData: any, baseRules: IniFile, baseArt: IniFile, aiConfig: any, modRules: IniFile, additionalRules: IniFile[], randomSeed1: number | string, randomSeed2: number, gameOpts: GameOpts, gameModeRegistry: GameModeRegistry, isSinglePlayer: boolean, botConfig: any, debugFlags: any, speedCheat: any, debugBotIndex?: any, actionLogger?: any, engineerPolicy: MultiEngineerPolicy = "legacy", npatchEdition: NpatchEdition = "none", phobosEdition: PhobosEdition = "none", presentationResourceExists?: ArtResourceExists, yrAreaArmorProfile?: YrAreaArmorProfile): Game {
        const mapFile = gameOptions as any;
        const campaignSession = getCampaignSession(gameOpts);
        const campaignMode = isCampaignGameOpts(gameOpts) || Boolean(mapFile.isCampaign || campaignSession);
        if (hasLanCanonicalHashMarker(gameOpts)) {
            assertCanonicalLanLaunch(gameOpts, randomSeed2);
            if (isSinglePlayer || campaignMode) throw new Error("Canonical LAN hash policy requires a real multiplayer match or replay");
        }
        if (hasOrdinaryNavalAiMarker(gameOpts)) {
            assertOrdinaryNavalAiPolicy(gameOpts, isSinglePlayer && !campaignMode && npatchEdition === "none" && phobosEdition === "none" &&
                ordinaryNavalAiStandardMode(gameOpts.gameMode,gameModeRegistry.getById(gameOpts.gameMode)));
        }
        // Old replays and map-only campaign callers may bypass the menu adapter.
        // Match the existing campaign provider-grant policy for construction too,
        // without rewriting the caller's persisted skirmish preference.
        if (campaignMode && gameOpts.superWeapons !== true) {
            gameOpts = { ...gameOpts, superWeapons: true };
        }
        mapFile.configurePhobosTriggerEdition?.(phobosEdition,campaignMode);
        const ordinaryCrushRankReset = npatchEdition === "none" && phobosEdition === "none";
        const mergedRules: IniFile = mergeAresBountyRuleLayer(baseRules.clone(), modRules, ordinaryCrushRankReset);
        for (const additionalRule of additionalRules) {
            mergeAresBountyRuleLayer(mergedRules, additionalRule, ordinaryCrushRankReset);
        }
        if(campaignMode&&phobosEdition==="0.4.0.2"){
            // Scenario initialization sets only the campaign option. Copy the
            // caller's launch settings, preserving reusable lobby/replay data.
            gameOpts={...gameOpts,mcvRepacks:resolvePhobosCampaignRedeploy(mapFile,mergedRules)};
        }
        mergeAresBountyRuleLayer(mergedRules, mapFile, ordinaryCrushRankReset);
        const mergedArt: IniFile = baseArt.clone().mergeWith(mapFile.artOverrides ?? new IniFile());
        const rules: Rules = new Rules(mergedRules, debugFlags, engineerPolicy, npatchEdition, phobosEdition,
            resolveYrOrdinaryAreaArmorPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryNavalFloatBeachPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryNavalRepairFundsPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryAircraftRearmPriorityPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryFactoryPlantResalePolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryHospitalTreatmentPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryNavalUnnaturalPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryIncomeStartupPolicy(yrAreaArmorProfile, engineerPolicy, npatchEdition, phobosEdition),
            resolveYrOrdinaryBuildingRepairFeePolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryInfantryPronePolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryMedicTargetPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrStockTriggerOutcomePolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            stockYrTriggerCountryTypes(baseRules,mergedRules),
            resolveYrOrdinaryTechGroundHealPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryExactVeteranPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryAirReturnPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),
            resolveYrOrdinaryLowPowerPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition));
        if(phobosEdition==="0.4.0.2") rules.phobosInnateEffects=new PhobosInnateEffects(mergedRules);
        if (engineerPolicy !== "legacy") {
            // The existing single-player flag is supplied by the launch path; never count
            // players to decide the rules of a live network session with one human.
            const session = campaignMode ? "campaign" : isSinglePlayer ? "skirmish" : "network";
            gameOpts = { ...gameOpts, multiEngineer: resolveMultiEngineerMode(engineerPolicy, session, gameOpts.multiEngineer) };
        }
        const art: Art = new Art(rules, mergedArt, gameOptions, debugFlags, presentationResourceExists);
        const ai: Ai = new Ai(aiConfig);
        if (mapFile.specialFlags) {
            rules.applySpecialFlags(mapFile.specialFlags as any);
        }
        if (!campaignMode) {
            GameOptSanitizer.sanitize(gameOpts, rules);
        }
        const multiplayerCountries: MultiplayerCountry[] = rules.getMultiplayerCountries();
        const multiplayerColors: string[] = [...rules.getMultiplayerColors().values()] as any;
        const prng: Prng = Prng.factory(randomSeed1, randomSeed2);
        const gameMap: GameMap = new GameMap(mapFile, mapData, rules, prng.generateRandomInt.bind(prng));
        const world: World = new World();
        const gameModeType = campaignMode ? GameModeType.Campaign : gameModeRegistry.getById(gameOpts.gameMode).type;
        const playerList: PlayerList = new PlayerList();
        const alliances: Alliances = new Alliances(playerList);
        const unitSelection: UnitSelection = new UnitSelection(npatchEdition);
        const tickCounter: BoxedVar<number> = new BoxedVar<number>(1);
        const objectFactory: ObjectFactory = new ObjectFactory(gameMap.tiles, gameMap.tileOccupation, gameMap.bridges, tickCounter, playerList);
        const actionFactory: ActionFactory = new ActionFactory();
        const botFactory: BotFactory = new BotFactory(botConfig);
        const botManager: BotManager = BotManager.factory(actionFactory, botFactory, debugBotIndex, actionLogger);
        const game: Game = new Game(world, gameMap, rules, art, ai, randomSeed1, randomSeed2, gameOpts, gameModeType, playerList, unitSelection, alliances, tickCounter, objectFactory, botManager);
        // Terrain has no house-specific graph; gate passage is evaluated
        // with the current owner/alliance at each ground-obstacle check.
        gameMap.terrain.setGateFriendshipCheck((gate, mover) => game.areFriendly(gate, mover));
        if (phobosEdition === "0.4.0.2") {
            game.triggers.phobosVariables = new PhobosMissionVariables([baseRules, modRules, ...additionalRules], mapFile);
        }
        game.configureCampaign(mapFile, campaignSession, campaignMode);
        game.soloCampaignSelection = campaignMode && isSinglePlayer;
        game.ordinarySuppressionCheckpointSolo=isSinglePlayer===true&&!campaignMode&&
            gameOpts.humanPlayers?.length===1&&!hasLanCanonicalHashMarker(gameOpts)&&
            rules.yrOrdinaryInfantryPronePolicy===YR_ORDINARY_INFANTRY_PRONE_POLICY;
        if(game.campaignMode&&phobosEdition==="0.4.0.2")game.phobosCampaignRedeploy=new PhobosCampaignRedeployState(!!gameOpts.mcvRepacks);
        new ActionFactoryReg().register(actionFactory, game, undefined, game.getLanOrderActionContext("bot"));
        this.setupGameTraits(game, rules, gameMap, alliances, gameOpts, isSinglePlayer, speedCheat);
        const productionTrait: ProductionTrait = game.traits.get(ProductionTrait) as ProductionTrait;
        const theaterType = gameMap.getTheaterType();
        const theaterName = theaterType !== undefined
            ? TheaterType[theaterType]
            : undefined;
        const theater = theaterName && theaterName !== "None"
            ? theaterName
            : undefined;
        const playerFactory: PlayerFactory = new PlayerFactory(
            rules,
            gameOpts,
            productionTrait.getAvailableObjects(),
            theater,
            campaignMode,
        );
        if (campaignMode) {
            this.createCampaignPlayers(game, mapFile, rules, playerFactory, campaignSession,
                resolveYrStockCampaignAiCreditsPolicy(yrAreaArmorProfile,engineerPolicy,npatchEdition,phobosEdition),isSinglePlayer);
        }
        else {
            const randomGen: GameOptRandomGen = GameOptRandomGen.factory(randomSeed1, randomSeed2);
            const generatedColors: Map<PlayerInfo, string> = randomGen.generateColors(gameOpts) as any;
            const generatedCountries: Map<PlayerInfo, string> = randomGen.generateCountries(gameOpts, rules) as any;
            const generatedStartLocations: Map<PlayerInfo, number> = randomGen.generateStartLocations(gameOpts, gameMap.startingLocations as any);
            const allPlayers: (HumanPlayerInfo | AiPlayerInfo)[] = [
                ...gameOpts.humanPlayers,
                ...gameOpts.aiPlayers
            ].filter(isNotNullOrUndefined) as any;
            this.createPlayers(game, allPlayers, playerFactory, multiplayerCountries, multiplayerColors, rules, generatedCountries, generatedColors, generatedStartLocations);
        }
        game.addPlayer(playerFactory.createNeutral(rules, "@@NEUTRAL@@"));
        if (!campaignMode) this.createAuthoredPassiveHouses(game, mapFile, rules, playerFactory);
        alliances.setFixedAlliance(Boolean(mapFile.specialFlags?.fixedAlliance));
        if (gameOpts.cncNetInitialAlliances !== undefined) {
            if (campaignMode) throw new Error("Native multiplayer alliances cannot be applied to a campaign.");
            this.applyNativeInitialAlliances(game);
        }
        else {
            this.applyCampaignAlliances(game, mapFile);
        }
        return game;
    }

    /** A declared passive house is an ownership identity, not an AI slot.
     * Keep the default civilian house and aliases, but preserve separately
     * named, explicitly authored passive houses in map order. */
    private static createAuthoredPassiveHouses(game: Game, mapFile: any, rules: Rules, playerFactory: PlayerFactory): void {
        const defaultCountry = game.getCivilianPlayer()?.country;
        const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase();
        const defaultAliases = new Set(["neutral", "civilian", "@@neutral@@",
            normalize(defaultCountry?.id), normalize(defaultCountry?.name)]);
        const seen = new Set<string>();
        for (const house of mapFile.houses ?? []) {
            const rawName = String(house.name ?? "").trim();
            const name = normalize(rawName);
            if (!name || seen.has(name) || multiplayerStartHouseIndex(rawName) !== undefined) continue;
            seen.add(name);
            // Only declared houses with an actual passive country are added.
            // A name alone may itself be a registered CountryType.
            let country;
            try { country = rules.getCountry(house.country || rawName); }
            catch { continue; }
            if (!country.isMultiplayerPassive) continue;
            if (defaultAliases.has(name) && normalize(country.id) === normalize(defaultCountry?.id)) continue;
            const stem = "@@PASSIVE_HOUSE_" + house.index + "@@";
            let playerName = stem;
            while (game.getAllPlayers().some((player: any) => player.name === playerName)) playerName += "_";
            const player = playerFactory.createNeutral(rules, playerName, country);
            player.houseName = rawName;
            player.houseIndex = house.index;
            player.mapHouse = house;
            game.addPlayer(player);
        }
    }

    private static applyNativeInitialAlliances(game: Game): void {
        const setup: CnCNetInitialAllianceSetup = game.gameOpts.cncNetInitialAlliances;
        if (!setup || setup.version !== 1 || typeof setup.allowChanges !== "boolean" ||
            !Array.isArray(setup.roster) || !Array.isArray(setup.pairs) || setup.pairs.length > 28) {
            throw new Error("Invalid native initial alliance setup.");
        }
        const players=game.playerList.getAll();
        const combatants=players.filter((p:any)=>!p.isNeutral && !p.isObserver);
        if (combatants.length !== setup.roster.length ||
            new Set(setup.roster.map(h=>h?.name)).size !== setup.roster.length ||
            combatants.some((p:any,i:number)=>p !== players[i] || !setup.roster[i] ||
                p.name !== setup.roster[i].name || p.isAi !== setup.roster[i].ai)) {
            throw new Error("Native initial alliance roster no longer matches the game.");
        }
        // Validate the complete setup before changing alliance state.
        const seen=new Set<string>();
        for (const pair of setup.pairs) {
            if (!Array.isArray(pair) || pair.length !== 2 ||
                [pair[0],pair[1]].some(i=>!Number.isSafeInteger(i) || i < 0 ||
                    i >= combatants.length || !players[i].isCombatant()) ||
                pair[0] >= pair[1] || seen.has(pair.join(':'))) {
                throw new Error("Invalid native initial alliance pair.");
            }
            seen.add(pair.join(':'));
        }
        // The native spawner applies these before the map is played, even if
        // changing alliances during play is disabled. Do not use the runtime
        // request/accept eligibility check or emit mid-match shroud events.
        game.rules.mpDialogSettings.alliesAllowed=setup.allowChanges;
        for (const [a,b] of [...setup.pairs].sort((x,y)=>x[0]-y[0] || x[1]-y[1])) {
            game.alliances.forceAlliance(players[a],players[b]);
        }
    }
    private static createCampaignPlayers(game: Game, mapFile: any, rules: Rules, playerFactory: PlayerFactory, session: CampaignSession|undefined, aiCreditsPolicy: YrStockCampaignAiCreditsPolicy, solo: boolean): void {
        const houses = Array.isArray(mapFile.houses) ? mapFile.houses : [];
        const basicPlayer = String(mapFile.player ?? "").trim();
        const humanHouse = resolveCampaignPlayerHouse(houses, basicPlayer, session?.playerHouse);
        const requestedPlayerName = String(session?.playerName ?? game.gameOpts.humanPlayers?.[0]?.name ?? basicPlayer).trim();
        const alternate = this.useAlternateStart(session);
        if (houses.length) {
            for (const house of houses) {
                const resolved = this.resolveCampaignCountry(house.country || house.name, house.name, rules, house.actsLike);
                if (resolved.neutral || !resolved.country) {
                    continue;
                }
                const houseName = String(house.name ?? house.sectionName ?? "");
                const isHuman = house === humanHouse;
                const startIndex = this.resolveCampaignStartIndex(house, mapFile, isHuman, alternate);
                const startLocation = mapFile.startingLocationsByWaypoint?.get(startIndex) ??
                    mapFile.getWaypointLocation?.(startIndex) ??
                    mapFile.startingLocations?.[startIndex];
                const color = this.resolveCampaignColor(house.color, rules, house.index);
                const name = isHuman ? requestedPlayerName || houseName : houseName;
                const player = playerFactory.createCombatant(
                    name,
                    resolved.country,
                    startIndex,
                    color,
                    !isHuman,
                    isHuman ? undefined : house.iq,
                    undefined,
                    {
                        houseName,
                        houseIndex: house.index,
                        mapHouse: house,
                        isCombatant: true,
                        credits: initialYrStockCampaignHouseCredits(aiCreditsPolicy,mapFile,game.gameOpts,solo,humanHouse,house,resolved.country.id),
                        techLevel: house.techLevel ?? rules.mpDialogSettings.techLevel,
                        productionEnabled: house.productionEnabled === true,
                        startLocation,
                    },
                );
                game.addPlayer(player);
            }
        }
        if (!game.getNonNeutralPlayers().length) {
            const allPlayers: (HumanPlayerInfo | AiPlayerInfo)[] = [
                ...game.gameOpts.humanPlayers,
                ...game.gameOpts.aiPlayers,
            ].filter(isNotNullOrUndefined) as any;
            const multiplayerCountries = rules.getMultiplayerCountries();
            const colors = [...rules.getMultiplayerColors().values()];
            for (const info of allPlayers) {
                const isHuman = isHumanPlayerInfo(info);
                const countryInfo = multiplayerCountries[info.countryId];
                if (!countryInfo) {
                    continue;
                }
                const startIndex = info.startPos >= 0 ? info.startPos : 0;
                const startLocation = mapFile.startingLocationsByWaypoint?.get(startIndex) ?? mapFile.startingLocations?.[startIndex];
                const player = playerFactory.createCombatant(
                    isHuman ? info.name : game.getAiPlayerName(info),
                    Country.factory(countryInfo.id, rules as any),
                    startIndex,
                    colors[info.colorId] ?? colors[0],
                    !isHuman,
                    isHuman ? undefined : (info as AiPlayerInfo).difficulty,
                    (info as AiPlayerInfo).customBotId,
                    {
                        startLocation,
                        productionEnabled: false,
                        isCombatant: true,
                        techLevel: rules.mpDialogSettings.techLevel,
                    },
                );
                game.addPlayer(player);
            }
        }
    }
    private static applyCampaignAlliances(game: Game, mapFile: any): void {
        for (const house of mapFile.houses ?? []) {
            const owner = game.getPlayerByHouseName?.(house.name);
            if (!owner) {
                continue;
            }
            for (const allyName of house.allies ?? []) {
                const ally = game.resolveMapOwner?.(allyName);
                if (!ally || ally === owner || ally.isNeutral || owner.isNeutral || game.alliances.areAllied(owner, ally)) {
                    continue;
                }
                // Initial map diplomacy precedes shroud creation and spawning. It is not an in-game change.
                game.alliances.forceAlliance(owner, ally);
            }
        }
    }
    private static resolveCampaignCountry(value: any, houseName: any, rules: Rules, actsLike?: any): { country?: Country; neutral: boolean } {
        const candidates = [value, actsLike, houseName]
            .filter((candidate) => candidate !== undefined && candidate !== null)
            .map((candidate) => String(candidate).trim())
            .filter(Boolean);
        const neutralAliases = new Set(["neutral", "special", "civilian", "none", "@@neutral@@", "<none>"]);
        if (candidates.some((candidate) => neutralAliases.has(candidate.toLocaleLowerCase("en-US")))) {
            return { neutral: true };
        }
        for (const candidate of candidates) {
            try {
                const countryId = rules.getCountry(candidate).id;
                return { country: Country.factory(countryId, rules as any), neutral: false };
            }
            catch {
            }
            const countries = rules.getMultiplayerCountries();
            const match = countries.find((country: any) =>
                this.normalizeIdentity(country.id) === this.normalizeIdentity(candidate) ||
                this.normalizeIdentity(country.name) === this.normalizeIdentity(candidate) ||
                this.normalizeIdentity(country.sideId) === this.normalizeIdentity(candidate) ||
                this.normalizeIdentity(country.side) === this.normalizeIdentity(candidate) ||
                this.normalizeIdentity(country.uiName) === this.normalizeIdentity(candidate));
            if (match) {
                return { country: Country.factory(match.id, rules as any), neutral: false };
            }
            if (/^\d+$/.test(candidate)) {
                const byIndex = countries[Number(candidate)];
                if (byIndex) {
                    return { country: Country.factory(byIndex.id, rules as any), neutral: false };
                }
            }
        }
        return { neutral: false };
    }
    private static resolveCampaignColor(value: any, rules: Rules, houseIndex: number): any {
        const colors = rules.colors;
        const requested = String(value ?? "").trim();
        const color = requested ? colors.get(requested) ?? [...colors.entries()].find(([name]) => this.normalizeIdentity(name) === this.normalizeIdentity(requested))?.[1] : undefined;
        if (color) {
            return color;
        }
        const values = [...colors.values()];
        return values[houseIndex % Math.max(1, values.length)];
    }
    private static resolveCampaignStartIndex(house: any, mapFile: any, isHuman: boolean, alternate: boolean): number {
        const candidates = isHuman
            ? [alternate ? house.altHomeCell : house.homeCell, house.startCell, house.startPos]
            : [house.homeCell, house.altHomeCell, house.startCell, house.startPos];
        const waypointNumbers = new Set<number>([
            ...(mapFile.waypoints ?? []).map((waypoint: any) => waypoint.number),
            ...(mapFile.startingLocationsByWaypoint?.keys?.() ?? []),
        ]);
        const hasLocation = (candidate: any): candidate is number =>
            Number.isSafeInteger(candidate) && candidate >= 0 &&
            (waypointNumbers.has(candidate) || (candidate < 8 && mapFile.startingLocations?.[candidate] !== undefined));
        for (const candidate of candidates) {
            if (hasLocation(candidate)) {
                return candidate;
            }
        }
        const basicCell = isHuman
            ? (alternate ? mapFile.altHomeCell : mapFile.homeCell)
            : undefined;
        if (hasLocation(basicCell)) {
            return basicCell;
        }
        if (hasLocation(house.index)) {
            return house.index;
        }
        return [...waypointNumbers].sort((left, right) => left - right)[0] ?? 0;
    }
    private static useAlternateStart(session?: CampaignSession): boolean {
        if (!session) {
            return false;
        }
        if (session.alternateStartLocation !== undefined) {
            return Boolean(session.alternateStartLocation);
        }
        const variables = session.globalVariables;
        return Boolean(variables?.["0"] ?? variables?.[0]);
    }
    private static normalizeIdentity(value: any): string {
        return String(value ?? "").trim().toLocaleLowerCase("en-US");
    }
    private static setupGameTraits(game: Game, rules: Rules, gameMap: GameMap, alliances: Alliances, gameOpts: GameOpts, skipStalemate: boolean, speedCheat: any): void {
        game.traits.add(new PowerTrait());
        const sellTrait: SellTrait = new SellTrait(game, rules.general);
        game.sellTrait = sellTrait;
        game.traits.add(sellTrait);
        game.traits.add(new RadarTrait());
        const productionTrait: ProductionTrait = new ProductionTrait(rules, speedCheat);
        game.traits.add(productionTrait);
        const mapShroudTrait: MapShroudTrait = new MapShroudTrait(gameMap, alliances);
        game.mapShroudTrait = mapShroudTrait;
        game.traits.add(mapShroudTrait);
        const mapRadiationTrait: MapRadiationTrait = new MapRadiationTrait(gameMap);
        (game as any).mapRadiationTrait = mapRadiationTrait;
        game.traits.add(mapRadiationTrait);
        const mapLightingTrait: MapLightingTrait = new MapLightingTrait(rules.audioVisual as any, gameMap.getLighting());
        (game as any).mapLightingTrait = mapLightingTrait;
        game.traits.add(mapLightingTrait);
        game.traits.add(new SuperWeaponsTrait());
        game.traits.add(new SharedDetectDisguiseTrait());
        game.traits.add(new SharedDetectCloakTrait());
        // Antares degradation: buildings of a low-power house lose health.
        // The trait is inert unless `[General]Degrade.Enabled` is yes.
        game.traits.add(new AresDegradeTrait(
            game,
            rules.general.degradeRules,
            rules.audioVisual.conditionYellow,
        ));
        const crateGeneratorTrait: CrateGeneratorTrait = new CrateGeneratorTrait(gameOpts.cratesAppear);
        game.crateGeneratorTrait = crateGeneratorTrait;
        game.traits.add(crateGeneratorTrait);
        if (!skipStalemate) {
            const stalemateDetectTrait: StalemateDetectTrait = new StalemateDetectTrait();
            game.stalemateDetectTrait = stalemateDetectTrait;
            game.traits.add(stalemateDetectTrait);
        }
    }
    private static createPlayers(game: Game, allPlayers: (HumanPlayerInfo | AiPlayerInfo)[], playerFactory: PlayerFactory, multiplayerCountries: MultiplayerCountry[], multiplayerColors: string[], rules: Rules, generatedCountries: Map<PlayerInfo, string>, generatedColors: Map<PlayerInfo, string>, generatedStartLocations: Map<PlayerInfo, number>): void {
        allPlayers.forEach((playerInfo: HumanPlayerInfo | AiPlayerInfo) => {
            let playerName: string;
            let isAi: boolean;
            let aiDifficulty: string | undefined;
            let customBotId: string | undefined;
            if (isHumanPlayerInfo(playerInfo)) {
                playerName = playerInfo.name;
                isAi = false;
            }
            else {
                playerName = game.getAiPlayerName(playerInfo);
                isAi = true;
                aiDifficulty = (playerInfo as any).difficulty;
                customBotId = (playerInfo as any).customBotId;
            }
            if (playerInfo.countryId === (OBS_COUNTRY_ID as any)) {
                game.addPlayer(playerFactory.createObserver(playerName, rules));
                return;
            }
            const resolvedCountryId: string = generatedCountries.get(playerInfo) ?? playerInfo.countryId;
            const resolvedColorId: string = generatedColors.get(playerInfo) ?? playerInfo.colorId;
            const resolvedStartPos: number = generatedStartLocations.get(playerInfo) ?? playerInfo.startPos;
            this.validateResolvedValues(resolvedCountryId, resolvedColorId, resolvedStartPos);
            const countryEntry = multiplayerCountries[parseInt(resolvedCountryId)];
            if (!countryEntry) {
                throw new Error(`Unknown multiplayer country index "${resolvedCountryId}"`);
            }
            // The lobby/network still carries the deterministic multiplayer
            // index. Resolve it to the stable content-defined country ID
            // before constructing player state.
            const country: Country = Country.factory(countryEntry.id, rules as any);
            const color: string = multiplayerColors[parseInt(resolvedColorId)];
            const waypoint = game.map.getMultiplayerStartingWaypoint(resolvedStartPos);
            if (waypoint === undefined) {
                throw new Error(`No starting waypoint for lobby slot ${resolvedStartPos}`);
            }
            const player = playerFactory.createCombatant(playerName, country, waypoint, color, isAi, aiDifficulty, customBotId);
            game.addPlayer(player);
        });
    }
    private static validateResolvedValues(countryId: string, colorId: string, startPos: number): void {
        if (countryId === (RANDOM_COUNTRY_ID as any)) {
            throw new Error("Random country should have been resolved by now");
        }
        if (colorId === (RANDOM_COLOR_ID as any)) {
            throw new Error("Random color should have been resolved by now");
        }
        if (startPos === (RANDOM_START_POS as any)) {
            throw new Error("Random start location should have been resolved by now");
        }
    }
}
