import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueStatus,QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export const queueCases=["partial","room","bulk","ready","stock-partial","stock-ready","ordinary","weighted","mixed","multi-record"] as const;
export type QueueCase=typeof queueCases[number];
export function buildLimitQueueSkirmish(mode:QueueCase){
    const building=mode.endsWith("ready"),group=mode!=="ordinary",
        limit=mode==="weighted"?3:["bulk","room","mixed","multi-record"].includes(mode)?2:1,name=building?"POST":"SCOUT";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=1.0
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=InfantryType
Power=0
[BuildingTypes]
1=YARD
2=OUTPOST
3=POST
[YARD]
Owner=Indigo,Ochre
Strength=400
Factory=BuildingType
ConstructionYard=yes
BaseNormal=yes
Power=0
Cost=500
[OUTPOST]
Owner=Indigo,Ochre
Strength=100
Cost=100
Capturable=yes
TechLevel=-1
Unsellable=no
[POST]
Owner=Indigo,Ochre
Strength=200
Cost=100
TechLevel=1
Power=0
BuildCat=Tech
Adjacent=5
Prerequisite=YARD
${group?"BuildLimitGroup.Types=POST,OUTPOST\nBuildLimitGroup.Nums="+limit:""}
[InfantryTypes]
1=SCOUT
2=OTHER
[SCOUT]
Owner=Indigo,Ochre
Strength=100
Cost=100
TechLevel=1
Speed=7
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no
BuildLimit=${mode==="ordinary"?1:100}
BuildLimitGroup.Factor=${mode==="weighted"?2:1}
${group?"BuildLimitGroup.Types=SCOUT,OUTPOST"+(mode==="mixed"?",OTHER":"")+"\nBuildLimitGroup.Nums="+limit:""}
[OTHER]
Owner=Indigo,Ochre
Strength=100
Cost=100
TechLevel=1
Speed=7
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no`));
    graphics.mergeWith(new IniFile("[YARD]\nFoundation=1x1\n[OUTPOST]\nFoundation=1x1\n[POST]\nFoundation=1x1\n[SCOUT]\n[OTHER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored build group in flight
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
2=Amber,OUTPOST,100,25,23,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,YARD,256,19,20,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,23,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,false,mode.startsWith("stock")?"none":"0.4.0.2");
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(p:()=>boolean,max=1200)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error(mode+": timed out "+JSON.stringify(read()));};
    const count=(n:string)=>blue.getOwnedObjects(true).filter((o:any)=>o.name===n&&!o.isDestroyed).length;
    const available=()=>blue.production.getAvailableObjects().some((o:any)=>o.name===name);
    const q=blue.production.getQueue(building?QueueType.Structures:QueueType.Infantry);
    const events:{name:string;owner:string;tick:number}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>events.push({name:e.target.name,owner:e.target.owner.name,tick:game.currentTick}));
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>events.push({name:e.target.name,owner:e.target.owner.name,tick:game.currentTick}));
    const station=game.world.getAllObjects().find(o=>o.name==="OUTPOST")!;
    const engineer=game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.owner===blue)!;
    const cancelled:{tick:number;paid:number;creditsBeforeRefund:number}[]=[];
    const failedPlacements:{name:string;owner:string;tick:number}[]=[];
    game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>failedPlacements.push({name:e.name,owner:e.player.name,tick:game.currentTick}));
    let previousPaid=0;
    q.onUpdate.subscribe(()=>{
        const first=q.getFirst();
        if(!first&&previousPaid>0&&station.owner===blue&&count(name)===0&&events.length===0)
            cancelled.push({tick:game.currentTick,paid:previousPaid,creditsBeforeRefund:blue.credits});
        previousPaid=first?.creditsSpent??0;
    });
    const read=()=>({tick:game.currentTick,available:available(),owned:count(name),station:station.owner.name,credits:blue.credits,status:q.status,
        queue:q.captureState().items.map(item=>({name:item.technoTypeName,quantity:item.quantity,paid:item.creditsSpent,price:item.creditsEach,progress:item.progress}))});
    try{
        for(let n=0;n<40;n++)step();
        actions.queueForProduction(q.type,building?ObjectType.Building:ObjectType.Infantry,name,building||mode==="multi-record"?1:3);
        if(mode==="mixed"||mode==="multi-record"){
            actions.queueForProduction(q.type,ObjectType.Infantry,"OTHER",1);
            if(mode==="multi-record")actions.queueForProduction(q.type,ObjectType.Infantry,name,2);
        }
        step();
        const admitted=read();
        if(building)until(()=>q.status===QueueStatus.Ready);
        else until(()=>!!q.getFirst()&&q.getFirst()!.creditsSpent>=20);
        const before=read();
        if(!["bulk","ordinary","mixed","multi-record"].includes(mode)){
            actions.orderUnits([engineer.id],OrderType.Capture,station.id);
            until(()=>station.owner===blue);
        }
        const captured=read();
        for(let n=0;n<5;n++)step();
        const settled=read();
        if(building){
            actions.placeBuilding(name,20,20);step();for(let n=0;n<5;n++)step();
        }else{
            for(let n=0;n<1000&&q.currentSize;n++)step();
            for(let n=0;n<20;n++)step();
        }
        const after=read();
        const beforeReopenEvents=events.slice();
        let reopened:ReturnType<typeof read>|undefined,fresh:ReturnType<typeof read>|undefined;
        if(["partial","room","ready","weighted"].includes(mode)) {
            actions.sellObject(station.id);
            until(()=>!game.world.hasObjectId(station.id));
            for(let n=0;n<10;n++)step();
            reopened=read();
            // For baseline diagnostics only attempt a fresh ticket if the
            // actual live roster has room. The regression asserts that it does.
            if(reopened.available){
                actions.queueForProduction(q.type,building?ObjectType.Building:ObjectType.Infantry,name,1);step();
                if(building){until(()=>q.status===QueueStatus.Ready);actions.placeBuilding(name,20,20);step();}
                else until(()=>count(name)===after.owned+1);
                for(let n=0;n<20;n++)step();
                fresh=read();
            }
        }
        return {admitted,before,captured,settled,after,beforeReopenEvents,reopened,fresh,events,cancelled,failedPlacements};
    }finally{turns.dispose();game.dispose();}
}
