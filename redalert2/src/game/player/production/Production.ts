import {
    isOrdinaryPhobosGroupVehicle, isOrdinaryPhobosOwnedGroupMember, isSelectedPhobosBuildLimitGroup,
    phobosOwnedBuildLimitReached, phobosOwnedGroupQueueExcess,
} from "@/extensions/phobos/BuildLimitGroup";
import { isBuildingUpgrade } from "@/game/gameobject/trait/AresBuildingUpgradeTrait";
import {
    QueueType,
    ProductionQueue,
    type ProductionQueueState,
    type ProductionQueueRestoreContext,
    type QueueRestorePlan,
} from './ProductionQueue';
import { BuildCat, FactoryType } from '../../rules/TechnoRules';
import { BuildStatus } from "@/game/gameobject/Building";
import { FactoryStatus } from "@/game/gameobject/trait/FactoryTrait";
import { ObjectType } from '@/engine/type/ObjectType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { MovementZone } from '@/game/type/MovementZone';
import { SpeedType } from '@/game/type/SpeedType';
import { isCampaignGameOpts } from '@/game/gameopts/GameOpts';
import { EventDispatcher } from '@/util/event';
import { SideType } from '@/game/SideType';
import { evaluateAresPrerequisiteRules, isFactoryOwnerAllowed } from '@/extensions/ares/AresPrerequisites';
import type { SideId } from '@/extensions/ares/AresSides';
import { fnv32aStrings } from '@/util/math';
import { isAresEmpOperational } from '@/extensions/ares/AresEMP';
import {
    restoreAresProductionExtensionState,
    serializeAresProductionExtensionState,
    type AresProductionExtensionState,
} from '@/extensions/ares/AresProductionState';

export const PRODUCTION_STATE_VERSION = 4 as const;
const LEGACY_PRODUCTION_STATE_VERSION = 3 as const;

export interface ProductionState {
    readonly version: typeof PRODUCTION_STATE_VERSION;
    readonly extension: AresProductionExtensionState;
    /** Mutable power/production modifier consumed by the next queue tick. */
    readonly buildSpeedModifier: number;
    readonly productionEnabled: boolean;
    /** Historical factory unlocks granted by infiltration. */
    readonly veteranFactoryTypes: readonly FactoryType[];
    /** Explicitly selected primary factory per factory category. */
    readonly primaryFactoryObjectIds: readonly ProductionPrimaryFactoryState[];
    readonly revealedFactoryObjectIds: readonly number[];
    readonly queues: readonly ProductionQueueState[];
}

export interface ProductionPrimaryFactoryState {
    readonly factoryType: FactoryType;
    readonly objectId: number;
}

export interface ProductionRestoreContext extends ProductionQueueRestoreContext {
    /** Resolves a stable world object ID for an explicitly selected factory. */
    resolveObjectById?(id: number): any | undefined;
}

interface ProductionRestorePlan {
    buildSpeedModifier: number;
    productionEnabled: boolean;
    veteranFactoryTypes: FactoryType[];
    revealedFactoryObjectIds: number[];
    extensionTarget: {
        stolenTech: Set<number | SideId>;
        permanentFactoryOwnerPlans: Set<string>;
        reverseEngineeredPlans: Set<string>;
    };
    queuePlans: Array<{ queue: ProductionQueue; plan: QueueRestorePlan }>;
    primaryFactories: Map<FactoryType, any>;
}

