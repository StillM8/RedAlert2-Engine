import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";
import {MovementZone} from "@/game/type/MovementZone";
import {FactoryType} from "@/game/rules/TechnoRules";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {GameSpeed} from "@/game/GameSpeed";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY="yr-ordinary-aircraft-rearm-before-repair-v1" as const;
export type YrOrdinaryAircraftRearmPriorityPolicy=typeof YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY|"legacy";
export function resolveYrOrdinaryAircraftRearmPriorityPolicy(profile:YrAreaArmorProfile|undefined,
    engineerPolicy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryAircraftRearmPriorityPolicy{
    return isMountedStockYrLegacyProfile(profile,engineerPolicy,npatch,phobos)?YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY:"legacy";
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
/** Admission only for an already functioning, funded, ordinary single-pad
 * service pulse. Do not advance the reload clock or change repair fee/timing,
 * docking, attack/mission logic, or the existing state codecs. In particular
 * do not infer the retained-target/partial-magazine sortie behavior. */
export function shouldDeferYrOrdinaryAircraftRepairForRearm(world:any,unit:any,host:any):boolean{
    const rules=world?.rules,r=unit?.rules,h=host?.rules,owner=unit?.owner,map=world?.map;
    if(rules?.yrOrdinaryAircraftRearmPriorityPolicy!==YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY||
        rules.multiEngineerPolicy!=="legacy"||rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||
        !r||!h||!owner||owner!==host.owner||owner.isAi!==false||owner.isCombatant?.()!==true||
        !unit.isAircraft?.()||!host.isBuilding?.()||
        !unit.isSpawned||unit.isDestroyed||unit.isDisposed||unit.isCrashing||unit.limboData||
        !host.isSpawned||host.isDestroyed||host.isDisposed||host.limboData||host.buildStatus!==BuildStatus.Ready||
        !world.getWorld?.()?.hasObjectId?.(unit.id)||world.getWorld().getObjectById(unit.id)!==unit||
        !world.getWorld().hasObjectId(host.id)||world.getWorld().getObjectById(host.id)!==host)return false;
    const a=r.aresUnit?.reload;
    if(r.airportBound!==true||r.fighter!==true||r.landable!==true||r.manualReload!==true||
        r.organic!==false||r.naval!==false||r.locomotor!==LocomotorType.Aircraft||r.speedType!==SpeedType.Winged||
        r.movementZone!==MovementZone.Fly||unit.zone!==ZoneType.Ground||unit.onBridge||unit.tileElevation!==0||
        r.consideredAircraft||r.balloonHover||r.teleporter||r.spawned||r.spawns||r.missileSpawn||r.passengers||
        r.carryall||r.slaved||r.deployer||r.deploysInto||r.undeploysInto||r.operatorAny||r.operator?.length||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        unit.aresAirRateTrait||unit.spawnLinkTrait||unit.airSpawnTrait||unit.carryallTrait||unit.transportTrait||
        unit.cloakableTrait||unit.disguiseTrait||unit.phobosShieldTrait||unit.aresAttachEffectTrait||
        unit.parasiteableTrait?.isInfested?.()||unit.invulnerableTrait?.isActive?.()||unit.warpedOutTrait?.isActive?.()||
        unit.mindControllableTrait?.isActive?.()||unit.empTrait?.isUnderEMP?.()||
        unit.veteranLevel!==VeteranLevel.None||unit.guardMode||
        a?.rate!==undefined||(a&&a.reloadAmount!==1)||a?.emptyReloadAmount!==undefined||
        (a&&a.noAmmoAmount!==0)||(a&&a.noAmmoWeapon!==-1))return false;
    if(unit.unitOrderTrait?.isIdle?.()!==true||unit.moveTrait?.isMoving?.()!==false||unit.moveTrait?.isIdle?.()!==true||
        unit.attackTrait?.isSettledWithoutTargets?.()!==true||!unit.airportBoundTrait||
        unit.airportBoundTrait.preferredAirport!==host||!r.dock?.includes(host.name))return false;
    const dockable=unit.traits?.find?.(DockableTrait);
    if(h.helipad!==true||h.unitReload!==true||h.numberOfDocks!==1||h.naval||h.waterBound||h.refinery||h.hospital||
        h.needsEngineer||h.cloning||h.grinding||h.phobosGroundDockRepair||h.aresBuilding?.cloningFacility||
        h.aresBuilding?.factoryExplicitOnly||h.aresBuilding?.isPassable||host.getFoundation?.()?.custom||
        !host.helipadTrait||!host.unitRepairTrait||!host.unitReloadTrait||
        host.factoryTrait?.type!==FactoryType.AircraftType||host.factoryTrait.isCloningVats||
        host.warpedOutTrait?.isActive?.()||host.empTrait?.isUnderEMP?.()||host.poweredTrait?.isPoweredOn?.()!==true||
        dockable?.dock!==host||dockable.reservedDock||!host.dockTrait?.isDocked?.(unit)||
        !host.dockTrait?.occupiesDockTile?.(unit)||host.dockTrait.getDockedUnits().length!==1||
        host.dockTrait.hasReservedDockAt?.(0)!==false||
        host.unitReloadTrait.canReloadUnit(unit)!==true)return false;
    const tile=unit.tile,hostTile=host.tile;
    if(!tile||!hostTile||map?.tiles?.getByMapCoords(tile.rx,tile.ry)!==tile||
        map.tiles.getByMapCoords(hostTile.rx,hostTile.ry)!==hostTile||
        !map.mapBounds.isWithinBounds(tile)||!map.mapBounds.isWithinBounds(hostTile)||
        tile.landType!==LandType.Clear||tile.rampType!==0||map.tileOccupation.getBridgeOnTile(tile)||
        map.getTileZone(tile)!==ZoneType.Ground||!map.getGroundObjectsOnTile(tile).includes(unit))return false;
    const ammo=unit.ammoTrait?.ammo,maxAmmo=r.ammo,rate=rules.general.repair.reloadRate,
        interval=Math.ceil(rate*60*GameSpeed.BASE_TICKS_PER_SECOND);
    if(!positiveInt(maxAmmo)||!Number.isSafeInteger(ammo)||ammo<0||ammo>=maxAmmo||
        unit.ammoTrait.isFull()||!Number.isFinite(rate)||rate<=0||!positiveInt(interval))return false;
    // Hold only a conventional, fully funded, unmodified full-step repair.
    // This is independent of the existing naval full-fee and generic debit
    // policies; do not alter partial-funding, modifier or tail behavior.
    const cost=r.cost,hp=unit.healthTrait?.getHitPoints?.(),max=unit.healthTrait?.getMaxHitPoints?.(),
        step=rules.general.repair.repairStep,percent=rules.general.repair.repairPercent;
    if(!positiveInt(cost)||!positiveInt(max)||!positiveInt(hp)||!positiveInt(step)||max-hp<step||
        max!==r.strength||unit.purchaseValue!==cost||!Number.isFinite(percent)||percent<=0||percent>1||
        !Number.isSafeInteger(owner.credits)||r.aresUnit?.other?.factoryPlantMultiplier!==undefined&&r.aresUnit.other.factoryPlantMultiplier!==1)return false;
    const costPerHP=percent*cost/max,fee=Math.max(1,Math.floor(costPerHP*step));
    // Match the existing paid full-fee amount exactly before deferral.
    // A rounded quote may heal 4 instead of 5; a minimum-fee quote may
    // heal much more. Preserve those unqualified paths and tail clipping.
    if(!Number.isFinite(costPerHP)||costPerHP<=0||!positiveInt(fee)||
        Math.floor(fee/costPerHP)!==step||owner.credits<fee)return false;
    for(const building of owner.buildings??[]){
        if(building.owner===owner&&building.isSpawned&&!building.isDisposed&&!building.isDestroyed&&
            Number.isFinite(building.rules?.factoryPlantBonuses?.Aircraft)&&building.rules.factoryPlantBonuses.Aircraft!==1)return false;
    }
    return true;
}
