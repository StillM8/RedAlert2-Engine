import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderType } from "@/game/order/OrderType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { EventType } from "@/game/event/EventType";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export const groupCases=["group","stock","omitted","weighted","ordinary","one-way","candidate-weight","duplicate","queue-mode","extra-max"] as const;
export type GroupCase=typeof groupCases[number];
export function buildLimitGroupSkirmish(mode:GroupCase){
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=.3
MaximumQueuedObjects=5
[DEPOT]
Factory=InfantryType
Power=0
[BuildingTypes]
1=OUTPOST
[OUTPOST]
Strength=100
Owner=Indigo,Ochre
Capturable=yes
TechLevel=-1
BuildLimitGroup.Factor=${mode==="weighted"?2:1}
[InfantryTypes]
1=SCOUT
2=OTHER
[SCOUT]
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Speed=7
Armor=steel
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no
BuildLimit=${mode==="ordinary"?1:100}
BuildLimitGroup.Factor=${mode==="candidate-weight"?2:1}
${mode==="omitted"?"":"BuildLimitGroup.Types=SCOUT,OUTPOST"+(mode==="one-way"?",OTHER":mode==="duplicate"?",SCOUT":"")+"\nBuildLimitGroup.Nums="+(["weighted","candidate-weight"].includes(mode)?3:2)}
${mode==="queue-mode"?"BuildLimitGroup.NotBuildableIfQueueMatch=yes":mode==="extra-max"?"BuildLimitGroup.ExtraLimit.MaxNum=1":""}
[OTHER]
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Speed=7
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no`));
    // The unrelated-group member OTHER never gets a reciprocal group gate.
    graphics.mergeWith(new IniFile("[OUTPOST]\nFoundation=1x1\n[SCOUT]\n[OTHER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored owned build limit group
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
0=Blue,DEPOT,256,19,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,OUTPOST,100,25,23,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Amber,MECHANIC,256,26,23,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,false,mode==="stock"?"none":"0.4.0.2");
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    let active=turns;
    const step=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
    const until=(p:()=>boolean,max=500)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error(mode+": timed out");};
    const count=(owner:any,name:string)=>owner.getOwnedObjects(true).filter((o:any)=>o.name===name&&!o.isDestroyed).length;
    const can=(owner:any,name:string)=>owner.production.getAvailableObjects().some((o:any)=>o.name===name);
    const q=blue.production.getQueue(QueueType.Infantry);
    const events:{name:string;owner:string;tick:number}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{events.push({name:e.target.name,owner:e.target.owner.name,tick:game.currentTick});});
    const station=game.world.getAllObjects().find(o=>o.name==="OUTPOST")!;
    const engineer=game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.owner===amber)!;
    const buy=(name:string)=>{active=turns;actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,name,1);step();return !!q.currentSize;};
    const read=()=>({scouts:count(blue,"SCOUT"),available:can(blue,"SCOUT"),other:can(blue,"OTHER"),rival:can(amber,"SCOUT"),credits:blue.credits});
    try{
        for(let n=0;n<50;n++)step();
        const initial=read();
        if(!buy("SCOUT"))throw Error("first queue denied");
        until(()=>count(blue,"SCOUT")===1);for(let n=0;n<40;n++)step();
        const first=read(), secondQueued=buy("SCOUT");
        if(secondQueued){until(()=>count(blue,"SCOUT")===2);for(let n=0;n<40;n++)step();}
        if(!buy("OTHER"))throw Error("unrelated item incorrectly denied");
        until(()=>count(blue,"OTHER")===1);for(let n=0;n<40;n++)step();
        active=remote;remoteApi.orderUnits([engineer.id],OrderType.Capture,station.id);
        until(()=>station.owner===amber);for(let n=0;n<20;n++)step();
        const captured=read(),thirdQueued=buy("SCOUT");
        if(thirdQueued){until(()=>count(blue,"SCOUT")===captured.scouts+1);for(let n=0;n<40;n++)step();}
        return {initial,first,secondQueued,captured,thirdQueued,after:read(),events};
    }finally{turns.dispose();remote.dispose();game.dispose();}
}
