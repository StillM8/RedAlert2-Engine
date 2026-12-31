import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameModeType } from "@/game/ini/GameModeType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionType } from "@/game/action/ActionType";
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { EventType } from "@/game/event/EventType";
import { AttackOrder } from "@/game/order/AttackOrder";
import { DockOrder } from "@/game/order/DockOrder";
import { OrderType } from "@/game/order/OrderType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LandType } from "@/game/type/LandType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { MovementZone } from "@/game/type/MovementZone";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { Replay } from "@/network/gamestate/Replay";
import { BoxedVar } from "@/util/BoxedVar";
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";

// Test-first: do not import the proposed policy module; the exact old gameplay
// source can execute the same genuine fixture and reach the desired assertions.
// All map/rules are independently authored using prior real dock/factory geometry.
const mountedYr: YrAreaArmorProfile = Object.freeze({ id:"yr", engine:EngineType.YurisRevenge, activeEngine:EngineType.YurisRevenge });
const starting = 1000, maxHp = 100, rawCost = 800, stepHp = 5, fee = 10;
interface Case {
    funds:number; profile?:YrAreaArmorProfile|null; engineer?:MultiEngineerPolicy; npatch?:NpatchEdition; phobos?:PhobosEdition;
    ground?:boolean; organic?:boolean; recovery?:boolean; rawPrice?:number; damageAmount?:number; expectedSelected:boolean;
}
function createBattle(c:Case) {
    const naval=!c.ground, profile=c.profile===null?undefined:c.profile??mountedYr;
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RepairStep=5
RepairPercent=25%
URepairRate=0.02
RefundPercent=50%
[DEPOT]
Power=100
Sight=12
[BuildingTypes]
1=YARD
2=SHOP
3=SELLSTORE
[YARD]
Strength=400
Armor=wood
Owner=Indigo,Ochre
Sight=12
UnitRepair=yes
NumberOfDocks=1
Naval=${naval?"yes":"no"}
WaterBound=${naval?"yes":"no"}
[SHOP]
Factory=UnitType
Strength=300
Cost=100
Owner=Indigo,Ochre
Sight=10
Power=0
[SELLSTORE]
Cost=40
Strength=300
Armor=wood
Owner=Indigo,Ochre
Sight=6
[VehicleTypes]
1=SHIP
2=PURCHASE
[SHIP]
Strength=${maxHp}
Cost=${c.rawPrice??rawCost}
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
Armor=steel
Organic=${c.organic?"yes":"no"}
Naval=${naval?"yes":"no"}
Underwater=no
MovementZone=${naval?"Water":"Normal"}
SpeedType=${naval?"Float":"Track"}
Locomotor=${naval?"{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
Dock=YARD
CanPassiveAquire=no
CanRetaliate=no
[PURCHASE]
Strength=100
Cost=${starting-c.funds}
TechLevel=1
Prerequisite=SHOP
Owner=Indigo,Ochre
Speed=6
ROT=12
Sight=5
Armor=steel
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Primary=PREPWORK
NavalTargeting=5
CanPassiveAquire=no
CanRetaliate=no
[PREPWORK]
Damage=${c.damageAmount??50}
ROF=600
Range=12
Speed=100
Projectile=FLASH
Warhead=PREPWH
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=PREPWH
[PREPWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Float=0%
Track=100%
[Water]
Float=100%
Track=0%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored surface depot payment witness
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
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,YARD,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SHOP,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0
4=Blue,SELLSTORE,256,19,18,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,SHIP,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
    if(naval){for(const t of map.tiles)if(t&&t.rx>=18&&t.rx<=27&&t.ry>=21&&t.ry<=25)t.tileNum=1; map.maxTileNum=1;}
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Naval service,fixture.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    const opts={gameSpeed:5,gameMode:1,credits:starting,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,art.clone().mergeWith(new IniFile("[SHIP]\nVoxel=yes\n[PURCHASE]\nVoxel=yes\n[SHOP]\nFoundation=1x1\n[SELLSTORE]\nFoundation=1x1\n[YARD]\nFoundation=1x1\nDockingOffset0=-256,0,0")),
        new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,profile);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber"); game.init(blue); game.start();
    const own=(name:string)=>blue.getOwnedObjects().find(o=>o.name===name) as any;
    const ship=own("SHIP"),yard=own("YARD"),shop=own("SHOP"),store=own("SELLSTORE"),prep=amber.getOwnedObjects().find(o=>o.name==="VAN") as any;
    const clock=yard.unitRepairTrait as any,link=ship.traits.get(DockableTrait),berth=yard.dockTrait.getDockTile(0);
    const view=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),hp:ship.healthTrait.getHitPoints(),credits:blue.credits,
        ship:ship.id,cell:[ship.tile.rx,ship.tile.ry],zone:ship.zone,owner:ship.owner.name,dock:link.dock?.id??null,reserved:link.reservedDock?.id??null,
        docked:yard.dockTrait.isDocked(ship),occupied:yard.dockTrait.occupiesDockTile(ship),cooldown:clock.cooldownTicks,status:clock.status,
        lastSuccess:clock.lastRepairTickSuccessful,stored:store.isSpawned,purchase:own("PURCHASE")?.id??null});
    return {game,opts,blue,amber,ship,yard,shop,store,prep,clock,link,berth,own,view};
}
function actual(c:Case) {
    const b=createBattle(c),{game,blue,amber,ship,yard,shop,store,prep,clock,link,berth,own,view}=b;
    const replay=new Replay();replay.gameOpts=b.opts; replay.gameTimestamp=game.startTimestamp; replay.name="Authored naval depot funds";
    const recorder=new ReplayRecorder(game,replay);
    const f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();
    const api=new ActionsApi(game as any,f,q,blue),enemy=new ActionsApi(game as any,ef,eq,amber);
    const births:any[]=[],damage:any[]=[],fires:any[]=[],repairs:any[]=[],sales:any[]=[],pulses:any[]=[],trace:any[]=[];
    const weapon=prep.primaryWeapon;
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===blue&&e.target.name==="PURCHASE")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===prep&&e.weapon===weapon)fires.push({tick:game.currentTick,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===ship){const hit=readOwnedWeaponDamageEvidence(e,prep,ship,weapon,weapon.rules.name);if(!hit)throw Error("Wrong actual ship damage provenance");damage.push({tick:game.currentTick,...hit});}});
    game.events.subscribe(EventType.UnitRepairStart,(e:any)=>{if(e.target===ship)repairs.push({tick:game.currentTick,kind:"start",hp:ship.healthTrait.getHitPoints(),credits:blue.credits});});
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>{if(e.target===ship)repairs.push({tick:game.currentTick,kind:"finish",hp:ship.healthTrait.getHitPoints(),credits:blue.credits});});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===store)sales.push({tick:game.currentTick,credits:blue.credits});});
    const step=(manager=local)=>{const before=view();manager.doGameTurn(game.currentTick*manager.getTurnMillis());const after=view();trace.push(after);
        // Real service clock expires/reloads even when the bank cannot pay.
        if(after.docked&&after.cooldown>before.cooldown)pulses.push({tick:after.tick,beforeHp:before.hp,afterHp:after.hp,beforeCredits:before.credits,afterCredits:after.credits,occupied:after.occupied,ship:after.ship});};
    const until=(p:()=>boolean,label:string,manager=local,max=1400)=>{for(let i=0;i<max&&!p();i++)step(manager);if(!p())throw Error(label+" "+JSON.stringify({state:view(),births,damage,pulses}));};
    try {
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(c.expectedSelected?YR_ORDINARY_AREA_ARMOR_POLICY:"legacy");
        expect(blue.credits).toBe(starting);expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);
        expect(game.alliances.areAllied(blue,amber)).toBe(false);
        expect(ship.healthTrait.getHitPoints()).toBe(maxHp);expect(ship.healthTrait.getMaxHitPoints()).toBe(maxHp);
        expect(ship.rules.strength).toBe(maxHp);expect(ship.rules.cost).toBe(c.rawPrice??rawCost);expect(ship.purchaseValue).toBe(c.rawPrice??rawCost);
        expect(ship.rules.locomotor).toBe(c.ground?LocomotorType.Vehicle:LocomotorType.Ship);
        expect(ship.rules.speedType).toBe(c.ground?SpeedType.Track:SpeedType.Float);
        expect(ship.rules.movementZone).toBe(c.ground?MovementZone.Normal:MovementZone.Water);
        expect(ship.zone).toBe(c.ground?ZoneType.Ground:ZoneType.Water);
        expect(ship.tile.landType).toBe(c.ground?LandType.Clear:LandType.Water);
        expect(berth.landType).toBe(c.ground?LandType.Clear:LandType.Water);expect(yard.rules.unitRepair).toBe(true);
        expect(yard.rules.waterBound).toBe(!c.ground);expect(yard.rules.naval).toBe(!c.ground);
        expect(yard.dockTrait.isDocked(ship)).toBe(false);expect(game.map.getGroundObjectsOnTile(ship.tile)).toContain(ship);
        expect(game.rules.general.repair.repairStep).toBe(stepHp);expect(game.rules.general.repair.repairPercent).toBe(0.25);
        expect(game.rules.general.repair.uRepairRate).toBe(0.02);expect(blue.production.getQueue(QueueType.Vehicles).currentSize).toBe(0);
        for(let i=0;i<8;i++)step();
        const item=game.rules.getObject("PURCHASE",ObjectType.Vehicle);expect(blue.production.isAvailableForProduction(item)).toBe(true);
        const paidAt=game.currentTick;api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"PURCHASE",1);
        until(()=>!!own("PURCHASE")&&!shop.factoryTrait.deliveringUnit&&own("PURCHASE").unitOrderTrait.isIdle(),"Actual ordinary paid unit did not emerge");
        expect(births).toHaveLength(1);expect(births[0]).toMatchObject({id:own("PURCHASE").id,value:starting-c.funds,paid:true,spawned:true});
        const queueRecords=replay.actionRecords.filter(a=>a.playerId===game.getPlayerNumber(blue)&&a.tick>=paidAt&&a.actionType===ActionType.UpdateQueue);
        expect(queueRecords).toHaveLength(1);const wire=queueRecords[0].data,bytes=new DataView(wire.buffer,wire.byteOffset,wire.byteLength);
        expect(wire.length).toBe(9);expect(bytes.getUint8(0)).toBe(QueueType.Vehicles);expect(bytes.getUint8(1)).toBe(UpdateType.Add);
        expect(bytes.getUint32(2,true)).toBe(item.index);expect(bytes.getUint8(6)).toBe(ObjectType.Vehicle);expect(bytes.getUint16(7,true)).toBe(1);
        expect(blue.credits).toBe(c.funds);expect(blue.production.getQueue(QueueType.Vehicles).currentSize).toBe(0);
        expect(ship.healthTrait.getHitPoints()).toBe(maxHp);expect(damage).toHaveLength(0);
        const attack=new AttackOrder(game).set(prep,game.createTarget(ship,ship.tile));expect(attack.isValid()&&attack.isAllowed()).toBe(true);
        const attackAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Attack,ship.id);
        until(()=>damage.length===1,"Actual attributed hostile hit missing",remote);enemy.orderUnits([prep.id],OrderType.Stop);step(remote);
        const wounded=100-(c.damageAmount??50);expect(fires).toHaveLength(1);expect(damage[0]).toMatchObject({hpBefore:100,hpAfter:wounded,hpLost:c.damageAmount??50});
        expect(findOwnedTargetOrderTick(replay.actionRecords,{playerId:game.getPlayerNumber(amber),minimumTick:attackAt,actorId:prep.id,targetId:ship.id,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Attack})).toBeDefined();
        expect(blue.credits).toBe(c.funds);expect(ship.healthTrait.getHitPoints()).toBe(wounded);
        const dockOrder=new DockOrder(game).set(ship,game.createTarget(yard,yard.tile));expect(dockOrder.isValid()&&dockOrder.isAllowed()).toBe(true);
        const dockAt=game.currentTick;api.orderUnits([ship.id],OrderType.Dock,yard.id);
        until(()=>yard.dockTrait.isDocked(ship)&&yard.dockTrait.occupiesDockTile(ship),"Actual move/dock lease missing");
        expect(link.dock).toBe(yard);expect(ship.tile).toBe(berth);expect(link.reservedDock).toBeUndefined();
        expect(findOwnedTargetOrderTick(replay.actionRecords,{playerId:game.getPlayerNumber(blue),minimumTick:dockAt,actorId:ship.id,targetId:yard.id,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Dock})).toBeDefined();
        const count=c.damageAmount!==undefined?1:3;
        until(()=>pulses.length>=count,"Actual service clock pulses missing");
        const deficient=pulses.slice(0,count),beforeRecovery=view();
        expect(deficient.every(p=>p.occupied&&p.ship===ship.id)).toBe(true);
        expect(deficient[0].beforeHp).toBe(wounded);expect(deficient[0].beforeCredits).toBe(c.funds);
        expect(deficient.slice(1).map((p,i)=>p.tick-deficient[i].tick)).toEqual(count===3?[19,19]:[]);
        if(c.recovery){
            const saleAt=game.currentTick;api.sellObject(store.id);
            until(()=>!store.isSpawned&&blue.credits>beforeRecovery.credits,"Ordinary sale payout missing");
            const soldRecord=replay.actionRecords.find(a=>a.playerId===game.getPlayerNumber(blue)&&a.tick>=saleAt&&a.actionType===ActionType.SellObject);
            expect(soldRecord).toBeDefined();expect(new DataView(soldRecord!.data.buffer,soldRecord!.data.byteOffset,soldRecord!.data.byteLength).getUint32(0,true)).toBe(store.id);
            expect(sales).toHaveLength(1);
            until(()=>pulses.filter(p=>p.tick>=sales[0].tick+1).length>=3,"Actual post-payout service pulses missing");
        }
        replay.finish(game.currentTick); const wireReplay=replay.serialize();
        return {first:deficient,after:beforeRecovery,final:view(),pulses,damage,fires,births,repairs,sales,trace,wireReplay};
    }finally{remote.dispose();local.dispose();game.dispose();}
}
function actualRecordOnlyViewer(c:Case,wireReplay:string) {
    const b=createBattle(c),{game,blue,view}=b,replay=new Replay();replay.unserialize(wireReplay);
    const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);const viewer=new ReplayTurnManager(game,replay,f);
    const trace:any[]=[];viewer.init();try{
        for(let i=0;i<replay.finishedTick;i++){expect(viewer.doGameTurn(game.currentTick*viewer.getTurnMillis())).toBe(true);trace.push(view());}
        viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());expect(viewer.isFinished()).toBe(true);return trace;
    }finally{viewer.dispose();game.dispose();}
}
function amounts(r:ReturnType<typeof actual>){return r.first.map(p=>[p.afterCredits,p.afterHp]);}
function desired(c:Case){const a=actual(c);if(process.env.RA2_NAVAL_FUNDS_BASELINE_TRACE==="yes")console.log("Actual naval payment trace",JSON.stringify({case:c,first:a.first,after:a.after,final:a.final,damage:a.damage,births:a.births,repairs:a.repairs,sales:a.sales}));return a;}
test("selected YR existing no zero-HP debit $1 control",()=>{
    // Latest exact parent already fixes the no-health debit in every profile.
    const c={funds:1,expectedSelected:true},a=desired(c);
    expect(amounts(a)).toEqual([[1,50],[1,50],[1,50]]);expect(a.repairs).toHaveLength(0);
    expect(a.trace).toEqual(actual(c).trace);expect(actualRecordOnlyViewer(c,a.wireReplay)).toEqual(a.trace);
});
test("selected YR ordinary naval dock retains deficient $9 until whole fee",()=>{
    const c={funds:9,expectedSelected:true},a=desired(c);
    // Latest parent fixes no-health debit, not actual partial payment. This
    // independent whole-fee oracle must be genuinely RED before product work.
    expect(amounts(a)).toEqual([[9,50],[9,50],[9,50]]);expect(a.repairs).toHaveLength(0);
    expect(a.trace).toEqual(actual(c).trace);expect(actualRecordOnlyViewer(c,a.wireReplay)).toEqual(a.trace);
});
for(const funds of [0,10,20]) test(`selected YR unchanged whole-funded/zero-control $${funds}`,()=>{
    const c={funds,expectedSelected:true},a=desired(c);
    let balance=funds,hp=50;const expected=Array.from({length:3},()=>{if(balance>=fee){balance-=fee;hp+=stepHp;}return [balance,hp];});
    expect(amounts(a)).toEqual(expected);expect(a.trace).toEqual(actualRecordOnlyViewer(c,a.wireReplay));
});
test("selected YR genuine ordinary sale payout permits the unchanged paid full repair",()=>{
    const c={funds:9,expectedSelected:true,recovery:true},a=desired(c);
    expect(amounts(a)).toEqual([[9,50],[9,50],[9,50]]);
    // Sale is a normal own building payout; after two new complete $10/5HP
    // pulses, another insufficient pulse leaves $9 again. It must be genuine.
    expect(a.sales).toHaveLength(1);expect(a.final.stored).toBe(false);
    expect(a.final.credits).toBe(9);expect(a.final.hp).toBe(60);
    expect(a.trace).toEqual(actualRecordOnlyViewer(c,a.wireReplay));
});
for(const [name,c] of [
    ["unmarked",{funds:9,expectedSelected:false,profile:null}],
    ["RA2",{funds:9,expectedSelected:false,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],
    ["named YR",{funds:9,expectedSelected:false,profile:{...mountedYr,activeMod:"authored-held"}}],
    ["alternate engineer",{funds:9,expectedSelected:false,engineer:"ares-authored"}],
    ["selected #169",{funds:9,expectedSelected:false,npatch:"extended-169"}],
    ["selected Phobos",{funds:9,expectedSelected:false,phobos:"0.4.0.2"}],
    ["selected YR conventional ground depot",{funds:9,expectedSelected:true,ground:true}],
    ["selected YR organic naval",{funds:9,expectedSelected:true,organic:true}],
    ["selected YR unequal raw integer quotient",{funds:9,expectedSelected:true,rawPrice:801}],
] as [string,Case][])test(`${name} holds prior ordinary partial-payment policy`,()=>{
    const a=desired(c);expect(amounts(a)).toEqual([[0,54],[0,54],[0,54]]);expect(a.trace).toEqual(actualRecordOnlyViewer(c,a.wireReplay));
});

test("selected YR missing HP below full step remains deliberately held",()=>{
    const c={funds:9,expectedSelected:true,damageAmount:3},a=desired(c);
    expect(amounts(a)).toEqual([[0,100]]);expect(a.trace).toEqual(actualRecordOnlyViewer(c,a.wireReplay));
});
