import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";
import {MovementZone} from "@/game/type/MovementZone";
import {FactoryType} from "@/game/rules/TechnoRules";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryStatus";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {Coords} from "@/game/Coords";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";

export const YR_ORDINARY_AIR_RETURN_POLICY="yr-ordinary-uncached-near-primary-air-return-v1" as const;
export type YrOrdinaryAirReturnPolicy=typeof YR_ORDINARY_AIR_RETURN_POLICY|"legacy";
export function resolveYrOrdinaryAirReturnPolicy(profile:YrAreaArmorProfile|undefined,engineerPolicy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryAirReturnPolicy{
    return isMountedStockYrLegacyProfile(profile,engineerPolicy,npatch,phobos)?YR_ORDINARY_AIR_RETURN_POLICY:"legacy";
}
function flatLandTile(map:any,tile:any):boolean{
    return !!tile&&map?.tiles?.getByMapCoords(tile.rx,tile.ry)===tile&&map.mapBounds.isWithinBounds(tile)&&
        tile.landType===LandType.Clear&&tile.rampType===0&&!tile.onBridgeLandType&&
        !map.tileOccupation.getBridgeOnTile(tile)&&map.getTileZone(tile)===ZoneType.Ground;
}
/** Native cached-dock checks precede the ordinary nearest/leader search.
 * Only resolve the order-independent subset where two same-type, entirely
 * free operational pads agree on BOTH a clear distance advantage and the
 * current primary. Do not infer how native ties, competing leaders, mixed
 * dock types or radio failures are ordered. The cleared cache is not a
 * record of WHY it was cleared; no new loss-history or checkpoint state. */
export function selectYrOrdinaryUncachedReturn(world:any,unit:any,legacy:any):any|undefined{
    const rules=world?.rules,r=unit?.rules,owner=unit?.owner,map=world?.map,objects=world?.getWorld?.();
    const present=(obj:any)=>objects?.hasObjectId?.(obj.id)===true&&objects.getObjectById(obj.id)===obj;
    if(rules?.yrOrdinaryAirReturnPolicy!==YR_ORDINARY_AIR_RETURN_POLICY||
        rules.multiEngineerPolicy!=="legacy"||rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||
        !legacy||!r||!owner||owner.isAi!==false||owner.isCombatant?.()!==true||
        !unit.isAircraft?.()||!unit.isSpawned||unit.isDestroyed||unit.isDisposed||unit.isCrashing||unit.limboData||
        !present(unit)||!(unit.healthTrait?.getHitPoints?.()>0)||unit.zone!==ZoneType.Air||unit.onBridge||!unit.airportBoundTrait||unit.airportBoundTrait.preferredAirport!==undefined||
        !flatLandTile(map,unit.tile)||r.landable!==true||r.airportBound!==true||r.fighter!==true||
        r.organic!==false||r.naval!==false||r.locomotor!==LocomotorType.Aircraft||r.speedType!==SpeedType.Winged||
        r.movementZone!==MovementZone.Fly||r.consideredAircraft||r.balloonHover||r.teleporter||r.spawned||r.spawns||
        r.missileSpawn||r.passengers||r.carryall||r.slaved||r.deployer||r.deploysInto||r.undeploysInto||
        r.operatorAny||r.operator?.length||unit.spawnLinkTrait||unit.airSpawnTrait||unit.carryallTrait||unit.transportTrait||
        unit.aresAirRateTrait||unit.phobosShieldTrait||unit.aresAttachEffectTrait||unit.guardMode||
        unit.warpedOutTrait?.isActive?.()||unit.empTrait?.isUnderEMP?.()||unit.mindControllableTrait?.isActive?.()||
        !rules.general.padAircraft.includes(unit.name)||r.dock?.length!==1||r.dock[0]!==legacy.name)return undefined;
    const lease=unit.traits?.find?.(DockableTrait);
    if(!lease||lease.dock||lease.reservedDock||unit.unitOrderTrait?.isIdle?.()!==true||
        unit.attackTrait?.isSettledWithoutTargets?.()!==true)return undefined;
    const candidates=[...owner.buildings].filter((b:any)=>b.name===legacy.name) as any[];
    const primary=owner.production?.getPrimaryFactory(FactoryType.AircraftType);
    if(candidates.length!==2||!candidates.includes(legacy)||!candidates.includes(primary)||primary===legacy)return undefined;
    for(const host of candidates){
        const h=host.rules,foundation=host.getFoundation?.(),d=host.dockTrait,count=h?.numberOfDocks;
        if(!h||host.owner!==owner||!host.isBuilding?.()||!host.isSpawned||host.isDestroyed||host.isDisposed||host.limboData||
            !present(host)||!(host.healthTrait?.getHitPoints?.()>0)||host.buildStatus!==BuildStatus.Ready||!flatLandTile(map,host.tile)||host.tile.z!==unit.tile.z||
            h.helipad!==true||h.unitReload!==true||h.naval||h.waterBound||h.refinery||h.hospital||h.needsEngineer||
            h.cloning||h.grinding||h.aresBuilding?.cloningFacility||h.aresBuilding?.factoryExplicitOnly||h.aresBuilding?.isPassable||
            !foundation||foundation.custom||!host.helipadTrait||!host.unitReloadTrait||
            host.factoryTrait?.type!==FactoryType.AircraftType||host.factoryTrait.isCloningVats||
            host.factoryTrait.status!==FactoryStatus.Idle||host.unitOrderTrait?.isIdle?.()!==true||
            host.warpedOutTrait?.isActive?.()||host.empTrait?.isUnderEMP?.()||host.poweredTrait?.isPoweredOn?.()!==true||
            (count!==1&&count!==4)||!d||d.isValidUnitForDock(unit)!==true||
            d.getAvailableDockCount()!==count||d.getDockedUnits().length!==0)return undefined;
        const cells=d.getAllDockTiles();
        if(cells.length!==count||new Set(cells).size!==count||cells.some((cell:any,i:number)=>
            !flatLandTile(map,cell)||cell.z!==host.tile.z||d.hasReservedDockAt(i)||
            map.getGroundObjectsOnTile(cell).some((occupant:any)=>occupant!==host)))return undefined;
    }
    const at=unit.position.getMapPosition(),p=primary.position.getMapPosition(),q=legacy.position.getMapPosition();
    if(!at||!p||!q||![at.x,at.y,p.x,p.y,q.x,q.y].every(Number.isFinite))return undefined;
    // Native center-relative horizontal distance uses integer leptons.
    // Require at least one complete cell's advantage, avoiding precision,
    // center-rounding and nearly-equidistant ordering cases.
    const nx=Math.round(at.x)-Math.round(p.x),ny=Math.round(at.y)-Math.round(p.y),
        fx=Math.round(at.x)-Math.round(q.x),fy=Math.round(at.y)-Math.round(q.y);
    const near2=nx*nx+ny*ny,far2=fx*fx+fy*fy,cell=Coords.LEPTONS_PER_TILE;
    const margin=2*cell*(Math.abs(nx)+Math.abs(ny))+cell*cell;
    // Conservative squared-distance comparison (L1 bounds Euclidean
    // distance), integer-safe and free of a platform-specific sqrt/hypot.
    return [near2,far2,margin,near2+margin].every(Number.isSafeInteger)&&far2<=0x7fffffff&&near2+margin<far2?primary:undefined;
}
