import {ObjectType} from "@/engine/type/ObjectType";
import {TiberiumType} from "@/engine/type/TiberiumType";
import {LandType} from "@/game/type/LandType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {TiberiumTrait} from "@/game/gameobject/trait/TiberiumTrait";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {MoveState,MoveResult,CollisionState} from "@/game/gameobject/trait/MoveTrait";
import {GameModeType} from "@/game/ini/GameModeType";
import {GameSpeed} from "@/game/GameSpeed";
import {TaskStatus} from "../system/TaskStatus";
import {WaitMinutesTask} from "../system/WaitMinutesTask";
import {paidFactory,oreAt,ordinaryPaidOreRefinery,captureOrdinaryPaidUnloadIdentity} from "./OrdinaryPaidOreUnloadCheckpoint";
import {ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD,bindPaidGatherChild,getPaidGatherChildBinding,isInitialPaidGatherSource,
    type InitialPaidGatherSource,type PaidGatherCollectionBinding,type PaidGatherCollectionReceipt,type PaidGatherPriorUnload} from "./OrdinaryPaidOreGatherType";
import {sameOrdinaryPaidGatherWire as same} from "./OrdinaryPaidGatherWireEquality";
import type {PaidHarvestReturnOrigin,PaidOreDockReceipt} from "./OrdinaryPaidOreUnloadType";
import type {TaskStateContext} from "../TaskStateRegistry";

const firstReturns=new WeakMap<PaidGatherCollectionBinding,PaidHarvestReturnOrigin>();
const mintedCollections=new WeakSet<object>(),preparedFirst=new WeakSet<object>(),completedFirst=new WeakSet<object>();
const secondSources=new WeakSet<object>(),takenSecondSources=new WeakSet<object>();
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&(n as number)>=0;
const flat=(game:any,t:any)=>!!t&&game.map.tiles.getByMapCoords(t.rx,t.ry)===t&&game.map.mapBounds.isWithinBounds(t)&&
    t.z===0&&t.rampType===0&&game.map.getTileZone(t)===ZoneType.Ground&&!game.map.tileOccupation.getBridgeOnTile(t);

/** The proven initial paid single human two-slot stock battle, not a claim
 * about AI/extra passive houses, mixed profiles, observers or other modes. */
export function isOrdinaryPaidGatherHuman(game:any,owner:any):boolean{
    const p=game?.playerList?.getAll?.(),human=game?.gameOpts?.humanPlayers,ai=game?.gameOpts?.aiPlayers,neutral=game?.getCivilianPlayer?.();
    if(game?.campaignMode!==false||game.gameModeType!==GameModeType.Battle||game.rules?.multiEngineerPolicy!=="legacy"||
        game.rules?.npatchEdition!=="none"||game.rules?.phobosEdition!=="none"||!Array.isArray(p)||p.length!==3||
        !Array.isArray(human)||human.filter(x=>x!=null).length!==2||!Array.isArray(ai)||ai.some(x=>x!=null)||
        game.botManager?.isOrdinaryPaidGatherHumanOnly?.(game)!==true||!neutral||neutral.isNeutral!==true||
        neutral.isAi!==false||neutral.isObserver||!natural(neutral.playerListIndex)||p[neutral.playerListIndex]!==neutral)return false;
    const others=p.filter((x:any)=>x!==neutral);
    if(!others.includes(owner)||others.length!==2||others.some((x:any)=>x.isAi!==false||x.isNeutral||x.isObserver||
        x.defeated!==false||x.resigned||x.dropped||!natural(x.playerListIndex)||p[x.playerListIndex]!==x))return false;
    const names=human.filter(x=>x!=null).map(x=>x.name);
    return names.every(x=>typeof x==="string")&&new Set(names).size===2&&others.every((x:any)=>names.includes(x.name));
}