interface PhobosResolvedAggregateGroup {
    readonly limit: number;
    readonly factor: number;
    readonly members: ReadonlyMap<any, number>;
}
export class Production {
    private player: any;
    private maxTechLevel: number;
    private gameOpts: any;
    private rules: any;
    private allAvailableObjects: any[];
    private buildSpeedModifier: number;
    private _productionEnabled: boolean;
    private queues: Map<QueueType, ProductionQueue>;
    private _onQueueUpdate: EventDispatcher<any>;
    private primaryFactories: Map<any, any>;
    private factoryCounts: Map<any, number>;
    private veteranTypes: Set<FactoryType>;
    private revealedFactoryObjectIds: Set<number>;
    private stolenTech: Set<number | SideId>;
    /** Stable country IDs whose complete factory plans were permanently captured. */
    private permanentFactoryOwnerPlans: Set<string>;
    /** TechnoType names unlocked by reverse-engineering. */
    private reverseEngineeredPlans: Set<string>;
    private theater?: string;
    // Static derived rules only, lazily resolved. Never part of a save or
    // lockstep state: the effective type definitions are immutable per match.
    private phobosGroupTypes?: Map<string, any | null>;
    private phobosResolvedGroups?: Map<any, PhobosResolvedAggregateGroup | null>;
    static factory(player: any, rules: any, gameOpts: any, availableObjects: any[], theater?: string, productionEnabled: boolean = true, techLevel?: number): Production {
        const production = new Production(player, techLevel ?? rules.mpDialogSettings.techLevel, gameOpts, rules, availableObjects, theater, productionEnabled);
        const maxQueueSize = rules.general.maximumQueuedObjects + 1;
        production.addQueue(QueueType.Structures, new ProductionQueue(QueueType.Structures, 1, 1));
        production.addQueue(QueueType.Armory, new ProductionQueue(QueueType.Armory, 1, 1));
        production.addQueue(QueueType.Infantry, new ProductionQueue(QueueType.Infantry, maxQueueSize, maxQueueSize));
        production.addQueue(QueueType.Vehicles, new ProductionQueue(QueueType.Vehicles, maxQueueSize, maxQueueSize));
        production.addQueue(QueueType.Ships, new ProductionQueue(QueueType.Ships, maxQueueSize, maxQueueSize));
        production.addQueue(QueueType.Aircrafts, new ProductionQueue(QueueType.Aircrafts, 0, maxQueueSize));
        return production;
    }
    constructor(player: any, techLevel: number, gameOpts: any, rules: any, availableObjects: any[], theater?: string, productionEnabled: boolean = true) {
        this.player = player;
        this.maxTechLevel = techLevel;
        this.gameOpts = gameOpts;
        this.rules = rules;
        this.allAvailableObjects = availableObjects;
        this.buildSpeedModifier = 1;
        this._productionEnabled = productionEnabled;
        if (player) {
            player.productionEnabled = productionEnabled;
        }
        this.queues = new Map();
        this._onQueueUpdate = new EventDispatcher();
        this.primaryFactories = new Map();
        this.factoryCounts = new Map();
        this.veteranTypes = new Set();
        this.revealedFactoryObjectIds = new Set();
        this.stolenTech = new Set();
        this.permanentFactoryOwnerPlans = new Set();
        this.reverseEngineeredPlans = new Set();
        this.theater = theater;
        this.player?.setBuildLimitFamilyResolver?.((value: any) => this.getBuildLimitFamily(value));
    }
    get productionEnabled(): boolean {
        return this.player?.productionEnabled ?? this._productionEnabled ?? true;
    }
    setProductionEnabled(enabled: boolean): void {
        this._productionEnabled = Boolean(enabled);
        if (this.player) {
            this.player.productionEnabled = this._productionEnabled;
        }
    }
    isProductionEnabled(): boolean {
        return this.productionEnabled;
    }
    get onQueueUpdate() {
        return this._onQueueUpdate.asEvent();
    }
    addQueue(type: QueueType, queue: ProductionQueue) {
        this.queues.set(type, queue);
        queue.onUpdate.subscribe(() => this._onQueueUpdate.dispatch(this, queue));
    }
    getQueue(type: QueueType): ProductionQueue {
        const queue = this.queues.get(type);
        if (!queue) {
            throw new Error("No queue found with type " + QueueType[type]);
        }
        return queue;
    }
    getAllQueues(): ProductionQueue[] {
        return [...this.queues.values()];
    }
    getQueueTypeForObject(object: any): QueueType {
        if (object.type === ObjectType.Building) {
            return object.buildCat === BuildCat.Combat
                ? QueueType.Armory
                : QueueType.Structures;
        }
        if (object.type === ObjectType.Infantry) {
            return QueueType.Infantry;
        }
        if (object.type === ObjectType.Vehicle) {
            return object.naval ? QueueType.Ships : QueueType.Vehicles;
        }
        if (object.type === ObjectType.Aircraft) {
            return QueueType.Aircrafts;
        }
        throw new Error("Unsupported object type " + ObjectType[object.type]);
    }
    getQueueForObject(object: any): ProductionQueue {
        return this.getQueue(this.getQueueTypeForObject(object));
    }
    getQueueTypeForFactory(type: FactoryType): QueueType {
        if (type === FactoryType.InfantryType)
            return QueueType.Infantry;
        if (type === FactoryType.UnitType)
            return QueueType.Vehicles;
        if (type === FactoryType.AircraftType)
            return QueueType.Aircrafts;
        if (type === FactoryType.NavalUnitType)
            return QueueType.Ships;
        throw new Error("Unsupported factory type " + FactoryType[type]);
    }
    getFactoryTypeForQueueType(type: QueueType): FactoryType {
        if (type === QueueType.Structures || type === QueueType.Armory) {
            return FactoryType.BuildingType;
        }
        if (type === QueueType.Infantry)
            return FactoryType.InfantryType;
        if (type === QueueType.Vehicles)
            return FactoryType.UnitType;
        if (type === QueueType.Aircrafts)
            return FactoryType.AircraftType;
        if (type === QueueType.Ships)
            return FactoryType.NavalUnitType;
        throw new Error("Unsupported queue type " + QueueType[type]);
    }
    getQueueForFactory(type: FactoryType): ProductionQueue {
        return this.getQueue(this.getQueueTypeForFactory(type));
    }
    getBuildLimitFamily(objectOrName: any): string[] {
        const initialName = typeof objectOrName === "string"
            ? objectOrName
            : objectOrName?.name ?? objectOrName?.rules?.name;
        if (!initialName) return [];
        const initialType = typeof objectOrName === "string"
            ? undefined
            : objectOrName?.type ?? objectOrName?.rules?.type;
        const queue: Array<{ name: string; type?: ObjectType }> = [{ name: initialName, type: initialType }];
        const visited = new Set<string>();
        const names = new Set<string>();
        while (queue.length) {
            const current = queue.shift()!;
            const normalizedName = current.name.trim().toLocaleLowerCase("en-US");
            if (!normalizedName) continue;
            const visitKey = `${current.type ?? "*"}:${normalizedName}`;
            if (visited.has(visitKey)) continue;
            visited.add(visitKey);
            names.add(normalizedName);
            const rules = this.resolveBuildLimitRules(current.name, current.type);
            const linked: Array<{ name?: string; type: ObjectType }> = [];
            if (current.type === ObjectType.Vehicle || current.type === undefined) {
                if (rules?.deploysInto) linked.push({ name: rules.deploysInto, type: ObjectType.Building });
            }
            if (current.type === ObjectType.Building || current.type === undefined) {
                if (rules?.undeploysInto) linked.push({ name: rules.undeploysInto, type: ObjectType.Vehicle });
            }
            for (const link of linked) {
                if (link.name) queue.push({ name: link.name, type: link.type });
            }
        }
        return [...names].sort();
    }
    private resolveBuildLimitRules(name: string, type?: ObjectType): any {
        const normalized = name.trim().toLocaleLowerCase("en-US");
        const available = this.allAvailableObjects?.find((rules: any) =>
            String(rules?.name ?? rules?.rules?.name ?? "").toLocaleLowerCase("en-US") === normalized &&
            (type === undefined || (rules?.type ?? rules?.rules?.type) === type));
        if (available) return available;
        if (type !== undefined) {
            try {
                return this.rules?.getObject?.(name, type);
            }
            catch {
                return undefined;
            }
        }
        for (const objectType of [ObjectType.Vehicle, ObjectType.Building]) {
            try {
                const rules = this.rules?.getObject?.(name, objectType);
                if (rules) return rules;
            }
            catch {
                continue;
            }
        }
        return undefined;
    }
    /**
     * #169 F04, section 2 feature 4: independent ordinary paid AI
     * BuildLimit policy. Only the scoped Drive land-vehicle, ordinary
     * Walk/Foot infantry, ordinary generator/refinery/defense and listed
     * ordinary airport-bound aircraft routes are selected;
     * a special factory/ownership/clone/deploy plan retains its old gate.
     * Return undefined for every unrelated route, not a global exemption.
     * The same result is used for eligibility and Add/AddNext quantity,
     * including an already paid queue checked again by ProductionTrait.
     */
    getNpatchAiOrdinaryBuildLimitBudget(object: any, queuedQuantity: number = 0): number | undefined {
        if (this.rules?.npatchEdition !== "extended-169" || this.player?.isAi !== true ||
            (this.rules.phobosEdition !== undefined && this.rules.phobosEdition !== "none") ||
            isCampaignGameOpts(this.gameOpts) || this.player?.mapHouse ||
            (!this.isNpatchOrdinaryPaidLandType(object) && !this.isNpatchOrdinaryPaidBuildingType(object) &&
                !this.isNpatchOrdinaryPaidAircraftType(object)) ||
            !Number.isFinite(object.buildLimit) ||
            object.naval || object.consideredAircraft ||
            this.usesAresFactoryRouting(object) || object.factoryOwners?.length || object.factoryOwnersForbidden?.length ||
            object.prerequisiteOverride?.some((value: string) => value.trim() !== "" && value.trim().toLowerCase() !== "none") ||
            object.clonedAt?.length || object.clonedAs || object.aresAntaresType?.convert ||
            (object.ini?.getBool("IsSimpleDeployer", false) === true &&
                object.ini?.getBool("TrueConversion", false) === true) ||
            this.hasReverseEngineeredPlan(object) || this.hasSecretLabPlan(object) ||
            this.getBuildLimitFamily(object).length !== 1 ||
            [...(this.player.buildings ?? [])].some(building => building.rules?.aresBuilding?.cloningFacility ||
                building.rules?.cloning)) return undefined;

        const limit = object.buildLimit;
        // Zero's native special semantics are unpinned. Retain the
        // concrete admission veto and don't advertise an impossible
        // order to the selected AI's own production decisions.
        if (limit === 0) return 0;
        if (!this.rules.general?.npatchEnableAIBuildLimitation) {
            return Number.POSITIVE_INFINITY;
        }
        const builtCount = limit < 0
            ? this.player.getLimitedUnitsBuilt(object.name)
            : this.player.getBuildLimitCount?.(object) ??
                (this.player.getOwnedObjectsByType?.(object.type, true) ?? [])
                    .filter((owned: any) => owned.name === object.name).length;
        return Math.max(0, Math.abs(limit) - (builtCount + queuedQuantity));
    }
    private isNpatchOrdinaryPaidLandType(object: any): boolean {
        // B38 ordinary Drive vehicles retain exactly their previous class,
        // locomotor and movement-zone criteria. Infantry is a distinct,
        // deliberately narrow B39 branch, not an all-mobile exemption.
        if (object?.type === ObjectType.Vehicle) {
            return object.locomotor === LocomotorType.Vehicle &&
                [MovementZone.Normal, MovementZone.Crusher, MovementZone.CrusherAll, MovementZone.Destroyer].includes(object.movementZone);
        }
        if (object?.type !== ObjectType.Infantry || object.locomotor !== LocomotorType.Infantry ||
            object.speedType !== SpeedType.Foot || object.movementZone !== MovementZone.Infantry) return false;
        // These are authored special infantry routes. Retain their original
        // cap rather than inferring ordinary paid output from locomotion.
        // CanC4 is a target property (default true), not source C4 ability.
        return !(object.deployer || object.deployFire || object.deploysInto || object.undeploysInto ||
            object.occupier || object.assaulter || object.engineer || object.agent || object.infiltrate ||
            object.ivan || object.c4 || object.saboteur || object.vehicleThief || object.canDisguise ||
            object.permaDisguise || object.disguiseWhenStill || object.teleporter || object.civilian ||
            object.fraidycat || object.isCow || object.isDesolator || object.slaved || object.balloonHover ||
            object.passengers || object.operatorAny || object.operator?.length);
    }
    private isNpatchOrdinaryPaidBuildingType(object: any): boolean {
        // B40: only the three ordinary authored roles documented by #169's
        // AI production warning. This is not an arbitrary building exemption.
        // SlavesNumber defaults to five; Enslaves/Slaved is the actual special route.
        if (object?.type !== ObjectType.Building || object.factory !== FactoryType.None ||
            object.constructionYard || object.undeploysInto || object.deploysInto ||
            isBuildingUpgrade(object) || object.upgradeSlots || object.freeUnit || object.secretLab ||
            object.cloning || object.grinding || object.factoryPlantBonuses ||
            object.bunker || object.canBeOccupied || object.occupantsPowerBonus ||
            object.enslaves || object.slaved ||
            object.orePurifier || object.silos || object.produceCashStartup || object.produceCashAmount ||
            object.unitRepair || object.unitReload || object.unitSell || object.hospital ||
            object.superWeapon || object.superWeapon2 || object.superWeapons?.length || object.nukeSilo ||
            object.waterBound || object.underwater || object.wall || object.gapGenerator || object.radar ||
            object.phobosPowerPlantEnhancer || object.phobosFactoryPlantTypes) return false;
        // Preserve explicitly authored F12 and Antares planning routes,
        // rather than changing their existing positive-count clamp/precedence.
        // The Antares BuildingType payload exists for every building, so
        // test its actual active special fields, not the payload's presence.
        const ext = object.aresBuilding;
        if (this.rules.npatchBasePlanningCounts?.has(object.name) ||
            ext?.aiBuildCounts?.length || ext?.aiExtraCounts?.length ||
            ext?.cloningFacility || ext?.factoryExplicitOnly || ext?.tunnel ||
            ext?.fake || ext?.isPassable || ext?.academy?.isAcademy ||
            ext?.aiBaseNormal !== undefined || ext?.aiInnerBase !== undefined) return false;
        return (object.buildCat === BuildCat.Power && object.power > 0 &&
                !object.refinery && !object.isBaseDefense) ||
            (object.buildCat === BuildCat.Resource && object.refinery && object.power <= 0 &&
                !object.isBaseDefense) ||
            (object.buildCat === BuildCat.Combat && object.isBaseDefense && object.power <= 0 &&
                !object.refinery);
    }
    private isNpatchOrdinaryPaidAircraftType(object: any): boolean {
        // B41: exactly ordinary listed pad aircraft. PadAircraft uses the
        // same resolved ID test as ProductionTrait's physical capacity.
        // Do not change its queue maximum, docking or full-pad requests.
        if (object?.type !== ObjectType.Aircraft || object.locomotor !== LocomotorType.Aircraft ||
            object.speedType !== SpeedType.Winged || object.movementZone !== MovementZone.Fly ||
            !object.airportBound || !object.landable ||
            !this.rules.general?.padAircraft?.includes(object.name) || !object.dock?.length ||
            object.carryall || object.spawned || object.spawns || object.missileSpawn ||
            object.balloonHover || object.passengers || object.operatorAny || object.operator?.length ||
            object.deployer || object.deployFire || object.deploysInto || object.undeploysInto ||
            object.teleporter || object.slaved || object.canDisguise || object.poweredUnit ||
            object.aresCustomMissile || object.aresChronoPrison || object.aresAttachEffect ||
            object.ares?.poweredBy?.providers?.length || object.builtAt?.length) return false;
        // A mismatched/custom airport route remains under the previous cap.
        // Require named ordinary physical providers, not a free pad: the
        // existing dock ownership/capacity check remains authoritative even
        // when every dock is occupied.
        const airports = [...(this.player.buildings ?? [])].filter(building =>
            building.helipadTrait || building.factoryTrait?.type === FactoryType.AircraftType);
        return airports.length > 0 && airports.every(building =>
            building.helipadTrait && building.factoryTrait?.type === FactoryType.AircraftType &&
            building.dockTrait && building.rules?.numberOfDocks > 0 &&
            !building.rules?.naval && !building.rules?.aresBuilding?.factoryExplicitOnly &&
            object.dock.includes(building.name));
    }
    /**
     * Pinned Phobos single aggregate branch, selected ordinary human land
     * production only. Explicit mixed NPatch, special routes, ambiguous or
     * unsupported definitions keep their previous policy. A listed type
     * contributes its factor without inheriting the author's group cap.
     */
    private getPhobosAggregateGroup(object: any): PhobosResolvedAggregateGroup | undefined {
        if (!isSelectedPhobosBuildLimitGroup(this.rules, this.player) ||
            !object?.phobosBuildLimitGroup) return undefined;
        const group = this.resolvePhobosAggregateGroup(object);
        if (!group) return undefined;
        const primary = this.getPrimaryFactory(FactoryType.UnitType);
        if (!primary || primary.owner !== this.player || primary.rules?.naval || primary.isDestroyed || primary.isDisposed ||
            primary.factoryTrait?.type !== FactoryType.UnitType || primary.factoryTrait?.isCloningVats ||
            [...(this.player.buildings ?? [])].some(building => building.rules?.aresBuilding?.cloningFacility || building.rules?.cloning)) return undefined;
        for (const member of group.members.keys()) {
            if (this.usesAresFactoryRouting(member) || this.hasReverseEngineeredPlan(member) || this.hasSecretLabPlan(member)) return undefined;
        }
        return group;
    }
    private resolvePhobosAggregateGroup(object: any): PhobosResolvedAggregateGroup | undefined {
        this.phobosResolvedGroups ??= new Map();
        if (this.phobosResolvedGroups.has(object)) return this.phobosResolvedGroups.get(object) ?? undefined;
        const build = (): PhobosResolvedAggregateGroup | undefined => {
            const raw = object.phobosBuildLimitGroup;
            if (!isOrdinaryPhobosGroupVehicle(object)) return undefined;
            if (!this.phobosGroupTypes) {
                this.phobosGroupTypes = new Map();
                // Case-insensitive canonical type IDs must be unambiguous
                // even if an author reuses one in a different techno category.
                for (const types of [this.rules.vehicleRules, this.rules.buildingRules, this.rules.infantryRules, this.rules.aircraftRules]) {
                    for (const candidate of types?.values() ?? []) {
                        const name = String(candidate.name).toUpperCase();
                        this.phobosGroupTypes.set(name, this.phobosGroupTypes.has(name) ? null : candidate);
                    }
                }
            }
            const members = new Map<any, number>();
            for (const name of raw.memberNames) {
                const member = this.phobosGroupTypes.get(name);
                if (!member || !isOrdinaryPhobosGroupVehicle(member) || this.getBuildLimitFamily(member).length !== 1 ||
                    member.phobosBuildLimitGroupFactor === undefined) return undefined;
                members.set(member, member.phobosBuildLimitGroupFactor);
            }
            const factor = members.get(object);
            return factor === undefined ? undefined : { limit: raw.limit, factor, members };
        };
        const group = build();
        this.phobosResolvedGroups.set(object, group ?? null);
        return group;
    }
    private getPhobosAggregateWeight(group: PhobosResolvedAggregateGroup, includeQueue: boolean): number {
        let weight = 0;
        for (const unit of this.player.getOwnedObjectsByType(ObjectType.Vehicle, true)) {
            const factor = group.members.get(unit.rules);
            if (factor !== undefined && unit.owner === this.player && !unit.isDestroyed && !unit.isDisposed) weight += factor;
        }
        if (includeQueue) {
            // The native factory's active object already counts as owned and
            // is subtracted from QueuedNum. Here unmaterialized tickets are
            // not world objects; actual materialized deliveries shift the
            // queue, so count each real ticket exactly once at turn boundaries.
            for (const item of this.getQueue(QueueType.Vehicles).getAll()) {
                weight += (group.members.get(item.rules) ?? 0) * item.quantity;
            }
        }
        return Number.isSafeInteger(weight) ? weight : Number.POSITIVE_INFINITY;
    }
    /** Existing owned constraint and admission reservation are distinct:
     * availability/rechecks never reject a ticket by counting itself twice. */
    getPhobosBuildLimitGroupBudget(object: any, includeQueue: boolean = true): number | undefined {
        const group = this.getPhobosAggregateGroup(object);
        if (!group) return undefined;
        return Math.max(0, Math.floor((group.limit - this.getPhobosAggregateWeight(group, includeQueue)) / group.factor));
    }
    /**
     * Ownership can fill a group after a ticket was admitted. Trim excess
     * unmaterialized tickets from the tail before payment or Ready delivery.
     * This never removes a real object. Refund only the actual spent amount
     * when the paid front itself is canceled (the ordinary queue semantics).
     * Tail-first stable order intentionally makes no native cameo-timing claim.
     */
    recheckPhobosBuildLimitGroups(queue: ProductionQueue): void {
        if (!isSelectedPhobosBuildLimitGroup(this.rules, this.player) ||
            queue.type !== QueueType.Vehicles || !queue.currentSize) return;
        const checked = new Set<any>();
        for (const item of queue.getAll().reverse()) {
            const object = item.rules;
            if (checked.has(object)) continue;
            checked.add(object);
            const group = this.getPhobosAggregateGroup(object);
            if (!group) continue;
            const excess = this.getPhobosAggregateWeight(group, true) - group.limit;
            if (excess <= 0) continue;
            const quantity = queue.find(object).reduce((sum, entry) => sum + entry.quantity, 0);
            const remove = Math.min(quantity, Math.ceil(excess / group.factor));
            if (remove <= 0) continue;
            const first = queue.getFirst();
            const spent = first?.creditsSpent ?? 0;
            queue.pop(object, remove);
            if (first && !queue.getAll().includes(first)) this.player.credits += spent;
        }
    }
    /** The public incoming owned-now and unique-record behavior is
     * separate from the private Vehicle aggregate. Building members may be
     * unbuildable; only a candidate must have an ordinary paid queue route. */
    private isPhobosOwnedGroupMemberRoute(object: any): boolean {
        return this.getBuildLimitFamily(object).length === 1 &&
            !this.usesAresFactoryRouting(object) && !this.hasReverseEngineeredPlan(object) &&
            !this.hasSecretLabPlan(object);
    }
    private isPhobosOwnedGroupCandidate(object: any): boolean {
        if (!isSelectedPhobosBuildLimitGroup(this.rules, this.player) ||
            !object?.ini?.getString("BuildLimitGroup.Types").trim() ||
            !isOrdinaryPhobosOwnedGroupMember(object)) return false;
        const queueType = this.getQueueTypeForObject(object);
        if (queueType !== QueueType.Infantry && queueType !== QueueType.Structures) return false;
        const factoryType = this.getFactoryTypeForQueueType(queueType);
        const primary = this.getPrimaryFactory(factoryType);
        return !!primary && primary.owner === this.player && !primary.rules?.naval &&
            !primary.isDestroyed && !primary.isDisposed &&
            primary.factoryTrait?.type === factoryType && !primary.factoryTrait?.isCloningVats &&
            !primary.rules?.aresBuilding?.factoryExplicitOnly &&
            ![...(this.player.buildings ?? [])].some(building =>
                building.rules?.aresBuilding?.cloningFacility || building.rules?.cloning);
    }
    /** Only the incoming Infantry/Structures candidate category can reach
     * this path. An undefined private Vehicle budget is never a fallback. */
    private hasReachedPhobosOwnedGroupLimit(object: any): boolean {
        return this.isPhobosOwnedGroupCandidate(object) &&
            phobosOwnedBuildLimitReached(object, this.player, this.rules,
                member => this.isPhobosOwnedGroupMemberRoute(member));
    }
    getPhobosOwnedGroupQueueExcess(
        object: any, queue: ProductionQueue, pendingAtPassStart: readonly { rules: any }[],
    ): number {
        if (!this.isPhobosOwnedGroupCandidate(object) ||
            queue.type !== this.getQueueTypeForObject(object)) return 0;
        return phobosOwnedGroupQueueExcess(object, this.player, this.rules, queue, pendingAtPassStart,
            member => this.isPhobosOwnedGroupMemberRoute(member));
    }
    private hasReachedBuildLimit(object: any): boolean {
        const groupBudget = this.getPhobosBuildLimitGroupBudget(object, false);
        if (groupBudget !== undefined && groupBudget <= 0) return true;
        const selectedBudget = this.getNpatchAiOrdinaryBuildLimitBudget(object);
        if (selectedBudget !== undefined) return selectedBudget <= 0;
        const limit = object?.buildLimit;
        if (!Number.isFinite(limit)) return false;
        if (limit === 0) {
            // Incoming strict #169 fallback: the serial paid-order path
            // already rejects zero, including outside the selected F04 route.
            return !this.player.isAi || (this.rules?.npatchEdition === "extended-169" &&
                this.rules.general?.npatchEnableAIBuildLimitation === true);
        }
        const count = limit < 0
            ? this.player.getLimitedUnitsBuilt?.(object.name) ?? 0
            : this.player.getBuildLimitCount?.(object) ??
                (this.player.getOwnedObjectsByType?.(object.type, true) ?? [])
                    .filter((owned: any) => owned.name === object.name).length;
        return count >= Math.abs(limit);
    }
    isAvailableForProduction(object: any): boolean {
        if (this.hasReachedPhobosOwnedGroupLimit(object)) return false;
        if (isBuildingUpgrade(object) && ![...(this.player.buildings ?? [])].some(host=>
            host.owner === this.player && host.aresUpgradeTrait?.canInstall(object))) return false;
        if (!this.productionEnabled) {
            return false;
        }
        // Antares RequirementsMet checks a real factory before testing
        // FactoryOwners. Gathered or live plans satisfy the country gate,
        // not the separate category/owner/explicit-factory requirement.
        if (object.type !== ObjectType.Building &&
            ((object.factoryOwners?.length ?? 0) || (object.factoryOwnersForbidden?.length ?? 0)) &&
            !this.hasActualFactoryForPlans(object)) return false;
        const reverseEngineered = this.hasReverseEngineeredPlan(object);
        const prerequisiteOverride = !reverseEngineered && this.hasPrerequisiteOverride(object);
        const bypassOrdinaryRequirements = reverseEngineered || prerequisiteOverride;
        const override = this.rules?.getObjectTechLevelOverride?.(object);
        const effectiveTechLevel = override ?? object.techLevel;
        const techLevelAvailable = override === -1
            ? false
            : bypassOrdinaryRequirements || (effectiveTechLevel !== -1 && effectiveTechLevel <= this.maxTechLevel);
        const ordinary = ((bypassOrdinaryRequirements || object.isAvailableTo(this.player.country)) &&
            techLevelAvailable &&
            !this.hasReachedBuildLimit(object) &&
            !(object.superWeapon &&
                this.rules.getSuperWeapon(object.superWeapon).disableableFromShell &&
                !this.gameOpts.superWeapons) &&
            this.hasFactoryFor(object) &&
            // An override cannot conjure a production facility into existence.
            // Preserve the engine's existing owner, naval and explicit-only restrictions.
            (!prerequisiteOverride || object.type === ObjectType.Building || this.hasOverrideCategoryFactory(object)) &&
            (reverseEngineered ? this.meetsReverseEngineeredPrerequisites(object) : this.meetsPrerequisites(object, prerequisiteOverride)) &&
            (bypassOrdinaryRequirements || this.meetsStolenTech(object)));
        if (ordinary) return true;
        // A live lab is a production-plan override, not a second production
        // queue. Keep physical category/owner/BuiltAt factories, negative and
        // theater requirements, numbered stolen tech, build limit and explicit
        // map/shell vetoes. A lab never invents a factory or produces for free.
        return this.hasSecretLabPlan(object) && !!object.owner?.length && override!==-1 &&
            !this.hasReachedBuildLimit(object) &&
            !(object.superWeapon && this.rules.getSuperWeapon(object.superWeapon).disableableFromShell && !this.gameOpts.superWeapons) &&
            this.hasActualFactoryForPlans(object) && this.meetsSecretLabPrerequisites(object);
    }
    hasSecretLabPlan(object:any):boolean {
        return [...(this.player.buildings??[])].some((lab:any)=>lab.owner===this.player&&lab.isSpawned&&!lab.isDestroyed&&!lab.isDisposed&&
            lab.buildStatus!==BuildStatus.BuildDown&&lab.aresSecretLabPlanTrait?.provides(object));
    }
    private meetsSecretLabPrerequisites(object:any):boolean {
        return evaluateAresPrerequisiteRules({alternativeLists:[[]],negative:object.negativePrerequisite??[],requiredTheaters:object.requiredTheaters??[],
            stolenTechs:object.stolenTechs??[],factoryOwners:[],factoryOwnersForbidden:[]},this.getPrerequisiteContext());
    }
    /** Eligibility uses the modeled RequirementsMet gates, not the transient
     * queue's build limit/payment or missing positive prerequisite list. */
    isSecretLabPlanCandidate(object:any):boolean {
        if(!object?.owner?.length)return false;
        if(object.type!==ObjectType.Building&&!this.hasActualFactoryForPlans(object))return true;
        if(!this.meetsReverseEngineeredPrerequisites(object))return true;
        if(this.hasReverseEngineeredPlan(object))return false;
        if(!this.meetsSecretLabPrerequisites(object))return true;
        if(this.hasPrerequisiteOverride(object)||this.hasSecretLabPlan(object))return false;
        const techLevel=this.rules?.getObjectTechLevelOverride?.(object)??object.techLevel;
        return (!this.player.isAi&&techLevel===-1)||!this.meetsStolenTech(object)||!object.isAvailableTo(this.player.country)||!this.hasFactoryFor(object)||
            !!(object.superWeapon&&this.rules.getSuperWeapon(object.superWeapon).disableableFromShell&&!this.gameOpts.superWeapons)||techLevel>this.maxTechLevel;
    }
    getAvailableObjects(): any[] {
        return this.allAvailableObjects.filter(obj => this.isAvailableForProduction(obj));
    }
    /** Conservative read-only quote for the one prospective ordinary naval
     * facility. Only the hypothetical positive prerequisite is added; no
     * player building, plan, tech level, availability or queue is changed.
     * The normal live availability/primary factory still decides actual
     * paid ship admission after the real yard stands. */
    canOfferOrdinaryNavalAiShipAfterYard(object: any, yard: any): boolean {
        if (!this.productionEnabled || !this.allAvailableObjects.includes(object) ||
            object.type !== ObjectType.Vehicle || !object.naval || yard?.factory !== FactoryType.NavalUnitType ||
            this.usesAresFactoryRouting(object) || this.hasReverseEngineeredPlan(object) || this.hasSecretLabPlan(object) ||
            this.hasPrerequisiteOverride(object) || object.superWeapon ||
            !object.isAvailableTo(this.player.country) || !this.meetsStolenTech(object) ||
            this.hasReachedBuildLimit(object) || object.buildLimit === 0) return false;
        const tech = this.rules?.getObjectTechLevelOverride?.(object) ?? object.techLevel;
        if (!Number.isFinite(tech) || tech < 0 || tech > this.maxTechLevel) return false;
        const owners = (object.owner ?? []).map((name:string)=>name.trim().toLowerCase());
        if (owners.length && !(yard.owner ?? []).some((name:string)=>owners.includes(name.trim().toLowerCase()))) return false;
        const context=this.getPrerequisiteContext();
        return evaluateAresPrerequisiteRules({
            alternativeLists:object.prerequisiteLists ?? [object.prerequisite ?? []],
            negative:object.negativePrerequisite ?? [],
            requiredTheaters:object.requiredTheaters ?? [],
            stolenTechs:object.stolenTechs ?? [],
            factoryOwners:object.factoryOwners ?? [],
            factoryOwnersForbidden:object.factoryOwnersForbidden ?? [],
        }, {...context,ownedObjectNames:[...context.ownedObjectNames,yard.name]});
    }
    private builtAtNames(object: any): string[] {
        return (object?.builtAt ?? []).map((name: string) => name.trim().toLocaleLowerCase("en-US"))
            .filter((name: string) => name && name !== "<none>");
    }
    /** An authored list is exclusive, even at ordinary factories.
     * An empty list allows ordinary factories but never explicit-only ones. */
    private isAresExplicitOnlyFactoryAllowed(building: any, builtAt: string[]): boolean {
        return builtAt.length
            ? builtAt.includes(building.name.trim().toLocaleLowerCase("en-US"))
            : !building?.rules?.aresBuilding?.factoryExplicitOnly;
    }
    private factoryMatchesCategory(building: any, object: any): boolean {
        const type = this.getFactoryTypeFor(object);
        return (!building.factoryTrait?.isCloningVats || building.rules?.factory === type) &&
            (building.factoryTrait?.type === type || building.rules?.factory === type) &&
            (type !== FactoryType.UnitType || !!building.rules?.naval === !!object.naval);
    }
    usesAresFactoryRouting(object: any): boolean {
        return [ObjectType.Infantry, ObjectType.Vehicle].includes(object?.type) &&
            (this.builtAtNames(object).length > 0 || [...(this.player.buildings ?? [])].some(building =>
                this.factoryMatchesCategory(building, object) && building.rules?.aresBuilding?.factoryExplicitOnly));
    }
    private eligibleRoutedFactories(object: any): any[] {
        const owners = (object.owner ?? []).map((name: string) => name.trim().toLowerCase());
        const builtAt = this.builtAtNames(object);
        return [...(this.player.buildings ?? [])].filter((building: any) =>
            !building.isDestroyed && !building.isDisposed && building.isSpawned !== false &&
            building.buildStatus !== BuildStatus.BuildDown &&
            this.factoryMatchesCategory(building, object) &&
            (!owners.length || (building.rules.owner ?? []).some((name: string) => owners.includes(name.trim().toLowerCase()))) &&
            this.isAresExplicitOnlyFactoryAllowed(building, builtAt));
    }
    private operationalRoutedFactories(object: any): any[] {
        return this.eligibleRoutedFactories(object).filter(building =>
            building.buildStatus === BuildStatus.Ready &&
            !building.warpedOutTrait?.isActive?.() && building.poweredTrait?.isPoweredOn?.() !== false &&
            isAresEmpOperational(building));
    }
    /** Choose only a ready, idle permitted facility. Never change the user's
     * selected primary when an individual ticket needs an alternate exit. */
    getAresRoutedFactory(object: any): any | undefined {
        const eligible = this.operationalRoutedFactories(object).filter(building =>
            building.factoryTrait?.status === FactoryStatus.Idle);
        const primary = this.getPrimaryFactory(this.getFactoryTypeFor(object));
        return eligible.includes(primary) ? primary : eligible.sort((a,b) => a.id - b.id)[0];
    }
    private hasActualFactoryForPlans(object: any): boolean {
        const owners = (object.owner ?? []).map((name: string) => name.trim().toLowerCase());
        const builtAt = this.builtAtNames(object);
        return [...(this.player.buildings ?? [])].some((building: any) =>
            !building.isDestroyed && !building.isDisposed && building.isSpawned !== false &&
            building.buildStatus !== BuildStatus.BuildDown && this.factoryMatchesCategory(building, object) &&
            (!owners.length || (building.rules?.owner ?? []).some((name: string) => owners.includes(name.trim().toLowerCase()))) &&
            this.isAresExplicitOnlyFactoryAllowed(building,builtAt));
    }
    hasFactoryFor(object: any): boolean {
        // Plans may satisfy ownership requirements but cannot invent an
        // actual facility named by BuiltAt or accept an explicit-only one.
        if (this.usesAresFactoryRouting(object) && !this.eligibleRoutedFactories(object).length) return false;
        const objectOwners = object.owner ?? [];
        const factoryOwners = object.factoryOwners ?? [];
        const factoryOwnersForbidden = object.factoryOwnersForbidden ?? [];
        // Antares `Factory.ExplicitOnly`: a factory that opts in only builds
        // the types that name it in their `BuiltAt` list. Every other factory
        // of the same category still builds the type, so the check only
        // rejects a candidate factory, never the whole category.
        const builtAt = this.builtAtNames(object);
        if (objectOwners.length || factoryOwners.length || factoryOwnersForbidden.length) {
            const factoryType = this.getFactoryTypeFor(object);
            const ownedBuildings = Array.from(this.player.buildings);
            const canUseObjectOwner = (ownerId: string | undefined): boolean =>
                objectOwners.length === 0 || (!!ownerId && objectOwners.some((objectOwner: string) =>
                    ownerId.trim().toLocaleLowerCase("en-US") === objectOwner.trim().toLocaleLowerCase("en-US")));
            const factoryOwnerId = (building: any): string | undefined =>
                // An old checkpoint that lost the original country explicitly stores null.
                // Never award a captured foreign factory the current holder's plans by guess.
                building.initialFactoryOwnerId === null ? undefined :
                    building.initialFactoryOwnerId ?? building.owner?.country?.id ?? building.owner?.country?.name;
            const hasFactory = ownedBuildings.some((building: any) => {
                const ownerId = factoryOwnerId(building);
                return (!building.factoryTrait?.isCloningVats || building.rules?.factory === factoryType) &&
                    building.factoryTrait?.type === factoryType &&
                    (factoryType !== FactoryType.UnitType || building.rules.naval === object.naval) &&
                    (objectOwners.length === 0 ||
                        !!(building.rules.owner ?? []).find((owner: string) =>
                            objectOwners.some((objectOwner: string) => owner.toLowerCase() === objectOwner.toLowerCase()))) &&
                    isFactoryOwnerAllowed(ownerId, factoryOwners, factoryOwnersForbidden) &&
                    this.isAresExplicitOnlyFactoryAllowed(building, builtAt);
            });
            if (hasFactory) return true;

            // Ares allows a BuildingType with HasAllPlans to satisfy the
            // FactoryOwners requirement for every factory type while it is
            // held. Permanent plans are retained separately after capture.
            const allPlanOwners = new Set<string>(this.permanentFactoryOwnerPlans ?? []);
            ownedBuildings
                .filter((building: any) => building.rules.factoryOwnersHasAllPlans)
                .map(factoryOwnerId)
                .filter((ownerId): ownerId is string => !!ownerId)
                .forEach((ownerId) => allPlanOwners.add(ownerId));
            return [...allPlanOwners].some((ownerId) =>
                canUseObjectOwner(ownerId) &&
                isFactoryOwnerAllowed(ownerId, factoryOwners, factoryOwnersForbidden));
        }
        // Without an owner restriction the category itself provides the
        // factory, but an explicit-only factory still refuses a type that
        // does not name it.
        const factoryType = this.getFactoryTypeFor(object);
        const ownedBuildings = Array.from(this.player.buildings ?? []);
        const hasCategoryFactory = ownedBuildings.some((building: any) =>
            (!building.factoryTrait?.isCloningVats || building.rules?.factory === factoryType) &&
            (building.factoryTrait?.type === factoryType || building.rules?.factory === factoryType) &&
            (factoryType !== FactoryType.UnitType || building.rules.naval === object.naval) &&
            this.isAresExplicitOnlyFactoryAllowed(building, builtAt));
        if (hasCategoryFactory) {
            return true;
        }
        return !ownedBuildings.some((building: any) =>
            building?.rules?.aresBuilding?.factoryExplicitOnly &&
            (building.factoryTrait?.type === factoryType || building.rules?.factory === factoryType));
    }
    meetsStolenTech(object: any): boolean {
        // stolenTech stores raw AIBasePlanningSide indices from the infiltrated
        // battle lab (AgentTrait): 0/1 coincide with SideType.GDI/Nod, but YR's
        // third side (YATECH) is index 2 — NOT SideType.Yuri. Without the third
        // check, YR's Psi Commando (PTROOP, RequiresStolenThirdTech=yes) leaks
        // into every barracks at tech 9.
        const THIRD_SIDE_TECH = 2;
        return (!object.requiresStolenAlliedTech || this.hasStolenTech(SideType.GDI)) &&
            (!object.requiresStolenSovietTech || this.hasStolenTech(SideType.Nod)) &&
            (!object.requiresStolenThirdTech || this.hasStolenTech(THIRD_SIDE_TECH));
    }
    getFactoryTypeFor(object: any): FactoryType {
        if (object.type === ObjectType.Building)
            return FactoryType.BuildingType;
        if (object.type === ObjectType.Infantry)
            return FactoryType.InfantryType;
        if (object.type === ObjectType.Aircraft)
            return FactoryType.AircraftType;
        return object.naval ? FactoryType.NavalUnitType : FactoryType.UnitType;
    }
    private getPrerequisiteContext() {
        const ownedObjects = typeof this.player.getOwnedObjects === "function"
            ? this.player.getOwnedObjects()
            : Array.from(this.player.buildings);
        return {
            ownedObjectNames: ownedObjects.flatMap((owned: any) => [owned.name,
                ...(!owned.isDestroyed && !owned.isDisposed && owned.isSpawned !== false
                    ? (owned.aresUpgradeTrait?.getInstalledNames() ?? []) : [])]),
            genericGroups: this.rules.general.genericPrerequisites,
            genericAlternates: this.rules.general.genericPrerequisiteAlternates,
            stolenTechs: this.stolenTech,
            theater: this.theater,
        };
    }
    private hasOverrideCategoryFactory(object: any): boolean {
        const factoryType = this.getFactoryTypeFor(object);
        const builtAt = this.builtAtNames(object);
        return Array.from(this.player.buildings ?? []).some((building: any) =>
            (!building.factoryTrait?.isCloningVats || building.rules?.factory === factoryType) &&
            (building.factoryTrait?.type === factoryType || building.rules?.factory === factoryType) &&
            (factoryType !== FactoryType.UnitType || building.rules?.naval === object.naval) &&
            this.isAresExplicitOnlyFactoryAllowed(building, builtAt));
    }
    private hasPrerequisiteOverride(object: any): boolean {
        const overrides: string[] = (object.prerequisiteOverride ?? [])
            .map((token: string) => token.trim())
            .filter((token: string) => token && token.toLowerCase() !== "none");
        if (!overrides.length) return false;
        // Ares/Antares RequirementsMet checks HouseOwnsAny, not HouseOwnsAll,
        // after the numbered stolen-tech, negative and theater restrictions.
        return evaluateAresPrerequisiteRules({
            alternativeLists: overrides.map(token => [token]),
            negative: object.negativePrerequisite ?? [],
            requiredTheaters: object.requiredTheaters ?? [],
            stolenTechs: object.stolenTechs ?? [],
            factoryOwners: [],
            factoryOwnersForbidden: [],
        }, this.getPrerequisiteContext());
    }
    meetsPrerequisites(object: any, prerequisiteOverride = this.hasPrerequisiteOverride(object)): boolean {
        if (prerequisiteOverride) return true;
        const alternativeLists = object.prerequisiteLists ?? [object.prerequisite ?? []];
        return evaluateAresPrerequisiteRules({
            alternativeLists,
            negative: object.negativePrerequisite ?? [],
            requiredTheaters: object.requiredTheaters ?? [],
            stolenTechs: object.stolenTechs ?? [],
            factoryOwners: object.factoryOwners ?? [],
            factoryOwnersForbidden: object.factoryOwnersForbidden ?? [],
        }, this.getPrerequisiteContext());
    }
    /**
     * A reverse-engineered plan keeps only the restrictions documented by
     * Ares: negative prerequisites and required theaters. Positive
     * prerequisites, house/tech-level gates, and stolen-tech requirements are
     * deliberately bypassed; factory/naval checks remain in hasFactoryFor().
     */
    meetsReverseEngineeredPrerequisites(object: any): boolean {
        const ownedObjects = typeof this.player.getOwnedObjects === "function"
            ? this.player.getOwnedObjects()
            : Array.from(this.player.buildings);
        return evaluateAresPrerequisiteRules({
            alternativeLists: [[]],
            negative: object.negativePrerequisite ?? [],
            requiredTheaters: object.requiredTheaters ?? [],
            stolenTechs: [],
            factoryOwners: [],
            factoryOwnersForbidden: [],
        }, {
            ownedObjectNames: ownedObjects.flatMap((owned: any) => [owned.name,
                ...(!owned.isDestroyed && !owned.isDisposed && owned.isSpawned !== false
                    ? (owned.aresUpgradeTrait?.getInstalledNames() ?? []) : [])]),
            genericGroups: this.rules.general.genericPrerequisites,
            genericAlternates: this.rules.general.genericPrerequisiteAlternates,
            stolenTechs: this.stolenTech,
            theater: this.theater,
        });
    }
    getPrimaryFactory(type: FactoryType): any {
        return this.primaryFactories.get(type);
    }
    /**
     * Rebuilds the world-derived factory counts after a full-world restore.
     *
     * Counts are projections of the player's currently owned factory
     * buildings. Primary selection is different: DeployOrder can explicitly
     * change it, so restoreDeterministicState rebinds its canonical object IDs
     * separately after this count rebuild. When no explicit selection exists,
     * the first stable factory ID is the deterministic fallback.
     */
    rebuildFactoryDerivedState(buildings: Iterable<any> = this.player?.buildings ?? []): void {
        const previousPrimaries = this.primaryFactories ?? new Map<FactoryType, any>();
        const factories = [...buildings]
            .map((building, order) => ({ building, order, type: building?.rules?.factory }))
            .filter(({ type }) => isFactoryType(type) && type !== FactoryType.None)
            .sort(compareFactoryBuildings);
        const counts = new Map<FactoryType, number>();
        const primaries = new Map<FactoryType, any>();
        for (const { building, type } of factories) {
            counts.set(type, (counts.get(type) ?? 0) + 1);
            if (!primaries.has(type)) {
                const previous = previousPrimaries.get(type);
                primaries.set(type, factories.some(candidate =>
                    candidate.type === type && candidate.building === previous) ? previous : building);
            }
        }
        this.factoryCounts = counts;
        this.primaryFactories = primaries;
    }
    setPrimaryFactory(building: any) {
        if (building.rules.factory) {
            this.primaryFactories.set(building.rules.factory, building);
        }
    }
    isPrimaryFactory(building: any): boolean {
        return this.getPrimaryFactory(building.rules.factory) === building;
    }
    incrementFactoryCount(type: FactoryType) {
        this.factoryCounts.set(type, (this.factoryCounts.get(type) ?? 0) + 1);
    }
    decrementFactoryCount(type: FactoryType) {
        if (!this.factoryCounts.get(type)) {
            throw new Error(`Can't decrement factory count ${FactoryType[type]}. Already 0`);
        }
        this.factoryCounts.set(type, this.factoryCounts.get(type)! - 1);
    }
    getFactoryCount(type: FactoryType): number {
        return this.factoryCounts.get(type) ?? 0;
    }
    /**
     * Ares pauses queue progress when all factories serving that queue are
     * EMP-disabled. The count-only fallback preserves headless tests that
     * register factories without materializing Building objects.
     */
    hasOperationalFactory(type: FactoryType, object?: any): boolean {
        if (object && this.usesAresFactoryRouting(object)) return this.operationalRoutedFactories(object).length > 0;
        const buildings = [...(this.player.buildings ?? [])]
            .filter((building: any) =>
                (!building.factoryTrait?.isCloningVats || building.rules?.factory === type) &&
                (building.factoryTrait?.type === type || building.rules?.factory === type));
        if (!buildings.length) {
            return this.getFactoryCount(type) > 0;
        }
        return buildings.some((building: any) => isAresEmpOperational(building));
    }
    crownPrimaryFactoryHeir(type: FactoryType) {
        const heir = Array.from(this.player.buildings).find((building: any) => building.rules.factory === type);
        if (heir) {
            this.primaryFactories.set(type, heir);
        }
        else {
            this.primaryFactories.delete(type);
        }
    }
    hasAnyFactory(): boolean {
        return this.primaryFactories.size > 0;
    }
    addVeteranType(type: FactoryType) {
        if (!isVeteranFactoryType(type)) {
            throw new RangeError(`Invalid veteran factory type ${String(type)}`);
        }
        this.veteranTypes.add(type);
    }
    hasVeteranType(type: FactoryType): boolean {
        return this.veteranTypes?.has(type) ?? false;
    }
    addRevealedFactory(objectId: number): void {
        if (!Number.isSafeInteger(objectId) || objectId < 0) {
            throw new RangeError(`Invalid revealed factory object ID ${String(objectId)}`);
        }
        this.revealedFactoryObjectIds ??= new Set();
        this.revealedFactoryObjectIds.add(objectId);
    }
    removeRevealedFactory(objectId: number): void {
        this.revealedFactoryObjectIds?.delete(objectId);
    }
    hasRevealedFactory(objectId: number): boolean {
        return this.revealedFactoryObjectIds?.has(objectId) ?? false;
    }
    getRevealedFactoryObjectIds(): number[] {
        return [...(this.revealedFactoryObjectIds ?? [])].sort((a, b) => a - b);
    }
    private hasStolenTech(value: number | SideId): boolean {
        if (typeof value === "number") {
            return this.stolenTech.has(value) || this.stolenTech.has(String(value));
        }
        const normalized = value.trim().toLocaleLowerCase("en-US");
        return [...this.stolenTech].some((entry) =>
            typeof entry === "string" && entry.trim().toLocaleLowerCase("en-US") === normalized,
        );
    }
    addStolenTech(type: number | SideId) {
        this.stolenTech.add(type);
    }
    addReverseEngineeredPlan(typeName: string): boolean {
        const normalized = typeName.trim();
        if (!normalized || this.hasReverseEngineeredPlan(normalized)) {
            return false;
        }
        this.reverseEngineeredPlans.add(normalized);
        return true;
    }
    hasReverseEngineeredPlan(objectOrName: any): boolean {
        const name = typeof objectOrName === "string" ? objectOrName : objectOrName?.name;
        if (!name) {
            return false;
        }
        const normalized = name.trim().toLocaleLowerCase("en-US");
        return [...(this.reverseEngineeredPlans ?? [])].some((plan) =>
            plan.trim().toLocaleLowerCase("en-US") === normalized);
    }
    clearReverseEngineeredPlans(): boolean {
        const hadPlans = this.reverseEngineeredPlans.size > 0;
        this.reverseEngineeredPlans.clear();
        return hadPlans;
    }
    getReverseEngineeredPlans(): string[] {
        return [...this.reverseEngineeredPlans];
    }
    addPermanentFactoryOwnerPlans(countryId: string | undefined): void {
        if (countryId?.trim()) {
            this.permanentFactoryOwnerPlans.add(countryId.trim());
        }
    }
    /**
     * Returns the Ares-owned portion of production state in a versioned form.
     * Antares serializes gathered factory plans with house state; keeping this
     * boundary on Production lets the future full-game snapshot codec restore
     * it without serializing live building objects or registry instances.
     */
    serializeState(): AresProductionExtensionState {
        return serializeAresProductionExtensionState({
            stolenTech: this.stolenTech ?? [],
            permanentFactoryOwnerPlans: this.permanentFactoryOwnerPlans ?? [],
            reverseEngineeredPlans: this.reverseEngineeredPlans ?? [],
        });
    }

