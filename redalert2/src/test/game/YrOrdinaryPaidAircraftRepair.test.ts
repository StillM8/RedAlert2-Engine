import {aircraftRepairContent,type AircraftRepairCase} from "../helpers/YrOrdinaryPaidAircraftRepairContent";
import {CaptureOrder} from "@/game/order/CaptureOrder";
// NOT RUN at proposal stage. A genuine actual-play RED must precede product
// implementation. No proposed-policy import; the exact parent can run this.
import {expect,test} from "bun:test";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {UpdateType} from "@/game/action/UpdateQueueAction";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {DockOrder} from "@/game/order/DockOrder";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {GameSpeed} from "@/game/GameSpeed";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";
import {MovementZone} from "@/game/type/MovementZone";
import {FactoryType} from "@/game/rules/TechnoRules";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {BoxedVar} from "@/util/BoxedVar";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import {YR_ORDINARY_AREA_ARMOR_POLICY} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type {MultiEngineerPolicy} from "@/game/rules/MultiEngineerPolicy";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {findOwnedTargetOrderTick,readOwnedWeaponDamageEvidence} from "@/test/helpers/OwnedWeaponDamageEvidence";

const stock:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const initial=1000,ordinaryPrice=400,ordinaryMaxHp=100,magazine=3,repairStep=5;
type Case=AircraftRepairCase;
function makeBattle(c:Case){
    const {cfg,graphics,map,terrain,opts,price,maxHp}=aircraftRepairContent(c);
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored airfield service,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,graphics,
        new IniFile(),new IniFile(),[],73,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const own=(n:string)=>blue.getOwnedObjects().find(o=>o.name===n) as any;
    const enemy=(n:string)=>amber.getOwnedObjects().find(o=>o.name===n) as any;
    const field=own("FIELD"),van=enemy("VAN"),target=enemy("DEPOT"),repair=field.unitRepairTrait as any;
    const reload=field.unitReloadTrait,berth=field.dockTrait.getDockTile(0);
    const view=()=>{
        const unit=own("WING"),link=unit?.traits.get(DockableTrait),attack=unit?.attackTrait?.captureState();
        const actor=unit?{id:unit.id,origin:link?.getOrdinaryPaidAircraftRepairOrigin?.()??null,owner:unit.owner.name,hp:unit.healthTrait.getHitPoints(),ammo:unit.ammoTrait.ammo,
            zone:unit.zone,cell:[unit.tile.rx,unit.tile.ry], dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null,
            occupied:field.dockTrait.occupiesDockTile(unit),docked:field.dockTrait.isDocked(unit),idle:unit.unitOrderTrait.isIdle(),
            moving:unit.moveTrait.isMoving(),moveIdle:unit.moveTrait.isIdle(),attackIdle:unit.attackTrait.isIdle(),currentTarget:attack.currentTargetId,
            retaliateTarget:attack.retaliateTargetId,opportunity:attack.opportunity,onBridge:unit.onBridge,
            elevation:unit.tileElevation,altitude:unit.position.worldPosition.y}:null;
        return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),credits:blue.credits,actor,
            targetHp:target.healthTrait.getHitPoints(),fieldPowered:field.poweredTrait?.isPoweredOn()===true,fieldReady:field.buildStatus,
            fieldFactoryStatus:field.factoryTrait.status,fieldOrderIdle:field.unitOrderTrait.isIdle(),fieldReserved:field.dockTrait.hasReservedDockAt(0),
            reload:reload.captureState(),repairClock:repair.cooldownTicks,repairStatus:repair.status,repairLast:repair.lastRepairTickSuccessful};
    };
    return {game,opts,blue,amber,own,field,van,target,berth,view,price,maxHp};
}
type Row=ReturnType<ReturnType<typeof makeBattle>["view"]>;
function settled(r:Row,fieldId:number){
    const a=r.actor;return !!a&&a.zone===ZoneType.Ground&&a.dock===fieldId&&a.docked&&a.occupied&&a.reserved===null&&
        a.idle&&!a.moving&&a.moveIdle&&a.elevation===0&&a.attackIdle&&a.currentTarget===null&&a.retaliateTarget===null&&a.opportunity===null&&!a.onBridge&&r.fieldPowered&&r.fieldReady===BuildStatus.Ready&&!r.fieldReserved;
}
function run(c:Case){
    const b=makeBattle(c),{game,blue,amber,opts,own,field,van,target,berth,view,price,maxHp}=b;const damage=c.damage??50;
    const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored airfield service priority";
    const recorder=new ReplayRecorder(game,replay);
    const f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();
    const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber);
    const checkpoint:any[]=[];const save=(label:string)=>{if(!c.probeCheckpoint)return;const tape=new Replay();Object.assign(tape,{gameOpts:opts,name:"Authored aircraft checkpoint",actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});tape.finish(game.currentTick);checkpoint.push({label,tick:game.currentTick,view:view(),serialized:tape.serialize()});};
    const readiness:any[]=[],births:any[]=[],airFire:any[]=[],aaFire:any[]=[],airImpacts:any[]=[],aaImpacts:any[]=[],trace:Row[]=[],phases:any[]=[];
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{
        if(e.target===field)readiness.push({tick:game.currentTick,status:e.status,powered:field.poweredTrait.isPoweredOn()});
    });
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===blue&&e.target.name==="WING")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned,slot:field.dockTrait.captureState(),queue:blue.production.getQueue(QueueType.Aircrafts).captureState(),fieldStatus:field.factoryTrait.status,ordinaryFactory:blue.production.getPrimaryFactory(FactoryType.AircraftType)===field,bank:blue.credits});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        const wing=own("WING");
        if(e.gameObject===wing&&e.weapon===wing.primaryWeapon)airFire.push({tick:game.currentTick,id:wing.id,name:e.weapon.rules.name,zone:wing.zone,ammo:wing.ammoTrait.ammo,projectileRot:e.weapon.projectileRules.iniRot});
        if(e.gameObject===van&&e.weapon===van.primaryWeapon)aaFire.push({tick:game.currentTick,id:van.id,name:e.weapon.rules.name});
    });
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        const wing=own("WING");
        if(wing&&e.target===target){
            const hit=readOwnedWeaponDamageEvidence(e,wing,target,wing.primaryWeapon,"FLIGHTTAP");
            if(!hit)throw Error("Wrong actual air attack attribution");
            airImpacts.push({tick:game.currentTick,id:wing.id,target:target.id,zone:wing.zone,ammo:wing.ammoTrait.ammo,...hit});
        }
        if(wing&&e.target===wing){
            const hit=readOwnedWeaponDamageEvidence(e,van,wing,van.primaryWeapon,"PREPAA");
            if(!hit)throw Error("Wrong actual AA attribution");
            aaImpacts.push({tick:game.currentTick,id:van.id,target:wing.id,zone:wing.zone,...hit});
        }
    });
    const step=(mgr=local)=>{const before=game.currentTick;
        expect(mgr.doGameTurn(before*mgr.getTurnMillis())).toBe(true);
        expect(game.currentTick).toBe(before+1);trace.push(view());};
    const until=(p:()=>boolean,label:string,mgr=local,max=1200)=>{for(let i=0;i<max&&!p();i++)step(mgr);
        if(!p())throw Error(label+" "+JSON.stringify({state:view(),readiness,births,airFire,aaFire,airImpacts,aaImpacts,phases}));};
    const targetWire=(player:any,at:number,actor:number,targetId:number,order:OrderType)=>findOwnedTargetOrderTick(replay.actionRecords,{
        playerId:game.getPlayerNumber(player),minimumTick:at,actorId:actor,targetId,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order});
    try{
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(c.selected?YR_ORDINARY_AREA_ARMOR_POLICY:"legacy");
        expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);expect(game.alliances.areAllied(blue,amber)).toBe(false);
        expect(blue.credits).toBe(initial);expect(own("WING")).toBeUndefined();
        expect(field.factoryTrait.type).toBe(FactoryType.AircraftType);expect(field.rules.helipad).toBe(true);expect(field.rules.unitReload).toBe(true);
        expect(field.rules.numberOfDocks).toBe(1);
        expect(game.rules.general.repair.reloadRate).toBe(0.02);expect(game.rules.general.repair.repairStep).toBe(repairStep);
        expect(game.rules.general.repair.repairPercent).toBe(0.25);
        const item=game.rules.getObject("WING",ObjectType.Aircraft);
        const initialField=view();
        phases.push({kind:"before natural field readiness",state:initialField});
        // The preplaced factory is a real build-up object. Let the normal
        // committed ticks finish it, keeping the original eight idle steps
        // and then a bounded no-input wait if necessary. No queue or forced
        // state/time before actual operational readiness.
        const fieldOperational=()=>field.isSpawned&&!field.isDestroyed&&!field.isDisposed&&field.owner===blue&&
            field.buildStatus===BuildStatus.Ready&&field.poweredTrait.isPoweredOn()&&field.unitOrderTrait.isIdle()&&
            field.factoryTrait.status===FactoryStatus.Idle&&!field.dockTrait.hasReservedDockAt(0)&&
            blue.production.isAvailableForProduction(item);
        for(let i=0;i<8;i++)step();
        until(fieldOperational,"Actual natural airfield ready/powered/operational witness missing",local,240);
        expect(field.buildStatus).toBe(BuildStatus.Ready);
        expect(field.poweredTrait.isPoweredOn()).toBe(true);
        expect(field.factoryTrait.status).toBe(FactoryStatus.Idle);
        expect(field.unitOrderTrait.isIdle()).toBe(true);
        expect(blue.production.isAvailableForProduction(item)).toBe(true);
        if(initialField.fieldReady!==BuildStatus.Ready)expect(readiness.some(r=>r.status===BuildStatus.Ready)).toBe(true);
        expect(blue.credits).toBe(initial);expect(own("WING")).toBeUndefined();expect(births).toHaveLength(0);
        expect(replay.actionRecords).toHaveLength(0);
        phases.push({kind:"natural field operational",state:view(),readiness:[...readiness]});
        const buyAt=game.currentTick;api.queueForProduction(QueueType.Aircrafts,ObjectType.Aircraft,"WING",1);
        until(()=>!!own("WING")&&settled(view(),field.id),"Ordinary paid wing must physically occupy real pad");
        const wing=own("WING");
        expect(births).toHaveLength(1);expect(births[0]).toMatchObject({id:wing.id,value:price,paid:true,spawned:true});
        expect(blue.credits).toBe(initial-price);expect(blue.production.getQueue(QueueType.Aircrafts).currentSize).toBe(0);
        expect(wing.healthTrait.getHitPoints()).toBe(maxHp);expect(wing.healthTrait.getMaxHitPoints()).toBe(maxHp);
        expect(wing.ammoTrait.ammo).toBe(magazine);expect(wing.rules.ammo).toBe(magazine);
        expect(wing.rules.locomotor).toBe(LocomotorType.Aircraft);expect(wing.rules.speedType).toBe(SpeedType.Winged);
        expect(wing.rules.movementZone).toBe(MovementZone.Fly);
        expect(wing.primaryWeapon.projectileRules.iniRot).toBe(4);
        const qRecords=replay.actionRecords.filter(a=>a.playerId===game.getPlayerNumber(blue)&&a.tick>=buyAt&&a.actionType===ActionType.UpdateQueue);
        expect(qRecords).toHaveLength(1);const wire=qRecords[0].data,bytes=new DataView(wire.buffer,wire.byteOffset,wire.byteLength);
        expect(wire.length).toBe(9);expect(bytes.getUint8(0)).toBe(QueueType.Aircrafts);expect(bytes.getUint8(1)).toBe(UpdateType.Add);
        expect(bytes.getUint32(2,true)).toBe(item.index);expect(bytes.getUint8(6)).toBe(ObjectType.Aircraft);expect(bytes.getUint16(7,true)).toBe(1);
        phases.push({kind:"paid",state:view()});
        if(c.kind!=="damage-only"){
            const order=new AttackOrder(game).set(wing,game.createTarget(target,target.tile));expect(order.isValid()&&order.isAllowed()).toBe(true);
            const at=game.currentTick;api.orderUnits([wing.id],OrderType.Attack,target.id);
            until(()=>airImpacts.length>=1&&wing.ammoTrait.ammo<magazine&&wing.zone===ZoneType.Air,"Actual paid aircraft must expend a round on real hostile target");
            expect(targetWire(blue,at,wing.id,target.id,OrderType.Attack)).toBeDefined();
            phases.push({kind:"first shot",state:view()});
        }else{
            api.orderUnits([wing.id],OrderType.Move,28,22);
            // Exact prior baseline showed Air immediately on the own pad
            // with the real dock lease still live. Wait for the already
            // recorded ordinary flight to leave the pad/lease naturally,
            // before issuing the real opponent's shot. No additional moves.
            until(()=>wing.zone===ZoneType.Air&&!field.dockTrait.isDocked(wing)&&
                !wing.traits.get(DockableTrait).dock&&!wing.traits.get(DockableTrait).reservedDock&&
                Math.abs(wing.tile.rx-berth.rx)+Math.abs(wing.tile.ry-berth.ry)>=3,
                "Actual ordinary full magazine aircraft must fly away and release its physical pad lease");
            phases.push({kind:"ordinary full-ammo move away from pad",state:view()});save("active ordinary flight");
        }
        if(c.kind!=="ammo-only"){
            const order=new AttackOrder(game).set(van,game.createTarget(wing,wing.tile));expect(order.isValid()&&order.isAllowed()).toBe(true);
            const at=game.currentTick;enemyApi.orderUnits([van.id],OrderType.Attack,wing.id);
            until(()=>aaImpacts.length===1,"Actual normally ordered hostile AA hit missing",remote);
            enemyApi.orderUnits([van.id],OrderType.Stop);step(remote);
            expect(aaFire).toHaveLength(1);expect(aaImpacts[0]).toMatchObject({zone:ZoneType.Air,hpBefore:maxHp,hpAfter:maxHp-damage,hpLost:damage,target:wing.id});
            expect(targetWire(amber,at,van.id,wing.id,OrderType.Attack)).toBeDefined();
            phases.push({kind:"hostile AA",state:view()});
        }
        if(c.kind!=="damage-only"){
            until(()=>airImpacts.length>=2&&wing.ammoTrait.ammo<=magazine-2&&wing.zone===ZoneType.Air,"Two actual airborne weapon impacts and real ammunition expenditure are required");
            console.log("Actual authored single-shot flight witness",JSON.stringify({case:c,airFire,airImpacts,state:view()}));
            expect(airImpacts.length).toBe(2);expect(airFire.length).toBe(2);
            expect(airFire.map(x=>x.ammo)).toEqual([2,1]);
            expect(airImpacts.map(x=>x.hpLost)).toEqual([25,25]);
        }
        expect(wing.zone).toBe(ZoneType.Air);expect(blue.credits).toBe(initial-price);
        expect(wing.healthTrait.getHitPoints()).toBe(c.kind==="ammo-only"?maxHp:maxHp-damage);
        expect(wing.ammoTrait.ammo).toBe(c.kind==="damage-only"?magazine:1);
        // Explicit ordinary Stop then Dock. If these cannot reach a genuine
        // targetless, taskless, physically settled lease before service,
        // classify setup as unqualified rather than inventing state.
        const stopAt=game.currentTick;api.orderUnits([wing.id],OrderType.Stop);step();
        expect(replay.actionRecords.some(a=>a.tick>=stopAt&&a.playerId===game.getPlayerNumber(blue)&&a.actionType===ActionType.OrderUnits&&a.data[0]===OrderType.Stop)).toBe(true);
        const dockOrder=new DockOrder(game).set(wing,game.createTarget(field,field.tile));
        console.log("Actual pre-Dock ordinary validation",JSON.stringify({case:c,actual:view(),priorPhases:phases.map(p=>({kind:p.kind,state:p.state})),
            flags:{valid:dockOrder.isValid(),allowed:dockOrder.isAllowed(),sameOwner:wing.owner===field.owner,friendly:game.areFriendly(field,wing),
                physicalDock:field.dockTrait.isDocked(wing),occupies:field.dockTrait.occupiesDockTile(wing),validUnit:field.dockTrait.isValidUnitForDock(wing),
                hasReservation:field.dockTrait.hasReservedDockForUnit(wing),available:field.dockTrait.getAvailableDockCount(),ready:field.buildStatus===BuildStatus.Ready,
                fieldWarp:field.warpedOutTrait.isActive(),actorUnit:wing.isUnit(),sourceTask:wing.unitOrderTrait.getCurrentTask()?.constructor.name}}));
        expect(dockOrder.isValid()&&dockOrder.isAllowed()).toBe(true);
        const dockAt=game.currentTick;api.orderUnits([wing.id],OrderType.Dock,field.id);
        until(()=>settled(view(),field.id),"Actual targetless settled physical pad lease missing");
        const docked=view();
        expect(targetWire(blue,dockAt,wing.id,field.id,OrderType.Dock)).toBeDefined();
        expect(wing.tile).toBe(berth);expect(wing.owner).toBe(blue);expect(wing.traits.get(DockableTrait).dock).toBe(field);
        expect(docked.actor?.id).toBe(wing.id);expect(docked.actor?.hp).toBe(c.kind==="ammo-only"?maxHp:maxHp-damage);
        expect(docked.actor?.ammo).toBe(c.kind==="damage-only"?magazine:1);expect(docked.credits).toBe(initial-price);
        const approach=trace.filter(r=>r.tick>dockAt&&r.tick<docked.tick);
        expect(approach.every(r=>r.actor?.hp===(c.kind==="ammo-only"?maxHp:maxHp-damage)&&r.credits===initial-price)).toBe(true);
        expect(game.map.getGroundObjectsOnTile(berth)).toContain(wing);
        save("settled before pulse");
        phases.push({kind:"settled before service",state:docked,observedApproachRows:approach.map(r=>({tick:r.tick,actor:r.actor,credits:r.credits}))});
        const serviceRows:{before:Row;after:Row}[]=[];
        while(wing.ammoTrait.ammo<magazine){
            if(serviceRows.length>=180)throw Error("Real ammunition failed to refill");
            const before=view();expect(settled(before,field.id)).toBe(true);step();const after=view();
            expect(settled(after,field.id)).toBe(true);expect(after.actor?.id).toBe(before.actor?.id);serviceRows.push({before,after});
        }
        const full=view();phases.push({kind:"ammo full",state:full});
        const rounds=serviceRows.filter(({before,after})=>before.actor!.ammo!==after.actor!.ammo);
        if(c.kind!=="damage-only"){
            expect(rounds.map(({before,after})=>after.actor!.ammo-before.actor!.ammo)).toEqual([1,1]);
            expect(rounds[1].after.tick-rounds[0].after.tick).toBe(Math.ceil((c.reloadOverride?0.03:0.02)*60*GameSpeed.BASE_TICKS_PER_SECOND));
        }
        const afterAmmoRows:{before:Row;after:Row}[]=[];
        for(let i=0;i<180;i++){
            const before=view();step();const after=view();expect(settled(after,field.id)).toBe(true);
            afterAmmoRows.push({before,after});
            if(c.kind!=="ammo-only"&&after.actor!.hp>before.actor!.hp)break;
            if((c.kind==="ammo-only"||full.actor!.hp===maxHp)&&i===35)break;
        }
        expect(blue.credits).toBeGreaterThanOrEqual(0);
        const actualAfterRepair=afterAmmoRows.find(({before,after})=>after.actor!.hp>before.actor!.hp);
        if(c.kind!=="ammo-only"&&full.actor!.hp<maxHp&&full.credits>0&&!full.actor?.origin)expect(actualAfterRepair).toBeDefined();
        // The rounded/forced-minimum-fee control is explicitly an OLD
        // engine amount witness, not a native cost parity claim. Read the
        // same prospective funded pulse equation as the production source,
        // and still require an actual paid HP transition / clipping at max.
        const costPerHP=0.25*price/maxHp,fee=Math.max(1,Math.floor(costPerHP*repairStep)),
            prospectiveHp=Math.floor(fee/costPerHP);
        if(actualAfterRepair){
            const native=!!actualAfterRepair.before.actor?.origin;const paidFee=native?Math.max(1,Math.floor(Math.floor(c.rawPrice!/Math.floor(maxHp/repairStep))*.25)):Math.min(actualAfterRepair.before.credits,fee);
            expect(actualAfterRepair.after.actor!.hp-actualAfterRepair.before.actor!.hp).toBe(Math.min(maxHp-actualAfterRepair.before.actor!.hp,native?repairStep:Math.floor(paidFee/costPerHP)));
            expect(actualAfterRepair.before.credits-actualAfterRepair.after.credits).toBe(paidFee);
        }
        if(c.kind!=="ammo-only"&&full.actor!.hp===maxHp)
            expect(actualAfterRepair).toBeUndefined();
        save("actual first pulse or bounded unfunded");
        phases.push({kind:"after ammo service",state:view()});
        const fullPulses:any[]=[]; if(actualAfterRepair)fullPulses.push(actualAfterRepair);
        for(let i=0;i<750&&wing.healthTrait.getHitPoints()<maxHp&&blue.credits>0;i++){const before=view();step();const after=view();if(after.actor!.hp!==before.actor!.hp||before.credits!==after.credits)fullPulses.push({before,after});}
        phases.push({kind:"final service",state:view()});save("settled final");
        for(let i=0;i<30;i++)step();
        replay.finish(game.currentTick);
        const projected=serviceRows.map(({before,after})=>({tick:after.tick,ammo:[before.actor!.ammo,after.actor!.ammo],hp:[before.actor!.hp,after.actor!.hp],
            credits:[before.credits,after.credits],repairClock:[before.repairClock,after.repairClock],reload:after.reload}));
        console.log("Actual authored airfield service (trace first)",JSON.stringify({case:c,phases,readiness,births,airFire,airImpacts,aaFire,aaImpacts,projected,prospectiveHp,fee,actualAfterRepair}));
        return {phases,readiness,births,airFire,airImpacts,aaFire,aaImpacts,projected,prospectiveHp,fee,actualAfterRepair,fullPulses,checkpoint,trace,wireReplay:replay.serialize()};
    }finally{remote.dispose();local.dispose();game.dispose();}
}
function viewer(c:Case,wireReplay:string){
    const {game,blue,view}=makeBattle(c),record=new Replay();record.unserialize(wireReplay);
    const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
    const turns=new ReplayTurnManager(game,record,f),trace:Row[]=[];turns.init();
    try{for(let i=0;i<record.finishedTick;i++){expect(turns.doGameTurn(game.currentTick*turns.getTurnMillis())).toBe(true);trace.push(view());}
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());expect(turns.isFinished()).toBe(true);return trace;
    }finally{turns.dispose();game.dispose();}
}



