import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {LandType} from "@/game/type/LandType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {TaskStatus} from "@/game/gameobject/task/system/TaskStatus";
import {fnv32aStrings} from "@/util/math";
import {YR_ORDINARY_INFANTRY_PRONE_POLICY} from "./YrOrdinaryInfantryPronePolicy";

export const YR_ORDINARY_DERIVED_INFANTRY_STANCE_MARKER="yr-ordinary-derived-infantry-stance-checkpoint-v1" as const;
export const ORDINARY_SUPPRESSION_STANCE_KEY="ordinarySuppressionStance" as const;
type SuppressionState={version:1;suppressionTicks:number;enabled:boolean};
export type OrdinarySuppressionStance={version:1;actor:number;ownerIndex:number;underlying:StanceType.None;effective:StanceType.Prone;suppression:SuppressionState};
export function selectedOrdinarySuppressionCheckpoint(game:any):boolean {
    return game?.ordinarySuppressionCheckpointSolo===true&&game.rules?.yrOrdinaryInfantryPronePolicy===YR_ORDINARY_INFANTRY_PRONE_POLICY;
}
function canonicalBody(game:any,unit:any):boolean{
    if(!selectedOrdinarySuppressionCheckpoint(game)||!unit?.isInfantry?.()||unit.type!==ObjectType.Infantry||
        unit.isSpawned!==true||unit.isDestroyed||unit.isDisposed||unit.isCrashing||unit.limboData||
        typeof unit.getUnderlyingStanceForCheckpoint!=="function")return false;
    const world=game.getWorld?.(),owner=unit.owner,r=unit.rules,raw=r?.ini;
    if(!world?.hasObjectId?.(unit.id)||world.getObjectById(unit.id)!==unit||
        !owner?.isCombatant?.()||owner.isAi!==false||!Number.isSafeInteger(owner.playerListIndex)||
        game.playerList?.getAll?.()[owner.playerListIndex]!==owner||!owner.getOwnedObjects?.().includes(unit)||
        game.rules.getObject?.(unit.name,ObjectType.Infantry)!==r||
        game.art?.isCanonicalOrdinaryCrawlingInfantry?.(unit.name,unit.art)!==true)return false;
    const ordinaryNo=(key:string)=>!raw?.has(key)||raw.getString(key)==="no";
    if(!raw||!r.isHuman||!r.organic||r.locomotor!==LocomotorType.Infantry||r.speedType!==SpeedType.Foot||
        r.movementZone!==MovementZone.Infantry||unit.zone!==ZoneType.Ground||unit.onBridge||unit.tileElevation!==0||
        r.fearless||r.fraidycat||r.isCow||r.engineer||r.agent||r.infiltrate||r.occupier||r.assaulter||
        r.deployer||r.deployFire||r.deploysInto||r.undeploysInto||r.gunner||r.passengers||r.harvester||r.slaved||
        r.enslaves||r.spawned||r.spawns||r.naval||r.underwater||r.consideredAircraft||r.balloonHover||r.teleporter||
        r.selfHealing||r.ammo!==-1||r.operatorAny||r.operator?.length||
        !["Cyborg","Doggie","JumpJet","NotHuman","Fraidycat","Fearless","Engineer","Agent","Infiltrate","Occupier","Assaulter","Deployer","IsSimpleDeployer","DeployFire","Harvester","Slaved","Naval","Underwater","ConsideredAircraft","BalloonHover","Teleporter","SelfHealing"].every(ordinaryNo)||
        !r.primary||unit.primaryWeapon?.rules?.name!==r.primary||r.secondary||r.elitePrimary||r.eliteSecondary||unit.secondaryWeapon||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        unit.ammoTrait||unit.agentTrait||unit.transportTrait||unit.harvesterTrait||unit.deployerTrait||unit.disguiseTrait||
        unit.cloakableTrait||unit.mindControllerTrait||unit.phobosShieldTrait||unit.aresAttachEffectTrait||
        unit.airSpawnTrait||unit.spawnLinkTrait||unit.isPanicked||unit.guardMode||unit.veteranLevel!==VeteranLevel.None||
        !unit.suppressionTrait?.captureState)return false;
    const tile=unit.tile,map=game.map;
    return !!tile&&map?.tiles?.getByMapCoords(tile.rx,tile.ry)===tile&&map.mapBounds.isWithinBounds(tile)&&
        tile.landType===LandType.Clear&&tile.rampType===0&&!map.tileOccupation.getBridgeOnTile(tile)&&map.getTileZone(tile)===ZoneType.Ground;
}
function readSuppression(unit:any):SuppressionState|undefined {
    const s=unit.suppressionTrait?.captureState?.();
    return s?.version===1&&Number.isSafeInteger(s.suppressionTicks)&&s.suppressionTicks>=0&&s.suppressionTicks<=30&&
        typeof s.enabled==="boolean"?s:undefined;
}
function ordinarySettledOrPlainMovement(unit:any):boolean {
    if(unit.moveTrait?.isDisabled?.()!==false||unit.moveTrait?.isChronoAftereffectLocked?.()!==false||
        unit.attackTrait?.isSettledWithoutTargets?.()!==true)return false;
    const order=unit.unitOrderTrait, s=order?.captureState?.();
    if(s?.version!==2||s.orders?.length!==0||s.waypointPath!==null||s.currentWaypointIndex!==null)return false;
    if(unit.moveTrait.isIdle?.()===true&&order.isIdle?.()===true)return s.tasks?.length===0;
    const task=order.getCurrentTask?.(),t=s.tasks?.[0],m=t?.plainMoveState,o=t?.options;
    return unit.moveTrait.isMoving?.()===true&&task?.isMoveTask===true&&task.isRunning?.()===true&&
        s.tasks?.length===1&&t?.type==="move"&&t.status===TaskStatus.Running&&t.children?.length===0&&
        !t.isAttackMove&&!t.toBridge&&!t.needsPathUpdate&&!t.targetChangeRequested&&!t.cancelProcessed&&!t.cancelRepositionPending&&
        t.blockedPathNodes?.length===0&&m?.version===1&&m.actor===unit.id&&m.binding?.hasPath===true&&
        m.binding?.sharedLinePath===true&&m.binding?.hasPreviewPlan===false&&m.useChildTargetLines===false&&
        !!o&&!o.forceMove&&!o.allowOutOfBoundsTarget&&!o.strictCloseEnough&&!o.forceWaitOnPathBlocked&&
        o.closeEnoughTiles===0&&o.ignoredBlockerIds?.length===0&&o.pathFinderIgnoredBlockerIds?.length===0&&o.stopOnBlockerId===null;
}
export function captureOrdinarySuppressionStance(game:any,unit:any):OrdinarySuppressionStance|undefined {
    if(!canonicalBody(game,unit)||!ordinarySettledOrPlainMovement(unit)||
        unit.getUnderlyingStanceForCheckpoint()!==StanceType.None||unit.stance!==StanceType.Prone)return;
    const suppression=readSuppression(unit);
    if(!suppression?.enabled||suppression.suppressionTicks<=0||unit.suppressionTrait.isSuppressed()!==true)return;
    return {version:1,actor:unit.id,ownerIndex:unit.owner.playerListIndex,underlying:StanceType.None,effective:StanceType.Prone,
        suppression:{version:1,suppressionTicks:suppression.suppressionTicks,enabled:true}};
}
// Include the explicit raw value even at timer zero. A sticky explicit Prone
// must not share the hash of an otherwise identical ordinary standing body.
// Do not change existing trait or object hashes or any unselected game stream.
export function ordinarySuppressionStanceHash(game:any,objects:readonly any[]):number|undefined {
    if(!selectedOrdinarySuppressionCheckpoint(game))return;
    const rows=objects.filter(o=>canonicalBody(game,o));if(!rows.length)return;
    const values:(number|string)[]=[YR_ORDINARY_DERIVED_INFANTRY_STANCE_MARKER,rows.length];
    for(const unit of rows){const timer=readSuppression(unit);values.push(unit.id,unit.getUnderlyingStanceForCheckpoint(),unit.stance,
        timer?.suppressionTicks??"invalid",timer?Number(timer.enabled):"invalid");}
    return fnv32aStrings(values);
}
