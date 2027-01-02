// Entirely authored offline map; real queue, order, damage, docking and repair.
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {profile as selectedProfile,type Variant} from "./YrStockCampaignAiCreditScenario";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type GroundDepotMode="funded-exact"|"funded-fractional"|"funded-different-fee"|"insufficient"|"underfunded-fractional"|
    "near-full"|"default-funded-tank"|"default-underfunded-tank"|"default-income-tank"|"default-discount-tank"|
    "default-native-rate-funded-tank"|"default-native-rate-underfunded-tank"|"free"|"multidock"|"custom-rally"|"preplaced"|
    "unaffordable-whole-hp"|"affordable-whole-hp"|"default-min-fee-tank"|"default-exact-bank-tank"|"default-noncanonical-cost"|"default-fractional-step"|"default-special-waterbound"|"default-special-grinding"|"default-special-absorb"|"default-special-rawflag";
export type GroundDepotVariant={mode:GroundDepotMode;profile?:Variant["profile"];engineerPolicy?:"legacy"|"ares-authored"|"ares-skirmish-choice"};
export function groundDepotContent(v:GroundDepotVariant){
    const {mode}=v;
    const cfg=rules.clone(),ar=art.clone();
    const cost=mode==="default-min-fee-tank"?80:mode.startsWith("default-")?700:mode==="funded-different-fee"?1500:mode==="funded-fractional"||mode==="underfunded-fractional"||mode==="near-full"?300:240,
        maxHp=mode==="funded-different-fee"?235:300,damageHp=mode==="near-full"?6:100;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RepairPercent=${mode==="free"?"0%":mode==="unaffordable-whole-hp"||mode==="affordable-whole-hp"?"250%":"25%"}
RepairRate=1
RepairStep=${mode==="default-fractional-step"?5.5:mode.startsWith("default-")?5:10}
URepairRate=${mode.includes("native-rate")?0.016:0.01}
[DEPOT]
Power=100
${mode==="default-income-tank"?"ProduceCashAmount=50\nProduceCashDelay=250\nProduceCashStartup=0":""}
${mode==="default-discount-tank"?"FactoryPlant=yes\nUnitsCostBonus=0.5":""}
[BuildingTypes]
1=SHOP
2=WORKSHOP
[SHOP]
Strength=200
Cost=100
Owner=Indigo,Ochre
Factory=UnitType
Power=0
[WORKSHOP]
Strength=500
Cost=750
Owner=Indigo,Ochre
UnitRepair=yes
${mode==="default-special-waterbound"?"WaterBound=yes":mode==="default-special-grinding"?"Grinding=yes":mode==="default-special-absorb"?"InfantryAbsorb=yes":mode==="default-special-rawflag"?"UnitAbsorb=1":""}
NumberOfDocks=${mode==="multidock"?2:1}
Sight=12
[VehicleTypes]
1=MAINTVAN
[MAINTVAN]
Strength=${maxHp}
Cost=${mode==="default-noncanonical-cost"?"0"+cost:cost}
Armor=steel
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
Sight=12
Speed=10
ROT=8
Dock=WORKSHOP
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=3000
Armor=steel
Sight=12
ROT=15
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Range=12
Damage=${damageHp}
ROF=300
Projectile=Flash
Warhead=ProbeWH
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`));
    ar.mergeWith(new IniFile(`[SHOP]
Foundation=1x1
[WORKSHOP]
Foundation=4x3
DockingOffset0=-768,0,0
${mode==="multidock"?"DockingOffset1=0,0,0":""}
[MAINTVAN]
Voxel=yes
`));
    const mapText=`[Basic]
Name=Authored ordinary paid depot repair
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
[Structures]
0=Blue,WORKSHOP,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SHOP,256,30,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,25,23,64,Guard,None,0,0,0,0,0,0
${mode==="preplaced"?"1=Blue,MAINTVAN,128,31,23,0,Guard,None,0,0,0,0,0,0":""}`;
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Repair,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const opts={gameSpeed:5,gameMode:0,credits:mode==="default-exact-bank-tank"?702:mode==="insufficient"||mode==="unaffordable-whole-hp"?241:mode==="affordable-whole-hp"?242:mode==="underfunded-fractional"?301:(mode==="default-underfunded-tank"||mode==="default-native-rate-underfunded-tank"||mode==="default-income-tank")?701:mode==="funded-different-fee"?2000:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
    return {cfg,ar,mapText,terrain,modes,opts,cost,maxHp,damageHp};
}
export function observeGroundDepot(game:any,local:any){
    const shop=local.getOwnedObjects().find((o:any)=>o.name==="SHOP"),depot=local.getOwnedObjects().find((o:any)=>o.name==="WORKSHOP"),
        donor=local.getOwnedObjects().find((o:any)=>o.name==="VAN"),prod=local.production.getQueue(QueueType.Vehicles);
    const births:any[]=[],repairs:any[]=[],damages:any[]=[];
    const off=[
        game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local&&e.target.name==="MAINTVAN")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned});}),
        game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target?.name==="MAINTVAN")damages.push({tick:game.currentTick,target:e.target.id,source:e.attacker?.obj?.id??e.source?.id??null,hp:e.target.healthTrait.getHitPoints(),amount:e.damageHitPoints});}),
        game.events.subscribe(EventType.UnitRepairStart,(e:any)=>repairs.push({tick:game.currentTick,type:"start",actor:e.target?.id??e.unit?.id??null})),
        game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>repairs.push({tick:game.currentTick,type:"finish",actor:e.target?.id??e.unit?.id??null}))
    ];
    const units=()=>local.getOwnedObjects().filter((o:any)=>o.name==="MAINTVAN");
    const node=(t:any)=>t?[t.rx,t.ry]:null;
    const read=()=>{
        const u=units().at(-1),task=u?.unitOrderTrait.getCurrentTask(),rt=depot.unitRepairTrait,link=u?.traits.get(DockableTrait);
        return {tick:game.currentTick,credits:local.credits,rawPrice:u?.rules.cost??null,maxHp:u?.rules.strength??null,
            actor:u?{id:u.id,owner:u.owner.playerListIndex,price:u.purchaseValue,hp:u.healthTrait.getHitPoints(),tile:node(u.tile),task:task?.constructor.name??null,
                idle:u.unitOrderTrait.isIdle(),move:u.moveTrait.captureState(),dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null,
                paid:link?.getOrdinaryPaidDepotDelivery?.()??null,marked:link?.getOrdinaryPaidDepotDock?.()??null}:null,
            host:{id:depot.id,tile:node(depot.tile),berth:node(depot.dockTrait.getDockTile(0)),rally:node(depot.rallyTrait.getRallyPoint()),lease:depot.dockTrait.captureState(),
                status:rt.status,cooldown:rt.cooldownTicks,lastSuccess:rt.lastRepairTickSuccessful},
            shop:{id:shop.id,status:shop.factoryTrait.status,member:shop.factoryTrait.deliveringUnit?.id??null},
            queue:prod.captureState(),hash:game.getHash(),rng:game.prng.getHash(),rngIndex:game.prng.captureState().index,
            profile:game.rules.yrOrdinaryAreaArmorPolicy};
    };
    return {units,shop,depot,donor,read,births,repairs,damages,dispose(){off.forEach((f:any)=>f());}};
}
export function prepareGroundDepot(v:GroundDepotVariant,game:any,api:ActionsApi,obs:ReturnType<typeof observeGroundDepot>,step:()=>void){
    const {mode}=v,content=groundDepotContent(v),until=(p:()=>boolean,max=1200)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error("Actual authored ground depot route timeout "+JSON.stringify(obs.read()));};
    for(let n=0;n<10;n++)step();
    if(mode!=="preplaced"){
        api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"MAINTVAN",1);
        until(()=>obs.units().length===1);
        until(()=>obs.units()[0].unitOrderTrait.isIdle()&&!obs.shop.factoryTrait.deliveringUnit);
        api.orderUnits([obs.donor.id],OrderType.ForceAttack,obs.units()[0].id);
        until(()=>obs.units()[0].healthTrait.getHitPoints()===content.maxHp-content.damageHp);
        api.orderUnits([obs.donor.id],OrderType.Stop);step();step();
    }
    if(mode==="custom-rally"){api.orderUnits([obs.depot.id],OrderType.Move,32,27);step();}
    api.orderUnits([obs.units()[0].id],OrderType.Dock,obs.depot.id);
    // The next ticks run the actual movement, exclusive berth acquisition,
    // ordinary paid depot receipt and repair processing. Do not mutate state.
}
export function startGroundDepot(v:GroundDepotVariant,resume?:Replay,viewer=false){
    const {cfg,ar,mapText,terrain,modes,opts}=groundDepotContent(v),map=new MapFile().fromString(mapText),
        scoped=selectedProfile({mode:"credit",profile:v.profile});

    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,v.engineerPolicy??"legacy",scoped.npatchEdition,scoped.edition,undefined,scoped.yrAreaArmorProfile);
    const local=game.getPlayerByName("Blue");game.init(viewer?undefined:local);game.start();
    const replay=new Replay();replay.gameOpts=opts as any;replay.name="Authored ordinary paid ground depot";
    if(resume){replay.actionRecords=[...resume.actionRecords];replay.eventRecords=[...resume.eventRecords];replay.hashCheckpoints=[...resume.hashCheckpoints];}
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const restoreWorld=(s:unknown)=>restoreWorldState(game,s,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
    const restoreExt=(s:unknown)=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game});
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick!,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
        restoreExtensionState:restoreExt,restoreWorldState:restoreWorld}:undefined);turns.init();
    const api=new ActionsApi(game as any,factory,queue,local),obs=observeGroundDepot(game,local);
    const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const until=(p:()=>boolean,max=1200)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Actual paid depot condition timeout "+JSON.stringify(obs.read()));};
    const save=()=>{const r=new Replay();Object.assign(r,{gameOpts:opts,actionRecords:[...replay.actionRecords],eventRecords:[...replay.eventRecords],
        hashCheckpoints:[...replay.hashCheckpoints],worldState:captureWorldState(game),extensionState:captureExtensionState(game)});
        r.finish(game.currentTick);return r.serialize();};
    return {game,local,turns,replay,api,...obs,step,until,save,prepare(){prepareGroundDepot(v,game,api,obs,step)},restore:restoreWorld,restoreExt,dispose(){obs.dispose();turns.dispose();game.dispose();}};
}
export function runGroundDepot(v:GroundDepotVariant,bound=1000){
    const run=startGroundDepot(v);try{
        const rows=[run.read()],step=()=>{run.step();rows.push(run.read());};prepareGroundDepot(v,run.game,run.api,run,step);
        const prepared=run.read();while(!run.units()[0].traits.get(DockableTrait).dock&&run.game.currentTick<bound)step();
        const docked=run.read();if(!docked.actor?.dock)throw Error("Actual ground depot lease did not materialize");
        while(run.game.currentTick<bound){
            const a=run.read().actor;if(a&&a.hp===run.units()[0].healthTrait.maxHitPoints&&a.idle&&!a.dock)break;
            step();
        }
        const final=run.read(),pulses=[];for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];if(a.actor&&b.actor&&a.actor.dock&&a.actor.id===b.actor.id&&(a.actor.hp!==b.actor.hp||a.credits!==b.credits))pulses.push({tick:b.tick,deltaHp:b.actor.hp-a.actor.hp,fee:a.credits-b.credits,hp:b.actor.hp,credits:b.credits,clock:b.host.cooldown,lease:b.host.lease});}
        return {rows,prepared,docked,final,pulses,events:{births:run.births,damages:run.damages,repairs:run.repairs},records:run.replay.actionRecords.map(r=>[r.tick,r.actionType,[...r.data]])};
    }finally{run.dispose();}
}
