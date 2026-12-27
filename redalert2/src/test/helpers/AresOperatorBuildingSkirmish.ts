import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/Building";
import { OrderType } from "@/game/order/OrderType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { QueueStatus,QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const operatorBuildingCases=["capture","capture-none","recapture","low-power","low-power-none","build-required","build-none"] as const;
type Mode=typeof operatorBuildingCases[number];
export const preplacedBuildingOperatorCases=["building-omitted","building-none","building-driver","building-vehicle"] as const;
export function operatorBuildingSkirmish(mode:Mode) {
    const build=mode.startsWith("build-"),power=mode.startsWith("low-power"),none=mode.endsWith("none");
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
EngineerAlwaysCaptureTech=yes
BuildSpeed=0.30
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=HOST
2=TARGET
3=GEN
4=YARD
[HOST]
Strength=500
Cost=200
TechLevel=1
Prerequisite=YARD
Owner=Indigo,Ochre
Armor=steel
Sight=15
Capturable=yes
Primary=OperatorBuildingProbe
CanPassiveAquire=no
Factory=InfantryType
Power=${power?-50:100}
Powered=${power?"yes":"no"}
Passengers=2
SizeLimit=2
InfantryAbsorb=yes
UnitAbsorb=yes
BuildCat=Tech
Adjacent=4
BuildupTime=0.1
Operator=${none?"none":"RIDER"}
[OperatorBuildingProbe]
Damage=10
Range=12
ROF=30
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
[ProbeInstant]
Inviso=yes
AG=yes
AA=no
[TARGET]
Strength=5000
Owner=Indigo,Ochre
Armor=steel
Sight=4
[GEN]
Strength=500
Cost=200
Owner=Indigo,Ochre
Capturable=yes
Power=100
[YARD]
Strength=500
Owner=Indigo,Ochre
ConstructionYard=yes
Factory=BuildingType
Power=0
[InfantryTypes]
1=RIDER
2=SCOUT
[RIDER]
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=4
Speed=6
Size=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[SCOUT]
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=HOST
Sight=4
Speed=6
Size=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[HOST]\nFoundation=1x1\n[TARGET]\nFoundation=1x1\n[GEN]\nFoundation=1x1\n[YARD]\nFoundation=1x1\n[RIDER]\n[SCOUT]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored armed building operator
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
0=Blue,YARD,256,25,23,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,30,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,TARGET,256,29,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,TARGET,256,31,25,0,None,0,0,1,Guard,0,0,0,0,0
${build?"":`4=${power?"Blue":"Civilian"},HOST,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0`}
${power?"5=Civilian,GEN,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,RIDER,256,22,25,1,Guard,0,None,0,0,0,0
1=Blue,MECHANIC,256,${power?29:24},${power?27:26},1,Guard,0,None,0,0,0,0
2=Amber,RIDER,256,30,25,1,Guard,0,None,0,0,0,0
3=Amber,MECHANIC,256,28,24,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions:blueApi,turns:blueTurns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber");
    const af=new ActionFactory(),aq=new ActionQueue();new ActionFactoryReg().register(af,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,aq,undefined,{recordActions(){}});amberTurns.init();
    const amberApi=new ActionsApi(game as any,af,aq,amber);
    let host=game.world.getAllObjects().find(o=>o.name==="HOST") as any;
    const targetFor=(p:any)=>game.world.getAllObjects().find(o=>o.name==="TARGET"&&o.owner!==p) as any;
    let player=blue,api=blueApi,turns=blueTurns;
    const switchTo=(p:any)=>{player=p;api=p===blue?blueApi:amberApi;turns=p===blue?blueTurns:amberTurns;};
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const read=()=>({owner:host.owner.name,trait:!!host.operatorTrait,offline:host.operatorTrait?.isOffline()??false,
        held:host.transportTrait?.units.map((u:any)=>u.name)??[],disabled:host.attackTrait?.isDisabled()??false,
        powered:host.poweredTrait?.isPoweredOn()??true,ready:host.buildStatus===BuildStatus.Ready,tick:game.currentTick,
        tasks:host.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),
        credits:player.credits,bluePower:(blue.powerTrait as any).power,amberPower:(amber.powerTrait as any).power,
        blueDrain:(blue.powerTrait as any).drain,amberDrain:(amber.powerTrait as any).drain,
        targetHp:targetFor(player).healthTrait.getHitPoints()});
    const capture=(target:any)=>{const engineer=player.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
        api.orderUnits([engineer.id],OrderType.Capture,target.id);for(let i=0;i<500&&target.owner!==player;i++)tick();
        if(target.owner!==player)throw Error("Actual capture failed: "+player.name+" "+target.name);
        step(3);};
    const attack=()=>{const before=read();api.orderUnits([host.id],OrderType.Attack,targetFor(player).id);
        step(80);api.orderUnits([host.id],OrderType.Stop);step(3);return {before,after:read()};};
    const board=()=>{const rider=player.getOwnedObjects().find(o=>o.name==="RIDER")!;
        api.orderUnits([rider.id],OrderType.Occupy,host.id);for(let i=0;i<400&&!host.transportTrait?.units.length;i++)tick();
        step(4);return read();};
    const paid=()=>{const bank=player.credits;
        api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);tick();
        const q=player.production.getQueue(QueueType.Infantry),accepted=q.currentSize;
        for(let i=0;i<700&&q.currentSize;i++)tick();
        return {accepted,spent:bank-player.credits,delivered:player.getOwnedObjects().filter(o=>o.name==="SCOUT"&&o.isSpawned).length,after:read()};};
    try{
        step(4);const result:any={};
        if(build){
            api.queueForProduction(QueueType.Structures,ObjectType.Building,"HOST",1);tick();
            const q=player.production.getQueue(QueueType.Structures);
            for(let i=0;i<800&&q.status!==QueueStatus.Ready;i++)tick();
            if(q.status!==QueueStatus.Ready)throw Error("Actual building queue did not finish");
            api.placeBuilding("HOST",26,25);tick();
            host=player.getOwnedObjects().find(o=>o.name==="HOST");
            if(!host)throw Error("Actual building placement failed");
            step(1);result.buildup=read();
            const placedTick=game.currentTick;
            let everyDisabled=true;
            api.orderUnits([host.id],OrderType.Attack,targetFor(player).id);
            for(let i=0;i<400&&host.buildStatus!==BuildStatus.Ready;i++){
                tick();if(host.buildStatus!==BuildStatus.Ready)everyDisabled&&=host.attackTrait.isDisabled();
                if(i===19)result.buildupAttack=read();
            }
            result.readyTicks=game.currentTick-placedTick;result.everyBuildupDisabled=everyDisabled;
            step(3);result.ready=read();
        }else if(!power){
            result.neutral=read();capture(host);result.captured=read();
        }
        for(let i=0;i<400&&host.buildStatus!==BuildStatus.Ready;i++)tick();
        step(3);
        result.empty=attack();result.paid=paid();
        if(mode==="recapture"){
            switchTo(amber);capture(host);result.recapture=read();
            result.recaptureEmpty=attack();result.recapturePaid=paid();
        }
        result.boarded=board();result.operated=attack();
        if(power){
            const generator=game.world.getAllObjects().find(o=>o.name==="GEN") as any;
            capture(generator);result.restoredPower=read();result.poweredAttack=attack();
            api.sellObject(generator.id);for(let i=0;i<300&&generator.isSpawned;i++)tick();step(3);
            result.generatorRemoved=!generator.isSpawned;result.lostPower=read();result.unpoweredAttack=attack();
        }
        return result;
    }finally{amberTurns.dispose();blueTurns.dispose();game.dispose();}
}