function resumeProbe(c:Case,checkpoint:any,live:Row[]){
 const {game,blue,view}=makeBattle(c),record=new Replay();record.unserialize(checkpoint.serialized);
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const restoreWorld=(world:unknown)=>restoreWorldState(game,world,{strict:true,createObject:(t,n)=>game.createObject(t,n),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
 const restoreExt=(ext:unknown)=>restoreExtensionState(game,ext,{strict:true,superWeaponWorld:game});
 const turns=new SoloPlayTurnManager(game,blue,queue,undefined,undefined,{records:record.actionRecords,untilTick:record.finishedTick,actionFactory:factory,worldState:record.worldState,extensionState:record.extensionState,restoreWorldState:restoreWorld,restoreExtensionState:restoreExt});
 turns.init();let at:string="";
 try{
  while(game.currentTick<record.finishedTick)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
  const current=view(),equal=JSON.stringify(current)===JSON.stringify(checkpoint.view);
  const worlds=JSON.stringify(captureWorldState(game))===JSON.stringify(record.worldState),extensions=JSON.stringify(captureExtensionState(game))===JSON.stringify(record.extensionState);
  let firstMismatch=null as number|null;
  for(let i=0;i<30&&game.currentTick<live.length;i++){turns.doGameTurn(game.currentTick*turns.getTurnMillis());if(JSON.stringify(view())!==JSON.stringify(live[game.currentTick-1])&&firstMismatch===null)firstMismatch=game.currentTick;}
  return {label:checkpoint.label,tick:checkpoint.tick,outcome:"accepted",equal,worlds,extensions,firstMismatch,current};
 }catch(e){return {label:checkpoint.label,tick:checkpoint.tick,outcome:"refused",error:String(e),actualTick:game.currentTick,equalReplayFrontier:game.currentTick===checkpoint.tick&&JSON.stringify(view())===JSON.stringify(checkpoint.view)};}
 finally{turns.dispose();game.dispose();}
}
function nativeQuote(price:number,maxHp:number){return Math.max(1,Math.floor(Math.floor(price/Math.floor(maxHp/repairStep))*.25));}
const cases:[string,Case][]=[
 ["rounding",{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300}],
 ["minimum",{kind:"damage-only",selected:true,rawPrice:80,rawStrength:300}],
 ["exact-control",{kind:"damage-only",selected:true,rawPrice:400,rawStrength:100}],
 ["near-full-control",{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,damage:2}],
 ["near-full-minimum",{kind:"damage-only",selected:true,rawPrice:80,rawStrength:300,damage:2}],
 ["unmarked-control",{kind:"damage-only",selected:false,profile:null,rawPrice:700,rawStrength:300}],
 ["alternate-control",{kind:"damage-only",selected:false,npatch:"extended-169",rawPrice:700,rawStrength:300}],
 ["paid-discount-control",{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,discount:true}],
 ["raw-noncanonical-control",{kind:"damage-only",selected:true,rawPrice:700,rawPriceText:"0700",rawStrength:300}],
 ["partial-ammo-held-control",{kind:"both",selected:true,rawPrice:700,rawStrength:300}],
 ["underfunded",{kind:"damage-only",selected:true,rawPrice:999,rawStrength:300}],
 ["zero-funds",{kind:"damage-only",selected:true,rawPrice:1000,rawStrength:300}]];
for(const [name,c] of cases)test("Genuine currently observed paid aircraft "+name,()=>{
 const r=run(c);const hit=r.actualAfterRepair;
 const price=c.rawPrice!,maxHp=c.rawStrength!,nativeFee=nativeQuote(price,maxHp);
 const pulse=hit?{before:hit.before,after:hit.after,deltaHp:hit.after.actor!.hp-hit.before.actor!.hp,deltaCredits:hit.before.credits-hit.after.credits,nativeFee,nativeFunded:hit.before.credits>=nativeFee,nativeStep:repairStep}:null;
 expect(viewer(c,r.wireReplay)).toEqual(r.trace);
 console.log("AIR_REPAIR "+JSON.stringify({name,c,births:r.births,aaImpacts:r.aaImpacts,airImpacts:r.airImpacts,docked:r.phases.find(x=>x.kind==="settled before service")?.state,projected:r.projected,pulse,wholePulses:r.fullPulses.map(x=>({tick:x.after.tick,hp:[x.before.actor.hp,x.after.actor.hp],credits:[x.before.credits,x.after.credits],ammo:[x.before.actor.ammo,x.after.actor.ammo]})),final:r.phases.at(-1)?.state,traceTicks:r.trace.length,wholeReplayEqual:true}));
 if(name==="rounding"||name==="minimum"||name==="exact-control")expect([pulse!.deltaHp,pulse!.deltaCredits]).toEqual([repairStep,nativeFee]);
 if(name==="near-full-control"||name==="near-full-minimum")expect([pulse!.deltaHp,pulse!.deltaCredits]).toEqual([2,nativeFee]);
 if(name==="underfunded") {expect(pulse).toBeNull();expect(r.phases.at(-1)?.state).toMatchObject({credits:1,actor:{hp:250,ammo:3}});}
 if(name==="zero-funds")expect(pulse).toBeNull();
 if(name==="rounding")expect(r.fullPulses.map(x=>[x.after.actor!.hp-x.before.actor!.hp,x.before.credits-x.after.credits])).toEqual(Array(10).fill([5,2]));
 if(name==="minimum")expect(r.fullPulses.map(x=>[x.after.actor!.hp-x.before.actor!.hp,x.before.credits-x.after.credits])).toEqual(Array(10).fill([5,1]));
 if(name==="partial-ammo-held-control")expect(r.projected.filter(x=>x.hp[0]!==x.hp[1]).map(x=>[x.tick,x.hp,x.credits,x.ammo])).toEqual([[371,[250,253],[300,298],[1,1]],[390,[253,256],[298,296],[2,3]]]);
 if(["unmarked-control","alternate-control","paid-discount-control","raw-noncanonical-control"].includes(name))expect(r.phases.find(x=>x.kind==="settled before service")?.state.actor.origin).toBeNull();
}, name === "underfunded" ? 30_000 : undefined);

for(const [name,c] of [["funded",{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,probeCheckpoint:true}],["underfunded",{kind:"damage-only",selected:true,rawPrice:999,rawStrength:300,probeCheckpoint:true}],["alternate",{kind:"damage-only",selected:false,npatch:"extended-169",rawPrice:700,rawStrength:300,probeCheckpoint:true}]] as [string,Case][])test("Exact current live checkpoint route "+name,()=>{
 const result=run(c);const receipts=result.checkpoint.map(x=>resumeProbe(c,x,result.trace));
 console.log("AIR_CHECKPOINT "+JSON.stringify({name,receipts}));
 expect(result.checkpoint.length).toBe(4);expect(viewer(c,result.wireReplay)).toEqual(result.trace);
 expect(receipts[0].outcome).toBe("refused");
 if(c.selected)expect(receipts[0].equalReplayFrontier).toBe(true);
 else expect(receipts[0].error).toContain("unclassified-plain-move");
 for(const q of receipts.slice(1))expect(q).toMatchObject({outcome:"accepted",equal:true,worlds:true,extensions:true,firstMismatch:null});
}, name === "underfunded" ? 30_000 : undefined);

test("actual ordinary paid aircraft origin clears on engineer capture of original dock and its real aircraft transfer",()=>{
    const c:Case={kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,capture:true},b=makeBattle(c);
    const {game,blue,amber,own,field,van}=b;
    const f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const record=new Replay();record.gameOpts=b.opts;record.gameTimestamp=game.startTimestamp;
    const recorder=new ReplayRecorder(game,record);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber);
    const step=(m=local)=>{expect(m.doGameTurn(game.currentTick*m.getTurnMillis())).toBe(true);};
    const until=(pred:()=>boolean,m=local)=>{for(let i=0;i<1200&&!pred();i++)step(m);expect(pred()).toBe(true);};
    try{
        until(()=>field.buildStatus===BuildStatus.Ready&&field.poweredTrait.isPoweredOn()&&blue.production.isAvailableForProduction(game.rules.getObject("WING",ObjectType.Aircraft)));
        api.queueForProduction(QueueType.Aircrafts,ObjectType.Aircraft,"WING",1);until(()=>!!own("WING")&&field.dockTrait.isDocked(own("WING")));
        const unit=own("WING"),link=unit.traits.get(DockableTrait),origin=link.getOrdinaryPaidAircraftRepairOrigin();
        expect(origin).toMatchObject({actor:unit.id,owner:blue.playerListIndex,factory:field.id,price:700,slot:0});
        api.orderUnits([unit.id],OrderType.Move,28,22);until(()=>unit.zone===ZoneType.Air&&!field.dockTrait.isDocked(unit)&&!link.dock);
        expect(link.getOrdinaryPaidAircraftRepairOrigin()).toBe(origin);
        enemyApi.orderUnits([van.id],OrderType.Attack,unit.id);until(()=>unit.healthTrait.getHitPoints()===250,remote);
        enemyApi.orderUnits([van.id],OrderType.Stop);step(remote);
        api.orderUnits([unit.id],OrderType.Stop);step();
        api.orderUnits([unit.id],OrderType.Dock,field.id);until(()=>unit.zone===ZoneType.Ground&&field.dockTrait.isDocked(unit)&&unit.unitOrderTrait.isIdle());
        expect(link.getOrdinaryPaidAircraftRepairOrigin()).toBe(origin);
        const mech=amber.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
        const order=new CaptureOrder(game).set(mech,game.createTarget(field,field.tile));expect(order.isValid()&&order.isAllowed()).toBe(true);
        const at=game.currentTick;enemyApi.orderUnits([mech.id],OrderType.Capture,field.id);
        until(()=>field.owner===amber&&unit.owner===amber,remote);
        expect(link.getOrdinaryPaidAircraftRepairOrigin()).toBeUndefined();expect(unit.id).toBe(origin.actor);
        expect(field.dockTrait.isDocked(unit)).toBe(true);expect(link.dock).toBe(field);
        expect(findOwnedTargetOrderTick(record.actionRecords,{playerId:amber.playerListIndex,minimumTick:at,actorId:mech.id,targetId:field.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Capture})).toBeDefined();
        const view=()=>({tick:game.currentTick,hp:unit.healthTrait.getHitPoints(),credits:amber.credits,owner:unit.owner.playerListIndex,origin:link.getOrdinaryPaidAircraftRepairOrigin()});
        let pulse:any;for(let i=0;i<200;i++){const before=view();step();const after=view();if(after.hp>before.hp){pulse={before,after};break;}}
        expect(pulse).toBeDefined();expect(pulse.after.hp-pulse.before.hp).toBe(3);expect(pulse.before.credits-pulse.after.credits).toBe(2);
        console.log("AIR_TRANSFER "+JSON.stringify({origin,captureAt:at,owner:unit.owner.playerListIndex,pulse}));
    }finally{remote.dispose();local.dispose();game.dispose();}
});

test("preplaced ordinary aircraft cannot acquire paid repair origin from ordinary dock or its nominal purchase value",()=>{
    const c:Case={kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,preplaced:true},b=makeBattle(c),{game,blue,field,own}=b;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue);turns.init();const api=new ActionsApi(game as any,factory,queue,blue);
    const unit=own("WING"),link=unit.traits.get(DockableTrait);
    try{
        expect(unit).toBeDefined();expect(link.getOrdinaryPaidAircraftRepairOrigin()).toBeUndefined();
        for(let i=0;i<100;i++)turns.doGameTurn(0);
        api.orderUnits([unit.id],OrderType.Dock,field.id);
        for(let i=0;i<300&&(!field.dockTrait.isDocked(unit)||unit.zone!==ZoneType.Ground);i++)turns.doGameTurn(0);
        expect(field.dockTrait.isDocked(unit)).toBe(true);expect(unit.zone).toBe(ZoneType.Ground);
        expect(link.getOrdinaryPaidAircraftRepairOrigin()).toBeUndefined();
    }finally{turns.dispose();game.dispose();}
});