    /** Complete canonical production state, including ordered queue progress. */
    captureState(): ProductionState {
        return {
            version: PRODUCTION_STATE_VERSION,
            extension: this.serializeState(),
            buildSpeedModifier: this.buildSpeedModifier,
            productionEnabled: this.productionEnabled,
            veteranFactoryTypes: this.getVeteranFactoryTypes(),
            primaryFactoryObjectIds: this.getPrimaryFactoryStates(),
            revealedFactoryObjectIds: this.getRevealedFactoryObjectIds(),
            queues: this.getAllQueues()
                .slice()
                .sort((a, b) => a.type - b.type)
                .map(queue => queue.captureState()),
        };
    }

    /**
     * Transactional full production restore. Every queue and extension set is
     * prepared before any live queue or Ares collection is changed.
     */
    restoreDeterministicState(state: unknown, context: ProductionRestoreContext = {}): void {
        const plan = this.prepareRestoreState(state, context);
        for (const { queue, plan: queuePlan } of plan.queuePlans) queue.applyRestorePlan(queuePlan);
        this.buildSpeedModifier = plan.buildSpeedModifier;
        this.setProductionEnabled(plan.productionEnabled);
        this.veteranTypes.clear();
        for (const type of plan.veteranFactoryTypes) this.veteranTypes.add(type);
        this.revealedFactoryObjectIds ??= new Set();
        this.revealedFactoryObjectIds.clear();
        for (const objectId of plan.revealedFactoryObjectIds) this.revealedFactoryObjectIds.add(objectId);
        this.replaceExtensionState(plan.extensionTarget);
        this.rebuildFactoryDerivedState();
        for (const [type, factory] of plan.primaryFactories) {
            this.primaryFactories.set(type, factory);
        }
        for (const { queue } of plan.queuePlans) queue.notifyUpdated();
    }

