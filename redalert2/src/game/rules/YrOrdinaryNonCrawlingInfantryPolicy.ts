import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {LandType} from "@/game/type/LandType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {YR_ORDINARY_INFANTRY_PRONE_POLICY} from "./YrOrdinaryInfantryPronePolicy";

export const YR_ORDINARY_NONCRAWLING_INFANTRY_POLICY="yr-ordinary-explicit-noncrawling-infantry-v1" as const;

// Matched YR InfanType reads IsCrawling from ArtINI Graphic_Name; native
// Infantry::Do_Action(DO_LIE_DOWN) refuses it when IsCrawling is false.
// Admit only ordinary standing, settled human-controlled foot bodies with
// actual direct positive projectile damage. This is not a fear timer,
// speed or animation approximation; leave every unproved route intact.
export function skipsOrdinaryNonCrawlingSuppression(game:any,unit:any,weaponInfo:any):boolean {
    if(game.rules?.yrOrdinaryInfantryPronePolicy!==YR_ORDINARY_INFANTRY_PRONE_POLICY||
        !unit?.isInfantry?.()||unit.type!==ObjectType.Infantry||
        !weaponInfo?.ordinaryProjectileImpact||!weaponInfo.yrOrdinaryUnmodifiedProjectile)return false;
    const world=game.getWorld?.(),owner=unit.owner,source=weaponInfo.obj,sourceOwner=source?.owner;
    const live=(o:any)=>o?.isSpawned===true&&!o.isDestroyed&&!o.isDisposed&&!o.isCrashing&&!o.limboData&&
        world?.hasObjectId?.(o.id)===true&&world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.().includes(o);
    if(!owner?.isCombatant?.()||owner.isAi!==false||!sourceOwner?.isCombatant?.()||sourceOwner.isAi!==false||
        weaponInfo.player!==sourceOwner||!source?.isVehicle?.()||source.zone!==ZoneType.Ground||source.onBridge||
        source.rules?.locomotor!==LocomotorType.Vehicle||source.rules?.naval||source.rules?.organic||
        !live(unit)||!live(source)||game.rules.getObject?.(unit.name,ObjectType.Infantry)!==unit.rules||
        game.art?.isExplicitOrdinaryNonCrawlingInfantry?.(unit.name,unit.art)!==true)return false;
    const r=unit.rules,raw=r.ini,ordinaryNo=(key:string)=>!raw?.has(key)||raw.getString(key)==="no";
    if(!raw||!r.isHuman||!r.organic||r.locomotor!==LocomotorType.Infantry||r.speedType!==SpeedType.Foot||
        r.movementZone!==MovementZone.Infantry||unit.zone!==ZoneType.Ground||unit.onBridge||unit.tileElevation!==0||
        r.fearless||r.fraidycat||r.isCow||r.engineer||r.agent||r.infiltrate||r.occupier||r.assaulter||
        r.deployer||r.deployFire||r.deploysInto||r.undeploysInto||r.gunner||r.passengers||r.harvester||r.slaved||
        r.enslaves||r.spawned||r.spawns||r.naval||r.underwater||r.consideredAircraft||r.balloonHover||
        r.teleporter||r.selfHealing||r.ammo!==-1||r.operatorAny||r.operator?.length||
        !["Cyborg","Doggie","JumpJet","NotHuman","Fraidycat","Fearless","Engineer","Agent","Infiltrate","Occupier","Assaulter","Deployer","IsSimpleDeployer","DeployFire","Harvester","Slaved","Naval","Underwater","ConsideredAircraft","BalloonHover","Teleporter","SelfHealing"].every(ordinaryNo)||
        !r.primary||unit.primaryWeapon?.rules?.name!==r.primary||r.secondary||r.elitePrimary||r.eliteSecondary||unit.secondaryWeapon||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        unit.ammoTrait||unit.agentTrait||unit.transportTrait||unit.harvesterTrait||unit.deployerTrait||unit.disguiseTrait||
        unit.cloakableTrait||unit.mindControllerTrait||unit.phobosShieldTrait||unit.aresAttachEffectTrait||
        unit.airSpawnTrait||unit.spawnLinkTrait||unit.isPanicked||unit.guardMode||unit.veteranLevel!==VeteranLevel.None||
        unit.stance!==StanceType.None||unit.suppressionTrait?.isSuppressed?.()!==false||
        unit.moveTrait?.isIdle?.()!==true||unit.unitOrderTrait?.isIdle?.()!==true||
        unit.moveTrait?.isDisabled?.()!==false||unit.moveTrait?.isChronoAftereffectLocked?.()!==false)return false;
    const tile=unit.tile,map=game.map;
    return !!tile&&map?.tiles?.getByMapCoords(tile.rx,tile.ry)===tile&&map.mapBounds.isWithinBounds(tile)&&
        tile.landType===LandType.Clear&&tile.rampType===0&&!map.tileOccupation.getBridgeOnTile(tile)&&map.getTileZone(tile)===ZoneType.Ground;
}
