import {YR_ORDINARY_LOW_POWER_POLICY,type YrOrdinaryLowPowerPolicy} from "./YrOrdinaryLowPowerPolicy";
import {YR_ORDINARY_AIR_RETURN_POLICY,type YrOrdinaryAirReturnPolicy} from "./YrOrdinaryAirReturnPolicy";
import {YR_ORDINARY_EXACT_VETERAN_POLICY,type YrOrdinaryExactVeteranPolicy} from "./YrOrdinaryExactVeteranPolicy";
import {YR_ORDINARY_TECH_GROUND_HEAL_POLICY,type YrOrdinaryTechGroundHealPolicy} from "./YrOrdinaryTechGroundHealPolicy";
import {YR_STOCK_TRIGGER_OUTCOME_POLICY,type YrStockTriggerOutcomePolicy} from "./YrStockTriggerOutcomePolicy";
import {YR_ORDINARY_MEDIC_TARGET_POLICY,type YrOrdinaryMedicTargetPolicy} from "./YrOrdinaryMedicTargetPolicy";
import {YR_ORDINARY_INFANTRY_PRONE_POLICY,type YrOrdinaryInfantryPronePolicy} from "./YrOrdinaryInfantryPronePolicy";
import {YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY,type YrOrdinaryBuildingRepairFeePolicy} from "./YrOrdinaryBuildingRepairFeePolicy";
import {YR_ORDINARY_INCOME_STARTUP_POLICY,type YrOrdinaryIncomeStartupPolicy} from "./YrOrdinaryIncomeStartupPolicy";
import type { TechnoRules } from "@/game/rules/TechnoRules";
import { parseAresTunnelTypes, type AresTunnelType } from "@/extensions/ares/AresTunnelTypes";
import { readNpatchBasePlanningCounts } from "@/extensions/npatch/BasePlanningCount";
import { readNpatchSpecialWeights } from "@/extensions/npatch/AiSpecialTargetValue";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { Color } from "@/util/Color";
import { ObjectType } from "@/engine/type/ObjectType";
import { CountryRules } from "@/game/rules/CountryRules";
import { SideType } from "@/game/SideType";
import { WeaponRules } from "@/game/rules/WeaponRules";
import { AudioVisualRules } from "@/game/rules/AudioVisualRules";
import { GeneralRules } from "@/game/rules/GeneralRules";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { yrAreaArmorNeutralHouse, readYrAreaArmorBounds, YR_ORDINARY_AREA_ARMOR_POLICY, type YrOrdinaryAreaArmorPolicy, type YrAreaArmorBounds } from "./YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_NAVAL_FLOATBEACH_POLICY, type YrOrdinaryNavalFloatBeachPolicy } from "./YrOrdinaryNavalFloatBeachPolicy";
import { YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY, type YrOrdinaryNavalRepairFundsPolicy } from "./YrOrdinaryNavalRepairFundsPolicy";
import { YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY, type YrOrdinaryAircraftRearmPriorityPolicy } from "./YrOrdinaryAircraftRearmPriorityPolicy";
import { YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY, type YrOrdinaryFactoryPlantResalePolicy } from "./YrOrdinaryFactoryPlantResalePolicy";
import { YR_ORDINARY_HOSPITAL_TREATMENT_POLICY,type YrOrdinaryHospitalTreatmentPolicy } from "./YrOrdinaryHospitalTreatmentPolicy";
import { YR_ORDINARY_NAVAL_UNNATURAL_POLICY, type YrOrdinaryNavalUnnaturalPolicy } from "./YrOrdinaryNavalUnnaturalPolicy";
import { MpDialogSettings } from "@/game/rules/MpDialogSettings";
import { LandType } from "@/game/type/LandType";
import { LandRules } from "@/game/rules/LandRules";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { ProjectileRules } from "@/game/rules/ProjectileRules";
import { ObjectRulesFactory } from "@/game/rules/ObjectRulesFactory";
import { CombatDamageRules } from "@/game/rules/CombatDamageRules";
import { TiberiumRules } from "@/game/rules/TiberiumRules";
import { AiRules } from "@/game/rules/AiRules";
import { ElevationModelRules } from "@/game/rules/ElevationModelRules";
import { RadiationRules } from "@/game/rules/RadiationRules";
import { SuperWeaponRules } from "@/game/rules/SuperWeaponRules";
import { resolveSuperWeaponActivationId } from "@/extensions/ares/AresSuperWeapons";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { CrateRules } from "@/game/rules/CrateRules";
import { PowerupsRules } from "@/game/rules/PowerupsRules";
import { mpAllowedColors } from "@/game/rules/mpAllowedColors";
import { isNotNullOrUndefined } from "@/util/typeGuard";
import { Weapon } from "@/game/Weapon";
import { readPhobosAITargetTypes } from "@/extensions/phobos/AITargetTypes";
import { readPhobosShields, type ShieldDefinition } from "@/extensions/phobos/ShieldRules";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { AresCountryRegistry, AresSideRegistry } from "@/extensions/ares/AresSides";
import {
    parseAresParticleSystemRules,
    parseAresParticleTypeRules,
    type AresParticleSystemRules,
    type AresParticleTypeRules,
} from "@/extensions/ares/AresParticleSystems";
import { parseAresParaDropRules } from "@/extensions/ares/AresTechnoTypeExtensions";
import { parseAresWeaponTypeNames } from "@/extensions/ares/AresWeaponVisuals";
import { fnv32aStrings } from "@/util/math";
interface IniFile {
    getSection(name: string): IniSection | undefined;
    getOrCreateSection(name: string): IniSection;
}
interface IniSection {
    getString(key: string): string;
    entries: Map<string, any>;
    has(key: string): boolean;
    set(key: string, value: string | string[]): void;
}
interface Logger {
    debug(message: string): void;
}
interface ObjectRules {
    waterBound?: boolean;
    deathWeapon?: string;
    primary?: string;
    secondary?: string;
    elitePrimary?: string;
    eliteSecondary?: string;
    prismForwarding?: {
        supportWeapon?: string;
        eliteSupportWeapon?: string;
    };
    occupyWeapon?: string;
    eliteOccupyWeapon?: string;
    weaponCount?: number;
    getWeaponAtIndex?(index: number): string;
    getEliteWeaponAtIndex?(index: number): string;
}
interface SpecialFlags {
    initialVeteran?: boolean;
}

export const OBJECT_TECH_LEVEL_OVERRIDE_STATE_VERSION = 1 as const;

export interface ObjectTechLevelOverrideStateEntry {
    readonly objectType: ObjectType;
    readonly technoTypeName: string;
    readonly techLevel: number;
}