function sourceExact(game:any,actor:any,source:InitialPaidGatherSource|undefined):source is InitialPaidGatherSource{
    return !!source&&(source.prior?secondSources.has(source):isInitialPaidGatherSource(source))&&source.game===game&&source.actor===actor&&source.spawnTick===source.paid.tick&&
        actor?.harvesterTrait?.getPaidOrdinaryOrigin?.()===source.paid&&Object.isFrozen(source.paid)&&
        source.paid.actor===actor.id&&source.paid.owner===actor.owner?.playerListIndex&&source.paid.price===actor.purchaseValue&&
        actor.isSpawned&&!actor.isDestroyed&&!actor.isDisposed&&!actor.limboData&&
        game.world.hasObjectId(actor.id)&&game.world.getObjectById(actor.id)===actor;
}
export function startInitialPaidGather(game:any,actor:any,source:InitialPaidGatherSource|undefined):number|undefined{
    try{
        if(sourceExact(game,actor,source)&&actor.harvesterTrait.isEmpty()&&natural(game.currentTick)&&game.currentTick>=source.spawnTick&&
            (!source.prior||(takenSecondSources.has(source)&&game.currentTick===source.prior.receipt.payoutTick)))
            return game.currentTick;
    }catch{/* Unmarked ordinary task. */}
}

/** Metadata is created only after the genuine ore collection/cargo update
 * and exact normal blocking child creation. No collection occurs here. */
