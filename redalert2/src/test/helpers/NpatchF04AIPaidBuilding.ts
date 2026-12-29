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
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
type Kind="power"|"refinery"|"defense";
export type BuildingOpts={edition:NpatchEdition,kind:Kind,limit:number,limitSwitch?:boolean,disable?:boolean,phobosEdition?:"none"|"0.4.0.2",prebuilt?:boolean,loss?:boolean,blocked?:boolean,direct?:boolean,plan?:boolean,aresCount?:boolean,freeMiner?:boolean,beforeTicks?:number,afterTicks?:number,humanOrders?:1|2,enslaves?:boolean,slavedBuilding?:boolean,alternateCat?:boolean,invalidAiPlace?:boolean,initialBank?:number,noFactory?:boolean};
export function runF04Building({edition,kind,limit,limitSwitch,disable=true,phobosEdition="none",prebuilt=false,loss=false,blocked=false,direct=false,plan=false,aresCount=false,freeMiner=false,beforeTicks=450,afterTicks=450,humanOrders=2,enslaves=false,slavedBuilding=false,alternateCat=false,invalidAiPlace=false,initialBank=3000,noFactory=false}:BuildingOpts){
    const chosen=kind==="power"?"NAPOWR":kind==="refinery"?"NAREFN":"NALASR",cfg=rules.clone(),graphics=art.clone(),cost=200,bank=initialBank;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.1
MaximumQueuedObjects=6
MultipleFactory=0.5
DisableAIParallelProduction=${disable?"yes":"no"}
${limitSwitch===undefined?"":"EnableAIBuildLimitation="+(limitSwitch?"yes":"no")}
[DEPOT]
ConstructionYard=yes
Factory=${noFactory?"None":"BuildingType"}
BaseNormal=yes
Sight=15
Power=${kind==="power"?-650:300}
TechLevel=-1
Strength=10000
[BuildingTypes]
1=${chosen}
2=UNBUILT
3=HUMANPOWER
[${chosen}]
Owner=Indigo,Ochre
Strength=100
Armor=steel
Cost=${cost}
TechLevel=1
BuildLimit=${limit}
Prerequisite=${blocked?"UNBUILT":"DEPOT"}
Power=${kind==="power"?200:0}
BaseNormal=yes
Adjacent=8
BuildCat=${alternateCat?"Tech":kind==="power"?"Power":kind==="refinery"?"Resource":"Combat"}
${enslaves?"Enslaves=WORKER\nSlavesNumber=1":""}
${slavedBuilding?"Slaved=yes":""}
${kind==="refinery"?"Refinery=yes"+(freeMiner?"\nFreeUnit=MINER":""):""}
${kind==="defense"?"IsBaseDefense=yes\nPrimary=DefenseProbe\nTurret=yes\nROT=10\nCanPassiveAquire=no\nCanRetaliate=no":""}
${plan?"AIBasePlanningSide=1\nAIBasePlanningCount=4":""}
${aresCount?"AIBuildCounts=3,3,3":""}
[UNBUILT]
Owner=Indigo,Ochre
Strength=300
TechLevel=-1
[HUMANPOWER]
Owner=Indigo,Ochre
Strength=300
Power=1000
TechLevel=-1
BaseNormal=yes
[InfantryTypes]
1=WORKER
[WORKER]
Owner=Indigo,Ochre
Strength=50
Cost=10
TechLevel=-1
Slaved=yes
Speed=5
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=MINER
[MINER]
Owner=Indigo,Ochre
Strength=100
Cost=300
TechLevel=-1
Harvester=yes
Speed=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[VAN]
TechLevel=-1
Strength=1000
Primary=TestProbe
Sight=15
ROT=15
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[TestProbe]
Damage=1000
ROF=30
Range=18
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[DefenseProbe]
Damage=1
ROF=900
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile(`[${chosen}]\nFoundation=1x1\n[UNBUILT]\nFoundation=1x1\n[HUMANPOWER]\nFoundation=1x1\n[MINER]\nVoxel=yes\n[WORKER]`));
    const objects=[
        ["Blue","DEPOT",17,16],["Blue","HUMANPOWER",18,16],
        ["Spawn2","DEPOT",29,26],
        ...(prebuilt?[["Spawn2",chosen,27,25]]:[]),
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI paid building baseline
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
1=27029
[Structures]
${objects.map(([house,type,x,y],i)=>`${i}=${house},${type},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
[Units]
0=Blue,VAN,256,23,20,0,Guard,None,0,0,0,0,0,0
${kind==="defense"?"1=Blue,VAN,256,24,20,0,Guard,None,0,0,0,0,0,0\n2=Blue,VAN,256,25,20,0,Guard,None,0,0,0,0,0,0":""}
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored AI paid building,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},"legacy",edition,phobosEdition);
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const setup=(p:any)=>{
        const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,p.name);
        const turns=new SoloPlayTurnManager(game,p,q,undefined,{recordActions(){}});turns.init();
        return {q,f,turns,api:new ActionsApi(game as any,f,q,p)};
    };
    const local=setup(blue),remote=setup(bot),type=game.rules.getBuilding(chosen);
    const ruleState={type:type.type,factory:type.factory,buildCat:type.buildCat,power:type.power,refinery:type.refinery,
        isBaseDefense:type.isBaseDefense,freeUnit:type.freeUnit,enslaves:type.enslaves??null,slaved:type.slaved,slavesNumber:type.slavesNumber,plan:game.rules.npatchBasePlanningCounts?.get(chosen)??null,
        aresCounts:type.aresBuilding?.aiBuildCounts??[],aresExtraCounts:type.aresBuilding?.aiExtraCounts??[]};
    const qtype=bot.production.getQueueTypeForObject(type),botq=bot.production.getQueue(qtype),humanq=blue.production.getQueue(qtype);
    const results:any[]=[],failed:any[]=[],wire:any[]=[],losses:any[]=[],readyTicket=new Map<string,any>();
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{
        const target=e.target;if(target.name!==chosen)return;
        const owner=target.owner,ticket=readyTicket.get(owner.name);
        results.push({owner:owner.name,ai:owner===bot,id:target.id,tick:game.currentTick,at:[target.tile.rx,target.tile.ry],paidValue:target.purchaseValue,readyTicket:ticket??null,credits:owner.credits,history:owner.getLimitedUnitsBuilt(chosen)});
        readyTicket.delete(owner.name);
    });
    game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>failed.push({name:e.buildingName??e.name??null,player:e.player?.name??null,tick:game.currentTick}));
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.name===chosen)losses.push({id:e.target.id,tick:game.currentTick,owner:e.target.owner?.name});});
    function beforeTick(){
        for(const p of [blue,bot]){
            const q=p.production.getQueue(qtype),first=q.getFirst();
            if(q.status===QueueStatus.Ready&&first?.rules===type){
                readyTicket.set(p.name,{status:q.status,spent:first.creditsSpent,cost:first.creditsEach,quantity:first.quantity});
            }
        }
    }
    function tick(which=local){beforeTick();which.turns.doGameTurn(game.currentTick*which.turns.getTurnMillis());}
    function step(n:number){while(n-->0)tick();}
    function submitWire(updateType:UpdateType,quantity:number){
        const out=remote.f.create(ActionType.UpdateQueue);out.queueType=qtype;out.updateType=updateType;out.item=type;out.quantity=quantity;
        const incoming=remote.f.create(ActionType.UpdateQueue);incoming.unserialize(out.serialize());remote.q.push(incoming);tick(remote);
        wire.push({updateType,quantity,size:botq.currentSize,status:botq.status,spent:botq.getFirst()?.creditsSpent??null});
    }
    const owned=(p:any)=>[...p.buildings].filter((o:any)=>o.name===chosen&&!o.isDestroyed&&!o.isDisposed).map((o:any)=>({id:o.id,at:[o.tile.rx,o.tile.ry],value:o.purchaseValue,hp:o.healthTrait.getHitPoints()}));
    const queue=(q:any)=>({status:q.status,size:q.currentSize,spent:q.getFirst()?.creditsSpent??null,progress:q.getFirst()?.progress??null});
    const watch=()=>({
        tick:game.currentTick,botCredits:bot.credits,humanCredits:blue.credits,
        botAvailable:bot.production.getAvailableObjects().map((o:any)=>o.name).sort(),humanAvailable:blue.production.getAvailableObjects().map((o:any)=>o.name).sort(),
        botPolicy:(()=>{const v=bot.production.getNpatchAiOrdinaryBuildLimitBudget?.(type);return v===undefined?null:Number.isFinite(v)?v:"unlimited";})(),
        botPower:{power:bot.powerTrait.power,drain:bot.powerTrait.drain},botOwned:owned(bot),humanOwned:owned(blue),
        botBuilt:bot.getUnitsBuilt(ObjectType.Building),humanBuilt:blue.getUnitsBuilt(ObjectType.Building),
        botHistory:bot.getLimitedUnitsBuilt(chosen),humanHistory:blue.getLimitedUnitsBuilt(chosen),
        botq:queue(botq),humanq:queue(humanq),placements:results.slice(),losses:losses.slice(),failures:failed.slice(),
        botMiners:bot.getOwnedObjects().filter(o=>o.name==="MINER").map(o=>o.id),
        botWorkers:bot.getOwnedObjects().filter(o=>o.name==="WORKER").map(o=>({id:o.id,owner:o.owner.name,miner:(o as any).slaveOwnerMiner?.id??null,spawned:o.isSpawned})),
        plan:game.rules.npatchBasePlanningCounts?.get(chosen)??null,
        botDefeated:bot.defeated});
    function humanOrder(){
        local.api.queueForProduction(qtype,ObjectType.Building,chosen,3);
        tick();
        if(humanq.status===QueueStatus.Idle)return;
        for(let n=0;n<280&&humanq.status!==QueueStatus.Ready;n++)tick();
        if(humanq.status===QueueStatus.Ready){
            const worker=game.getConstructionWorker(blue);
            const tile=[[19,16],[18,17],[19,17],[20,17],[20,18],[18,18],[17,18]].map(([x,y])=>game.map.tiles.getByMapCoords(x,y)).find(t=>t&&worker.canPlaceAt(chosen,t,{normalizedTile:true}));
            if(!tile)throw Error("No legitimate human placement tile");
            local.api.placeBuilding(chosen,tile.rx,tile.ry);tick();
        }
    }
    try{
        const initial=watch();
        if(direct){submitWire(UpdateType.Add,3);submitWire(UpdateType.AddNext,9);}
        else {for(let n=0;n<humanOrders;n++)humanOrder();}
        const admitted=direct?botq.currentSize:0;
        if(admitted){
            if(invalidAiPlace){
                for(let n=0;n<900&&botq.status!==QueueStatus.Ready;n++)tick();
                if(botq.status!==QueueStatus.Ready)throw Error("No actual Ready paid ticket for invalid placement");
                const before=watch(),tile=game.map.tiles.getByMapCoords(29,26)!;
                if(game.getConstructionWorker(bot).canPlaceAt(chosen,tile,{normalizedTile:true}))throw Error("Authored occupied conyard tile unexpectedly legal");
                const out=remote.f.create(ActionType.PlaceBuilding);out.buildingRules=type;out.tile={x:29,y:26};
                const incoming=remote.f.create(ActionType.PlaceBuilding);incoming.unserialize(out.serialize());remote.q.push(incoming);
                tick(remote);
                wire.push({invalidPlace:true,before:{q:before.botq,credits:before.botCredits,history:before.botHistory,built:before.botBuilt},after:{q:queue(botq),credits:bot.credits,history:bot.getLimitedUnitsBuilt(chosen),built:bot.getUnitsBuilt(ObjectType.Building)},failed:failed.slice()});
            }
            // Observe the exact one-slot encoded paid ticket through actual
            // placement, before a later independent autonomous order.
            for(let n=0;n<900&&!(results.filter(p=>p.ai).length>=admitted&&botq.currentSize===0);n++)tick();
        }else step(beforeTicks);
        const before=watch();
        let lost:number|null=null;
        if(loss){
            const target=[...bot.buildings].find((o:any)=>o.name===chosen&&!o.isDestroyed&&results.some(r=>r.id===o.id&&r.ai));
            const attacker=blue.getOwnedObjects().find(o=>o.name==="VAN");
            if(!target||!attacker)throw Error("No actual paid building to remove "+JSON.stringify(before));
            local.api.orderUnits([attacker.id],OrderType.Attack,target.id);
            for(let n=0;n<280&&!target.isDestroyed;n++)tick();
            if(!target.isDestroyed)throw Error("Actual attack did not destroy paid building");
            lost=target.id;
        }
        if(!admitted)step(afterTicks);
        const after=watch();
        return {chosen,qtype,cost,bank,ruleState,initial,before,after,lost,wire,adds:commands.filter(c=>c.includes("Add to queue "+chosen)),places:commands.filter(c=>c.includes("Place building "+chosen)),commands:commands.filter(c=>c.includes(chosen)),botName:bot.name};
    }finally{remote.turns.dispose();local.turns.dispose();game.dispose();}
}