export interface ObjectTechLevelOverrideState {
    readonly version: typeof OBJECT_TECH_LEVEL_OVERRIDE_STATE_VERSION;
    readonly overrides: readonly ObjectTechLevelOverrideStateEntry[];
}

const OBJECT_TECH_LEVEL_TYPES: readonly ObjectType[] = [
    ObjectType.Building,
    ObjectType.Infantry,
    ObjectType.Vehicle,
    ObjectType.Aircraft,
];

function isObjectTechLevelType(value: unknown): value is ObjectType {
    return OBJECT_TECH_LEVEL_TYPES.includes(value as ObjectType);
}

function objectTechLevelKey(objectType: ObjectType, technoTypeName: string): string {
    return `${objectType}:${technoTypeName}`;
}

function normalizeObjectTechLevel(value: unknown): number {
    if (!Number.isSafeInteger(value) || (value as number) < -1) {
        throw new Error(`Invalid object tech level: ${String(value)}`);
    }
    return value as number;
}

export function normalizeObjectTechLevelOverrideState(state: unknown): ObjectTechLevelOverrideState {
    if (!state || typeof state !== "object" || Array.isArray(state)) {
        throw new Error("Invalid object tech level override state: expected an object");
    }
    const candidate = state as Record<string, unknown>;
    if (candidate.version !== OBJECT_TECH_LEVEL_OVERRIDE_STATE_VERSION) {
        throw new Error(`Unsupported object tech level override state version: ${String(candidate.version)}`);
    }
    if (!Array.isArray(candidate.overrides)) {
        throw new Error("Invalid object tech level override state: overrides must be an array");
    }
    const identities = new Set<string>();
    const overrides = candidate.overrides.map((value, index): ObjectTechLevelOverrideStateEntry => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error(`Invalid object tech level override state: overrides[${index}]`);
        }
        const entry = value as Record<string, unknown>;
        if (!isObjectTechLevelType(entry.objectType)) {
            throw new Error(`Invalid object tech level override state: overrides[${index}].objectType`);
        }
        if (typeof entry.technoTypeName !== "string" || !entry.technoTypeName.trim()) {
            throw new Error(`Invalid object tech level override state: overrides[${index}].technoTypeName`);
        }
        const technoTypeName = entry.technoTypeName.trim();
        const key = objectTechLevelKey(entry.objectType, technoTypeName);
        if (identities.has(key)) {
            throw new Error(`Duplicate object tech level identity: ${ObjectType[entry.objectType]}:${technoTypeName}`);
        }
        identities.add(key);
        return {
            objectType: entry.objectType,
            technoTypeName,
            techLevel: normalizeObjectTechLevel(entry.techLevel),
        };
    });
    return {
        version: OBJECT_TECH_LEVEL_OVERRIDE_STATE_VERSION,
        overrides: overrides.slice().sort((left, right) =>
            left.objectType - right.objectType ||
            (left.technoTypeName < right.technoTypeName ? -1 : left.technoTypeName > right.technoTypeName ? 1 : 0)),
    };
}