test("actual paid origin rejects forged/omitted world and duplicate movement or production before either restore",()=>{
    const c:Case={kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,probeCheckpoint:true};
    const result=run(c),checkpoint=result.checkpoint[2],base=new Replay();base.unserialize(checkpoint.serialized);
    const key="ordinaryPaidAircraftRepairOrigin",actorId=checkpoint.view.actor.id,hostId=checkpoint.view.actor.dock,owner=0;
    const mutateWorld=(rec:any,fn:(w:any,row:any,host:any)=>void)=>{
        const w=rec.worldState,row=w.objects.find((x:any)=>x.id===actorId),host=w.objects.find((x:any)=>x.id===hostId);
        fn(w,row,host);
    };
    const variants:[string,(rec:any)=>void][]=[
        ["price",r=>mutateWorld(r,(_w,row)=>row.core[key].price++)],
        ["owner",r=>mutateWorld(r,(_w,row)=>row.core[key].owner++)],
        ["factory",r=>mutateWorld(r,(_w,row)=>row.core[key].factory=0)],
        ["type",r=>mutateWorld(r,(_w,row)=>row.core[key].typeIndex++)],
        ["tick",r=>mutateWorld(r,(_w,row)=>row.core[key].tick++)],
        ["slot",r=>mutateWorld(r,(_w,row)=>row.core[key].slot=1)],
        ["extra",r=>mutateWorld(r,(_w,row)=>row.core[key].extra=true)],
        ["omit",r=>mutateWorld(r,(_w,row)=>delete row.core[key])],
        ["omit-row",r=>mutateWorld(r,(w,row)=>w.objects=w.objects.filter((o:any)=>o.id!==row.id))],
        ["actor-hp",r=>mutateWorld(r,(_w,row)=>row.core.healthHitPoints++)],
        ["wrong-lease",r=>mutateWorld(r,(_w,_row,host)=>host.traits.find((t:any)=>t.key==="DockTrait").state.docked[0]=null)],
        ["owner-cash",r=>mutateWorld(r,w=>w.players.find((p:any)=>p.index===owner).credits++)],
        ["occupancy",r=>mutateWorld(r,(w,row)=>{const other=w.objects.find((o:any)=>o.name==="VAN");other.position.rx=row.position.rx;other.position.ry=row.position.ry;})],
        ["move",r=>{const o=r.extensionState.moveStates.find((x:any)=>x.objectId===actorId);o.state.disabled=!o.state.disabled;}],
        ["production",r=>{const o=r.extensionState.players.find((x:any)=>x.playerListIndex===owner);o.productionState.queues[0].maxSize++;}]
    ];
    for(const [label,mutate] of variants){
        const bad=new Replay();bad.unserialize(checkpoint.serialized);mutate(bad);
        const receipt=resumeProbe(c,{...checkpoint,serialized:bad.serialize()},result.trace);
        expect(receipt.outcome).toBe("refused");expect(receipt.equalReplayFrontier).toBe(true);
        console.log("AIR_FORGED "+JSON.stringify({label,receipt}));
    }
    // The same genuine independently replayed frontier must also reject
    // direct world and extension-only changes before changing any state.
    const {game,blue,view}=makeBattle(c),tape=new Replay();tape.unserialize(result.wireReplay);
    const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
    const turns=new ReplayTurnManager(game,tape,f);turns.init();
    try{
        for(let i=0;i<checkpoint.tick;i++)turns.doGameTurn(0);
        const before=view(),world=captureWorldState(game),extension=captureExtensionState(game);
        for(const [label,mutate] of variants){
            const bad=new Replay();bad.unserialize(checkpoint.serialized);mutate(bad);
            if(label==="move"||label==="production")expect(()=>restoreExtensionState(game,bad.extensionState,{strict:true,superWeaponWorld:game})).toThrow();
            else expect(()=>restoreWorldState(game,bad.worldState,{strict:true})).toThrow();
            expect(view()).toEqual(before);expect(captureWorldState(game)).toEqual(world);expect(captureExtensionState(game)).toEqual(extension);
        }
    }finally{turns.dispose();game.dispose();}
});