export function mintPaidGatherCountdown(game:any,actor:any,source:InitialPaidGatherSource|undefined,startedTick:number|undefined,
    tile:any,ore:any,bailsBefore:number,collectedType:TiberiumType|undefined,counters:{invalid:boolean;oreId?:number;initialBails?:number;bails:number},
    child:WaitMinutesTask):PaidGatherCollectionBinding|undefined{
    try{
        const initial=source?.prior?source.prior.receipt.returned.bails:9;
        if(!sourceExact(game,actor,source)||!natural(startedTick)||startedTick<source.spawnTick||startedTick>game.currentTick||
            !natural(game.currentTick)||collectedType!==TiberiumType.Ore||counters.invalid||
            counters.oreId!==ore?.id||counters.initialBails!==initial||![1,2].includes(counters.bails)||actor.rules.storage!==2||
            actor.rules.buildLimit!==-1||!isOrdinaryPaidGatherHuman(game,actor.owner)||!flat(game,tile)||
            !ordinaryPaidOreRefinery(game,actor,actor.owner.getOwnedObjects(true).find((x:any)=>x.isBuilding?.()&&x.rules.refinery))||
            actor.tile!==tile||ore.tile!==tile||oreAt(game,tile)!==ore||actor.harvesterTrait.ore!==counters.bails||
            actor.harvesterTrait.gems!==0||bailsBefore!==initial-counters.bails+1||
            ore.traits.get(TiberiumTrait).getBailCount()!==initial-counters.bails||
            (source.prior&&(source.prior.ore!==ore||source.prior.tile!==tile||startedTick!==source.prior.receipt.payoutTick))||
            child.constructor!==WaitMinutesTask||child.status!==TaskStatus.NotStarted||
            child.getDeterministicState().ticks!==GameSpeed.BASE_TICKS_PER_SECOND||getPaidGatherChildBinding(child))return;
        const receipt:PaidGatherCollectionReceipt=Object.freeze({version:1,paid:source.paid,actor:actor.id,
            owner:actor.owner.playerListIndex,factory:source.paid.factory,oreId:ore.id,
            cell:Object.freeze({rx:tile.rx,ry:tile.ry}),initialBails:initial,previousBails:bailsBefore,currentBails:bailsBefore-1,
            cargo:counters.bails,paidBails:counters.bails,spawnTick:source.spawnTick,startedTick,collectionTick:game.currentTick,
            ...(source.prior?{priorUnload:source.prior.receipt}:{})});
        const binding=Object.freeze({source,ore,tile,receipt});
        mintedCollections.add(binding);
        bindPaidGatherChild(child,binding);
        return binding;
    }catch{return undefined;}
}
function stationary(move:any):boolean{
    return move?.version===1&&move.moveState===MoveState.Idle&&move.collisionState===CollisionState.Resolved&&
        move.disabled===false&&move.chronoAftereffectLocked===false&&move.speedPenalty===0&&move.lastMoveResult===MoveResult.Success&&
        move.lastTileSpeed===1&&move.locomotorKind===null&&
        same(move.velocity,{x:0,y:0,z:0})&&Array.isArray(move.reservedPathNodes)&&move.reservedPathNodes.length===0&&
        move.currentWaypoint===null&&same(move.pathIdentity,{reservationLayers:[],waypointLayer:null,waypointReservationIndex:-1});
}
export function captureOrdinaryPaidGatherIdentity(game:any,actor:any,source:InitialPaidGatherSource|undefined,
    startedTick:number|undefined,binding:PaidGatherCollectionBinding|undefined,child:WaitMinutesTask,task:any):Record<string,unknown>|undefined{
    try{
        if(!sourceExact(game,actor,source)||!binding||!mintedCollections.has(binding)||binding.source!==source||getPaidGatherChildBinding(child)!==binding||
            !natural(startedTick)||startedTick!==binding.receipt.startedTick||
            !isOrdinaryPaidGatherHuman(game,actor.owner)||task.initialTarget!==undefined||task.explicitOrder!==false||
            task.forceMoveTried!==false||task.target!==actor.tile||task.target!==binding.tile||task.paidOrdinaryInvalid!==false||
            actor.rules.storage!==2||actor.rules.buildLimit!==-1||actor.onBridge!==false||actor.tileElevation!==0||
            actor.empTrait?.isUnderEMP?.()||actor.warpedOutTrait?.isActive?.()||actor.isCrashing||
            !flat(game,actor.tile))return;
        const o=actor.owner,r=binding.receipt,ore=binding.ore,h=actor.harvesterTrait.captureState(),move=actor.moveTrait.captureState();
        const initial=source.prior?source.prior.receipt.returned.bails:9;
        const prior=source.prior;
        const factory=paidFactory(game,actor,source.paid);
        const refinery=o.getOwnedObjects(true).find((x:any)=>x.isBuilding?.()&&x.rules.refinery);
        if(!factory||!ordinaryPaidOreRefinery(game,actor,refinery)||r.paid!==source.paid||
            r.actor!==actor.id||r.owner!==o.playerListIndex||r.factory!==factory.id||r.oreId!==ore.id||
            r.cell.rx!==actor.tile.rx||r.cell.ry!==actor.tile.ry||oreAt(game,actor.tile)!==ore||
            actor.tile.landType!==LandType.Tiberium||r.initialBails!==initial||![1,2].includes(r.cargo)||
            r.previousBails!==initial-r.cargo+1||r.currentBails!==initial-r.cargo||r.paidBails!==r.cargo||
            (prior?(r.priorUnload!==prior.receipt||prior.ore!==ore||prior.tile!==actor.tile||
                prior.receipt.dock.refinery!==refinery.id||startedTick!==prior.receipt.payoutTick):r.priorUnload!==undefined)||
            r.spawnTick!==source.spawnTick||r.startedTick!==startedTick||r.collectionTick<startedTick||r.collectionTick>=game.currentTick||
            task.paidOrdinaryOreId!==ore.id||task.paidOrdinaryInitialBails!==r.initialBails||task.paidOrdinaryBails!==r.paidBails||
            ore.traits.get(TiberiumTrait).getBailCount()!==r.currentBails||
            h.status!==HarvesterStatus.Harvesting||h.ore!==r.cargo||h.gems!==0||h.lastGatherExplicit!==false||
            h.autoGatherOnNextIdle!==false||h.ticksSinceLastRefineryCheck!==0||h.ticksSinceLastOreCheck!==0||
            !same(h.lastOreSite,{x:actor.tile.rx,y:actor.tile.ry})||!stationary(move))return;
        const link=actor.traits.find(DockableTrait),dock=refinery.dockTrait.captureState();
        if(!link||link.dock||link.reservedDock||!same(dock,{version:1,docked:[null],reserved:[null]}))return;
        const here=game.map.tileOccupation.getObjectsOnTile(actor.tile);
        if(here.length!==2||!here.includes(actor)||!here.includes(ore))return;
        for(const body of game.world.getAllObjects())if(body.dockTrait&&(body.dockTrait.isDocked(actor)||body.dockTrait.hasReservedDockForUnit(actor)))return;
        const built=o.getUnitsBuilt(ObjectType.Vehicle),credits=o.credits,queue=o.production.getQueueForFactory(FactoryType.UnitType);
        if(built!==1||o.getLimitedUnitsBuilt(actor.name)!==1||!natural(credits)||!natural(game.gameOpts.credits)||
            credits!==(prior?prior.receipt.afterCredits:game.gameOpts.credits-source.paid.price))return;
        return {actor:actor.id,owner:o.playerListIndex,factory:factory.id,refinery:refinery.id,ore:ore.id,
            receipt:r,cargo:r.cargo,credits,built,buildLimit:o.captureBuildLimitState(),queue:queue.captureState(),dock};
    }catch{return undefined;}
}
/** Called only when the original full gather's final blocking child has
 * completed naturally, before scheduling that concrete normal return. */