export class Rules {
    phobosInnateEffects?:import("@/extensions/phobos/InnateEffects").PhobosInnateEffects;
    private ini: IniFile;
    private logger?: Logger;
    private buildingTypes = new Map<number, string>();
    private vehicleTypes = new Map<number, string>();
    private infantryTypes = new Map<number, string>();
    private aircraftTypes = new Map<number, string>();
    private terrainTypes = new Map<number, string>();
    private overlayTypes = new Map<number, string>();
    private overlayIdsByType = new Map<string, number>();
    private animationTypes = new Map<number, string>();
    private animationNames = new Set<string>();
    private voxelAnimTypes = new Map<number, string>();
    private smudgeTypes = new Map<number, string>();
    private warheadTypes = new Map<number, string>();
    private tiberiumTypes = new Map<number, string>();
    private superWeaponTypes = new Map<number, string>();
    private countryTypes = new Map<number, string>();
    private countryNetworkIndices = new Map<string, number>();
    readonly weaponTypes = new Map<number, string>();
    private allObjectRules = new Map<ObjectType, Map<string, ObjectRules>>();
    private objectTechLevelOverrides = new Map<string, ObjectTechLevelOverrideStateEntry>();
    readonly buildingRules = new Map<string, ObjectRules>();
    readonly infantryRules = new Map<string, ObjectRules>();
    readonly vehicleRules = new Map<string, ObjectRules>();
    readonly aircraftRules = new Map<string, ObjectRules>();
    readonly terrainRules = new Map<string, ObjectRules>();
    readonly overlayRules = new Map<string, ObjectRules>();
    private smudgeRules = new Map<string, ObjectRules>();
    private voxelAnimRules = new Map<string, ObjectRules>();
    private countryRules = new Map<string, CountryRules>();
    readonly warheadRules = new Map<string, WarheadRules>();
    public powerups = new PowerupsRules();
    public colors = new Map<string, Color>();
    public general = new GeneralRules();
    public ai = new AiRules();
    public crateRules = new CrateRules();
    public elevationModel = new ElevationModelRules();
    public mpDialogSettings = new MpDialogSettings();
    public audioVisual = new AudioVisualRules();
    public combatDamage = new CombatDamageRules();
    public radiation = new RadiationRules();
    public readonly armorRegistry: ArmorRegistry;
    public readonly npatchBasePlanningCounts: ReturnType<typeof readNpatchBasePlanningCounts>;
    public readonly npatchSpecialWeights: ReturnType<typeof readNpatchSpecialWeights>;
    public readonly phobosAITargetTypes: readonly (readonly string[])[];
    public readonly phobosShieldTypes: ReadonlyMap<string,ShieldDefinition>;
    public readonly sideRegistry: AresSideRegistry;
    public readonly countryRegistry: AresCountryRegistry;
    public readonly aresTunnelTypes: ReadonlyMap<string,AresTunnelType>;
    private landRules = new Map<LandType, LandRules>();
    private tiberiumRules = new Map<string, TiberiumRules>();
    private superWeaponRules = new Map<string, SuperWeaponRules>();
    private cachedWeaponRules = new Map<string, WeaponRules>();
    private cachedProjectileRules = new Map<string, ProjectileRules>();
    /** Parsed Ares ParticleSystem definitions, shared by all TechnoTypes. */
    public readonly aresParticleSystemRules: ReadonlyMap<string, AresParticleSystemRules>;
    /** Parsed Ares Particle definitions referenced by ParticleSystems. */
    public readonly aresParticleTypeRules: ReadonlyMap<string, AresParticleTypeRules>;
    /** Ordered [General] BaseUnit references for vehicle lookup only. The raw INI is preserved. */
    public readonly baseUnitCandidates: readonly string[];
    public readonly baseUnitDiagnostics: readonly {
        code: "UNDEFINED_BASE_UNIT" | "UNREGISTERED_BASE_UNIT" | "MISSING_BASE_UNIT_SECTION"; section: "General"; key: "BaseUnit"; id: string;
    }[];
    public readonly yrOrdinaryAreaArmorPolicy: YrOrdinaryAreaArmorPolicy;
    public readonly yrOrdinaryNavalFloatBeachPolicy: YrOrdinaryNavalFloatBeachPolicy;
    public readonly yrOrdinaryNavalRepairFundsPolicy: YrOrdinaryNavalRepairFundsPolicy;
    public readonly yrOrdinaryAircraftRearmPriorityPolicy: YrOrdinaryAircraftRearmPriorityPolicy;
    public readonly yrOrdinaryFactoryPlantResalePolicy: YrOrdinaryFactoryPlantResalePolicy;
    public readonly yrOrdinaryHospitalTreatmentPolicy: YrOrdinaryHospitalTreatmentPolicy;
    public readonly yrOrdinaryMedicTargetPolicy:YrOrdinaryMedicTargetPolicy;
    public readonly yrOrdinaryLowPowerPolicy:YrOrdinaryLowPowerPolicy;
    public readonly yrOrdinaryAirReturnPolicy:YrOrdinaryAirReturnPolicy;
    public readonly yrOrdinaryExactVeteranPolicy:YrOrdinaryExactVeteranPolicy;
    public readonly yrOrdinaryTechGroundHealPolicy:YrOrdinaryTechGroundHealPolicy;
    public readonly yrStockTriggerOutcomePolicy:YrStockTriggerOutcomePolicy;
    public readonly stockYrTriggerCountryTypes?:readonly string[];
    public readonly yrOrdinaryInfantryPronePolicy: YrOrdinaryInfantryPronePolicy;
    public readonly yrOrdinaryBuildingRepairFeePolicy: YrOrdinaryBuildingRepairFeePolicy;
    public readonly yrOrdinaryIncomeStartupPolicy: YrOrdinaryIncomeStartupPolicy;
    public readonly yrOrdinaryNavalUnnaturalPolicy: YrOrdinaryNavalUnnaturalPolicy;
    public readonly yrAreaArmorBounds?: YrAreaArmorBounds;
    isYrAreaArmorNeutralHouse(country: string, houseName?: string): boolean {
        return this.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY &&
            yrAreaArmorNeutralHouse(this.ini, country, houseName);
    }
    constructor(ini: IniFile, logger?: Logger, public readonly multiEngineerPolicy: MultiEngineerPolicy = "legacy", public readonly npatchEdition: NpatchEdition = "none", public readonly phobosEdition: import("@/extensions/phobos/MissionVariables").PhobosEdition = "none", yrAreaArmorPolicy: YrOrdinaryAreaArmorPolicy = "legacy", yrNavalFloatBeachPolicy: YrOrdinaryNavalFloatBeachPolicy = "legacy", yrNavalRepairFundsPolicy: YrOrdinaryNavalRepairFundsPolicy = "legacy", yrAircraftRearmPriorityPolicy: YrOrdinaryAircraftRearmPriorityPolicy = "legacy", yrFactoryPlantResalePolicy: YrOrdinaryFactoryPlantResalePolicy = "legacy",yrHospitalTreatmentPolicy:YrOrdinaryHospitalTreatmentPolicy="legacy", yrNavalUnnaturalPolicy: YrOrdinaryNavalUnnaturalPolicy = "legacy", yrIncomeStartupPolicy: YrOrdinaryIncomeStartupPolicy = "legacy",yrBuildingRepairFeePolicy:YrOrdinaryBuildingRepairFeePolicy="legacy",yrInfantryPronePolicy:YrOrdinaryInfantryPronePolicy="legacy",yrMedicTargetPolicy:YrOrdinaryMedicTargetPolicy="legacy",yrTriggerOutcomePolicy:YrStockTriggerOutcomePolicy="legacy",yrTriggerCountryTypes?:readonly string[],yrTechGroundHealPolicy:YrOrdinaryTechGroundHealPolicy="legacy",yrExactVeteranPolicy:YrOrdinaryExactVeteranPolicy="legacy",yrAirReturnPolicy:YrOrdinaryAirReturnPolicy="legacy",yrLowPowerPolicy:YrOrdinaryLowPowerPolicy="legacy") {
        this.yrOrdinaryLowPowerPolicy=yrLowPowerPolicy===YR_ORDINARY_LOW_POWER_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"?YR_ORDINARY_LOW_POWER_POLICY:"legacy";
        this.yrOrdinaryAirReturnPolicy=yrAirReturnPolicy===YR_ORDINARY_AIR_RETURN_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"?YR_ORDINARY_AIR_RETURN_POLICY:"legacy";
        this.yrOrdinaryExactVeteranPolicy=yrExactVeteranPolicy===YR_ORDINARY_EXACT_VETERAN_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"?YR_ORDINARY_EXACT_VETERAN_POLICY:"legacy";
        this.yrOrdinaryTechGroundHealPolicy=yrTechGroundHealPolicy===YR_ORDINARY_TECH_GROUND_HEAL_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"?YR_ORDINARY_TECH_GROUND_HEAL_POLICY:"legacy";
        this.yrStockTriggerOutcomePolicy=yrTriggerOutcomePolicy===YR_STOCK_TRIGGER_OUTCOME_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"?YR_STOCK_TRIGGER_OUTCOME_POLICY:"legacy";
        this.stockYrTriggerCountryTypes=this.yrStockTriggerOutcomePolicy===YR_STOCK_TRIGGER_OUTCOME_POLICY?yrTriggerCountryTypes:undefined;
        this.yrOrdinaryMedicTargetPolicy=yrMedicTargetPolicy===YR_ORDINARY_MEDIC_TARGET_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"
            ?YR_ORDINARY_MEDIC_TARGET_POLICY:"legacy";
        this.yrOrdinaryInfantryPronePolicy=yrInfantryPronePolicy===YR_ORDINARY_INFANTRY_PRONE_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"
            ?YR_ORDINARY_INFANTRY_PRONE_POLICY:"legacy";
        this.yrOrdinaryBuildingRepairFeePolicy=yrBuildingRepairFeePolicy===YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"
            ?YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY:"legacy";
        this.yrOrdinaryIncomeStartupPolicy = yrIncomeStartupPolicy === YR_ORDINARY_INCOME_STARTUP_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_INCOME_STARTUP_POLICY : "legacy";
        this.yrOrdinaryNavalUnnaturalPolicy = yrNavalUnnaturalPolicy === YR_ORDINARY_NAVAL_UNNATURAL_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_NAVAL_UNNATURAL_POLICY : "legacy";
        this.yrOrdinaryHospitalTreatmentPolicy=yrHospitalTreatmentPolicy===YR_ORDINARY_HOSPITAL_TREATMENT_POLICY&&
            multiEngineerPolicy==="legacy"&&npatchEdition==="none"&&phobosEdition==="none"
            ?YR_ORDINARY_HOSPITAL_TREATMENT_POLICY:"legacy";
        this.yrOrdinaryFactoryPlantResalePolicy = yrFactoryPlantResalePolicy === YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY : "legacy";
        this.yrOrdinaryAircraftRearmPriorityPolicy = yrAircraftRearmPriorityPolicy === YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY : "legacy";
        this.yrOrdinaryNavalRepairFundsPolicy = yrNavalRepairFundsPolicy === YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY : "legacy";
        this.yrOrdinaryNavalFloatBeachPolicy = yrNavalFloatBeachPolicy === YR_ORDINARY_NAVAL_FLOATBEACH_POLICY &&
            multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_NAVAL_FLOATBEACH_POLICY : "legacy";
        this.yrOrdinaryAreaArmorPolicy = yrAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY && multiEngineerPolicy === "legacy" && npatchEdition === "none" && phobosEdition === "none"
            ? YR_ORDINARY_AREA_ARMOR_POLICY : "legacy";
        if (this.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY)
            this.yrAreaArmorBounds = readYrAreaArmorBounds(ini.getSection("CombatDamage"));
        this.ini = ini;
        this.logger = logger;
        this.armorRegistry = ArmorRegistry.fromIni(ini);
        this.phobosShieldTypes = readPhobosShields(ini,this.armorRegistry);
        this.sideRegistry = AresSideRegistry.fromIni(ini);
        this.aresTunnelTypes = parseAresTunnelTypes(ini);
        this.countryRegistry = AresCountryRegistry.fromIni(ini, this.sideRegistry);
        this.aresParticleTypeRules = parseAresParticleTypeRules(ini);
        this.aresParticleSystemRules = parseAresParticleSystemRules(ini, this.aresParticleTypeRules);
        this.init();
        this.npatchBasePlanningCounts = readNpatchBasePlanningCounts(npatchEdition,ini,this.buildingTypes.values(),this.sideRegistry);
        this.npatchSpecialWeights = readNpatchSpecialWeights(npatchEdition, ini, this.buildingTypes.values());
        this.phobosAITargetTypes = readPhobosAITargetTypes(ini.getSection("AITargetTypes")?.entries.values(), [
            ...this.infantryTypes.values(), ...this.vehicleTypes.values(),
            ...this.aircraftTypes.values(), ...this.buildingTypes.values(),
        ]);
        const diagnostics: Array<(typeof this.baseUnitDiagnostics)[number]> = [];
        const registered = new Set(this.vehicleTypes.values());
        this.baseUnitCandidates = this.general.baseUnit.filter((id) => {
            if (this.hasObject(id, ObjectType.Vehicle)) return true;
            const defined = !!ini.getSection(id);
            diagnostics.push({code: registered.has(id) ? "MISSING_BASE_UNIT_SECTION" : defined ? "UNREGISTERED_BASE_UNIT" : "UNDEFINED_BASE_UNIT", section: "General", key: "BaseUnit", id});
            // A wholly undefined list entry cannot denote a selectable vehicle. A section
            // declared but not registered is ambiguous: leave it in order for strict lookup.
            return defined || registered.has(id);
        });
        this.baseUnitDiagnostics = diagnostics;
        for (const diagnostic of diagnostics) {
            const detail = diagnostic.code === "UNDEFINED_BASE_UNIT" ? "undefined; skipping candidate" :
                diagnostic.code === "MISSING_BASE_UNIT_SECTION" ? "registered in [VehicleTypes] but missing a section; cannot select it" :
                    "section present but missing from [VehicleTypes]; cannot select it";
            const warning = `[General] BaseUnit: "${diagnostic.id}" ${detail}`;
            if (logger) logger.debug(warning); else console.warn(warning);
        }
    }
    hasObject(name: string, type: ObjectType): boolean {
        return this.allObjectRules.get(type)?.has(name) ?? false;
    }
    getObject(name: string, type: ObjectType): ObjectRules {
        const rules = this.allObjectRules.get(type)?.get(name);
        if (!rules) {
            throw new Error(`Missing rules for object "${name}"`);
        }
        return rules;
    }
    getTechnoByInternalId(id: number, type: ObjectType): ObjectRules {
        let typeName: string | undefined;
        if (type === ObjectType.Building) {
            typeName = this.buildingTypes.get(id);
        }
        else if (type === ObjectType.Infantry) {
            typeName = this.infantryTypes.get(id);
        }
        else if (type === ObjectType.Vehicle) {
            typeName = this.vehicleTypes.get(id);
        }
        else if (type === ObjectType.Aircraft) {
            typeName = this.aircraftTypes.get(id);
        }
        else {
            throw new Error(`Type ${ObjectType[type]} is not a techno type`);
        }
        if (typeName === undefined) {
            throw new Error(`Object type "${ObjectType[type]}" with ID "${id}" not found`);
        }
        return this.getObject(typeName, type);
    }
    /**
     * Resolves the global TechnoTypeClass::Array index used by Ares/RA2 trigger
     * parameters. This differs from ObjectRules.index, which is local to one
     * of BuildingTypes, InfantryTypes, VehicleTypes, or AircraftTypes.
     */
    getTechnoByIndex(id: number): ObjectRules {
        if (!Number.isSafeInteger(id) || id < 0) {
            throw new Error(`Invalid techno type ID "${id}"`);
        }
        const registries: Array<[ObjectType, Map<number, string>]> = [
            [ObjectType.Building, this.buildingTypes],
            [ObjectType.Infantry, this.infantryTypes],
            [ObjectType.Vehicle, this.vehicleTypes],
            [ObjectType.Aircraft, this.aircraftTypes],
        ];
        let offset = id;
        for (const [type, types] of registries) {
            if (offset < types.size) {
                const name = types.get(offset);
                if (name === undefined) {
                    throw new Error(`Techno type ID "${id}" not found`);
                }
                return this.getObject(name, type);
            }
            offset -= types.size;
        }
        throw new Error(`Techno type ID "${id}" not found`);
    }
    private getObjectTechLevelRegistries(): Array<[ObjectType, Map<string, ObjectRules>]> {
        return [
            [ObjectType.Building, this.buildingRules],
            [ObjectType.Infantry, this.infantryRules],
            [ObjectType.Vehicle, this.vehicleRules],
            [ObjectType.Aircraft, this.aircraftRules],
        ];
    }

