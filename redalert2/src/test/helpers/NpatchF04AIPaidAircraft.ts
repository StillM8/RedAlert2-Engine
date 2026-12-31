import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionType} from "@/game/action/ActionType";
import {UpdateType} from "@/game/action/UpdateQueueAction";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {OrderType} from "@/game/order/OrderType";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {EventType} from "@/game/event/EventType";
import {BuildStatus} from "@/game/gameobject/Building";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type AircraftOptions={edition:NpatchEdition,limit:number,limitSwitch?:boolean,disable?:boolean,
    direct?:boolean,loss?:boolean,factories?:1|2,phobosEdition?:"none"|"0.4.0.2",beforeTicks?:number,afterTicks?:number,
    builtAt?:boolean,airportBound?:boolean,padAircraft?:boolean,noPrereq?:boolean,aresEdit?:boolean,transport?:boolean,carryall?:boolean,spawned?:boolean,dockOnlyA?:boolean,humanQuantity?:number,initialBank?:number,capacityRefund?:"remove"|"tail"|"prerequisite"|"recover"};
export function runF04PaidAircraft({edition,limit,limitSwitch,disable=true,direct=false,loss=false,factories=2,phobosEdition="none",
    beforeTicks=250,afterTicks=500,builtAt=false,airportBound=true,padAircraft=true,noPrereq=false,aresEdit=false,transport=false,carryall=false,spawned=false,dockOnlyA=false,humanQuantity=3,initialBank=3000,capacityRefund}:AircraftOptions){
    const chosen="ORCA",otype=ObjectType.Aircraft,qtype=QueueType.Aircrafts,ftype=FactoryType.AircraftType;
    const cfg=rules.clone(),graphics=art.clone(),cost=300,bank=initialBank;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=0.5
MaximumQueuedObjects=6
FlightLevel=256
${padAircraft?"PadAircraft=ORCA":""}
${limitSwitch===undefined?"":"EnableAIBuildLimitation="+(limitSwitch?"yes":"no")}
DisableAIParallelProduction=${disable?"yes":"no"}
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=15
Power=500
Strength=10000
TechLevel=-1
[VAN]
TechLevel=-1
Strength=1000
Primary=TestProbe
Sight=18
ROT=15
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[TestProbe]
Damage=200
ROF=60
Range=20
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[BuildingTypes]
1=FIELD_A
2=FIELD_B
3=UNBUILT
[FIELD_A]
Factory=AircraftType
Helipad=yes
NumberOfDocks=1
Owner=Indigo,Ochre
Strength=10000
Cost=200
${capacityRefund?"TechLevel=1\nBuildCat=Tech\nAdjacent=8\nPrerequisite=DEPOT\nSoylent=100":"TechLevel=-1"}
Sight=10
[FIELD_B]
Factory=AircraftType
Helipad=yes
NumberOfDocks=1
Owner=Indigo,Ochre
Strength=10000
Cost=200
${capacityRefund?"TechLevel=1\nBuildCat=Tech\nAdjacent=8\nPrerequisite=DEPOT\nSoylent=100":"TechLevel=-1"}
Sight=10
[UNBUILT]
Owner=Indigo,Ochre
Strength=300
TechLevel=-1
[AircraftTypes]
0=${chosen}
[${chosen}]
Owner=Indigo,Ochre
Strength=100
Armor=steel
Cost=${cost}
TechLevel=1
BuildLimit=${limit}
Prerequisite=${noPrereq?"UNBUILT":"DEPOT"}
${builtAt?"BuiltAt=FIELD_A":""}
${aresEdit?"BuildTime.Speed=1":""}
Speed=10
ROT=10
Sight=8
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Landable=yes
AirportBound=${airportBound?"yes":"no"}
Fighter=yes
Dock=${dockOnlyA?"FIELD_A":"FIELD_A,FIELD_B"}
FlightLevel=256
Ammo=3
${transport?"Passengers=2":""}
${carryall?"Carryall=yes":""}
${spawned?"Spawned=yes":""}
Primary=UnitProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Selectable=yes
IsSelectableCombatant=yes
[UnitProbe]
Damage=1
ROF=1200
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Float=0%
Winged=100%
[Water]
Float=100%
Track=0%
Wheel=0%
Foot=0%
Winged=100%`));
    graphics.mergeWith(new IniFile(`[FIELD_A]\nFoundation=1x1\nDockingOffset0=0,0,0\n[FIELD_B]\nFoundation=1x1\nDockingOffset0=0,0,0\n[UNBUILT]\nFoundation=1x1\n[${chosen}]\nVoxel=yes`));
    const objects=[
        ["Blue","DEPOT",17,16],["Blue","FIELD_A",19,17],...(capacityRefund==="prerequisite"?[]:[["Blue","FIELD_B",21,17]]),
        ["Spawn2","DEPOT",29,26],["Spawn2","FIELD_A",24,23],...(factories===2?[["Spawn2","FIELD_B",28,23]]:[])
] ;
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI paid aircraft quota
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
0=15017
1=24024
[Structures]
${objects.map(([house,type,x,y],i)=>`${i}=${house},${type},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
[Units]
0=Blue,VAN,256,22,20,0,Guard,None,0,0,0,0,0,0
`);
    const terrain={getTileImage:(n:number)=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored paid aircraft factory,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=capacityRefund?[]:[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},...(capacityRefund?[{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}]:[])],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},"legacy",edition,phobosEdition);
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(capacityRefund?"Amber":game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const setup=(p:any)=>{
        const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,p.name);
        const turns=new SoloPlayTurnManager(game,p,q,undefined,{recordActions(){}});turns.init();
        return {q,f,turns,api:new ActionsApi(game as any,f,q,p)};
    };
    const local=setup(blue),remote=setup(bot),type=game.rules.getObject(chosen,otype) as any;
    const botq=bot.production.getQueue(qtype),humanq=blue.production.getQueue(qtype);
    const births:any[]=[],wire:any[]=[],deaths:any[]=[];
    const ruleState={type:type.type,locomotor:type.locomotor,speedType:type.speedType,zone:type.movementZone,naval:type.naval,airportBound:type.airportBound,
        consideredAircraft:type.consideredAircraft,landable:type.landable,carryall:type.carryall,spawned:type.spawned,dock:type.dock,passengers:type.passengers,aresConvert:!!type.aresAntaresType?.convert,padListed:game.rules.general.padAircraft.includes(chosen),builtAt:type.builtAt??[]};
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const u=e.target;if(u.name!==chosen)return;
        const owner=u.owner,q=owner===bot?botq:humanq;
        const primary=owner.production.getPrimaryFactory(ftype);
        const dock=[...owner.buildings].find((b:any)=>b.dockTrait?.captureState()?.docked?.includes(u.id));
        births.push({id:u.id,owner:owner.name,ai:owner===bot,tick:game.currentTick,at:[u.tile.rx,u.tile.ry],
            land:u.tile.terrainType,primary:primary?.id??null,facility:dock?.id??null,
            facilityName:dock?.name??null,preferred:u.airportBoundTrait?.preferredAirport?.id??null,
            paid:q.getFirst()?.creditsSpent??null,cost:u.purchaseValue,credits:owner.credits,queueSize:q.currentSize,maxSize:q.maxSize});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.name===chosen)deaths.push({id:e.target.id,owner:e.target.owner?.name,tick:game.currentTick});});
    function tick(which=local){which.turns.doGameTurn(game.currentTick*which.turns.getTurnMillis());}
    function step(n:number){while(n-->0)tick();}
    function submit(updateType:UpdateType,quantity:number){
        const out=remote.f.create(ActionType.UpdateQueue);out.queueType=qtype;out.updateType=updateType;out.item=type;out.quantity=quantity;
        const incoming=remote.f.create(ActionType.UpdateQueue);incoming.unserialize(out.serialize());remote.q.push(incoming);tick(remote);
        wire.push({kind:updateType,quantity,tick:game.currentTick,size:botq.currentSize,maxSize:botq.maxSize,spent:botq.getFirst()?.creditsSpent??null});
    }
    const owned=(p:any)=>p.getOwnedObjectsByType(otype,true).filter((u:any)=>u.name===chosen&&!u.isDestroyed&&!u.isDisposed).map((u:any)=>({id:u.id,at:[u.tile.rx,u.tile.ry],land:u.tile.terrainType,health:u.healthTrait.getHitPoints(),spawned:u.isSpawned,zone:u.zone}));
    const queue=(q:any)=>({size:q.currentSize,max:q.maxSize,status:q.status,spent:q.getFirst()?.creditsSpent??null,progress:q.getFirst()?.progress??null});
    const docks=(p:any)=>[...p.buildings].filter(b=>b.factoryTrait?.type===ftype).map((b:any)=>({id:b.id,name:b.name,available:b.dockTrait?.getAvailableDockCount()??null,docked:b.dockTrait?.captureState()?.docked??[],ready:b.buildStatus,hp:b.healthTrait.getHitPoints(),rally:b.rallyTrait?.getRallyPoint()? [b.rallyTrait.getRallyPoint().rx,b.rallyTrait.getRallyPoint().ry]:null}));
    function watch(){
        const policy=bot.production.getNpatchAiOrdinaryBuildLimitBudget?.(type);
        return {tick:game.currentTick,policy:policy===undefined?null:Number.isFinite(policy)?policy:"unlimited",
            botCredits:bot.credits,humanCredits:blue.credits,botBuilt:bot.getUnitsBuilt(otype),humanBuilt:blue.getUnitsBuilt(otype),
            botHistory:bot.getLimitedUnitsBuilt(chosen),humanHistory:blue.getLimitedUnitsBuilt(chosen),botOwned:owned(bot),humanOwned:owned(blue),
            botAvailable:bot.production.getAvailableObjects().map(o=>o.name).sort(),humanAvailable:blue.production.getAvailableObjects().map(o=>o.name).sort(),
            botq:queue(botq),humanq:queue(humanq),botDocks:docks(bot),humanDocks:docks(blue),botDefeated:bot.defeated,
            births:births.slice(),deaths:deaths.slice(),kills:blue.getUnitsKilled(otype)};
    }
    try{
        step(1);
        const initial=watch();
        if(capacityRefund){
            // Real human queue/tick, actual field sale and ordinary optional
            // paid replacement. No injected credits, queue fields or object state.
            const wanted=(capacityRefund==="remove"||capacityRefund==="recover")?1:0;
            const requested=capacityRefund==="prerequisite"?1:2;
            function waitFor(condition:()=>boolean,what:string,max=1800){
                for(let n=0;n<max&&!condition();n++)tick();
                if(!condition())throw Error(what+" not reached "+JSON.stringify(watch()));
            }
            local.api.queueForProduction(qtype,otype,chosen,requested);tick();
            const admitted=watch();
            waitFor(()=>owned(blue).length===wanted&&!!humanq.getFirst()&&
                humanq.getFirst()!.creditsSpent>0&&humanq.getFirst()!.creditsSpent<cost&&blue.credits===0,"real partly-paid aircraft ticket");
            const before=watch(),front=humanq.getFirst()!;
            const field=[...blue.buildings].find((b:any)=>b.factoryTrait?.type===ftype&&
                b.dockTrait?.getAvailableDockCount()===1);
            if(!field)throw Error("No actual empty owned field");
            const fieldId=field.id,fieldName=field.name,at:[number,number]=[field.tile.rx,field.tile.ry];
            const saleQuote=game.sellTrait.computeRefundValue(field),sales:Array<{id:number,bank:number,spent:number|null,size:number}>=[];
            game.events.subscribe(EventType.ObjectSell,(e:any)=>{
                if(e.target.id===fieldId)sales.push({id:e.target.id,bank:blue.credits,
                    spent:humanq.getFirst()?.creditsSpent??null,size:humanq.currentSize});
            });
            const quoteAvailabilityBefore=blue.production.isAvailableForProduction(type);
            local.api.sellObject(fieldId);tick();
            waitFor(()=>sales.length===1&&humanq.maxSize===(capacityRefund==="tail"?1:0),"actual field sale and new queue capacity");
            const after=watch(),frontSurvives=humanq.getFirst()===front,removedFrontSpent=front.creditsSpent,
                quoteAvailabilityAfter=blue.production.isAvailableForProduction(type);
            // The settled bank must not receive a second aircraft refund on
            // subsequent ticks. For a surviving ticket, normal spending may continue.
            step(8);const delayed=watch();
            let recovery:null|{ready:ReturnType<typeof watch>;placed:ReturnType<typeof watch>;fresh:ReturnType<typeof watch>;fieldId:number;freshSpent:number}=null;
            if(capacityRefund==="recover"){
                const structures=blue.production.getQueue(QueueType.Structures);
                local.api.queueForProduction(QueueType.Structures,ObjectType.Building,fieldName,1);tick();
                waitFor(()=>structures.status===QueueStatus.Ready,"actual paid replacement field");
                const ready=watch();local.api.placeBuilding(fieldName,...at);tick();
                waitFor(()=>[...blue.buildings].some((b:any)=>b.name===fieldName&&b.id!==fieldId&&b.buildStatus===BuildStatus.Ready)&&humanq.maxSize===1,"replacement field ready and physical capacity");
                const placed=watch(),newField=[...blue.buildings].find((b:any)=>b.name===fieldName&&b.id!==fieldId)!;
                local.api.queueForProduction(qtype,otype,chosen,1);tick();
                waitFor(()=>!!humanq.getFirst()&&humanq.getFirst()!.creditsSpent>0,"fresh genuine aircraft purchase");
                recovery={ready,placed,fresh:watch(),fieldId:newField.id,freshSpent:humanq.getFirst()!.creditsSpent};
            }
            return {kind:"air",chosen,ruleState,qtype,cost,bank,initial,admitted,before,after,lost:null,wire,
                adds:commands.filter(c=>c.includes("Add to queue "+chosen)),allOrders:commands.filter(c=>c.includes(chosen)),botName:bot.name,
                capacityRefundTrace:{fieldId,fieldName,at,saleQuote,sales,frontSurvives,removedFrontSpent,quoteAvailabilityBefore,quoteAvailabilityAfter,delayed,recovery}};
        }
        if(direct){submit(UpdateType.Add,3);submit(UpdateType.AddNext,9);}
        else{local.api.queueForProduction(qtype,otype,chosen,humanQuantity);tick();}
        const admitted=watch();
        step(beforeTicks);
        const before=watch();
        let lost:number|null=null;
        if(loss){
            const target=bot.getOwnedObjectsByType(otype,true).find((u:any)=>u.name===chosen&&u.isSpawned&&!u.isDestroyed);
            const attacker=blue.getOwnedObjects().find(o=>o.name==="VAN");
            if(!target||!attacker)throw Error("No actual paid target to remove "+JSON.stringify(before));
            local.api.orderUnits([attacker.id],OrderType.Attack,target.id);
            for(let n=0;n<300&&!target.isDestroyed;n++)tick();
            if(!target.isDestroyed)throw Error("Actual hostile attack did not destroy paid "+chosen);
            lost=target.id;
            step(3);
            if(direct)submit(UpdateType.Add,3);
        }
        step(afterTicks);
        const after=watch();
        return {kind:"air",chosen,ruleState,qtype,cost,bank,initial,admitted,before,after,lost,wire,
            adds:commands.filter(c=>c.includes("Add to queue "+chosen)),allOrders:commands.filter(c=>c.includes(chosen)),botName:bot.name};
    }finally{remote.turns.dispose();local.turns.dispose();game.dispose();}
}
