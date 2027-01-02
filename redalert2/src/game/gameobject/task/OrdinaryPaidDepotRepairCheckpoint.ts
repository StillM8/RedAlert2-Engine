import {YR_ORDINARY_AREA_ARMOR_POLICY} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {MoveState,CollisionState} from "@/game/gameobject/trait/MoveTrait";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {getFoundationRallyCell} from "@/game/art/Foundation";
import {GameSpeed} from "@/game/GameSpeed";
import {type OrdinaryPaidDepotDelivery,type OrdinaryPaidDepotDock,type OrdinaryPaidDepotPulse} from "./OrdinaryPaidDepotRepairType";

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const canonical=(game:any,o:any)=>!!o&&Number.isSafeInteger(o.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
    game.world.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
const ground=(game:any,t:any)=>!!t&&game.map.tiles.getByMapCoords(t.rx,t.ry)===t&&game.map.mapBounds.isWithinBounds(t)&&
    game.map.getTileZone(t)===ZoneType.Ground&&!game.map.tileOccupation.getBridgeOnTile(t);
const cell=(t:any)=>({rx:t.rx,ry:t.ry});
const ownerHuman=(o:any)=>!!o&&!o.isAi&&!o.isNeutral&&!o.isObserver;
const positiveInt32=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=0x7fffffff;
// Native UnitTypeClass uses the configured RepairStep. Repair_Cost uses
// Raw_Cost/(MaxStrength/step) with two integer divisions before applying the
// percentage. The whole fee and HP step are independent; a partial balance
// cannot buy a fraction of a pulse.
function stockGroundDepotTypeMath(game:any,actor:any):{step:number;fee:number;percent:number;rate:number}|undefined{
    const rules=game?.rules,r=actor?.rules,o=actor?.owner,paid=actor?.traits?.find?.(DockableTrait)?.getOrdinaryPaidDepotDelivery?.();
    if(rules?.yrOrdinaryAreaArmorPolicy!==YR_ORDINARY_AREA_ARMOR_POLICY||rules.multiEngineerPolicy!=="legacy"||
        rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||!paid||!r||!o||o.isAi!==false||
        o.isCombatant?.()!==true||o.tiberiumStorage!==0||!Number.isSafeInteger(o.credits)||o.credits<0||
        !paidFactory(game,actor,paid)||r.type!==ObjectType.Vehicle||rules.vehicleRules.get(r.name)!==r||
        r.underwater||r.organic||r.naval||r.harvester||r.passengers||r.spawns||r.spawned||r.missileSpawn||
        r.carryall||r.manualReload||r.deployer||r.deploysInto||r.undeploysInto||r.operatorAny||r.operator?.length||
        r.aresAntaresType?.convert||r.aresChronoPrison||r.aresAttachEffect||r.aresAntaresType?.fakeOf||
        actor.submergibleTrait||actor.cloakableTrait||actor.disguiseTrait||actor.airSpawnTrait||
        actor.phobosShieldTrait||actor.aresAttachEffectTrait||actor.parasiteableTrait?.isInfested?.()||
        actor.parasiteableTrait?.isParalyzed?.()||actor.invulnerableTrait?.isActive?.()||
        actor.magnetizedTrait?.isActive?.())return;
    const raw=r.cost,max=actor.healthTrait.getMaxHitPoints(),repair=rules.general.repair,
        step=repair.repairStep,percent=repair.repairPercent,rate=repair.uRepairRate,
        section=rules.getIni().getSection(r.name);
    if(!positiveInt32(raw)||!positiveInt32(max)||max!==r.strength||raw!==r.effectiveCost||raw!==paid.price||
        raw!==actor.purchaseValue||section?.get("Cost")!==String(raw)||section?.get("Strength")!==String(max)||
        !positiveInt32(step)||step>max||!Number.isFinite(percent)||percent<=0||percent>1||
        !Number.isFinite(rate)||rate<=0||
        (r.aresUnit?.other?.factoryPlantMultiplier!==undefined&&r.aresUnit.other.factoryPlantMultiplier!==1))return;
    // Scope the currently undiscounted, cash-only paid owner. Don't infer
    // an effective stock price from a malformed or discounted provider.
    for(const b of o.buildings??[]){
        const bonus=b.rules?.factoryPlantBonuses?.Units;
        if(b.owner===o&&b.isSpawned&&!b.isDestroyed&&!b.isDisposed&&bonus!==undefined&&bonus!==1)return;
    }
    const denominator=Math.floor(max/step),base=Math.floor(raw/denominator),
        integerFee=Math.floor(base*percent),floatBoundary=Math.floor(Math.fround(Math.fround(base)*Math.fround(percent)));
    if(integerFee!==floatBoundary||!Number.isSafeInteger(integerFee)||integerFee<0||integerFee>0x7fffffff)return;
    return {step,fee:Math.max(1,integerFee),percent,rate};
}
/** Selected-native host scope only. Do not broaden or narrow the existing
 * legacy ordinary paid depot codec/geometry predicate. */
function stockGroundDepotHostMath(game:any,actor:any,host:any):ReturnType<typeof stockGroundDepotTypeMath>{
    const r=host?.rules,f=host?.getFoundation?.();
    if(!r||r.type!==ObjectType.Building||game.rules.buildingRules.get(r.name)!==r||
        !f||f.custom||f.width!==4||f.height!==3||r.unitRepair!==true||r.waterBound||r.underwater||r.naval||
        r.cloning||r.grinding||r.bunker||r.canBeOccupied||r.hospital||r.deployTime||r.deployer||
        r.undeploysInto||r.deploysInto||r.passengers||host.garrisonTrait||host.transportTrait||
        host.hospitalTrait||host.tankBunkerTrait||host.tunnelTrait||host.aresUpgradeTrait||
        host.aresAdvancedRubbleTrait||host.aresSecretLabPlanTrait||host.superWeaponTrait||host.superWeaponTraits?.length||
        r.aresBuilding?.fake||r.aresBuilding?.isPassable||r.aresBuilding?.tunnel||r.aresBuilding?.factoryExplicitOnly||
        r.aresBuilding?.cloningFacility)return;
    const section=game.rules.getIni().getSection(r.name);
    if(!section||!/^yes$/i.test(section.get("UnitRepair")??"")||
        (section.get("NumberOfDocks")!==undefined&&section.get("NumberOfDocks")!=="1")||
        section.get("UndeploysInto")!==undefined||section.get("DeploysInto")!==undefined)return;
    for(const flag of ["WaterBound","Underwater","Naval","Cloning","Grinding","Bunker","CanBeOccupied","Hospital","InfantryAbsorb","UnitAbsorb"]){
        const v=section.get(flag);
        if(v!==undefined&&!(typeof v==="string"&&/^no$/i.test(v)))return;
    }
    return stockGroundDepotTypeMath(game,actor);
}
export function ordinaryDepotRepairMath(game:any,actor:any,host?:any):{period:number;step:number;fee:number;percent:number;rate:number}|undefined{
    const native=stockGroundDepotHostMath(game,actor,host);
    if(native){
        const period=GameSpeed.BASE_TICKS_PER_SECOND*native.rate*60;
        // The existing clock envelope supports only integral, independently
        // replayed successful pulses. Fractional clocks stay unqualified.
        return Number.isSafeInteger(period)&&period>0?{period,...native}:undefined;
    }
    const r=game.rules.general.repair,rate=r.uRepairRate,percent=r.repairPercent,step=r.repairStep,
        period=GameSpeed.BASE_TICKS_PER_SECOND*rate*60,costPerHp=percent*actor.purchaseValue/actor.healthTrait.maxHitPoints,
        fee=Math.max(1,Math.floor(costPerHp*step));
    if(!Number.isSafeInteger(period)||period<=0||!Number.isSafeInteger(step)||step<=0||!Number.isFinite(rate)||rate<=0||
        !Number.isFinite(percent)||percent<=0||!Number.isFinite(costPerHp)||costPerHp<=0||!Number.isSafeInteger(fee)||fee<=0||
        Math.floor(fee/costPerHp)!==step)return;
    return {period,step,fee,percent,rate};
}
/** Only the existing authentic paid tail release, not purchaseValue on an
 * authored/pre-placed actor, grants ordinary depot inspection. */
function paidFactory(game:any,actor:any,paid:OrdinaryPaidDepotDelivery|undefined):any|undefined {
    const r=actor?.rules,o=actor?.owner;
    if(!canonical(game,actor)||!ownerHuman(o)||!actor.isVehicle?.()||r.organic||r.naval||r.consideredAircraft||r.balloonHover||r.teleporter||
        r.slaved||r.enslaves||actor.harvesterTrait||actor.transportTrait||r.locomotor!==LocomotorType.Vehicle||r.movementZone!==MovementZone.Normal||
        r.speedType!==SpeedType.Track||actor.zone!==ZoneType.Ground||actor.onBridge||!ground(game,actor.tile)||actor.tileElevation!==0||
        actor.warpedOutTrait?.isActive?.()||actor.empTrait?.isUnderEMP?.()||actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        actor.moveTrait?.isDisabled?.()||!paid||paid.version!==1||paid.actor!==actor.id||paid.owner!==o.playerListIndex||
        !Number.isSafeInteger(paid.price)||paid.price<=0||actor.purchaseValue!==paid.price||!Number.isSafeInteger(paid.tick)||paid.tick<0||paid.tick>=game.currentTick||
        !game.world.hasObjectId(paid.factory)||!same(paid,actor.traits.find(DockableTrait)?.getOrdinaryPaidDepotDelivery?.()))return;
    const factory=game.world.getObjectById(paid.factory),prod=o.production,queue=prod?.getQueueForFactory(FactoryType.UnitType),rally=factory?.rallyTrait?.getRallyPoint();
    if(!canonical(game,factory)||!factory.isBuilding?.()||factory.owner!==o||factory.buildStatus!==BuildStatus.Ready||factory.healthTrait.health!==100||
        factory.rules.deployTime||factory.rules.cloning||factory.factoryTrait?.type!==FactoryType.UnitType||factory.factoryTrait.status!==0||
        factory.factoryTrait.deliveringUnit!==undefined||factory.factoryTrait.deliveryRally!==undefined||!queue||queue.status!==QueueStatus.Idle||queue.currentSize!==0||
        prod.getPrimaryFactory(FactoryType.UnitType)!==factory||prod.usesAresFactoryRouting?.(r)||!ground(game,rally)||!same(paid.rally,cell(rally))||
        o.getOwnedObjects(true).some((x:any)=>x.factoryTrait?.isCloningVats))return;
    return factory;
}
/** Conventional authored depot geometry, an uncontested default ground
 * berth and rally, no alternate host/class or selected special repair. */
function ordinaryDepot(game:any,actor:any,host:any):boolean {
    const r=host?.rules,o=actor?.owner,f=host?.getFoundation?.(),berth=host?.dockTrait?.getDockTile?.(0),rally=host?.rallyTrait?.getRallyPoint?.();
    if(!canonical(game,host)||!host.isBuilding?.()||host.owner!==o||host.buildStatus!==BuildStatus.Ready||host.healthTrait.health!==100||
        !r.unitRepair||r.unitReload||r.refinery||r.hospital||r.naval||r.helipad||r.needsEngineer||r.phobosGroundDockRepair||host.helipadTrait||
        host.factoryTrait||host.unitReloadTrait||!host.unitRepairTrait||host.warpedOutTrait?.isActive?.()||host.empTrait?.isUnderEMP?.()||
        (host.poweredTrait&&!host.poweredTrait.isPoweredOn())||!host.unitOrderTrait?.isIdle?.()||r.numberOfDocks!==1||f?.width!==4||f.height!==3||
        !actor.rules.dock?.includes(host.name)||o.getOwnedObjects(true).filter((x:any)=>x.isBuilding?.()&&x.rules.unitRepair).length!==1||
        !ground(game,host.tile)||!ground(game,berth)||!ground(game,rally)||berth.rx!==host.tile.rx-1||berth.ry!==host.tile.ry+1)return false;
    const ro=getFoundationRallyCell(f);
    return ro.x===4&&ro.y===1&&rally.rx===host.tile.rx+ro.x&&rally.ry===host.tile.ry+ro.y;
}
function stationary(actor:any):boolean{
    const move=actor.moveTrait.captureState();
    return move.moveState===MoveState.Idle&&move.collisionState===CollisionState.Resolved&&move.disabled===false&&move.locomotorKind===null&&
        !move.currentWaypoint&&!move.reservedPathNodes.length&&same(move.velocity,{x:0,y:0,z:0});
}
function damaged(actor:any):boolean{
    const hp=actor.healthTrait.getHitPoints(),max=actor.healthTrait.getMaxHitPoints();
    return Number.isSafeInteger(hp)&&hp>0&&Number.isSafeInteger(max)&&hp<max;
}
export function eligibleOrdinaryPaidDepotOrder(game:any,actor:any,host:any):boolean{
    const link=actor?.traits?.find?.(DockableTrait),paid=link?.getOrdinaryPaidDepotDelivery?.();
    if(!paid)return false;
    const math=ordinaryDepotRepairMath(game,actor,host),native=stockGroundDepotHostMath(game,actor,host);
    // The existing genuine explicit route receipt may mark a selected
    // underfunded/fractional-clock route, but that is NOT a pulse receipt.
    // The strict snapshot preflight already refuses a marked unproved clock.
    return (!!native||!!math&&actor.owner.credits>=math.fee)&&!!paidFactory(game,actor,paid)&&ordinaryDepot(game,actor,host)&&damaged(actor)&&
        stationary(actor)&&!link.dock&&!link.reservedDock&&
        host.unitRepairTrait.isFreshOrdinaryPaidDepotClock?.()===true&&same(host.dockTrait.captureState(),{version:1,docked:[null],reserved:[null]})&&
        game.map.tileOccupation.getGroundObjectsOnTile(host.dockTrait.getDockTile(0)).length===0&&
        game.map.tileOccupation.getGroundObjectsOnTile(host.rallyTrait.getRallyPoint()).length===0;
}
/** Called only after MoveToDockTask really releases its own reservation and
 * docks an eligible first explicit actor. This method never makes a lease. */
export function captureOrdinaryPaidDepotDock(game:any,actor:any,host:any,slot:number):OrdinaryPaidDepotDock|undefined{
    const link=actor?.traits?.find?.(DockableTrait),paid=link?.getOrdinaryPaidDepotDelivery?.();
    if(!paid)return;
    const math=ordinaryDepotRepairMath(game,actor,host),native=stockGroundDepotHostMath(game,actor,host);
    if(slot!==0||(!native&&(!math||actor.owner.credits<math.fee))||!paidFactory(game,actor,paid)||!ordinaryDepot(game,actor,host)||!damaged(actor)||
        link.dock!==host||link.reservedDock||actor.tile!==host.dockTrait.getDockTile(0)||
        !same(host.dockTrait.captureState(),{version:1,docked:[actor.id],reserved:[null]})||
        host.unitRepairTrait.isFreshOrdinaryPaidDepotClock?.()!==true)return;
    return Object.freeze({version:1,actor:actor.id,host:host.id,owner:actor.owner.playerListIndex,slot:0,tick:game.currentTick,
        hp:actor.healthTrait.getHitPoints(),credits:actor.owner.credits,rally:Object.freeze(cell(host.rallyTrait.getRallyPoint()))});
}
/** Actual settled, explicitly admitted paid service-depot lease, not a
 * purchase-value inference or a fabricated clock. Does not mutate money,
 * hit points, tasks, timing or docking state. */
export function quoteStockYrGroundDepotRepairPulse(game:any,actor:any,host:any):{step:number;fee:number}|undefined{
    const native=stockGroundDepotHostMath(game,actor,host);
    if(!native)return;
    const link=actor.traits.find(DockableTrait),paid=link.getOrdinaryPaidDepotDelivery?.(),dock=link.getOrdinaryPaidDepotDock?.();
    if(!paid||!dock||!ordinaryDepot(game,actor,host)||dock.version!==1||dock.actor!==actor.id||
        dock.host!==host.id||dock.owner!==actor.owner.playerListIndex||dock.slot!==0||
        !Number.isSafeInteger(dock.tick)||dock.tick<=paid.tick||dock.tick>game.currentTick||
        !same(dock.rally,cell(host.rallyTrait.getRallyPoint()))||!damaged(actor)||!stationary(actor)||
        !actor.unitOrderTrait?.isIdle?.()||actor.tile!==host.dockTrait.getDockTile(0)||link.dock!==host||link.reservedDock||
        !host.dockTrait.isDocked(actor)||!host.dockTrait.occupiesDockTile(actor)||
        !same(host.dockTrait.captureState(),{version:1,docked:[actor.id],reserved:[null]})||
        !same(game.map.tileOccupation.getGroundObjectsOnTile(actor.tile).map((o:any)=>o.id),[actor.id])||
        game.map.tileOccupation.getGroundObjectsOnTile(host.rallyTrait.getRallyPoint()).length!==0)return;
    for(const o of game.world.getAllObjects())if(o!==host&&o.dockTrait&&(o.dockTrait.isDocked(actor)||o.dockTrait.hasReservedDockForUnit(actor)))return;
    return {step:native.step,fee:native.fee};
}
function dockIdentity(game:any,actor:any,host:any){
    const link=actor?.traits?.find?.(DockableTrait),paid=link?.getOrdinaryPaidDepotDelivery?.(),dock=link?.getOrdinaryPaidDepotDock?.();
    if(!paid||!dock)return;
    const factory=paidFactory(game,actor,paid),math=ordinaryDepotRepairMath(game,actor,host);
    if(!factory||!math||!ordinaryDepot(game,actor,host)||!dock||dock.version!==1||dock.actor!==actor.id||dock.host!==host.id||dock.owner!==actor.owner.playerListIndex||dock.slot!==0||
        !Number.isSafeInteger(dock.tick)||dock.tick<=paid.tick||dock.tick>game.currentTick||!same(dock.rally,cell(host.rallyTrait.getRallyPoint()))||
        !stationary(actor)||!actor.unitOrderTrait?.isIdle?.()||actor.tile!==host.dockTrait.getDockTile(0)||link.dock!==host||link.reservedDock||
        !same(host.dockTrait.captureState(),{version:1,docked:[actor.id],reserved:[null]})||
        !same(game.map.tileOccupation.getGroundObjectsOnTile(actor.tile).map((o:any)=>o.id),[actor.id])||
        game.map.tileOccupation.getGroundObjectsOnTile(host.rallyTrait.getRallyPoint()).length!==0)return;
    for(const o of game.world.getAllObjects())if(o!==host&&o.dockTrait&&(o.dockTrait.isDocked(actor)||o.dockTrait.hasReservedDockForUnit(actor)))return;
    return {link,paid,dock,factory,math};
}
export function captureOrdinaryPaidDepotPulse(game:any,actor:any,host:any,prior:OrdinaryPaidDepotPulse|undefined,beforeHp:number,beforeCredits:number,cooldown:number):OrdinaryPaidDepotPulse|undefined{
    const identity=dockIdentity(game,actor,host);
    if(!identity)return;
    const {dock,math}=identity,afterHp=actor.healthTrait.getHitPoints(),afterCredits=actor.owner.credits;
    if(cooldown!==math.period||!Number.isSafeInteger(beforeHp)||!Number.isSafeInteger(beforeCredits)||beforeHp<=0||beforeCredits<math.fee||
        afterHp-beforeHp!==math.step||beforeCredits-afterCredits!==math.fee||
        (prior?(prior.actor!==actor.id||prior.host!==host.id||prior.afterHp!==beforeHp||prior.afterCredits!==beforeCredits||game.currentTick!==prior.tick+math.period+1):
            (beforeHp!==dock.hp||beforeCredits!==dock.credits||game.currentTick<dock.tick||game.currentTick>dock.tick+1)))return;
    return Object.freeze({version:1,actor:actor.id,host:host.id,tick:game.currentTick,beforeHp,afterHp,beforeCredits,afterCredits,fee:math.fee,amount:math.step});
}
export function captureOrdinaryPaidDepotRepairIdentity(game:any,actor:any,host:any,pulse:OrdinaryPaidDepotPulse|undefined,status:number,cooldown:number,lastSuccess:boolean):Record<string,unknown>|undefined{
    const identity=dockIdentity(game,actor,host);
    if(!identity||!pulse||pulse.version!==1||pulse.actor!==actor.id||pulse.host!==host.id||!damaged(actor)||status!==1||!lastSuccess)return;
    const {paid,dock,factory,math}=identity,owner=actor.owner,hp=actor.healthTrait.getHitPoints(),credits=owner.credits,built=owner.getUnitsBuilt(ObjectType.Vehicle),
        expected=math.period-(game.currentTick-pulse.tick-1);
    if(!Number.isSafeInteger(pulse.tick)||pulse.tick<dock.tick||pulse.tick>=game.currentTick||!Number.isSafeInteger(expected)||expected<0||expected>math.period||cooldown!==expected||
        hp!==pulse.afterHp||credits!==pulse.afterCredits||pulse.afterHp-pulse.beforeHp!==math.step||pulse.beforeCredits-pulse.afterCredits!==math.fee||
        pulse.fee!==math.fee||pulse.amount!==math.step||credits<math.fee||!Number.isSafeInteger(built)||built<=0)return;
    return {version:1,actor:actor.id,host:host.id,factory:factory.id,owner:owner.playerListIndex,paid,dock,pulse,math,status,cooldownTicks:cooldown,lastRepairTickSuccessful:lastSuccess,
        hp,credits,built,lease:host.dockTrait.captureState(),berth:cell(actor.tile),rally:cell(host.rallyTrait.getRallyPoint())};
}