export function firstPaidGatherReturnBinding(game:any,actor:any,binding:PaidGatherCollectionBinding|undefined,
    origin:PaidHarvestReturnOrigin|undefined):PaidGatherCollectionBinding|undefined{
    try{
        const s=binding?.source,r=binding?.receipt;
        if(!binding||!mintedCollections.has(binding)||firstReturns.has(binding)||!r||!sourceExact(game,actor,s)||s.prior||!origin||!isOrdinaryPaidGatherHuman(game,actor.owner)||
            !paidFactory(game,actor,s.paid)||origin.paid!==s.paid||origin.oreId!==r.oreId||origin.cargo!==2||
            origin.bails!==7||origin.tick!==game.currentTick||r.initialBails!==9||r.previousBails!==8||r.currentBails!==7||
            r.cargo!==2||r.paidBails!==2||r.priorUnload!==undefined||r.paid!==s.paid||r.actor!==actor.id||
            r.owner!==actor.owner.playerListIndex||r.factory!==s.paid.factory||r.spawnTick!==s.spawnTick||
            r.cell.rx!==origin.cell.rx||r.cell.ry!==origin.cell.ry||binding.tile!==actor.tile||
            binding.ore!==oreAt(game,actor.tile)||binding.ore.id!==origin.oreId||
            game.currentTick!==r.collectionTick+GameSpeed.BASE_TICKS_PER_SECOND+1||
            actor.owner.credits!==game.gameOpts.credits-s.paid.price||
            actor.owner.getUnitsBuilt(ObjectType.Vehicle)!==1||actor.owner.getLimitedUnitsBuilt(actor.name)!==1)return;
        firstReturns.set(binding,origin);
        return binding;
    }catch{return undefined;}
}

interface CompletedFirstUnload {
    readonly first:PaidGatherCollectionBinding;
    readonly returned:PaidHarvestReturnOrigin;
    readonly dock:PaidOreDockReceipt;
    readonly host:any;
    readonly credits:number;
    readonly payout:number;
    readonly tick:number;
}
// This is a read-only admission at the actual unloading code before any
// credits/cargo writes. No action, task, ore, lease or bank is changed here.
export function prepareFirstPaidUnload(game:any,actor:any,host:any,first:PaidGatherCollectionBinding|undefined,
    returned:PaidHarvestReturnOrigin|undefined,dock:PaidOreDockReceipt|undefined):CompletedFirstUnload|undefined{
    try{
        if(!first||!returned||firstReturns.get(first)!==returned||!dock||!sourceExact(game,actor,first.source)||first.source.prior||
            !isOrdinaryPaidGatherHuman(game,actor.owner)||returned.paid!==first.source.paid||
            returned.oreId!==first.receipt.oreId||returned.bails!==7||returned.cargo!==2||
            returned.cell.rx!==first.receipt.cell.rx||returned.cell.ry!==first.receipt.cell.ry||
            dock.tick<=returned.tick||game.currentTick!==dock.tick+2*GameSpeed.BASE_TICKS_PER_SECOND+1||
            first.ore!==oreAt(game,first.tile)||completedFirst.has(first.source))return;
        const identity=captureOrdinaryPaidUnloadIdentity(game,actor,host,returned,dock),credits=actor.owner.credits,
            payout=returned.cargo*game.rules.getTiberium(TiberiumType.Ore).value;
        if(!identity||identity.credits!==credits||identity.built!==1||identity.cargo!==2||
            actor.owner.getLimitedUnitsBuilt(actor.name)!==1||!natural(credits)||!natural(payout)||payout===0||
            credits!==game.gameOpts.credits-first.source.paid.price||!natural(credits+payout))return;
        const prepared=Object.freeze({first,returned,dock,host,credits,payout,tick:game.currentTick});
        preparedFirst.add(prepared);
        return prepared;
    }catch{return undefined;}
}
/** Only the actual normal paid unload path calls this *after* its existing
 * bank/cargo writes, before the normal automatic next Gather is scheduled. */