    validateDeterministicState(state: unknown, context: ProductionRestoreContext = {}): void {
        this.prepareRestoreState(state, context);
    }

    private prepareRestoreState(state: unknown, context: ProductionRestoreContext): ProductionRestorePlan {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid production state: expected an object");
        }
        const candidate = state as Record<string, unknown>;
        if (candidate.version !== PRODUCTION_STATE_VERSION &&
            candidate.version !== LEGACY_PRODUCTION_STATE_VERSION) {
            throw new Error(`Unsupported production state version: ${String(candidate.version)}`);
        }
        if (candidate.version === PRODUCTION_STATE_VERSION &&
            !Array.isArray(candidate.revealedFactoryObjectIds)) {
            throw new Error("Invalid production state: revealedFactoryObjectIds must be an array");
        }
        if (!Array.isArray(candidate.queues)) {
            throw new Error("Invalid production state: queues must be an array");
        }
        if (typeof candidate.buildSpeedModifier !== "number" ||
            !Number.isFinite(candidate.buildSpeedModifier) || candidate.buildSpeedModifier < 0) {
            throw new Error("Invalid production state: buildSpeedModifier");
        }
        const productionEnabled = candidate.productionEnabled === undefined
            ? true
            : candidate.productionEnabled;
        if (typeof productionEnabled !== "boolean") {
            throw new Error("Invalid production state: productionEnabled");
        }
        const veteranFactoryTypes = normalizeVeteranFactoryTypes(candidate.veteranFactoryTypes);
        const primaryFactoryStates = normalizePrimaryFactoryStates(candidate.primaryFactoryObjectIds);
        const revealedFactoryObjectIds = normalizeRevealedFactoryObjectIds(
            candidate.version === PRODUCTION_STATE_VERSION
                ? candidate.revealedFactoryObjectIds
                : [],
            context,
            this.player,
        );
        const extensionTarget = {
            stolenTech: new Set<number | SideId>(),
            permanentFactoryOwnerPlans: new Set<string>(),
            reverseEngineeredPlans: new Set<string>(),
        };
        restoreAresProductionExtensionState(extensionTarget, candidate.extension);
        const queueByType = new Map<QueueType, ProductionQueue>();
        for (const queue of this.getAllQueues()) queueByType.set(queue.type, queue);
        const queuePlans: Array<{ queue: ProductionQueue; plan: QueueRestorePlan }> = [];
        const seenTypes = new Set<QueueType>();
        for (const rawQueue of candidate.queues) {
            if (typeof rawQueue !== "object" || rawQueue === null) {
                throw new Error("Invalid production state: queue must be an object");
            }
            const type = (rawQueue as { type?: unknown }).type;
            if (!Number.isSafeInteger(type) || !queueByType.has(type as QueueType)) {
                throw new Error(`Invalid production state: unknown queue type ${String(type)}`);
            }
            if (seenTypes.has(type as QueueType)) {
                throw new Error(`Invalid production state: duplicate queue type ${type}`);
            }
            seenTypes.add(type as QueueType);
            const queue = queueByType.get(type as QueueType)!;
            const queuePlan = queue.prepareRestoreState(rawQueue, {
                ...context,
                resolveRules: context.resolveRules ?? ((name) => this.resolveRulesForQueue(type as QueueType, name)),
            });
            queuePlans.push({ queue, plan: queuePlan });
        }
        if (seenTypes.size !== queueByType.size) {
            throw new Error("Invalid production state: queue set is incomplete");
        }
        const primaryFactories = new Map<FactoryType, any>();
        for (const entry of primaryFactoryStates) {
            const factory = context.resolveObjectById?.(entry.objectId) ??
                [...(this.player?.buildings ?? [])].find((building: any) => building?.id === entry.objectId);
            if (!factory) {
                throw new Error(`Cannot restore primary factory ${entry.objectId}: unresolved`);
            }
            if (factory.id !== entry.objectId) {
                throw new Error(`Cannot restore primary factory ${entry.objectId}: resolver returned ${String(factory.id)}`);
            }
            if (factory.rules?.factory !== entry.factoryType) {
                throw new Error(`Invalid production state: object ${entry.objectId} is not a ${FactoryType[entry.factoryType]} factory`);
            }
            if (context.strict && !isOwnedByPlayer(this.player, factory)) {
                throw new Error(`Cannot restore primary factory ${entry.objectId}: object is not owned by the restoring player`);
            }
            primaryFactories.set(entry.factoryType, factory);
        }
        return {
            buildSpeedModifier: candidate.buildSpeedModifier as number,
            productionEnabled,
            veteranFactoryTypes,
            revealedFactoryObjectIds,
            extensionTarget,
            queuePlans,
            primaryFactories,
        };
    }
    restoreState(state: unknown): void {
        if (!this.stolenTech) {
            this.stolenTech = new Set();
        }
        if (!this.permanentFactoryOwnerPlans) {
            this.permanentFactoryOwnerPlans = new Set();
        }
        if (!this.reverseEngineeredPlans) {
            this.reverseEngineeredPlans = new Set();
        }
        restoreAresProductionExtensionState({
            stolenTech: this.stolenTech,
            permanentFactoryOwnerPlans: this.permanentFactoryOwnerPlans,
            reverseEngineeredPlans: this.reverseEngineeredPlans,
        }, state);
    }
    /** Hashes all future-affecting production state in stable queue order. */
    getHash(): number {
        const state = this.serializeState();
        const veteranFactoryTypes = this.getVeteranFactoryTypes();
        const stolenTech = state.stolenTechs
            .map(value => `${typeof value === "number" ? "number" : "side"}:${value}`);
        const hashParts: (string | number)[] = [
            "production-extension-state",
            "stolen-tech",
            ...stolenTech,
            "permanent-factory-owner-plans",
            ...state.permanentFactoryOwnerPlans,
            "reverse-engineered-plans",
            ...state.reverseEngineeredPlans,
            "build-speed-modifier",
            this.buildSpeedModifier,
            "production-enabled",
            this.productionEnabled ? 1 : 0,
            "veteran-factory-types",
            veteranFactoryTypes.length,
            ...veteranFactoryTypes,
            "primary-factories",
            this.getPrimaryFactoryStates().length,
            ...this.getPrimaryFactoryStates().flatMap(entry => [entry.factoryType, entry.objectId]),
            "revealed-factories",
            this.getRevealedFactoryObjectIds().length,
            ...this.getRevealedFactoryObjectIds(),
            "queues",
        ];
        // Some extension-only callers construct a prototype-shaped Production
        // with just the Ares sets; keep that narrow compatibility boundary
        // hashable while real productions always carry their queue map.
        for (const queue of (this.queues ? this.getAllQueues() : []).slice().sort((a, b) => a.type - b.type)) {
            hashParts.push(queue.getHash());
        }
        return fnv32aStrings(hashParts);
    }
    debugGetState(): {
        stolenTechs: Array<number | SideId>;
        permanentFactoryOwnerPlans: string[];
        reverseEngineeredPlans: string[];
        revealedFactoryObjectIds: number[];
        productionEnabled: boolean;
    } {
        const state = this.serializeState();
        return {
            stolenTechs: [...state.stolenTechs],
            permanentFactoryOwnerPlans: [...state.permanentFactoryOwnerPlans],
            reverseEngineeredPlans: [...state.reverseEngineeredPlans],
            revealedFactoryObjectIds: this.getRevealedFactoryObjectIds(),
            productionEnabled: this.productionEnabled,
        };
    }
    dispose() {
        this.phobosGroupTypes = undefined;
        this.phobosResolvedGroups = undefined;
        this.queues.clear();
        this.revealedFactoryObjectIds.clear();
        this.stolenTech.clear();
        this.permanentFactoryOwnerPlans.clear();
        this.reverseEngineeredPlans.clear();
        this.player = undefined;
    }

    private replaceExtensionState(state: {
        stolenTech: Set<number | SideId>;
        permanentFactoryOwnerPlans: Set<string>;
        reverseEngineeredPlans: Set<string>;
    }): void {
        this.stolenTech.clear();
        for (const value of state.stolenTech) this.stolenTech.add(value);
        this.permanentFactoryOwnerPlans.clear();
        for (const value of state.permanentFactoryOwnerPlans) this.permanentFactoryOwnerPlans.add(value);
        this.reverseEngineeredPlans.clear();
        for (const value of state.reverseEngineeredPlans) this.reverseEngineeredPlans.add(value);
    }

    private getVeteranFactoryTypes(): FactoryType[] {
        return [...(this.veteranTypes ?? [])]
            .map((type) => {
                if (!isVeteranFactoryType(type)) {
                    throw new Error(`Invalid veteran factory type ${String(type)}`);
                }
                return type;
            })
            .sort((a, b) => a - b);
    }

    private getPrimaryFactoryStates(): ProductionPrimaryFactoryState[] {
        return [...(this.primaryFactories ?? [])]
            .map(([factoryType, factory]) => {
                if (!isFactoryType(factoryType) || factoryType === FactoryType.None) {
                    throw new Error(`Invalid primary factory type ${String(factoryType)}`);
                }
                if (!Number.isSafeInteger(factory?.id) || factory.id < 0) {
                    throw new Error(`Cannot serialize primary factory ${FactoryType[factoryType]} without a valid object id`);
                }
                return { factoryType, objectId: factory.id };
            })
            .sort((a, b) => a.factoryType - b.factoryType);
    }

    private resolveRulesForQueue(type: QueueType, name: string): unknown {
        const objectType = type === QueueType.Structures || type === QueueType.Armory
            ? ObjectType.Building
            : type === QueueType.Infantry
                ? ObjectType.Infantry
                : type === QueueType.Vehicles || type === QueueType.Ships
                    ? ObjectType.Vehicle
                    : ObjectType.Aircraft;
        try {
            return this.rules?.getObject?.(name, objectType);
        }
        catch {
            const rulesMap = objectType === ObjectType.Building
                ? this.rules?.buildingRules
                : objectType === ObjectType.Infantry
                    ? this.rules?.infantryRules
                    : objectType === ObjectType.Vehicle
                        ? this.rules?.vehicleRules
                        : this.rules?.aircraftRules;
            return rulesMap?.get?.(name);
        }
    }
}

