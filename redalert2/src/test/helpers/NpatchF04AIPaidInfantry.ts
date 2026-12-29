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

export type F04InfantryOpts={edition:NpatchEdition,disable?:boolean,limitSwitch?:boolean,limit:number,factories:1|2,loss?:boolean,noValid?:boolean,powerDemand?:boolean,powerCap?:number,beforeTicks?:number,afterTicks?:number,builtAt?:boolean,directAdmission?:boolean,phobosEdition?:"none"|"0.4.0.2",conversion?:boolean,deployer?:boolean,aresEdit?:boolean,occupier?:boolean,alternateZone?:boolean,alternateSpeed?:boolean};
export function runF04PaidInfantry({edition,disable,limitSwitch,limit,factories,loss=false,noValid=false,powerDemand=false,powerCap=1,beforeTicks=325,afterTicks=325,builtAt=false,directAdmission=false,phobosEdition="none",conversion=false,deployer=false,aresEdit=false,occupier=false,alternateZone=false,alternateSpeed=false}:F04InfantryOpts){
    const cfg=rules.clone(),graphics=art.clone(),cost=300,initialBank=3000;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=0.5
MaximumQueuedObjects=6
VeteranRatio=100
${disable===undefined?"":"DisableAIParallelProduction="+(disable?"yes":"no")}
${limitSwitch===undefined?"":"EnableAIBuildLimitation="+(limitSwitch?"yes":"no")}
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=${powerDemand?-350:100}
TechLevel=-1
Strength=10000
[VAN]
TechLevel=-1
Primary=TestProbe
Sight=15
ROT=15
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[TestProbe]
Damage=1000
ROF=900
Range=18
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[BuildingTypes]
1=FIELD_A
2=FIELD_B
3=NAPOWR
4=NAREFN
5=NALASR
6=UNBUILT
[FIELD_A]
Factory=InfantryType
Owner=Indigo,Ochre
Strength=300
Cost=200
TechLevel=-1
Sight=8
[FIELD_B]
Factory=InfantryType
Owner=Indigo,Ochre
Strength=300
Cost=200
TechLevel=-1
Sight=8
[NAPOWR]
Owner=Indigo,Ochre
Strength=300
Power=200
Cost=200
TechLevel=1
BuildLimit=${powerCap}
BaseNormal=yes
Adjacent=8
Prerequisite=${powerDemand?"DEPOT":"UNBUILT"}
[NAREFN]
Owner=Indigo,Ochre
Strength=300
Refinery=yes
Cost=200
TechLevel=1
Prerequisite=UNBUILT
[NALASR]
Owner=Indigo,Ochre
Strength=300
IsBaseDefense=yes
Cost=200
TechLevel=1
Prerequisite=UNBUILT
[UNBUILT]
Owner=Indigo,Ochre
Strength=300
TechLevel=-1
[InfantryTypes]
1=E2
${conversion?"2=ALTFORM":""}
[E2]
Owner=Indigo,Ochre
Strength=100
Cost=${cost}
TechLevel=1
BuildLimit=${limit}
Prerequisite=${noValid?"UNBUILT":"DEPOT"}
${builtAt?"BuiltAt=FIELD_A":""}
Speed=7
ROT=10
Sight=6
MovementZone=${alternateZone?"Normal":"Infantry"}
SpeedType=${alternateSpeed?"Track":"Foot"}
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=UnitProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Selectable=yes
IsSelectableCombatant=yes
${deployer||conversion?"Deployer=yes":""}
${conversion?"Convert.Deploy=ALTFORM\nDeployFire=yes\nDeployFireWeapon=1\nSecondary=DeployProbe":""}
${aresEdit?"BuildTime.Speed=1":""}
${occupier?"Occupier=yes":""}
${conversion?`[ALTFORM]
Owner=Indigo,Ochre
Strength=100
Cost=900
TechLevel=-1
Speed=7
ROT=10
Sight=6
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=UnitProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Selectable=yes
IsSelectableCombatant=yes`:""}
[DeployProbe]
Damage=1
ROF=1200
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
AreaFire=yes
FireOnce=yes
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
AA=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile("[FIELD_A]\nFoundation=1x1\n[FIELD_B]\nFoundation=1x1\n[NAPOWR]\nFoundation=1x1\n[NAREFN]\nFoundation=1x1\n[NALASR]\nFoundation=1x1\n[UNBUILT]\nFoundation=1x1\n[E2]\n[ALTFORM]"));
    const objects=[
        ["Blue","DEPOT",17,16],["Blue","FIELD_A",19,17],
        ["Spawn2","DEPOT",29,26],["Spawn2","FIELD_A",24,23],
        ...(factories===2?[["Spawn2","FIELD_B",28,23]]:[]),
        ...(powerDemand?[["Spawn2","NAPOWR",26,25]]:[]),
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI paid production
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
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored AI paid factory,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:initialBank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},"legacy",edition,phobosEdition);
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,q,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,f,q,blue);
    const aiq=new ActionQueue(),aif=new ActionFactory();new ActionFactoryReg().register(aif,game,bot.name);
    const aiApi=new ActionsApi(game as any,aif,aiq,bot);
    const aiTurns=new SoloPlayTurnManager(game,bot,aiq,undefined,{recordActions(){}});aiTurns.init();
    const decodedAdmissions:any[]=[];
    function submitAiWireOrder(updateType:UpdateType,quantity:number){
        const write=aif.create(ActionType.UpdateQueue);
        write.queueType=QueueType.Infantry;write.updateType=updateType;
        write.item=game.rules.getObject("E2",ObjectType.Infantry);write.quantity=quantity;
        const read=aif.create(ActionType.UpdateQueue);read.unserialize(write.serialize());aiq.push(read);
        aiTurns.doGameTurn(game.currentTick*aiTurns.getTurnMillis());
        decodedAdmissions.push({kind:updateType,quantity,tick:game.currentTick,size:botq.currentSize,spent:botq.getFirst()?.creditsSpent??null});
    }
    const resolved=game.rules.getObject("E2",ObjectType.Infantry) as any;
    const ruleState={type:resolved.type,locomotor:resolved.locomotor,speedType:resolved.speedType,
        movementZone:resolved.movementZone,occupier:resolved.occupier,deployer:resolved.deployer,
        deployFire:resolved.deployFire,aresConvert:!!resolved.aresAntaresType?.convert,
        builtAt:resolved.builtAt??[],canC4:resolved.canC4};
    const botq=bot.production.getQueue(QueueType.Infantry),humanq=blue.production.getQueue(QueueType.Infantry);
    const births:any[]=[],morphEvents:any[]=[];
    game.events.subscribe(EventType.ObjectMorph,(e:any)=>{
        if(e.from.name==="E2"&&e.to.owner===bot)morphEvents.push({from:e.from.id,to:e.to.id,type:e.to.name,owner:e.to.owner.name,at:[e.to.tile.rx,e.to.tile.ry],hp:e.to.healthTrait.getHitPoints(),paidValue:e.to.purchaseValue,tick:game.currentTick});
    });
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const u=e.target;if(u.name!=="E2")return;
        const owner=u.owner,queue=owner===bot?botq:humanq;
        const factory=[...owner.buildings].find(b=>b.factoryTrait?.unitIsInsideFactory(u,b,game));
        births.push({owner:owner.name,ai:owner===bot,id:u.id,at:[u.tile.rx,u.tile.ry],tick:game.currentTick,
            factory:factory?.id??null,factoryName:factory?.name??null,paid:queue.getFirst()?.creditsSpent??null,value:u.purchaseValue,credits:owner.credits});
    });
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    function captureBudget(){
        const rule=game.rules.getObject("E2",ObjectType.Infantry) as any;
        const value=bot.production.getNpatchAiOrdinaryBuildLimitBudget?.(rule);
        return value===undefined?null:Number.isFinite(value)?value:"unlimited";
    }
    const watch=()=>({
        tick:game.currentTick,policyBudget:captureBudget(),botCredits:bot.credits,humanCredits:blue.credits,
        aiFactories:bot.production.getFactoryCount(FactoryType.InfantryType),aiPower:{power:bot.powerTrait.power,drain:bot.powerTrait.drain,plants:[...bot.buildings].filter(b=>b.name==="NAPOWR").length},
        availableBot:bot.production.getAvailableObjects().map(o=>o.name).sort(),
        availableHuman:blue.production.getAvailableObjects().map(o=>o.name).sort(),
        aiBuilt:bot.getUnitsBuilt(ObjectType.Infantry),aiLifetimeBuilt:bot.getLimitedUnitsBuilt("E2"),aiLiving:bot.getOwnedObjects().filter(o=>o.name==="E2").map(o=>o.id),
        humanBuilt:blue.getUnitsBuilt(ObjectType.Infantry),humanLiving:blue.getOwnedObjects().filter(o=>o.name==="E2").map(o=>o.id),
        botq:{status:botq.status,size:botq.currentSize,spent:botq.getFirst()?.creditsSpent??null,progress:botq.getFirst()?.progress??null},
        humanq:{status:humanq.status,size:humanq.currentSize,spent:humanq.getFirst()?.creditsSpent??null,progress:humanq.getFirst()?.progress??null},
        aiKills:blue.getUnitsKilled(ObjectType.Infantry),aiDefeated:bot.defeated,
        births:births.slice()});
    try{
        if(directAdmission){
            const initial=watch();
            submitAiWireOrder(UpdateType.Add,3);
            submitAiWireOrder(UpdateType.AddNext,9);
            const afterAdmission=watch();
            // Observe the exact admitted batch completing. The real bot is
            // allowed to start a later independent purchase on a later tick;
            // do not attribute that subsequent order to our encoded batch.
            const admitted=afterAdmission.botq.size;
            for(let n=0;n<900&&!(births.filter(b=>b.ai).length>=admitted&&botq.currentSize===0);n++)step(1);
            const after=watch();
            return {initial,preLoss:afterAdmission,after,lost:null,adds:commands.filter(c=>c.includes("Add to queue E2")),
                buildingOrders:commands.filter(c=>c.includes("Add to queue NAPOWR")),aiName:bot.name,botIsAi:bot.isAi,cost,ruleState,decodedAdmissions};
        }
        step(45);
        const initial=watch();
        api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"E2",3);
        step(beforeTicks);
        const preLoss=watch();
        let lost:number|null=null;
        let conversionResult:any=null;
        if(conversion||deployer){
            const original=bot.getOwnedObjects().find(o=>o.name==="E2"&&o.isSpawned&&!o.isDestroyed);
            if(!original)throw Error("No actual paid original to deploy");
            const source=original as any,rule=source.rules;
            const aiTick=()=>aiTurns.doGameTurn(game.currentTick*aiTurns.getTurnMillis());
            aiApi.orderUnits([source.id],OrderType.Stop);
            for(let n=0;n<120;n++){
                aiTick();
                if(!source.moveTrait.isMoving()&&!source.unitOrderTrait.hasTasks()&&source.attackTrait?.isIdle?.()!==false)break;
            }
            aiApi.orderUnits([source.id],OrderType.DeploySelected);
            for(let n=0;n<140;n++){
                aiTick();
                if(conversion?source.replacedBy:source.deployerTrait?.isDeployed())break;
            }
            const replacement=source.replacedBy;
            conversionResult={source:source.id,ruleConvert:rule.aresAntaresType?.convert??null,deployed:source.deployerTrait?.isDeployed(),sourceRemoved:!game.world.hasObjectId(source.id),replacement:replacement&&{id:replacement.id,name:replacement.name,owner:replacement.owner?.name,hp:replacement.healthTrait?.getHitPoints(),value:replacement.purchaseValue,registered:game.world.hasObjectId(replacement.id)}};
        }
        if(loss){
            // Real human attack against previously paid AI output. AI does
            // not receive an injected build order, refund, free unit or state edit.
            const candidate=bot.getOwnedObjects().find(o=>o.name==="E2"&&o.isSpawned&&!o.isDestroyed);
            const probe=blue.getOwnedObjects().find(o=>o.name==="VAN");
            if(!candidate||!probe)throw Error("No original paid product to destroy "+JSON.stringify(preLoss));
            api.orderUnits([probe.id],OrderType.Attack,candidate.id);
            for(let n=0;n<220&&!candidate.isDestroyed;n++)tick();
            if(!candidate.isDestroyed)throw Error("Actual attack did not destroy paid AI unit");
            lost=candidate.id;
        }
        step(afterTicks);
        const after=watch(),adds=commands.filter(c=>c.includes("Add to queue E2"));
        const buildingOrders=commands.filter(c=>["NAPOWR","NAREFN","NALASR","UNBUILT"].some(n=>c.includes("Add to queue "+n)));
        return {initial,preLoss,after,lost,adds,buildingOrders,aiName:bot.name,botIsAi:bot.isAi,cost,ruleState,decodedAdmissions,conversionResult,morphEvents};
    }finally{aiTurns.dispose();turns.dispose();game.dispose();}
}