export function finishFirstPaidUnload(game:any,actor:any,p:CompletedFirstUnload|undefined):InitialPaidGatherSource|undefined{
    try{
        if(!p||!preparedFirst.has(p)||!sourceExact(game,actor,p.first.source)||completedFirst.has(p.first.source)||
            game.currentTick!==p.tick||!actor.harvesterTrait.isEmpty()||actor.owner.credits!==p.credits+p.payout||
            actor.owner.tiberiumStorage!==0||!ordinaryPaidOreRefinery(game,actor,p.host)||
            p.first.ore!==oreAt(game,p.first.tile)||p.first.ore.traits.get(TiberiumTrait).getBailCount()!==7)return;
        const first=p.first.source,receipt:PaidGatherPriorUnload=Object.freeze({version:1,firstCollection:p.first.receipt,
            returned:p.returned,dock:p.dock,payoutTick:p.tick,beforeCredits:p.credits,afterCredits:p.credits+p.payout,payout:p.payout});
        completedFirst.add(first);
        const source=Object.freeze({game,actor,paid:first.paid,spawnTick:first.spawnTick,
            prior:Object.freeze({ore:p.first.ore,tile:p.first.tile,receipt})});
        secondSources.add(source);
        return source;
    }catch{return undefined;}
}
/** The public ordinary task factory may only take the exact one-shot
 * source just minted after the actual first unload, never an initial source,
 * copied receipt, or previously consumed source. */
export function takeSecondPaidGatherSource(game:any,source:InitialPaidGatherSource):InitialPaidGatherSource|undefined{
    try{
        if(!source.prior||!sourceExact(game,source.actor,source)||takenSecondSources.has(source)||
            game.currentTick!==source.prior.receipt.payoutTick||!source.actor.harvesterTrait.isEmpty()||
            source.actor.owner.credits!==source.prior.receipt.afterCredits)return;
        takenSecondSources.add(source);
        return source;
    }catch{return undefined;}
}
export function supportedOrdinaryGatherWait(parent:any,game:any):boolean{
    const c=parent?.children?.[0],remaining=GameSpeed.BASE_TICKS_PER_SECOND-(game.currentTick-parent?.receipt?.collectionTick-1);
    return parent?.type===ORDINARY_PAID_ORE_GATHER_TASK&&parent.version===1&&parent.status===TaskStatus.Running&&
        parent.cancellable===true&&parent.blocking===true&&parent.waitingForChildrenToFinish===false&&
        parent.preventOpportunityFire===false&&parent.preventLanding===true&&parent.isAttackMove===false&&
        Array.isArray(parent.children)&&parent.children.length===1&&c?.type===ORDINARY_PAID_ORE_GATHER_CHILD&&c.version===1&&
        c.actor===parent.actor&&c.ore===parent.ore&&c.collectionTick===parent.receipt.collectionTick&&
        natural(remaining)&&remaining<=GameSpeed.BASE_TICKS_PER_SECOND&&c.ticks===remaining&&
        c.status===(remaining===GameSpeed.BASE_TICKS_PER_SECOND?TaskStatus.NotStarted:TaskStatus.Running)&&
        c.cancellable===true&&c.blocking===true&&c.waitingForChildrenToFinish===false&&c.preventOpportunityFire===true&&
        c.preventLanding===true&&c.isAttackMove===false&&Array.isArray(c.children)&&c.children.length===0;
}
/** Existing actual independently replayed concrete task required. All
 * factories build detached objects; no onStart, movement or collection. */
export function validateOrdinaryGatherParent(payload:any,context:TaskStateContext,actor:any):any{
    const order=context.checkpointOrders as any,live=actor?.unitOrderTrait?.getCurrentTask?.(),
        desc=live?.captureOrdinaryPaidOreGatherCheckpoint?.();
    if(!actor||context.resolveObjectById?.(payload?.actor)!==actor||!desc||!same(payload,desc)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||!supportedOrdinaryGatherWait(payload,context.game))
        throw Error("Invalid ordinary paid initial ore gathering replay source");
    return live;
}