    private resolveObjectTechLevelIdentity(
        identifier: unknown,
        expectedObjectType?: ObjectType,
    ): {
        objectType: ObjectType;
        technoTypeName: string;
    } {
        if (typeof identifier !== "string" || !identifier.trim()) {
            throw new Error("Invalid object type identifier");
        }
        const technoTypeName = identifier.trim();
        const matches = this.getObjectTechLevelRegistries()
            .filter(([objectType, registry]) =>
                registry.has(technoTypeName) &&
                (expectedObjectType === undefined || objectType === expectedObjectType))
            .map(([objectType]) => objectType);
        if (matches.length === 0) {
            if (expectedObjectType !== undefined) {
                throw new Error(
                    `Unresolved object tech level identity: ${ObjectType[expectedObjectType]}:${technoTypeName}`,
                );
            }
            throw new Error(`Unknown object type identifier: ${technoTypeName}`);
        }
        if (matches.length > 1) {
            throw new Error(`Ambiguous object type identifier: ${technoTypeName}`);
        }
        return { objectType: matches[0], technoTypeName };
    }

    setObjectTechLevelOverride(identifier: unknown, techLevel: unknown): ObjectTechLevelOverrideStateEntry {
        const identity = this.resolveObjectTechLevelIdentity(identifier);
        const normalizedTechLevel = normalizeObjectTechLevel(techLevel);
        const entry: ObjectTechLevelOverrideStateEntry = {
            ...identity,
            techLevel: normalizedTechLevel,
        };
        this.objectTechLevelOverrides ??= new Map();
        this.objectTechLevelOverrides.set(objectTechLevelKey(identity.objectType, identity.technoTypeName), entry);
        return entry;
    }

