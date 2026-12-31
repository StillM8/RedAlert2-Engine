import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";
import {MovementZone} from "@/game/type/MovementZone";
import {GameSpeed} from "@/game/GameSpeed";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_HOSPITAL_TREATMENT_POLICY="yr-ordinary-hospital-incremental-treatment-v1" as const;
export type YrOrdinaryHospitalTreatmentPolicy=typeof YR_ORDINARY_HOSPITAL_TREATMENT_POLICY|"legacy";
export function resolveYrOrdinaryHospitalTreatmentPolicy(profile:YrAreaArmorProfile|undefined,
    engineer:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryHospitalTreatmentPolicy{
    return isMountedStockYrLegacyProfile(profile,engineer,npatch,phobos)?YR_ORDINARY_HOSPITAL_TREATMENT_POLICY:"legacy";
}
export interface OrdinaryHospitalTreatment {
    readonly frames:number;
    readonly step:number;
}
const positiveInt=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=0x7fffffff;
const canonicalLive=(world:any,o:any)=>!!o&&Number.isSafeInteger(o.id)&&o.id>=0&&o.isSpawned===true&&
    !o.isDestroyed&&!o.isDisposed&&!o.isCrashing&&!o.limboData&&world.getWorld?.()?.hasObjectId?.(o.id)===true&&
    world.getWorld().getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o)===true;
const exceptional=(o:any)=>!!(o.mindControllableTrait?.isActive?.()||o.mindControllerTrait?.isActive?.()||
    o.magnetizedTrait?.isActive?.()||o.berserkTrait?.isActive?.()||o.temporalTrait?.getTarget?.()||
    o.warpedOutTrait?.isActive?.()||o.invulnerableTrait?.isActive?.()||o.empTrait?.isUnderEMP?.()||
    o.parasiteableTrait?.isInfested?.()||o.parasiteableTrait?.isParalyzed?.()||
    o.aresWarheadEffectTrait?.areWeaponsDisabled?.()||o.aresWarheadEffectTrait?.isRevealedBySonar?.()||
    o.tntChargeTrait?.hasCharge?.()||o.c4ChargeTrait?.hasCharge?.());

/** A prospective narrow witness, never an entry action. At actual entry the
 * ordinary task will independently bind the exact physical host/held unit.
 * Missing or precision-sensitive rule values, finite supply, partial tails
 * and other profiles retain the existing fixed treatment path. Retail
 * ConditionGreen is one; no arbitrary threshold is implemented. */
