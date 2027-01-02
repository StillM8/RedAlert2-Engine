// NOT RUN at proposal stage. A genuine actual-play RED must precede product
// implementation. No proposed-policy import; the exact parent can run this.
import {expect,test} from "bun:test";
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
interface Case {
    kind:"both"|"ammo-only"|"damage-only";
    selected:boolean;profile?:YrAreaArmorProfile|null;engineer?:MultiEngineerPolicy;npatch?:NpatchEdition;phobos?:PhobosEdition;
    reloadOverride?:boolean;rawPrice?:number;rawStrength?:number;
}
function makeBattle(c:Case){
    const price=c.rawPrice??ordinaryPrice,maxHp=c.rawStrength??ordinaryMaxHp;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=8
PadAircraft=WING
FlightLevel=256
ReloadRate=0.02
RepairStep=5
RepairPercent=25%
[DEPOT]
Strength=300
Power=100
Sight=18
[BuildingTypes]
1=FIELD
[FIELD]
Strength=400
Armor=steel
Owner=Indigo,Ochre
Sight=15
Factory=AircraftType
Helipad=yes
UnitReload=yes
NumberOfDocks=1
Powered=yes
Power=-5
[AircraftTypes]
0=WING
[WING]
Owner=Indigo,Ochre
Strength=${maxHp}
Cost=${price}
Armor=light
TechLevel=1
Prerequisite=FIELD
Speed=12
ROT=15
Sight=15
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Landable=yes
AirportBound=yes
Fighter=yes
Dock=FIELD
FlightLevel=256
Ammo=3
ManualReload=yes
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=FLIGHTTAP
${c.reloadOverride?"ReloadRate=0.03":""}
[VAN]
Strength=100
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Turret=yes
Primary=PREPAA
CanPassiveAquire=no
CanRetaliate=no
[FLIGHTTAP]
Range=4
Damage=25
ROF=120
Speed=100
Projectile=GROUNDPROJ
Warhead=TESTWH
[PREPAA]
Range=14
Damage=50
ROF=600
Speed=100
Projectile=AIRPROJ
Warhead=TESTWH
[GROUNDPROJ]
Inviso=yes
AG=yes
ROT=4
[AIRPROJ]
Inviso=yes
AA=yes
AG=no
[Warheads]
1=TESTWH
[TESTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Winged=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary airfield service priority
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,FIELD,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,25,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored airfield service,fixture.ini,standard,yes"),()=>cfg);
    const opts={gameSpeed:5,gameMode:1,credits:initial,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=1x1\nDockingOffset0=0,0,0\n[WING]\nVoxel=yes")),
        new IniFile(),new IniFile(),[],73,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const own=(n:string)=>blue.getOwnedObjects().find(o=>o.name===n) as any;
    const enemy=(n:string)=>amber.getOwnedObjects().find(o=>o.name===n) as any;
    const field=own("FIELD"),van=enemy("VAN"),target=enemy("DEPOT"),repair=field.unitRepairTrait as any;
    const reload=field.unitReloadTrait,berth=field.dockTrait.getDockTile(0);
    const view=()=>{
        const unit=own("WING"),link=unit?.traits.get(DockableTrait),attack=unit?.attackTrait?.captureState();
        const actor=unit?{id:unit.id,owner:unit.owner.name,hp:unit.healthTrait.getHitPoints(),ammo:unit.ammoTrait.ammo,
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
    const b=makeBattle(c),{game,blue,amber,opts,own,field,van,target,berth,view,price,maxHp}=b;
    const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored airfield service priority";
    const recorder=new ReplayRecorder(game,replay);
    const f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();
    const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber);
    const readiness:any[]=[],births:any[]=[],airFire:any[]=[],aaFire:any[]=[],airImpacts:any[]=[],aaImpacts:any[]=[],trace:Row[]=[],phases:any[]=[];
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{
        if(e.target===field)readiness.push({tick:game.currentTick,status:e.status,powered:field.poweredTrait.isPoweredOn()});
    });
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===blue&&e.target.name==="WING")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned});});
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
            phases.push({kind:"ordinary full-ammo move away from pad",state:view()});
        }
        if(c.kind!=="ammo-only"){
            const order=new AttackOrder(game).set(van,game.createTarget(wing,wing.tile));expect(order.isValid()&&order.isAllowed()).toBe(true);
            const at=game.currentTick;enemyApi.orderUnits([van.id],OrderType.Attack,wing.id);
            until(()=>aaImpacts.length===1,"Actual normally ordered hostile AA hit missing",remote);
            enemyApi.orderUnits([van.id],OrderType.Stop);step(remote);
            expect(aaFire).toHaveLength(1);expect(aaImpacts[0]).toMatchObject({zone:ZoneType.Air,hpBefore:maxHp,hpAfter:maxHp-50,hpLost:50,target:wing.id});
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
        expect(wing.healthTrait.getHitPoints()).toBe(c.kind==="ammo-only"?maxHp:maxHp-50);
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
        expect(docked.actor?.id).toBe(wing.id);expect(docked.actor?.hp).toBe(c.kind==="ammo-only"?maxHp:maxHp-50);
        expect(docked.actor?.ammo).toBe(c.kind==="damage-only"?magazine:1);expect(docked.credits).toBe(initial-price);
        const approach=trace.filter(r=>r.tick>dockAt&&r.tick<docked.tick);
        expect(approach.every(r=>r.actor?.hp===(c.kind==="ammo-only"?maxHp:maxHp-50)&&r.credits===initial-price)).toBe(true);
        expect(game.map.getGroundObjectsOnTile(berth)).toContain(wing);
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
        if(c.kind!=="ammo-only"&&full.actor!.hp<maxHp)expect(actualAfterRepair).toBeDefined();
        // The rounded/forced-minimum-fee control is explicitly an OLD
        // engine amount witness, not a native cost parity claim. Read the
        // same prospective funded pulse equation as the production source,
        // and still require an actual paid HP transition / clipping at max.
        const costPerHP=0.25*price/maxHp,fee=Math.max(1,Math.floor(costPerHP*repairStep)),
            prospectiveHp=Math.floor(fee/costPerHP);
        if(actualAfterRepair){
            const newOrigin=wing.traits.find(DockableTrait)?.getOrdinaryPaidAircraftRepairOrigin?.();
            // Historical early/last-round quote remains unchanged. The
            // selected genuine fully rearmed paid pulse now has its own
            // whole native fee/step policy.
            const nativeFee=newOrigin?Math.max(1,Math.floor(Math.floor(price/Math.floor(maxHp/repairStep))*.25)):fee;
            expect(actualAfterRepair.after.actor!.hp-actualAfterRepair.before.actor!.hp).toBe(Math.min(maxHp-actualAfterRepair.before.actor!.hp,newOrigin?repairStep:prospectiveHp));
            expect(actualAfterRepair.before.credits-actualAfterRepair.after.credits).toBe(nativeFee);
        }
        if(c.kind!=="ammo-only"&&full.actor!.hp===maxHp)
            expect(actualAfterRepair).toBeUndefined();
        phases.push({kind:"after ammo service",state:view()});
        replay.finish(game.currentTick);
        const projected=serviceRows.map(({before,after})=>({tick:after.tick,ammo:[before.actor!.ammo,after.actor!.ammo],hp:[before.actor!.hp,after.actor!.hp],
            credits:[before.credits,after.credits],repairClock:[before.repairClock,after.repairClock],reload:after.reload}));
        console.log("Actual authored airfield service (trace first)",JSON.stringify({case:c,phases,readiness,births,airFire,airImpacts,aaFire,aaImpacts,projected,prospectiveHp,fee,actualAfterRepair}));
        return {phases,readiness,births,airFire,airImpacts,aaFire,aaImpacts,projected,prospectiveHp,fee,actualAfterRepair,trace,wireReplay:replay.serialize()};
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
const early=(r:ReturnType<typeof run>)=>r.projected.filter(p=>p.ammo[0]<magazine&&(p.hp[0]!==p.hp[1]||p.credits[0]!==p.credits[1]));
test("ordinary paid healthy aircraft restores two actual rounds without health/debit",()=>{
    const c:Case={kind:"ammo-only",selected:true},r=run(c);
    expect(r.projected.length).toBeGreaterThan(0);expect(early(r)).toEqual([]);expect(r.actualAfterRepair).toBeUndefined();
    expect(viewer(c,r.wireReplay)).toEqual(r.trace);
});
test("ordinary damaged aircraft with full magazine receives unchanged normal repair",()=>{
    const c:Case={kind:"damage-only",selected:true},r=run(c);
    expect(r.projected).toEqual([]);expect(r.actualAfterRepair).toBeDefined();
    expect(viewer(c,r.wireReplay)).toEqual(r.trace);
});
test("selected ordinary paid aircraft cannot repair before completing rearm, including last-round tick",()=>{
    const c:Case={kind:"both",selected:true},r=run(c);
    // Desired native order; genuine setup and actual observed trace MUST
    // succeed, and ONLY this assertion should be RED on exact parent.
    expect(r.projected.length).toBeGreaterThan(0);expect(early(r)).toEqual([]);
    const full=r.phases.find(p=>p.kind==="ammo full").state;
    expect(full.actor.hp).toBe(50);expect(full.credits).toBe(initial-ordinaryPrice);
    expect(r.actualAfterRepair!.before.actor!.ammo).toBe(magazine);
    expect(r.actualAfterRepair!.after.tick).toBeGreaterThan(full.tick);
    expect(run(c).trace).toEqual(r.trace);expect(viewer(c,r.wireReplay)).toEqual(r.trace);
});
for(const [name,c] of [
    ["unmarked",{kind:"both",selected:false,profile:null}],
    ["RA2-shaped",{kind:"both",selected:false,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],
    ["named YR-shaped",{kind:"both",selected:false,profile:{...stock,activeMod:"authored-held"}}],
    ["MO-shaped",{kind:"both",selected:false,profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}}],
    ["alternate engineer",{kind:"both",selected:false,engineer:"ares-skirmish-choice"}],
    ["selected NPatch",{kind:"both",selected:false,npatch:"extended-169"}],
    ["selected Phobos",{kind:"both",selected:false,phobos:"0.4.0.2"}],
    ["selected aircraft explicit reload override",{kind:"both",selected:true,reloadOverride:true}],
] as [string,Case][])test(`${name} preserves old service ordering in the authored held case`,()=>{
    const r=run(c);expect(early(r).length).toBeGreaterThan(0);
    expect(viewer(c,r.wireReplay)).toEqual(r.trace);
});

// Conservative quote exclusions: same real aircraft purchase/flight/hit/Dock
// route, only native-authored strength and price differ at game construction.
// Actual old rounded/minimum-fee transitions must be witnessed, not forced.
for(const [rawPrice,rawStrength,expectedHp,expectedFee] of [[650,150,4,5],[10,100,40,1]])test(
    `selected aircraft holds existing non-full-step quote ${rawPrice}/${rawStrength}`,()=>{
        const c:Case={kind:"both",selected:true,rawPrice,rawStrength},r=run(c);
        expect(r.prospectiveHp).toBe(expectedHp);expect(r.fee).toBe(expectedFee);
        const pulses=early(r);expect(pulses.length).toBeGreaterThan(0);
        expect(pulses[0].hp[1]-pulses[0].hp[0]).toBe(expectedHp);
        expect(pulses[0].credits[0]-pulses[0].credits[1]).toBe(expectedFee);
        expect(viewer(c,r.wireReplay)).toEqual(r.trace);
    });
