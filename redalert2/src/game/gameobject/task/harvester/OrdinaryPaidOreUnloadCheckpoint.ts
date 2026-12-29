import {OreOverlayTypes} from "@/game/map/OreOverlayTypes";
import {ObjectType} from "@/engine/type/ObjectType";
import {TiberiumType} from "@/engine/type/TiberiumType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {BuildStatus} from "@/game/gameobject/Building";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {TiberiumTrait} from "@/game/gameobject/trait/TiberiumTrait";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {MoveState,CollisionState} from "@/game/gameobject/trait/MoveTrait";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {TaskStatus} from "../system/TaskStatus";
import {GameSpeed} from "@/game/GameSpeed";
import {ORDINARY_PAID_ORE_UNLOAD_TASK,ORDINARY_PAID_ORE_UNLOAD_CHILD,type PaidHarvesterOrigin,type PaidHarvestReturnOrigin,type PaidOreDockReceipt} from "./OrdinaryPaidOreUnloadType";
import type {TaskStateContext} from "../TaskStateRegistry";

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const canonical=(game:any,o:any)=>!!o&&Number.isSafeInteger(o.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
    game.world.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o;
const ground=(game:any,t:any)=>!!t&&game.map.tiles.getByMapCoords(t.rx,t.ry)===t&&game.map.mapBounds.isWithinBounds(t)&&
    game.map.getTileZone(t)===ZoneType.Ground&&!game.map.tileOccupation.getBridgeOnTile(t);
export function ordinaryMiner(game:any,actor:any):boolean{
    const r=actor?.rules,o=actor?.owner;
    return canonical(game,actor)&&o?.getOwnedObjects?.(true)?.includes(actor)&&!o.isNeutral&&!o.isAi&&!o.isObserver&&
        actor.isVehicle?.()&&r.harvester===true&&r.locomotor===LocomotorType.Vehicle&&r.movementZone===MovementZone.Normal&&r.speedType===SpeedType.Track&&
        !r.teleporter&&!r.slaved&&!r.enslaves&&!r.naval&&!r.consideredAircraft&&!r.balloonHover&&!actor.transportTrait&&
        actor.zone===ZoneType.Ground&&!actor.onBridge&&ground(game,actor.tile)&&actor.healthTrait.health===100&&
        !actor.moveTrait?.isDisabled?.()&&!actor.mindControllableTrait?.isActive?.()&&!actor.mindControllerTrait?.isActive?.()&&
        !!actor.harvesterTrait&&Number.isSafeInteger(r.storage)&&r.storage>0;
}
export function paidFactory(game:any,actor:any,paid:PaidHarvesterOrigin|undefined):any|undefined{
    if(!ordinaryMiner(game,actor)||!paid||paid.version!==1||paid.actor!==actor.id||paid.owner!==actor.owner.playerListIndex||
        !Number.isSafeInteger(paid.factory)||!game.world.hasObjectId(paid.factory)||!Number.isSafeInteger(paid.price)||paid.price<=0||
        actor.purchaseValue!==paid.price||!Number.isSafeInteger(paid.tick)||paid.tick<0||paid.tick>=game.currentTick||
        !same(paid,actor.harvesterTrait.getPaidOrdinaryOrigin?.()))return;
    const host=game.world.getObjectById(paid.factory),owner=actor.owner,production=owner.production,queue=production?.getQueueForFactory(FactoryType.UnitType);
    if(!canonical(game,host)||!host.isBuilding?.()||host.owner!==owner||!owner.getOwnedObjects(true).includes(host)||
        host.buildStatus!==BuildStatus.Ready||host.rules.deployTime||host.rules.cloning||host.warpedOutTrait?.isActive?.()||
        host.factoryTrait?.type!==FactoryType.UnitType||host.factoryTrait.status!==0/* Idle */||host.factoryTrait.deliveringUnit!==undefined||
        host.factoryTrait.deliveryRally!==undefined||!queue||queue.status!==QueueStatus.Idle||queue.currentSize!==0||
        production.getPrimaryFactory(FactoryType.UnitType)!==host||production.usesAresFactoryRouting?.(actor.rules)||
        owner.getOwnedObjects(true).some((x:any)=>x.factoryTrait?.isCloningVats))return;
    return host;
}
export function oreAt(game:any,tile:any):any|undefined{
    if(!ground(game,tile))return;
    const overlays=game.map.tileOccupation.getGroundObjectsOnTile(tile).filter((o:any)=>o.isOverlay?.()&&o.isTiberium?.());
    const ore=overlays[0],tib=ore?.traits?.find(TiberiumTrait);
    if(overlays.length!==1||!canonical(game,ore)||!OreOverlayTypes.isRiparius(ore.overlayId)||!tib||tib.getTiberiumType()!==TiberiumType.Ore||tib.getBailCount()<=0)return;
    return ore;
}
/** Mint only at the real full auto GatherOreTask return decision. */
export function capturePaidHarvestReturnOrigin(game:any,actor:any,tile:any,sourceId:number,remainingBails:number):PaidHarvestReturnOrigin|undefined{
    const h=actor?.harvesterTrait,paid=h?.getPaidOrdinaryOrigin?.(),state=h?.captureState?.();
    if(!paidFactory(game,actor,paid)||!state||state.status!==HarvesterStatus.Harvesting||state.lastGatherExplicit!==false||
        state.autoGatherOnNextIdle!==false||state.ore!==actor.rules.storage||state.gems!==0||actor.tile!==tile||
        state.lastOreSite?.x!==tile?.rx||state.lastOreSite?.y!==tile?.ry)return;
    const ore=oreAt(game,tile),move=actor.moveTrait.captureState();
    if(!ore||ore.id!==sourceId||ore.traits.get(TiberiumTrait).getBailCount()!==remainingBails||move.moveState!==MoveState.Idle||move.currentWaypoint||move.reservedPathNodes.length||
        actor.traits.find(DockableTrait)?.dock||actor.traits.find(DockableTrait)?.reservedDock)return;
    return Object.freeze({version:1,paid,oreId:ore.id,cell:Object.freeze({rx:tile.rx,ry:tile.ry}),
        bails:ore.traits.get(TiberiumTrait).getBailCount(),cargo:state.ore as number,tick:game.currentTick});
}
/** Exact conventional one-slot refinery; no authored alternate unload cell or
 * custom facing/storage/purifier, ownership/competition or other facility. */
export function ordinaryPaidOreRefinery(game:any,actor:any,host:any):boolean{
    const owner=actor.owner,r=host?.rules,owned=owner.getOwnedObjects(true),f=host?.getFoundation?.();
    return canonical(game,host)&&host.isBuilding?.()&&host.owner===owner&&owned.includes(host)&&r.refinery===true&&
        host.buildStatus===BuildStatus.Ready&&host.healthTrait.health===100&&!host.warpedOutTrait?.isActive?.()&&!host.empTrait?.isUnderEMP?.()&&
        !r.enslaves&&!r.aresAntaresType?.refinery?.useStorage&&!r.cloning&&!host.rules.orePurifier&&owner.tiberiumStorage===0&&
        !!host.dockTrait&&r.numberOfDocks===1&&f?.width===4&&f.height===3&&!host.dockTrait.getDockUnloadCell?.()&&
        host.dockTrait.getDockUnloadFacing()===270&&ground(game,host.tile)&&
        owned.filter((o:any)=>o.isBuilding?.()&&o.rules.refinery).length===1&&
        owned.filter((o:any)=>o.harvesterTrait).length===1&&
        !owned.some((o:any)=>o.rules?.orePurifier||o.factoryTrait?.isCloningVats);
}
export function captureOrdinaryPaidUnloadIdentity(game:any,actor:any,host:any,origin:PaidHarvestReturnOrigin|undefined,receipt:PaidOreDockReceipt|undefined):Record<string,unknown>|undefined{
    if(!origin||origin.version!==1||!receipt||receipt.version!==1||receipt.actor!==actor?.id||receipt.refinery!==host?.id||receipt.slot!==0||
        !Number.isSafeInteger(receipt.tick)||receipt.tick<origin.tick||receipt.tick>=game.currentTick||
        !Number.isSafeInteger(origin.tick)||origin.tick<origin.paid.tick||origin.tick>=game.currentTick)return;
    const factory=paidFactory(game,actor,origin.paid),h=actor.harvesterTrait.captureState();
    if(!factory||!ordinaryPaidOreRefinery(game,actor,host)||h.status!==HarvesterStatus.Unloading||h.lastGatherExplicit!==false||
        h.autoGatherOnNextIdle!==false||h.ore!==origin.cargo||h.ore!==actor.rules.storage||h.gems!==0||
        h.lastOreSite?.x!==origin.cell.rx||h.lastOreSite?.y!==origin.cell.ry)return;
    const tile=game.map.tiles.getByMapCoords(origin.cell.rx,origin.cell.ry),ore=oreAt(game,tile),dock=host.dockTrait.captureState(),link=actor.traits.find(DockableTrait),move=actor.moveTrait.captureState();
    if(!ore||ore.id!==origin.oreId||ore.traits.get(TiberiumTrait).getBailCount()!==origin.bails||actor.tile!==host.dockTrait.getDockTile(0)||
        actor.tile.rx!==host.tile.rx+3||actor.tile.ry!==host.tile.ry+1||actor.direction!==270||
        !same(dock,{version:1,docked:[actor.id],reserved:[actor.id]})||link?.dock!==host||link.reservedDock!==host||
        move.moveState!==MoveState.Idle||move.collisionState!==CollisionState.Resolved||move.disabled!==false||move.locomotorKind!==null||
        move.currentWaypoint||move.reservedPathNodes.length||!same(move.velocity,{x:0,y:0,z:0}))return;
    // The actual berth and source ore are uncontested in the supported
    // ordinary phase. Cross-container duplicates are checked again preflight.
    const site=game.map.tileOccupation.getGroundObjectsOnTile(tile),berth=game.map.tileOccupation.getGroundObjectsOnTile(actor.tile);
    if(site.length!==1||site[0]!==ore||berth.length!==2||!berth.includes(actor)||!berth.includes(host))return;
    for(const o of game.world.getAllObjects())if(o!==host&&o.dockTrait&&(o.dockTrait.isDocked(actor)||o.dockTrait.hasReservedDockForUnit(actor)))return;
    const owner=actor.owner,built=owner.getUnitsBuilt(ObjectType.Vehicle),credits=owner.credits,queue=owner.production.getQueueForFactory(FactoryType.UnitType);
    if(!Number.isSafeInteger(built)||built<=0||!Number.isSafeInteger(credits)||credits<0)return;
    return {actor:actor.id,host:host.id,factory:factory.id,ore:ore.id,origin,receipt,dock,cargo:h.ore,credits,built,queue:queue.captureState()};
}
export function supportedOrdinaryUnloadWait(parent:any,game:any):boolean{
    const c=parent?.children?.[0],remaining=2*GameSpeed.BASE_TICKS_PER_SECOND-(game.currentTick-parent?.receipt?.tick-1);
    return parent?.type===ORDINARY_PAID_ORE_UNLOAD_TASK&&parent.version===1&&parent.status===TaskStatus.Running&&
        parent.cancellable===true&&parent.blocking===true&&parent.waitingForChildrenToFinish===false&&
        parent.preventOpportunityFire===true&&parent.preventLanding===true&&parent.isAttackMove===false&&
        Array.isArray(parent.children)&&parent.children.length===1&&c?.type===ORDINARY_PAID_ORE_UNLOAD_CHILD&&c.version===1&&
        c.actor===parent.actor&&c.host===parent.host&&Number.isSafeInteger(remaining)&&remaining>=0&&remaining<=2*GameSpeed.BASE_TICKS_PER_SECOND&&
        c.ticks===remaining&&c.status===(remaining===2*GameSpeed.BASE_TICKS_PER_SECOND?TaskStatus.NotStarted:TaskStatus.Running)&&
        c.cancellable===true&&c.blocking===true&&c.waitingForChildrenToFinish===false&&c.preventOpportunityFire===true&&
        c.preventLanding===true&&c.isAttackMove===false&&Array.isArray(c.children)&&c.children.length===0;
}
/** The detached parent/child factories still demand the independently replayed
 * concrete task receipt. The narrow world preflight ran before any writes. */
export function validateOrdinaryUnloadParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,live=actor?.unitOrderTrait?.getCurrentTask?.()?.captureOrdinaryPaidOreUnloadCheckpoint?.();
    if(!host||context.resolveObjectById?.(payload?.actor)!==actor||!live||!same(live,payload)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||!Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||!supportedOrdinaryUnloadWait(payload,context.game))
        throw Error("Invalid ordinary paid ore unloading checkpoint");
}
