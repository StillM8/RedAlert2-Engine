import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { RadarRules } from './general/RadarRules';
import { RepairRules } from './general/RepairRules';
import { VeteranRules } from './general/VeteranRules';
import { CrewRules } from './general/CrewRules';
import { PrismRules } from './general/PrismRules';
import { ThreatRules } from './general/ThreatRules';
import { ParadropRules } from './general/ParadropRules';
import { LightningStormRules } from './general/LightningStormRules';
import { V3RocketRules } from './general/V3RocketRules';
import { DMislRules } from './general/DMislRules';
import { HoverRules } from './general/HoverRules';
import { normalizePrerequisiteId } from '@/extensions/ares/AresPrerequisites';
import { clamp } from '@/util/math';
import type { AresSideRegistry } from '@/extensions/ares/AresSides';
import { parseAresBountyGeneralRules } from '@/extensions/ares/AresBounty';
import { parseAresSecretLabRules } from '@/extensions/ares/AresSecretLabs';
import { parseAresSecretLabPlanDefaults, type AresSecretLabPlanRef } from "@/extensions/ares/AresSecretLabProduction";
import { parseAresWallTower } from '@/extensions/ares/AresLaserFences';
import {
    hasAresGeneralFields,
    parseAresGeneralRules,
    type AresGeneralRules,
} from '@/extensions/ares/AresGeneralRules';
import { parseAresAIGeneralRules, type AresAIGeneralRules } from '@/extensions/ares/AresAIGeneralRules';
import { parseAresDegradeGeneralRules, type AresDegradeGeneralRules } from '@/extensions/ares/AresDegrade';
import { readEngineerCaptureRules, type MultiEngineerPolicy } from "./MultiEngineerPolicy";
export enum PrereqCategory {
    Power = 0,
    Factory = 1,
    Barracks = 2,
    Radar = 3,
    Tech = 4,
    Proc = 5
}
interface IniReader {
    getNumber(key: string, defaultValue?: number): number;
    getNumberArray(key: string): number[];
    getString(key: string): string;
    getArray(key: string): string[];
    getFixed(key: string, defaultValue?: number): number;
    getBool(key: string, defaultValue?: boolean): boolean;
    has(key: string): boolean;
    entries?: Map<string, string | string[]>;
}
interface IniFileReader {
    getSection(name: string): any;
}
interface MissileRules {
    type: string;
}
const prereqCategoryMap = new Map<PrereqCategory, string>([
    [PrereqCategory.Power, 'PrerequisitePower'],
    [PrereqCategory.Factory, 'PrerequisiteFactory'],
    [PrereqCategory.Barracks, 'PrerequisiteBarracks'],
    [PrereqCategory.Radar, 'PrerequisiteRadar'],
    [PrereqCategory.Tech, 'PrerequisiteTech'],
    [PrereqCategory.Proc, 'PrerequisiteProc']
]);
export class GeneralRules {
    /** Ares global bounty enablers; empty means bounty is always enabled. */
    public bountyEnablers: string[] = [];
    /**
     * Antares `[General]` AI behaviour flags. Undefined when the content
     * authors none of them, so the built-in AI keeps its own behaviour.
     */
    public aresAI?: AresAIGeneralRules;
    /** Historical engine-only global payout, never inferred as a native lab plan. */
    public secretLabRules: any;
    public legacySecretLabPayouts: boolean = false;
    public secretLabPlanDefaults: AresSecretLabPlanRef[] = [];
    /**
     * Antares 3.0p1 `[General]` extension rules (self-heal grants and
     * rates, special-unit reveal, civilian-vehicle behaviour and the
     * global veterancy ratio). Absent when the section authors none of
     * those keys, so a vanilla ruleset is unaffected.
     */
    public aresGeneral?: AresGeneralRules;
    /** Antares degradation switches from `[General]`. */
    public degradeRules?: AresDegradeGeneralRules;
    public prereqCategories = new Map<PrereqCategory, string[]>();
    /**
     * Normalized prerequisite groups, including the six vanilla groups and
     * any Ares [GenericPrerequisites] overrides/additions.
     */
    public genericPrerequisites = new Map<string, string[]>();
    /** Alternate TechnoTypes that can satisfy a generic prerequisite group. */
    public genericPrerequisiteAlternates = new Map<string, string[]>();
    public aircraftFogReveal!: number;
    public flightLevel!: number;
    public alliedDisguise!: string;
    public sovietDisguise!: string;
    public thirdDisguise!: string;
    public defaultMirageDisguises!: string[];
    public cloakDelay!: number;
    public infantryBlinkDisguiseTime!: number;
    public baseUnit!: string[];
    /**
     * Antares `[General] BuildConst`: the construction-yard types a country
     * may start with instead of a base unit. Empty when the content authors
     * none of them.
     */
    public buildConst!: string[];
    public startInMultiplayerUnitCost?: number;
    public animToInfantry!: string[];
    public wallTower?: string;
    public buildSpeed!: number;
    public buildupTime!: number;
    public wallBuildSpeedCoefficient!: number;
    public multipleFactory!: number;
    /** Ares global fallback for charge-drain superweapon active duration. */
    public chargeToDrainRatio!: number;
    /** Ares Firestorm wall damage-to-active-charge conversion coefficient. */
    public damageToFirestormDamageCoefficient!: number;
    public maximumQueuedObjects!: number;
    public lowPowerPenaltyModifier!: number;
    public minLowPowerProductionSpeed!: number;
    public maxLowPowerProductionSpeed!: number;
    public chronoDelay!: number;
    public chronoDistanceFactor!: number;
    public chronoHarvTooFarDistance!: number;
    public chronoMinimumDelay!: number;
    public chronoRangeMinimum!: number;
    public chronoTrigger!: boolean;
    /** Ares global rule controlling whether infantry may crush non-infantry during Chronoshift. */
    public chronoInfantryCrush!: boolean;
    public dominatorCaptureRange: number = 1;
    public dominatorDamage: number = 1000;
    public dominatorWarhead: string = "DominatorWH";
    public dominatorFirstAnim: string = "PDFXCLD";
    public dominatorSecondAnim: string = "PDFXLOC";
    public dominatorFireAtPercentage: number = 20;
    /** Whether non-allied viewers may see a building repair wrench (Ares 0.8). */
    public enemyWrench: boolean = true;
    public forceShieldRadius: number = 4;
    public forceShieldDuration: number = 500;
    public forceShieldBlackoutDuration: number = 1000;
    public forceShieldPlayFadeSoundTime: number = 0;
    public forceShieldInvokeAnim: string = "FORCSHLD";
    public bridgeVoxelMax!: number;
    public cliffBackImpassability!: number;
    public closeEnough!: number;
    public maxWaypointPathLength!: number;
    public engineer!: string;
    public engineerCaptureLevel!: number;
    public engineerDamage!: number;
    public engineerAlwaysCaptureTech!: boolean;
    public technician!: string;
    public harvesterTooFarDistance!: number;
    public harvesterUnit!: string[];
    public guardAreaTargetingDelay!: number;
    public normalTargetingDelay!: number;
    public revealTriggerRadius!: number;
    public padAircraft!: string[];
    public parachuteMaxFallRate!: number;
    public noParachuteMaxFallRate!: number;
    /**
     * Retail `[General] SmallVisceroid`: the infantry a unit turns into when
     * it is killed by tiberium (the Ares `TiberiumTransmogrify` behaviour).
     */
    public smallVisceroid!: string;
    /**
     * Retail `[General] LargeVisceroid`: the unit two small visceroids
     * combine into.
     */
    public largeVisceroid!: string;
    /**
     * Retail `[General] TiberiumTransmogrify`: the percentage chance that a
     * unit killed by tiberium turns into the small visceroid.
     */
    public tiberiumTransmogrify!: number;
    public dropPodWeapon!: string;
    /** Ares global fallback list for Type=DropPod superweapons. */
    public dropPodTypes!: string[];
    /** Ares global minimum number of units delivered by a DropPod. */
    public dropPodMinimum!: number;
    /** Ares global maximum number of units delivered by a DropPod. */
    public dropPodMaximum!: number;
    /** Ares DropPod trailer animation; presentation support is separate. */
    public dropPodTrailer!: string;
    /** Retail/Ares Tunnel locomotor speed multiplier while underground. */
    public tunnelSpeed!: number;
    /** Ares Hunter Seeker global launch/flight fallbacks. */
    public hunterSeekerDetonateProximity!: number;
    public hunterSeekerDescendProximity!: number;
    public hunterSeekerAscentSpeed!: number;
    public hunterSeekerDescentSpeed!: number;
    public hunterSeekerEmergeSpeed!: number;
    /** [SpecialWeapons]HSBuilding launch-site fallback list. */
    public hunterSeekerBuildings!: string[];
    public refundPercent!: number;
    public returnStructures!: boolean;
    /** #169 B56 supplies a default on defeat, not an override of authored Ares policy. */
    public npatchReturnTechOnDefeat = false;
    public unitsUnsellable!: boolean;
    /** Ares default visibility for veterancy insignia on enemy units. */
    public enemyInsignia!: boolean;
    public purifierBonus!: number;
    /**
     * How much tiberium a single Silo converts per tick.
     *
     * Antares `Refinery.UseStorage=yes` sends harvested tiberium to the
     * house's storage, and a Silo converts it into credits over time.
     */
    public siloConversionRate!: number;
    /**
     * Antares `Message.SilosNeeded`: the message printed when a house has
     * tiberium in storage but no Silo to convert it. Undefined when the
     * content authors none of it.
     */
    public messageSilosNeeded?: string;
    public maximumCheerRate!: number;
    public spyMoneyStealPercent!: number;
    /**
     * The voice an aircraft plays when it calls in an air strike.
     *
     * A type may name its own voice; this is the fallback.
     */
    public airstrikeAttackVoice?: string;
    /**
     * The voice an aircraft plays when the strike it called in is called
     * off.
     */
    public airstrikeAbortSound?: string;
    public spyPowerBlackout!: number;
    public shipSinkingWeight!: number;
    public treeStrength!: number;
    public crew!: CrewRules;
    public dMisl!: DMislRules;
    public hover!: HoverRules;
    public lightningStorm!: LightningStormRules;
    public paradrop!: ParadropRules;
    public prism!: PrismRules;
    public radar!: RadarRules;
    public repair!: RepairRules;
    public threat!: ThreatRules;
    public v3Rocket!: V3RocketRules;
    /**
     * The global EMP sparkle animation.
     *
     * Antares plays a sparkle over a unit while it is under the effects of
     * an EMP. A type may name its own animation; this is the fallback.
     */
    public empulseSparkles?: string;
    public veteran!: VeteranRules;
    /** F04 flags are read only for the pinned Extended edition. Native
     * simultaneous duplicate jobs are not modeled by our one-queue-per-kind
     * production system; the former flag must not remove a speed bonus. */
    public npatchDisableAIParallelProduction = false;
    public npatchEnableAIBuildLimitation = false;
    public readIni(ini: IniReader, sideRegistry?: AresSideRegistry, rootIni?: IniFileReader,
        engineerPolicy: MultiEngineerPolicy = "legacy", npatchEdition: NpatchEdition = "none"): void {
        this.npatchDisableAIParallelProduction = npatchEdition === "extended-169" && ini.getBool("DisableAIParallelProduction", false);
        this.npatchEnableAIBuildLimitation = npatchEdition === "extended-169" && ini.getBool("EnableAIBuildLimitation", false);
        this.bountyEnablers = parseAresBountyGeneralRules(ini).enablers;
        this.secretLabRules = parseAresSecretLabRules(ini);
        this.legacySecretLabPayouts = ini.getBool("LegacySecretLab.Payouts",false);
        this.secretLabPlanDefaults = parseAresSecretLabPlanDefaults(ini);
        // Ares `[General]` extension keys (self-heal defaults, special-unit
        // revelation, civilian vehicle behaviour, global veterancy ratio).
        // Undefined when the section authors none of them, so a vanilla
        // ruleset carries no Ares payload at all.
        this.aresGeneral = hasAresGeneralFields(ini as any)
            ? parseAresGeneralRules(ini as any)
            : undefined;
        // Antares `[General]` AI behaviour flags. Undefined when the section
        // authors none of them, so vanilla Red Alert 2 and Yuri's Revenge
        // keep exactly the AI behaviour they have today.
        this.aresAI = parseAresAIGeneralRules(ini as any);
        this.degradeRules = parseAresDegradeGeneralRules(ini as any);
        this.aircraftFogReveal = ini.getNumber('AircraftFogReveal');
        this.alliedDisguise = ini.getString('AlliedDisguise');
        this.thirdDisguise = ini.getString('ThirdDisguise');
        this.baseUnit = ini.getArray('BaseUnit');
        this.buildConst = ini.getArray('BuildConst');
        const startCost = ini.getNumber('StartInMultiplayerUnitCost', Number.NaN);
        this.startInMultiplayerUnitCost = Number.isFinite(startCost) && startCost >= 0
            ? Math.trunc(startCost) : undefined;
        this.wallTower = parseAresWallTower(ini.getString('WallTower'));
        this.animToInfantry = ini.getArray('AnimToInfantry');
        this.bridgeVoxelMax = ini.getNumber('BridgeVoxelMax');
        this.buildSpeed = ini.getFixed('BuildSpeed');
        this.buildupTime = ini.getNumber('BuildupTime');
        this.chronoDelay = ini.getNumber('ChronoDelay');
        this.chronoDistanceFactor = ini.getNumber('ChronoDistanceFactor', 32);
        this.chronoHarvTooFarDistance = ini.getNumber('ChronoHarvTooFarDistance');
        this.chronoMinimumDelay = ini.getNumber('ChronoMinimumDelay');
        this.chronoRangeMinimum = ini.getNumber('ChronoRangeMinimum');
        this.chronoTrigger = ini.getBool('ChronoTrigger', true);
        this.chronoInfantryCrush = ini.getBool('ChronoInfantryCrush', true);
        this.dominatorCaptureRange = ini.getNumber('DominatorCaptureRange', 1);
        this.dominatorDamage = ini.getNumber('DominatorDamage', 1000);
        this.dominatorWarhead = ini.getString('DominatorWarhead') || 'DominatorWH';
        this.dominatorFirstAnim = ini.getString('DominatorFirstAnim') || 'PDFXCLD';
        this.dominatorSecondAnim = ini.getString('DominatorSecondAnim') || 'PDFXLOC';
        this.dominatorFireAtPercentage = ini.getNumber('DominatorFireAtPercentage', 20);
        this.enemyWrench = ini.getBool('EnemyWrench', true);
        this.forceShieldRadius = ini.getNumber('ForceShieldRadius', 4);
        this.forceShieldDuration = ini.getNumber('ForceShieldDuration', 500);
        this.forceShieldBlackoutDuration = ini.getNumber('ForceShieldBlackoutDuration', 1000);
        this.forceShieldPlayFadeSoundTime = ini.getNumber('ForceShieldPlayFadeSoundTime', 0);
        this.forceShieldInvokeAnim = ini.getString('ForceShieldInvokeAnim') || 'FORCSHLD';
        this.cliffBackImpassability = ini.getNumber('CliffBackImpassability', 2);
        this.cloakDelay = ini.getNumber('CloakDelay');
        this.closeEnough = ini.getNumber('CloseEnough');
        this.crew = new CrewRules().readIni(ini);
        this.defaultMirageDisguises = ini.getArray('DefaultMirageDisguises');
        this.dMisl = new DMislRules().readIni(ini);
        this.dropPodWeapon = ini.getString('DropPodWeapon');
        this.dropPodTypes = ini.getArray('DropPodTypes');
        this.dropPodMinimum = Math.max(0, Math.floor(ini.getNumber('DropPodMinimum')));
        this.dropPodMaximum = Math.max(0, Math.floor(ini.getNumber('DropPodMaximum')));
        this.dropPodTrailer = ini.getString('DropPodTrailer');
        this.tunnelSpeed = ini.getNumber('TunnelSpeed', 1);
        this.hunterSeekerDetonateProximity = ini.getNumber('HunterSeekerDetonateProximity');
        this.hunterSeekerDescendProximity = ini.getNumber('HunterSeekerDescendProximity');
        this.hunterSeekerAscentSpeed = ini.getNumber('HunterSeekerAscentSpeed');
        this.hunterSeekerDescentSpeed = ini.getNumber('HunterSeekerDescentSpeed');
        this.hunterSeekerEmergeSpeed = ini.getNumber('HunterSeekerEmergeSpeed');
        this.engineer = ini.getString('Engineer');
        Object.assign(this, readEngineerCaptureRules(ini, engineerPolicy));
        this.enemyInsignia = ini.getBool('EnemyInsignia', true);
        this.flightLevel = ini.getNumber('FlightLevel');
        this.guardAreaTargetingDelay = ini.getNumber('GuardAreaTargetingDelay');
        this.harvesterTooFarDistance = ini.getNumber('HarvesterTooFarDistance');
        this.harvesterUnit = ini.getArray('HarvesterUnit');
        this.hover = new HoverRules().readIni(ini);
        this.infantryBlinkDisguiseTime = ini.getNumber('InfantryBlinkDisguiseTime');
        this.lightningStorm = new LightningStormRules().readIni(ini);
        this.lowPowerPenaltyModifier = ini.getNumber('LowPowerPenaltyModifier', 1);
        this.minLowPowerProductionSpeed = ini.getFixed('MinLowPowerProductionSpeed', 0.5);
        this.maxLowPowerProductionSpeed = ini.getFixed('MaxLowPowerProductionSpeed', 1);
        this.maximumCheerRate = ini.getNumber('MaximumCheerRate');
        this.maximumQueuedObjects = ini.getNumber('MaximumQueuedObjects');
        this.maxWaypointPathLength = ini.getNumber('MaxWaypointPathLength');
        this.multipleFactory = ini.getFixed('MultipleFactory', 1);
        this.chargeToDrainRatio = ini.getNumber('ChargeToDrainRatio', 1);
        this.damageToFirestormDamageCoefficient = ini.getNumber('DamageToFirestormDamageCoefficient', 1);
        this.normalTargetingDelay = ini.getNumber('NormalTargetingDelay');
        this.padAircraft = ini.getArray('PadAircraft');
        this.parachuteMaxFallRate = ini.getNumber('ParachuteMaxFallRate');
        this.noParachuteMaxFallRate = ini.getNumber('NoParachuteMaxFallRate');
        this.smallVisceroid = ini.getString('SmallVisceroid');
        this.largeVisceroid = ini.getString('LargeVisceroid');
        this.tiberiumTransmogrify = ini.getNumber('TiberiumTransmogrify');
        this.paradrop = new ParadropRules().readIni(ini, sideRegistry, rootIni);
        this.prism = new PrismRules().readIni(ini);
        this.purifierBonus = ini.getNumber('PurifierBonus');
        this.siloConversionRate = ini.getNumber('SiloConversionRate', 0);
        const silosNeeded = (ini.getString('Message.SilosNeeded') ?? '').trim();
        this.messageSilosNeeded = silosNeeded || undefined;
        this.radar = new RadarRules().readIni(ini);
        this.refundPercent = clamp(ini.getNumber('RefundPercent'), 0, 1);
        this.repair = new RepairRules().readIni(ini);
        this.returnStructures = ini.getBool('ReturnStructures');
        this.npatchReturnTechOnDefeat = npatchEdition === "extended-169" && !ini.has("ReturnStructures");
        this.revealTriggerRadius = Math.min(10, ini.getNumber('RevealTriggerRadius'));
        this.shipSinkingWeight = ini.getNumber('ShipSinkingWeight');
        this.sovietDisguise = ini.getString('SovietDisguise');
        this.spyMoneyStealPercent = ini.getNumber('SpyMoneyStealPercent');
        this.spyPowerBlackout = ini.getNumber('SpyPowerBlackout');
        this.technician = ini.getString('Technician');
        this.threat = new ThreatRules().readIni(ini);
        this.treeStrength = ini.getNumber('TreeStrength');
        this.unitsUnsellable = ini.getBool('UnitsUnsellable');
        this.airstrikeAttackVoice = ini.getString('AirstrikeAttackVoice');
        this.airstrikeAbortSound = ini.getString('AirstrikeAbortSound');
        this.empulseSparkles = ini.getString('EMPulseSparkles');
        this.v3Rocket = new V3RocketRules().readIni(ini);
        this.veteran = new VeteranRules().readIni(ini);
        this.wallBuildSpeedCoefficient = ini.getFixed('WallBuildSpeedCoefficient');
        this.readPrereqCategories(ini);
        this.readGenericPrerequisiteAlternates(ini);
    }
    /** Read the Ares [SpecialWeapons] launch-building fallback separately. */
    public readAresSpecialWeapons(ini?: IniReader): void {
        this.hunterSeekerBuildings = ini?.getArray('HSBuilding') ?? [];
    }
    private readPrereqCategories(ini: IniReader): void {
        for (const [category, key] of prereqCategoryMap) {
            if (!ini.has(key)) {
                throw new Error(`Missing prerequisite category ${key} in [General] section`);
            }
            const values = ini.getArray(key);
            this.prereqCategories.set(category, values);
            this.genericPrerequisites.set(normalizePrerequisiteId(PrereqCategory[category]), values);
        }
    }
    /**
     * Reads Ares' [GenericPrerequisites] section. A declared vanilla group
     * replaces the corresponding [General] group, while new group names are
     * simply added to the same normalized registry.
     */
    public readGenericPrerequisites(section?: IniReader): void {
        if (!section?.entries) {
            return;
        }
        for (const key of section.entries.keys()) {
            this.genericPrerequisites.set(
                normalizePrerequisiteId(key),
                section.getArray(key),
            );
        }
    }
    private readGenericPrerequisiteAlternates(ini: IniReader): void {
        if (!ini.entries) {
            return;
        }
        for (const key of ini.entries.keys()) {
            const match = /^Prerequisite(.+)Alternate$/i.exec(key);
            if (!match) {
                continue;
            }
            this.genericPrerequisiteAlternates.set(
                normalizePrerequisiteId(match[1]),
                ini.getArray(key),
            );
        }
    }
    public getMissileRules(type: string): MissileRules {
        switch (type) {
            case this.v3Rocket.type:
                return this.v3Rocket;
            case this.dMisl.type:
                return this.dMisl;
            default:
                throw new Error(`Unsupported missile type "${type}"`);
        }
    }
}