export function ordinaryHospitalTreatmentCandidate(world:any,host:any,unit:any):OrdinaryHospitalTreatment|undefined{
    const rules=world?.rules,h=host?.rules,r=unit?.rules,owner=unit?.owner,map=world?.map;
    if(rules?.yrOrdinaryHospitalTreatmentPolicy!==YR_ORDINARY_HOSPITAL_TREATMENT_POLICY||
        rules.multiEngineerPolicy!=="legacy"||rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||
        !h||!r||!owner||owner!==host.owner||owner.isAi!==false||owner.isCombatant?.()!==true||
        !Number.isSafeInteger(owner.playerListIndex)||owner.playerListIndex<0||
        !host.isBuilding?.()||!unit.isInfantry?.()||!canonicalLive(world,host)||exceptional(host)||
        !Number.isSafeInteger(unit.id)||unit.id<0||unit.isDestroyed||unit.isDisposed||unit.isCrashing||exceptional(unit)||
        owner.getOwnedObjects?.(true)?.includes(unit)!==true||
        host.buildStatus!==BuildStatus.Ready||host.poweredTrait?.isPoweredOn?.()!==true)return;
    if(h.hospital!==true||h.ammo!==-1||host.ammoTrait||!host.hospitalTrait||h.ini?.getBool("Armory")||
        h.naval||h.waterBound||h.refinery||h.unitRepair||h.unitReload||h.helipad||h.needsEngineer||h.cloning||h.grinding||
        h.bunker||h.numberOfDocks||h.factory||h.passengers||h.enslaves||h.aresSelfHealGrant||h.aresBuilding?.cloningFacility||
        h.aresBuilding?.isPassable||h.aresAntaresType?.convert||h.aresAntaresType?.fakeOf||
        host.getFoundation?.()?.custom||host.factoryTrait||host.dockTrait||host.garrisonTrait||host.transportTrait||
        host.tunnelTrait||host.unitRepairTrait||host.unitReloadTrait||host.unitOrderTrait?.isIdle?.()!==true)return;
    // Scope one own ordinary hospital; competing facilities/queues remain
    // outside this early qualification, rather than estimating ownership.
    if([...owner.buildings??[]].filter(b=>b.rules?.hospital&&b.isSpawned&&!b.isDestroyed&&!b.isDisposed).length!==1)return;
    if(r.organic!==true||r.isHuman!==true||r.locomotor!==LocomotorType.Infantry||r.speedType!==SpeedType.Foot||
        r.movementZone!==MovementZone.Infantry||unit.zone!==ZoneType.Ground||unit.onBridge||unit.tileElevation!==0||
        r.engineer||r.agent||r.infiltrate||r.fraidycat||r.fearless||r.selfHealing||r.isCow||r.naval||r.underwater||r.teleporter||r.balloonHover||
        r.consideredAircraft||r.spawned||r.spawns||r.passengers||r.harvester||r.slaved||r.enslaves||
        r.deployer||r.deployFire||r.deploysInto||r.undeploysInto||r.gunner||r.operatorAny||r.operator?.length||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        r.ammo!==-1||unit.ammoTrait||unit.agentTrait||unit.transportTrait||unit.airSpawnTrait||unit.spawnLinkTrait||
        unit.carryallTrait||unit.harvesterTrait||unit.disguiseTrait||unit.cloakableTrait||unit.phobosShieldTrait||
        unit.aresAttachEffectTrait||unit.mindControllerTrait||unit.deployerTrait||
        unit.primaryWeapon?.rules?.limboLaunch||unit.secondaryWeapon?.rules?.limboLaunch||
        unit.veteranLevel!==VeteranLevel.None||unit.isPanicked||unit.stance!==StanceType.None||
        unit.suppressionTrait?.isSuppressed?.()===true||unit.guardMode||
        unit.autoRepairTrait?.isDisabled?.()!==true||unit.moveTrait?.isDisabled?.()!==false||
        unit.moveTrait?.isChronoAftereffectLocked?.()!==false||
        (unit.attackTrait&&(unit.attackTrait.isDisabled?.()!==false||unit.attackTrait.isSettledWithoutTargets?.()!==true)))return;
    const tile=unit.tile,hostTile=host.tile;
    if(!tile||!hostTile||map?.tiles?.getByMapCoords(tile.rx,tile.ry)!==tile||
        map.tiles.getByMapCoords(hostTile.rx,hostTile.ry)!==hostTile||!map.mapBounds.isWithinBounds(tile)||
        !map.mapBounds.isWithinBounds(hostTile)||tile.landType!==LandType.Clear||hostTile.landType!==LandType.Clear||
        tile.rampType!==0||hostTile.rampType!==0||map.tileOccupation.getBridgeOnTile(tile)||
        map.tileOccupation.getBridgeOnTile(hostTile)||map.getTileZone(tile)!==ZoneType.Ground)return;
    const repair=rules.general?.repair,ini=rules.getIni?.(),general=ini?.getSection("General"),visual=ini?.getSection("AudioVisual");
    const rawRate=general?.getString("IRepairRate")?.trim(),rawStep=general?.getString("IRepairStep")?.trim();
    if(!general?.has("IRepairRate")||!general.has("IRepairStep")||
        typeof rawRate!=="string"||!/^\+?(?:\d+(?:\.\d+)?|\.\d+)$/.test(rawRate)||
        typeof rawStep!=="string"||!/^\+?\d+$/.test(rawStep)||
        (visual?.has("ConditionGreen")&&!/^1(?:\.0*)?$/.test(visual.getString("ConditionGreen").trim())))return;
    const rate=repair?.iRepairRate,step=repair?.iRepairStep,
        ticksPerMinute=60*GameSpeed.BASE_TICKS_PER_SECOND,frames=rate*ticksPerMinute;
    const max=unit.healthTrait?.getMaxHitPoints?.(),hp=unit.healthTrait?.getHitPoints?.();
    if(!Number.isFinite(rate)||rate<=0||rate!==Number(rawRate)||
        !positiveInt(frames)||Math.fround(Math.fround(rate)*ticksPerMinute)!==frames||
        !positiveInt(step)||step!==Number(rawStep)||Math.fround(step)!==step||
        !positiveInt(max)||!positiveInt(hp)||max!==r.strength||hp>=max||
        (max-hp)%step!==0||!Number.isSafeInteger(world.currentTick)||world.currentTick<0||
        world.currentTick+frames*((max-hp)/step)>0xffffffff)return;
    return {frames,step};
}

/** True only for an ordinary still-spawned actual hospital approach. */
export function prospectiveOrdinaryHospitalTreatment(world:any,host:any,unit:any):OrdinaryHospitalTreatment|undefined{
    if(!canonicalLive(world,unit))return;
    return ordinaryHospitalTreatmentCandidate(world,host,unit);
}
/** Called solely by the real HospitalTrait.startHealing after ordinary
 * EnterHospitalTask's actual MoveInside + limbo transition. No inferred
 * admission from type names, replay bytes or arbitrary saved limbo rows. */
export function enteredOrdinaryHospitalTreatment(world:any,host:any,unit:any):OrdinaryHospitalTreatment|undefined{
    if(unit?.isSpawned!==false||unit.limboData?.containerEntry!==true||unit.limboData.inTransport===true||
        world.getWorld?.()?.hasObjectId?.(unit.id)!==false||
        world.map?.tileOccupation?.isTileOccupiedBy?.(unit.tile,host)!==true)return;
    const occupants=world.map.getObjectsOnTile?.(unit.tile);
    if(!Array.isArray(occupants)||occupants.length!==1||occupants[0]!==host)return;
    return ordinaryHospitalTreatmentCandidate(world,host,unit);
}