    getObjectTechLevelOverride(objectOrName: any, objectType?: ObjectType): number | undefined {
        const technoTypeName = typeof objectOrName === "string"
            ? objectOrName.trim()
            : String(objectOrName?.name ?? objectOrName?.rules?.name ?? "").trim();
        const resolvedType = objectType ?? objectOrName?.type ?? objectOrName?.rules?.type;
        if (!technoTypeName || !isObjectTechLevelType(resolvedType)) {
            return undefined;
        }
        return this.objectTechLevelOverrides?.get(objectTechLevelKey(resolvedType, technoTypeName))?.techLevel;
    }

    getEffectiveObjectTechLevel(objectOrName: any, objectType?: ObjectType): number | undefined {
        return this.getObjectTechLevelOverride(objectOrName, objectType) ?? objectOrName?.techLevel;
    }

    captureObjectTechLevelOverrideState(): ObjectTechLevelOverrideState {
        return {
            version: OBJECT_TECH_LEVEL_OVERRIDE_STATE_VERSION,
            overrides: [...(this.objectTechLevelOverrides?.values() ?? [])]
                .map(entry => ({ ...entry }))
                .sort((left, right) =>
                    left.objectType - right.objectType ||
                    (left.technoTypeName < right.technoTypeName ? -1 : left.technoTypeName > right.technoTypeName ? 1 : 0)),
        };
    }

    validateObjectTechLevelOverrideState(state: unknown, strict: boolean = true): void {
        this.prepareObjectTechLevelOverrideRestore(state, strict);
    }

    restoreObjectTechLevelOverrideState(state: unknown, strict: boolean = true): void {
        const prepared = this.prepareObjectTechLevelOverrideRestore(state, strict);
        this.objectTechLevelOverrides = prepared;
    }

    getObjectTechLevelOverrideHash(): number {
        const state = this.captureObjectTechLevelOverrideState();
        return fnv32aStrings([
            "object-tech-level-overrides",
            state.version,
            state.overrides.length,
            ...state.overrides.flatMap(entry => [entry.objectType, entry.technoTypeName, entry.techLevel]),
        ]);
    }

    private prepareObjectTechLevelOverrideRestore(
        state: unknown,
        strict: boolean,
    ): Map<string, ObjectTechLevelOverrideStateEntry> {
        const normalized = normalizeObjectTechLevelOverrideState(state);
        const prepared = new Map<string, ObjectTechLevelOverrideStateEntry>();
        for (const entry of normalized.overrides) {
            let identity: { objectType: ObjectType; technoTypeName: string };
            try {
                identity = this.resolveObjectTechLevelIdentity(entry.technoTypeName, entry.objectType);
            }
            catch (error) {
                if (strict) {
                    throw error;
                }
                continue;
            }
            if (identity.objectType !== entry.objectType) {
                const error = new Error(
                    `Object tech level identity changed: ${ObjectType[entry.objectType]}:${entry.technoTypeName}`,
                );
                if (strict) {
                    throw error;
                }
                continue;
            }
            prepared.set(objectTechLevelKey(identity.objectType, identity.technoTypeName), {
                ...identity,
                techLevel: entry.techLevel,
            });
        }
        return prepared;
    }