function isFactoryType(value: unknown): value is FactoryType {
    return Number.isSafeInteger(value) &&
        (value as number) >= FactoryType.None &&
        (value as number) <= FactoryType.AircraftType;
}

function normalizeVeteranFactoryTypes(value: unknown): FactoryType[] {
    if (!Array.isArray(value)) {
        throw new Error("Invalid production state: veteranFactoryTypes must be an array");
    }
    const types = value.map((entry, index) => {
        if (!isVeteranFactoryType(entry)) {
            throw new Error(`Invalid production state: veteranFactoryTypes[${index}]`);
        }
        return entry;
    });
    if (new Set(types).size !== types.length) {
        throw new Error("Invalid production state: duplicate veteran factory type");
    }
    return types.sort((a, b) => a - b);
}

function isVeteranFactoryType(value: unknown): value is FactoryType {
    return isFactoryType(value) && value !== FactoryType.None;
}

function normalizeRevealedFactoryObjectIds(
    value: unknown,
    context: ProductionRestoreContext,
    player: any,
): number[] {
    if (!Array.isArray(value)) {
        throw new Error("Invalid production state: revealedFactoryObjectIds must be an array");
    }
    const objectIds = value.map((entry, index) => {
        if (!Number.isSafeInteger(entry) || (entry as number) < 0) {
            throw new Error(`Invalid production state: revealedFactoryObjectIds[${index}]`);
        }
        return entry as number;
    });
    if (new Set(objectIds).size !== objectIds.length) {
        throw new Error("Invalid production state: duplicate revealed factory object ID");
    }
    if (context.strict && objectIds.length) {
        if (!context.resolveObjectById) {
            throw new Error("Cannot restore revealed factories: object resolver is unavailable");
        }
        for (const objectId of objectIds) {
            const factory = context.resolveObjectById(objectId);
            if (!factory) {
                throw new Error(`Cannot restore revealed factory ${objectId}: unresolved`);
            }
            if (factory.id !== objectId || !factory.isBuilding?.() || factory.isDestroyed) {
                throw new Error(`Invalid production state: revealed factory ${objectId}`);
            }
            if (factory.owner === player) {
                throw new Error(`Invalid production state: revealed factory ${objectId} is owned by the restoring player`);
            }
        }
    }
    return objectIds.sort((a, b) => a - b);
}

