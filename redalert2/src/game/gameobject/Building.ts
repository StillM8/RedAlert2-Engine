import { resolveAresTunnelType } from "@/extensions/ares/AresTunnelTypes";
import { usesSecretLabProduction } from "@/extensions/ares/AresSecretLabProduction";
import { AresSecretLabPlanTrait } from "@/game/gameobject/trait/AresSecretLabPlanTrait";
import { AresSabotageChargeTrait, isAresBuildingSabotagable } from "@/game/gameobject/trait/AresSaboteurTrait";
import { AresBuildingUpgradeTrait, buildingUpgradeCapacity } from "@/game/gameobject/trait/AresBuildingUpgradeTrait";
import { fnv32aStrings } from "@/util/math";
import { ObjectType } from "@/engine/type/ObjectType";
import { GarrisonTrait } from "@/game/gameobject/trait/GarrisonTrait";
import { TransportTrait } from "@/game/gameobject/trait/TransportTrait";
import { TurretTrait } from "@/game/gameobject/trait/TurretTrait";
import { TechnoRules, FactoryType } from "@/game/rules/TechnoRules";
import { PoweredTrait } from "@/game/gameobject/trait/PoweredTrait";
import { FactoryTrait } from "@/game/gameobject/trait/FactoryTrait";
import { DockTrait } from "@/game/gameobject/trait/DockTrait";
import { FreeUnitTrait } from "@/game/gameobject/trait/FreeUnitTrait";
import { SlaveMinerTrait } from "@/game/gameobject/trait/SlaveMinerTrait";
import { TankBunkerTrait } from "@/game/gameobject/trait/TankBunkerTrait";
import { Techno } from "@/game/gameobject/Techno";
import { CrewedTrait } from "@/game/gameobject/trait/CrewedTrait";
import { CabHutTrait } from "@/game/gameobject/trait/CabHutTrait";
import { OilDerrickTrait } from "@/game/gameobject/trait/OilDerrickTrait";
import { WallTrait } from "@/game/gameobject/trait/WallTrait";
import { Coords } from "@/game/Coords";
import { OverpoweredTrait } from "@/game/gameobject/trait/OverpoweredTrait";
import { UnitRepairTrait } from "@/game/gameobject/trait/UnitRepairTrait";
import { RallyTrait } from "@/game/gameobject/trait/RallyTrait";
import { C4ChargeTrait } from "@/game/gameobject/trait/C4ChargeTrait";
import { HelipadTrait } from "@/game/gameobject/trait/HelipadTrait";
import { UnitReloadTrait } from "@/game/gameobject/trait/UnitReloadTrait";
import { WaitForBuildUpTask } from "@/game/gameobject/task/WaitForBuildUpTask";
import { SuperWeaponTrait } from "@/game/gameobject/trait/SuperWeaponTrait";
import { getAresSuperWeaponProviderNames } from "@/extensions/ares/AresSuperWeaponProviders";
import { GapGeneratorTrait } from "@/game/gameobject/trait/GapGeneratorTrait";
import { PsychicDetectorTrait } from "@/game/gameobject/trait/PsychicDetectorTrait";
import { HospitalTrait } from "@/game/gameobject/trait/HospitalTrait";
import { Vector2 } from "@/game/math/Vector2";
import { DelayedKillTrait } from "@/game/gameobject/trait/DelayedKillTrait";
import { BuildStatusChangeEvent } from "@/game/event/BuildStatusChangeEvent";
import { NotifyBuildStatus } from "@/game/gameobject/trait/interface/NotifyBuildStatus";
import { AresFirestormWallTrait } from "@/game/gameobject/trait/AresFirestormWallTrait";
import { AresAdvancedRubbleTrait } from "@/game/gameobject/trait/AresAdvancedRubbleTrait";
import {
    getAresPassengerRules,
    isAresInitialPayloadBuildingHost,
} from "@/extensions/ares/AresPassengers";
import { AresInitialPayloadTrait } from "@/game/gameobject/trait/AresInitialPayloadTrait";
import { AresLaserFenceTrait } from "@/game/gameobject/trait/AresLaserFenceTrait";
import { AresSpyEffectTrait } from "@/extensions/ares/AresSpyBehavior";
import { PrismSupportTrait } from "@/game/gameobject/trait/PrismSupportTrait";
import { canPrismAttack, canPrismForward } from "@/extensions/ares/AresPrismForwarding";
import { resolveAresBuildingBuildupTime } from "@/extensions/ares/AresBuildingExtensions";
import { AresGateTrait } from "@/game/gameobject/trait/AresGateTrait";
import { AresTunnelTrait } from "@/game/gameobject/trait/AresTunnelTrait";
import { AresSelfHealGrantTrait } from "@/game/gameobject/trait/AresSelfHealGrantTrait";
import {AresOrdinaryBuildingCrewTrait,readOrdinaryBuildingCrewRules} from "@/extensions/ares/AresOrdinaryBuildingCrew";
import { BuildStatus } from "./BuildStatus";
export { BuildStatus } from "./BuildStatus";
export class Building extends Techno {
    /** First owning country for Ares FactoryOwners and engineer tech classification.
     * Player.addOwnedObject assigns it once; null is an explicitly unknown original house.
     */
    public readonly initialFactoryOwnerId?: string | null;
    /** Exact original PlayerList house for Returnable buildings. */
    public readonly initialReturnOwnerIndex?: number | null;
    public showWeaponRange: boolean = false;
    public direction: number = 0;
    private _buildStatus: BuildStatus;
    public lastBuildStatus: BuildStatus;
    public garrisonTrait?: GarrisonTrait;
    /** Ares `InfantryGainSelfHeal` / `UnitsGainSelfHeal` grant. */
    public aresSelfHealGrantTrait?: AresSelfHealGrantTrait;
    /** Shared passenger state for InfantryAbsorb/UnitAbsorb building hosts. */
    public transportTrait?: TransportTrait;
    public c4ChargeTrait?: C4ChargeTrait;
    public delayedKillTrait?: DelayedKillTrait;
    public cabHutTrait?: CabHutTrait;
    public crewedTrait?: CrewedTrait;
    public aresOrdinaryBuildingCrewTrait?: AresOrdinaryBuildingCrewTrait;
    public turretTrait?: TurretTrait;
    public overpoweredTrait?: OverpoweredTrait;
    public poweredTrait?: PoweredTrait;
    public factoryTrait?: FactoryTrait;
    public superWeaponTrait?: SuperWeaponTrait;
    /** All ordered logical superweapon providers configured on this building. */
    public aresUpgradeTrait?: AresBuildingUpgradeTrait;
    public aresSecretLabPlanTrait?: AresSecretLabPlanTrait;
    public oilDerrickTrait?: OilDerrickTrait;
    public superWeaponTraits: SuperWeaponTrait[] = [];
    public aresSpyEffectTrait?: AresSpyEffectTrait;
    public prismSupportTrait?: PrismSupportTrait;
    public dockTrait?: DockTrait;
    public helipadTrait?: HelipadTrait;
    public unitRepairTrait?: UnitRepairTrait;
    public unitReloadTrait?: UnitReloadTrait;
    public hospitalTrait?: HospitalTrait;
    public rallyTrait?: RallyTrait;
    public wallTrait?: WallTrait;
    public gapGeneratorTrait?: GapGeneratorTrait;
    public firestormWallTrait?: AresFirestormWallTrait;
    public psychicDetectorTrait?: PsychicDetectorTrait;
    public tankBunkerTrait?: TankBunkerTrait;
    public aresAdvancedRubbleTrait?: AresAdvancedRubbleTrait;
    public laserFenceTrait?: AresLaserFenceTrait;
    /** Antares tunnel network membership for a tunnel building. */
    public tunnelTrait?: AresTunnelTrait;
    static factory(name: string, rules: TechnoRules, gameRules: any, art: any, world: any, coords: any): Building {
        const building = new this(name, rules, art);
        const planConfig=rules.secretLabProduction;
        if(rules.secretLab && usesSecretLabProduction(planConfig,gameRules.general)) {
            building.aresSecretLabPlanTrait=new AresSecretLabPlanTrait(building,gameRules);
            building.traits.add(building.aresSecretLabPlanTrait);
        }
        if (rules.canBeOccupied) {
            building.garrisonTrait = new GarrisonTrait(building, gameRules.audioVisual.conditionRed, rules.maxNumberOccupants, {
                // #169 B34: TechLevel=-1 is the civilian urban-building
                // behavior; all other authored levels use the permanent
                // Battle Bunker rule (unrelated to Bunker=yes tank docking).
                npatchPersistentBattleBunker: gameRules.npatchEdition === "extended-169" && Number.isFinite(rules.techLevel) && rules.techLevel !== -1,
            });
            building.traits.add(building.garrisonTrait);
        }
        // Ares `InfantryGainSelfHeal` / `UnitsGainSelfHeal`: a building that
        // grants self-heal heals the units garrisoned in it.
        if (rules.aresSelfHealGrant) {
            building.aresSelfHealGrantTrait = new AresSelfHealGrantTrait(building);
            building.traits.add(building.aresSelfHealGrantTrait);
        }
        const passengerRules = getAresPassengerRules(rules);
        // Ares Operator can use ordinary YR absorb flags as a building passenger
        // host even when the building is not an urban garrison.
        if (!building.garrisonTrait &&
            passengerRules &&
            (passengerRules.infantryAbsorb || passengerRules.unitAbsorb) &&
            Number((rules as any).passengers ?? 0) > 0) {
            building.transportTrait = new TransportTrait(building as any);
            building.traits.add(building.transportTrait);
        }
        // InitialPayload is intentionally narrower than generic absorption:
        // BuildingTypes require CanBeOccupied=yes or InfantryAbsorb=yes.
        if (passengerRules?.initialPayloadTypes.length &&
            isAresInitialPayloadBuildingHost(passengerRules, !!building.garrisonTrait) &&
            (building.garrisonTrait || building.transportTrait)) {
            building.traits.add(new AresInitialPayloadTrait());
        }
        const urbanCombat = (rules as any).aresUrbanCombat;
        if (urbanCombat?.rubbleDestroyed || urbanCombat?.rubbleIntact) {
            building.aresAdvancedRubbleTrait = new AresAdvancedRubbleTrait();
            building.traits.add(building.aresAdvancedRubbleTrait);
        }
        if (rules.canC4 && !rules.wall) {
            building.c4ChargeTrait = new C4ChargeTrait();
            building.traits.add(building.c4ChargeTrait);
        }
        // Preallocate the separate charge state only in rulesets with an
        // infiltrating saboteur. Cold replay/restore can bind it just like
        // other factory-built traits; ordinary C4 capability stays untouched.
        if (isAresBuildingSabotagable(rules) && Array.from(gameRules?.infantryRules?.values?.() ?? [])
            .some((type: any) => type.saboteur && type.infiltrate && !type.agent)) {
            building.traits.add(new AresSabotageChargeTrait());
        }
        if (rules.eligibleForDelayKill) {
            building.delayedKillTrait = new DelayedKillTrait();
            building.traits.add(building.delayedKillTrait);
        }
        if (rules.bridgeRepairHut) {
            building.cabHutTrait = new CabHutTrait(building, coords);
            building.traits.add(building.cabHutTrait);
        }
        if (rules.crewed) {
            building.crewedTrait = new CrewedTrait();
            building.traits.add(building.crewedTrait);
            const ordinaryCrew=readOrdinaryBuildingCrewRules(rules,gameRules);
            if(ordinaryCrew){
                building.aresOrdinaryBuildingCrewTrait=new AresOrdinaryBuildingCrewTrait(ordinaryCrew);
                building.traits.add(building.aresOrdinaryBuildingCrewTrait);
            }
        }
        if (rules.turret) {
            building.turretTrait = new TurretTrait();
            building.traits.add(building.turretTrait);
        }
        if (rules.overpowerable) {
            building.overpoweredTrait = new OverpoweredTrait(building);
            building.traits.add(building.overpoweredTrait);
        }
        if ((rules.powered && rules.power !== 0) || rules.needsEngineer) {
            building.poweredTrait = new PoweredTrait(building);
            building.traits.add(building.poweredTrait);
        }
        if (canPrismAttack(rules.prismForwarding) || canPrismForward(rules.prismForwarding)) {
            building.prismSupportTrait = new PrismSupportTrait(building, gameRules);
            building.traits.add(building.prismSupportTrait);
        }
        if (rules.factory || rules.cloning) {
            building.factoryTrait = new FactoryTrait(rules.factory || FactoryType.InfantryType, !rules.factory && rules.cloning);
            building.traits.add(building.factoryTrait);
        }
        const superWeaponNames = getAresSuperWeaponProviderNames(rules);
        if (superWeaponNames.length) {
            building.superWeaponTraits = superWeaponNames.map(name => new SuperWeaponTrait(name));
            building.superWeaponTrait = building.superWeaponTraits[0];
            building.superWeaponTraits.forEach(trait => building.traits.add(trait));
        }
        if (rules.spyEffect?.custom && rules.spyEffect.revealProduction) {
            building.aresSpyEffectTrait = new AresSpyEffectTrait();
            building.traits.add(building.aresSpyEffectTrait);
        }
        if (rules.numberOfDocks) {
            building.dockTrait = new DockTrait(building as any, world, rules.numberOfDocks, art.dockingOffsets, gameRules.npatchEdition === "extended-169");
            building.traits.add(building.dockTrait);
            if (rules.helipad) {
                building.helipadTrait = new HelipadTrait();
                building.traits.add(building.helipadTrait);
            }
            if (rules.unitRepair || rules.unitReload) {
                building.unitRepairTrait = new UnitRepairTrait();
                building.traits.add(building.unitRepairTrait);
            }
            if (rules.unitReload) {
                building.unitReloadTrait = new UnitReloadTrait();
                building.traits.add(building.unitReloadTrait);
            }
        }
        if (rules.hospital) {
            building.hospitalTrait = new HospitalTrait();
            building.traits.add(building.hospitalTrait);
        }
        if (rules.factory || rules.cloning || rules.numberOfDocks) {
            building.rallyTrait = new RallyTrait();
            building.traits.add(building.rallyTrait);
        }
        if (rules.freeUnit) {
            building.traits.add(new FreeUnitTrait());
        }
        if (rules.enslaves) {
            building.traits.add(new SlaveMinerTrait());
        }
        if (rules.bunker) {
            building.tankBunkerTrait = new TankBunkerTrait(building);
            building.traits.add(building.tankBunkerTrait);
        }
        const slots = buildingUpgradeCapacity(rules);
        if (slots) {
            building.aresUpgradeTrait = new AresBuildingUpgradeTrait(building, slots);
            building.traits.add(building.aresUpgradeTrait);
        }
        if (slots || rules.produceCashStartup || (rules.produceCashAmount && rules.produceCashDelay > 0)) {
            building.oilDerrickTrait = new OilDerrickTrait();
            building.traits.add(building.oilDerrickTrait);
        }
        if (rules.wall) {
            building.wallTrait = new WallTrait();
            building.traits.add(building.wallTrait);
        }
        // Antares gate sounds: a gate building opens and closes while a
        // friendly unit walks through it.
        if (rules.gate) {
            building.traits.add(new AresGateTrait(building as any, gameRules.audioVisual));
        }
        // Antares `Tunnel`: the building is an entrance to a tunnel network.
        const tunnelType=resolveAresTunnelType(rules,gameRules);
        if (tunnelType) {
            building.tunnelTrait = new AresTunnelTrait(building as any,tunnelType);
            building.traits.add(building.tunnelTrait);
        }
        if (rules.firestormWall) {
            building.firestormWallTrait = new AresFirestormWallTrait();
            building.traits.add(building.firestormWallTrait);
        }
        if (rules.laserFencePost || rules.laserFence) {
            building.laserFenceTrait = new AresLaserFenceTrait(building);
            building.traits.add(building.laserFenceTrait);
        }
        if (rules.gapGenerator) {
            // Antares' GapRadiusInCells and SuperGapRadiusInCells override
            // the radius for this type; without them the retail key applies,
            // which is the behaviour vanilla ships.
            const gapRadius = rules.aresAntaresType?.gapRadiusInCells ?? rules.gapRadiusInCells;
            const superGapRadius = rules.aresAntaresType?.superGapRadiusInCells;
            building.gapGeneratorTrait = new GapGeneratorTrait(gapRadius, superGapRadius);
            building.traits.add(building.gapGeneratorTrait);
        }
        if (rules.psychicDetectionRadius) {
            building.psychicDetectorTrait = new PsychicDetectorTrait(rules.psychicDetectionRadius);
            building.traits.add(building.psychicDetectorTrait);
        }
        return building;
    }
    constructor(name: string, rules: TechnoRules, art: any) {
        super(ObjectType.Building as any, name, rules, art);
        this._buildStatus = BuildStatus.BuildUp;
        this.lastBuildStatus = this.buildStatus;
    }
    getHash(): number {
        const base = super.getHash();
        const initial = this.initialFactoryOwnerId ?? null;
        const current = this.owner?.country?.id || this.owner?.country?.name || null;
        // Stock, never-transferred buildings keep their existing state fingerprint.
        const countryHash = initial === current ? base : fnv32aStrings([base, "building-initial-country", initial ?? ""]);
        const originalHouse = this.initialReturnOwnerIndex;
        return (this.rules.returnable || this.rules.npatchReturnOnDefeat) && originalHouse !== this.owner?.playerListIndex
            ? fnv32aStrings([countryHash, "building-return-owner", originalHouse ?? -1])
            : countryHash;
    }
    isBuilding(): boolean {
        return true;
    }
    get buildStatus(): BuildStatus {
        return this._buildStatus;
    }
    getFoundation(): any {
        return this.art.foundation;
    }
    getFoundationCenterOffset(): Vector2 {
        const foundation = this.getFoundation();
        return new Vector2((foundation.width / 2) * Coords.LEPTONS_PER_TILE, (foundation.height / 2) * Coords.LEPTONS_PER_TILE);
    }
    update(context: any): void {
        if (this.buildStatus === BuildStatus.BuildUp &&
            !this.unitOrderTrait.hasTasks()) {
            // Antares `BuildupTime` overrides the global build-up duration for
            // this building.
            const buildupTime = resolveAresBuildingBuildupTime(
                this.rules as any,
                context.rules.general.buildupTime,
            );
            this.unitOrderTrait.addTask(new WaitForBuildUpTask(buildupTime, context));
        }
        // Building weapon availability is recomputed each tick. Incorporate
        // the actual passenger requirement here rather than letting a later
        // transition-only trait toggle fight the building power/buildup gate.
        this.attackTrait?.setDisabled(this.buildStatus !== BuildStatus.Ready ||
            (!!this.poweredTrait && !this.poweredTrait.isPoweredOn()) ||
            this.operatorTrait?.isOperated?.(this) === false);
        super.update(context);
    }
    setBuildStatus(status: BuildStatus, context: any): void {
        this._buildStatus = status;
        const oldStatus = this.lastBuildStatus;
        if (this.buildStatus !== oldStatus) {
            this.lastBuildStatus = this.buildStatus;
            this.traits.filter(NotifyBuildStatus).forEach((trait: any) => {
                trait[NotifyBuildStatus.onStatusChange](oldStatus, this, context);
            });
            context.events.dispatch(new BuildStatusChangeEvent(this, this.buildStatus));
        }
    }
}