    getBuilding(name: string): ObjectRules {
        const rules = this.buildingRules.get(name);
        if (!rules) {
            throw new Error(`Missing rules for building "${name}"`);
        }
        return rules;
    }
    getWeapon(name: string): WeaponRules {
        let rules = this.cachedWeaponRules.get(name);
        if (!rules) {
            const section = this.ini.getSection(name);
            if (!section) {
                throw new Error(`Weapon ${name} is missing ini section`);
            }
            rules = new WeaponRules(section, this.combatDamage);
            this.cachedWeaponRules.set(name, rules);
        }
        return rules;
    }
    getWeaponByInternalId(id: number): WeaponRules {
        const weaponName = this.weaponTypes.get(id);
        if (!weaponName) {
            throw new RangeError(`Weapon with internal ID "${id}" not found`);
        }
        return this.getWeapon(weaponName);
    }
    getWarhead(name: string): WarheadRules {
        let rules = this.warheadRules.get(name.toLowerCase());
        if (!rules) {
            const section = this.ini.getSection(name);
            if (section) {
                rules = new WarheadRules(section, this.armorRegistry, this.npatchEdition, this.phobosEdition);
                this.warheadRules.set(name.toLowerCase(), rules);
            }
        }
        if (!rules) {
            try {
                const known = Array.from(this.warheadRules.keys());
                const sample = known.slice(0, 20).join(", ");
                const hasSection = !!this.ini.getSection(name);
                console.error(`[Diag] Unknown warhead "${name}". hasSection=${hasSection}. Known warheads (sample): ${sample} ... total=${known.length}`);
            }
            catch (e) {
                console.error('[Diag] Unknown warhead diagnostics failed:', e);
            }
            throw new Error("Unknown warhead " + name);
        }
        return rules;
    }
    getProjectile(name: string): ProjectileRules {
        let rules = this.cachedProjectileRules.get(name);
        if (!rules) {
            let section = this.ini.getSection(name);
            if (!section) {
                // The original engine tolerates weapons referencing projectiles
                // with no ini section (e.g. YR's InvisibleLow) — all flags
                // default. Synthesize an empty section to match.
                this.logger?.debug(`Projectile "${name}" has no ini section; using defaults`);
                section = this.ini.getOrCreateSection(name);
            }
            rules = new ProjectileRules(ObjectType.Projectile, section);
            this.cachedProjectileRules.set(name, rules);
        }
        return rules;
    }
    getOverlayName(id: number): string {
        const name = this.overlayTypes.get(id);
        if (!name) {
            throw new Error("Invalid overlay id " + id);
        }
        return name;
    }
    hasOverlayId(id: number): boolean {
        return this.overlayTypes.has(id);
    }
    getOverlayId(name: string): number {
        const id = this.overlayIdsByType.get(name);
        if (id === undefined) {
            throw new Error("Invalid overlay name " + name);
        }
        return id;
    }
    getOverlay(name: string): ObjectRules {
        const rules = this.overlayRules.get(name);
        if (!rules) {
            throw new Error(`Missing rules for overlay "${name}"`);
        }
        return rules;
    }
    getAnimationName(id: number): string | undefined {
        return this.animationTypes.get(id);
    }
    getCountry(name: string): CountryRules {
        const country = this.countryRules.get(name.toLocaleLowerCase("en-US"));
        if (!country) {
            throw new Error("Unknown country " + name);
        }
        return country;
    }
    getMultiplayerCountries(): CountryRules[] {
        return this.countryRegistry.multiplayerCountries()
            .map((country) => this.getCountry(country.id));
    }
    getCountryByMultiplayerIndex(index: number): CountryRules {
        const country = this.getMultiplayerCountries()[index];
        if (!country) {
            throw new RangeError(`Multiplayer country index "${index}" is out of range`);
        }
        return country;
    }
    getCountryIdByMultiplayerIndex(index: number): string {
        return this.getCountryByMultiplayerIndex(index).id;
    }
    getNeutralCountry(): CountryRules {
        const neutral = [...this.countryRules.values()].find((country) =>
            country.sideId.toLocaleLowerCase("en-US") === "civilian" ||
            country.id.toLocaleLowerCase("en-US") === "civilian" ||
            country.name.toLocaleLowerCase("en-US") === "civilian",
        );
        if (!neutral) {
            throw new Error("Missing neutral country. No country found with Civilian side");
        }
        return neutral;
    }
    getMultiplayerColors(): Map<string, Color> {
        const colors = new Map<string, Color>();
        mpAllowedColors.forEach(colorName => {
            if (!this.colors.has(colorName)) {
                throw new Error(`Multiplayer color "${colorName}" does not exist in the rules [Colors] section.`);
            }
            colors.set(colorName, this.colors.get(colorName)!);
        });
        return colors;
    }
    getLandRules(landType: LandType): LandRules {
        let rules = this.landRules.get(landType);
        if (!rules) {
            const sectionName = landType === LandType.Cliff ? "Rock" : LandType[landType];
            rules = new LandRules().readIni(this.ini.getOrCreateSection(sectionName));
            this.landRules.set(landType, rules);
        }
        return rules;
    }
    getTiberium(id: number): TiberiumRules {
        const typeName = this.tiberiumTypes.get(id);
        if (!typeName) {
            throw new Error("Unknown tiberium type " + id);
        }
        return this.tiberiumRules.get(typeName)!;
    }
    getSuperWeapon(name: string): SuperWeaponRules {
        if (!this.superWeaponRules.has(name)) {
            throw new Error(`Unknown superweapon type "${name}"`);
        }
        return this.superWeaponRules.get(name)!;
    }
    getSuperWeaponByIndex(index: number): SuperWeaponRules | undefined {
        return [...this.superWeaponRules.values()].find(rule => rule.index === index);
    }
    getSuperWeaponActivationId(selector: SuperWeaponType | string | number): number | undefined {
        return resolveSuperWeaponActivationId(this.superWeaponRules.values(), selector);
    }
    getIni(): IniFile {
        return this.ini;
    }
    applySpecialFlags(flags: SpecialFlags): void {
        if (flags.initialVeteran) {
            this.general.veteran.initialVeteran = true;
        }
    }
    private init(): void {
        this.readAudioVisual();
        this.readCombatDamage();
        this.readRadiation();
        this.readGeneral();
        this.general.readGenericPrerequisites(this.ini.getSection("GenericPrerequisites") as any);
        this.readAi();
        this.readCrateRules();
        this.readElevationModel();
        this.readMpDialogSettings();
        this.readObjectTypes("BuildingTypes", this.buildingTypes);
        this.readObjectTypes("InfantryTypes", this.infantryTypes);
        this.readObjectTypes("VehicleTypes", this.vehicleTypes);
        this.readObjectTypes("AircraftTypes", this.aircraftTypes);
        this.readObjectTypes("TerrainTypes", this.terrainTypes);
        this.readObjectTypes("SmudgeTypes", this.smudgeTypes);
        this.readObjectTypes("Animations", this.animationTypes);
        this.animationNames = new Set(this.animationTypes.values());
        this.readObjectTypes("VoxelAnims", this.voxelAnimTypes);
        this.readObjectTypes("OverlayTypes", this.overlayTypes);
        this.overlayTypes.forEach((name, id) => this.overlayIdsByType.set(name, id));
        this.readColors();
        this.readCountryTypes();
        this.readObjectTypes("Warheads", this.warheadTypes);
        this.readObjectTypes("Tiberiums", this.tiberiumTypes);
        this.readObjectTypes("SuperWeaponTypes", this.superWeaponTypes);
        this.allObjectRules
            .set(ObjectType.Building, this.buildingRules)
            .set(ObjectType.Infantry, this.infantryRules)
            .set(ObjectType.Vehicle, this.vehicleRules)
            .set(ObjectType.Aircraft, this.aircraftRules)
            .set(ObjectType.Terrain, this.terrainRules)
            .set(ObjectType.Overlay, this.overlayRules)
            .set(ObjectType.Smudge, this.smudgeRules)
            .set(ObjectType.VoxelAnim, this.voxelAnimRules);
        this.readObjects(ObjectType.Building, this.buildingTypes, this.buildingRules);
        this.readObjects(ObjectType.Infantry, this.infantryTypes, this.infantryRules);
        this.readObjects(ObjectType.Vehicle, this.vehicleTypes, this.vehicleRules);
        this.readObjects(ObjectType.Aircraft, this.aircraftTypes, this.aircraftRules);
        this.readObjects(ObjectType.Terrain, this.terrainTypes, this.terrainRules);
        this.readObjects(ObjectType.Overlay, this.overlayTypes, this.overlayRules);
        this.readObjects(ObjectType.Smudge, this.smudgeTypes, this.smudgeRules);
        this.readObjects(ObjectType.VoxelAnim, this.voxelAnimTypes, this.voxelAnimRules);
        this.readCountries();
        this.readWarheads();
        this.readPowerups();
        this.readTiberiums();
        this.readSuperWeapons();
        this.buildWeaponsList();
        this.resolveAresFakeOf();
        if(this.phobosEdition==="0.4.0.2")this.resolvePhobosFactoryPlantTypes();
        if(this.phobosEdition==="0.4.0.2")this.resolvePhobosGrinderEligibility();
    }
    private resolvePhobosGrinderEligibility():void {
        const names=new Set([...this.infantryRules.keys(),...this.vehicleRules.keys()].map(name=>name.toUpperCase()));
        for(const building of this.buildingRules.values()){
            const rules=building as TechnoRules,filter=rules.phobosGrinderEligibility;
            if(!filter)continue;
            filter.allow=filter.allow.filter(name=>names.has(name));
            filter.deny=filter.deny.filter(name=>names.has(name));
            if(filter.allowOwner&&!filter.allow.length&&!filter.deny.length)rules.phobosGrinderEligibility=undefined;
        }
    }
    private resolvePhobosFactoryPlantTypes(): void {
        const names = new Set([...this.buildingRules.keys(),...this.infantryRules.keys(),
            ...this.vehicleRules.keys(),...this.aircraftRules.keys()].map(name=>name.toUpperCase()));
        for(const building of this.buildingRules.values()){
            const filter=(building as TechnoRules).phobosFactoryPlantTypes;
            if(!filter)continue;
            filter.allow=filter.allow.filter(name=>names.has(name));
            filter.deny=filter.deny.filter(name=>names.has(name));
            if(!filter.allow.length&&!filter.deny.length)(building as TechnoRules).phobosFactoryPlantTypes=undefined;
        }
    }
    /**
     * Antares' `FakeOf`: a type that names another type whose price stands
     * in for its own, so a decoy does not reveal itself through the
     * price-driven commands.
     *
     * The substitution is resolved here, after every type is known, and
     * stored as the type's `effectiveCost`. Types without the key keep
     * their own price.
     */
    private resolveAresFakeOf(): void {
        const allObjectRules = [
            ...this.buildingRules.values(),
            ...this.infantryRules.values(),
            ...this.vehicleRules.values(),
            ...this.aircraftRules.values(),
        ];
        const byName = new Map<string, any>();
        for (const rules of allObjectRules) {
            byName.set((rules as any).name, rules);
        }
        for (const rules of allObjectRules) {
            const fakeOf = (rules as any).aresAntaresType?.fakeOf;
            if (typeof fakeOf !== "string" || !fakeOf) {
                continue;
            }
            const fake = byName.get(fakeOf);
            if (!fake || typeof fake.cost !== "number") {
                continue;
            }
            (rules as any).effectiveCost = fake.cost;
        }
    }