function normalizePrimaryFactoryStates(value: unknown): ProductionPrimaryFactoryState[] {
    if (!Array.isArray(value)) {
        throw new Error("Invalid production state: primaryFactoryObjectIds must be an array");
    }
    const states = value.map((entry, index) => {
        if (typeof entry !== "object" || entry === null) {
            throw new Error(`Invalid production state: primaryFactoryObjectIds[${index}]`);
        }
        const candidate = entry as Record<string, unknown>;
        if (!isFactoryType(candidate.factoryType) || candidate.factoryType === FactoryType.None) {
            throw new Error(`Invalid production state: primaryFactoryObjectIds[${index}].factoryType`);
        }
        if (!Number.isSafeInteger(candidate.objectId) || (candidate.objectId as number) < 0) {
            throw new Error(`Invalid production state: primaryFactoryObjectIds[${index}].objectId`);
        }
        return {
            factoryType: candidate.factoryType,
            objectId: candidate.objectId as number,
        };
    });
    if (new Set(states.map(state => state.factoryType)).size !== states.length) {
        throw new Error("Invalid production state: duplicate primary factory type");
    }
    if (new Set(states.map(state => state.objectId)).size !== states.length) {
        throw new Error("Invalid production state: duplicate primary factory object");
    }
    return states.sort((a, b) => a.factoryType - b.factoryType);
}

function compareFactoryBuildings(
    left: { building: any; order: number; type: FactoryType },
    right: { building: any; order: number; type: FactoryType },
): number {
    const leftId = left.building?.id;
    const rightId = right.building?.id;
    if (Number.isSafeInteger(leftId) && Number.isSafeInteger(rightId) && leftId !== rightId) {
        return leftId - rightId;
    }
    if (Number.isSafeInteger(leftId) !== Number.isSafeInteger(rightId)) {
        return Number.isSafeInteger(leftId) ? -1 : 1;
    }
    const leftName = String(left.building?.name ?? "");
    const rightName = String(right.building?.name ?? "");
    if (leftName < rightName) return -1;
    if (leftName > rightName) return 1;
    if (left.type !== right.type) return left.type - right.type;
    // Only legacy test doubles can reach this fallback; production objects
    // always have an ID. Retaining their supplied order keeps the adapter
    // usable without pretending that object identity is canonical.
    return left.order - right.order;
}

function isOwnedByPlayer(player: any, object: any): boolean {
    const buildings = player?.buildings;
    if (!buildings || typeof buildings[Symbol.iterator] !== "function") return false;
    for (const building of buildings) {
        if (building === object) return true;
    }
    return false;
}