    private readAudioVisual(): void {
        const section = this.ini.getSection("AudioVisual");
        if (!section) {
            throw new Error("Missing [AudioVisual] section");
        }
        this.audioVisual.readIni(section, this.ini.getSection("General"), this.npatchEdition);
    }
    private readCombatDamage(): void {
        const section = this.ini.getSection("CombatDamage");
        if (!section) {
            throw new Error("Missing [CombatDamage] section");
        }
        this.combatDamage.readIni(section);
    }
    private readRadiation(): void {
        const section = this.ini.getSection("Radiation");
        if (!section) {
            throw new Error("Missing [Radiation] section");
        }
        this.radiation.readIni(section);
    }
    private readGeneral(): void {
        const section = this.ini.getSection("General");
        if (!section) {
            throw new Error("Missing [General] section");
        }
        this.general.readIni(section as any, this.sideRegistry, this.ini, this.multiEngineerPolicy, this.npatchEdition);
        this.general.readAresSpecialWeapons(this.ini.getSection("SpecialWeapons") as any);
    }
    private readAi(): void {
        const section = this.ini.getSection("AI");
        if (!section) {
            throw new Error("Missing [AI] section");
        }
        this.ai.readIni(section);
    }
    private readCrateRules(): void {
        const section = this.ini.getSection("CrateRules");
        if (!section) {
            throw new Error("Missing [CrateRules] section");
        }
        this.crateRules.readIni(section);
    }
    private readElevationModel(): void {
        const section = this.ini.getSection("ElevationModel");
        if (!section) {
            throw new Error("Missing [ElevationModel] section");
        }
        this.elevationModel.readIni(section);
    }
    private readMpDialogSettings(): void {
        const section = this.ini.getSection("MultiplayerDialogSettings");
        if (!section) {
            throw new Error("Missing [MultiplayerDialogSettings] section");
        }
        this.mpDialogSettings.readIni(section as any);
    }
    private readObjectTypes(sectionName: string, typeMap: Map<number, string>): void {
        const section = this.ini.getSection(sectionName);
        if (!section) {
            throw new Error(`Missing [${sectionName}] section`);
        }
        let index = 0;
        const seenTypes = new Set<string>();
        section.entries.forEach((value, key) => {
            if (typeof value === "string") {
                if (Number.isNaN(Number(key))) {
                    this.logger?.debug(`Non-numeric id "${key}" found in rules section [${sectionName}]. Skipping.`);
                }
                else if (seenTypes.has(value)) {
                    this.logger?.debug(`Duplicate type "${value}" in rules section [${sectionName}]. Skipping.`);
                }
                else {
                    typeMap.set(index++, value);
                    seenTypes.add(value);
                }
            }
            else {
                this.logger?.debug(`Non-string type found in rules section [${sectionName}]. Skipping.`);
            }
        });
    }
    private readColors(): void {
        const section = this.ini.getSection("Colors");
        if (!section) {
            throw new Error("Missing [Colors] section");
        }
        section.entries.forEach((value, name) => {
            const [h, s, v] = (value as string).split(",");
            const color = Color.fromHsv(parseInt(h, 10), parseInt(s, 10), parseInt(v, 10));
            this.colors.set(name, color);
        });
    }
    private readObjects(objectType: ObjectType, typeMap: Map<number, string>, rulesMap: Map<string, ObjectRules>): void {
        typeMap.forEach((typeName, id) => {
            const section = this.ini.getSection(typeName);
            if (section) {
                const rules = new ObjectRulesFactory().create(
                    objectType,
                    section,
                    this.general,
                    id as any,
                    this.armorRegistry,
                    this.sideRegistry,
                    this.aresParticleSystemRules,
                    this.aresParticleTypeRules,
                    this.phobosEdition,
                    this.npatchEdition === "none" && this.phobosEdition === "none",
                );
                rulesMap.set(typeName, rules as any);
            }
            else {
                this.logger?.debug(`${ObjectType[objectType]} type "${typeName}" has no rules section`);
            }
        });
    }
    // Retail instantiates types that are declared in the type list but have no
    // ini section with engine defaults (two official YR co-op maps place such
    // buildings: CALA02, CALOND02). Synthesize a harmless default on demand.
    ensureMapObjectDefaults(name: string, type: ObjectType): boolean {
        if (this.hasObject(name, type)) {
            return true;
        }
        const typeMaps = new Map<ObjectType, Map<number, string>>([
            [ObjectType.Building, this.buildingTypes],
            [ObjectType.Infantry, this.infantryTypes],
            [ObjectType.Vehicle, this.vehicleTypes],
            [ObjectType.Aircraft, this.aircraftTypes],
            [ObjectType.Terrain, this.terrainTypes],
        ]);
        const typeMap = typeMaps.get(type);
        const entry = typeMap && [...typeMap.entries()].find(([, typeName]) => typeName === name);
        if (!entry) {
            return false;
        }
        const section = this.ini.getOrCreateSection(name);
        if (!section.has("Strength")) {
            section.set("Strength", "400");
        }
        if (!section.has("TechLevel")) {
            section.set("TechLevel", "-1");
        }
        if (!section.has("Insignificant")) {
            section.set("Insignificant", "yes");
        }
        const rules = new ObjectRulesFactory().create(
            type,
            section,
            this.general,
            entry[0] as any,
            this.armorRegistry,
            this.sideRegistry,
            this.aresParticleSystemRules,
            this.aresParticleTypeRules,
            this.phobosEdition,
            this.npatchEdition === "none" && this.phobosEdition === "none",
        );
        this.allObjectRules.get(type)?.set(name, rules as any);
        return true;
    }
    private readCountryTypes(): void {
        const section = this.ini.getSection("Countries");
        if (!section) {
            throw new Error("Missing [Countries] section");
        }
        const seen = new Set<string>();
        section.entries.forEach((value, key) => {
            if (typeof value !== "string" || !/^\d+$/.test(key)) return;
            const name = value.trim();
            const normalized = name.toLocaleLowerCase("en-US");
            if (!name || seen.has(normalized)) return;
            const networkIndex = Number(key);
            this.countryTypes.set(networkIndex, name);
            this.countryNetworkIndices.set(normalized, networkIndex);
            seen.add(normalized);
        });
    }
    private readCountries(): void {
        for (const descriptor of this.countryRegistry.definitionOrder()) {
            const name = descriptor.id;
            const section = this.ini.getSection(name);
            if (!section) {
                throw new Error("Missing ini section for country " + name);
            }
            const rules = new CountryRules(name);
            rules.readIni(section as any, this.sideRegistry, {
                order: descriptor.order,
                networkIndex: this.countryNetworkIndices.get(name.toLocaleLowerCase("en-US")) ?? descriptor.order ?? -1,
            });
            this.countryRules.set(name.toLocaleLowerCase("en-US"), rules);
            // Antares `ParaDrop.Types`/`ParaDrop.Num`/`ParaDrop.Aircraft`:
            // the country's own paradrop squad and its delivery aircraft.
            const paraDrop = parseAresParaDropRules(section as any);
            if (paraDrop) {
                this.general.paradrop.registerCountryParaDrop(
                    name,
                    paraDrop.types,
                    paraDrop.num,
                    paraDrop.aircraft,
                );
            }
        }
    }
    private readWarheads(): void {
        this.warheadTypes.forEach(name => {
            const section = this.ini.getSection(name);
            if (section) {
                const rules = new WarheadRules(section, this.armorRegistry, this.npatchEdition, this.phobosEdition);
                this.warheadRules.set(name.toLowerCase(), rules);
            }
            else {
                this.logger?.debug(`Warhead "${name}" has no rules section`);
            }
        });
    }
    private readPowerups(): void {
        const section = this.ini.getSection("Powerups");
        if (!section) {
            throw new Error("Missing [Powerups] section");
        }
        this.powerups.readIni(section.entries);
    }
    private readTiberiums(): void {
        this.tiberiumTypes.forEach(name => {
            const section = this.ini.getSection(name);
            if (!section) {
                throw new Error("Missing rules section for tiberium type " + name);
            }
            this.tiberiumRules.set(name, new TiberiumRules().readIni(section));
        });
    }
    private readSuperWeapons(): void {
        this.superWeaponTypes.forEach((name, id) => {
            const section = this.ini.getSection(name);
            if (!section) {
                throw new Error("Missing rules section for superweapon type " + name);
            }
            this.superWeaponRules.set(name, new SuperWeaponRules(id).readIni(section, this.general, this.combatDamage, this.phobosEdition));
        });
    }
    private buildWeaponsList(): void {
        const weaponNames = new Set<string>();
        const addWeaponName = (weaponName: string | undefined): void => {
            const normalized = weaponName?.trim();
            if (!normalized) return;

            // "None" is the normal empty reference. Ares/Antares content
            // also commonly uses "NotAWeapon" for optional settings such as
            // General.DropPodWeapon. Neither sentinel is a real weapon
            // section and registering it makes map validation reject valid
            // maps before the match can start.
            const compact = normalized.toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, "");
            if (compact === "none" || compact === "notaweapon") return;

            weaponNames.add(normalized);
        };
        for (const weaponName of parseAresWeaponTypeNames(this.ini)) {
            addWeaponName(weaponName);
        }
        addWeaponName(this.general.dropPodWeapon);
        for (const superWeapon of this.superWeaponRules.values()) {
            if (superWeapon.weaponType) {
                addWeaponName(superWeapon.weaponType);
            }
            const nukePayload = superWeapon.nukePayload ?? superWeapon.ares?.nukePayload;
            if (nukePayload) {
                addWeaponName(nukePayload);
            }
        }
        addWeaponName(Weapon.NUKE_PAYLOAD_NAME);
        const allObjectRules = [
            ...this.buildingRules.values(),
            ...this.aircraftRules.values(),
            ...this.vehicleRules.values(),
            ...this.infantryRules.values(),
        ];
        for (const rules of allObjectRules) {
            const weapons = [
                rules.deathWeapon,
                rules.primary,
                rules.secondary,
                rules.elitePrimary,
                rules.eliteSecondary,
                rules.prismForwarding?.supportWeapon,
                rules.prismForwarding?.eliteSupportWeapon,
                rules.occupyWeapon,
                rules.eliteOccupyWeapon,
                ...(rules.weaponCount
                    ? new Array(rules.weaponCount)
                        .fill(0)
                        .map((_, index) => [
                        rules.getWeaponAtIndex?.(index),
                        rules.getEliteWeaponAtIndex?.(index),
                    ])
                        .flat()
                    : []),
            ]
                .filter(isNotNullOrUndefined)
                .filter(weapon => weapon !== "");
            for (const weapon of weapons) {
                addWeaponName(weapon);
            }
        }
        let weaponIndex = 0;
        for (const weaponName of weaponNames) {
            this.weaponTypes.set(weaponIndex++, weaponName);
        }
    }
}
