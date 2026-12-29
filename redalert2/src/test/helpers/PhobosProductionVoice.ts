import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {Sound} from "@/engine/sound/Sound";
import {SoundKey} from "@/engine/sound/SoundKey";
import {ChannelType} from "@/engine/sound/ChannelType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export const productionVoiceCases=["owner","global","omitted-global","wrong-section","stock","no-voice","vehicle-owner","vehicle-global","clone","unlimbo"] as const;
export type ProductionVoiceCase=typeof productionVoiceCases[number];
export function productionVoiceSkirmish(mode:ProductionVoiceCase){
    const vehicle=mode.startsWith("vehicle-"),global=mode.endsWith("global")&&mode!=="omitted-global",
        custom=mode!=="no-voice",names=["SCOUT","PLAIN"],factoryType=vehicle?"UnitType":"InfantryType";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=.3
MaximumQueuedObjects=5
${mode==="wrong-section"?"IsVoiceCreatedGlobal=yes":""}
[AudioVisual]
${mode==="omitted-global"||mode==="wrong-section"?"":"IsVoiceCreatedGlobal="+(global||mode==="stock"||mode==="no-voice"?"yes":"no")}
[BuildingTypes]
1=VAT
[VAT]
Owner=Indigo,Ochre
Strength=300
Cloning=yes
[DEPOT]
Factory=${factoryType}
Power=100
${vehicle?"WeaponsFactory=yes":""}
[${vehicle?"VehicleTypes":"InfantryTypes"}]
1=SCOUT
2=PLAIN
${names.map(n=>`[${n}]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=${vehicle?"Normal":"Infantry"}
Locomotor=${vehicle?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582744-9839-11d1-B709-00A024DDAFD1}"}
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no
Cloneable=${n==="SCOUT"?"yes":"no"}
${custom&&n==="SCOUT"?"VoiceCreated=AuthoredCreationCue":""}`).join("\n")}
${mode==="unlimbo"?"[VAN]\nPassengers=2\nSizeLimit=2\nCanPassiveAquire=no\nCanRetaliate=no":""}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[VAT]\nFoundation=1x1\n[DEPOT]\nFoundation="+(vehicle?"3x3":"1x1")+"\n"+names.map(n=>"["+n+"]"+(vehicle?"\nVoxel=yes":"")).join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Authored factory creation voice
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
1=Amber,DEPOT,256,27,23,0,None,0,0,1,Guard,0,0,0,0,0
${mode==="clone"?"2=Blue,VAT,256,22,23,0,None,0,0,1,Guard,0,0,0,0,0":""}
${vehicle?"[Units]\\n0=Blue,SCOUT,256,18,23,0,Guard,None,0,0,0,0,0,0":"[Infantry]\\n0=Blue,SCOUT,256,18,23,1,Guard,0,None,0,0,0,0"}
${mode==="unlimbo"?"[Units]\\n0=Blue,VAN,256,20,23,0,Guard,None,0,0,0,0,0,0":""}`.replaceAll("\\n","\n"));
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,false,mode==="stock"?"none":"0.4.0.2");
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    let actor=turns;
    const step=()=>actor.doGameTurn(game.currentTick*actor.getTurnMillis());
    const events:{owner:string;name:string;tick:number;id:number;price:number;spawned:boolean;paid:boolean}[]=[];
    const sounds:{listener:string;channel:string;id:string;tick:number}[]=[];
    const handlers:SoundHandler[]=[];
    for(const listener of [blue,amber]){
        // Real authored sound name resolution, stopping at the symbolic
        // SoundSpec. No audio file, sample, device, synthesis or playback.
        const resolver=new Sound(undefined as any,undefined as any,
            {getSpec:(name:string)=>({name})} as any,game.rules.audioVisual as any,undefined as any);
        const sink={play:(id:string|SoundKey,channel:ChannelType)=>sounds.push({
            listener:listener.name,channel:ChannelType[channel],id:resolver.getSoundSpec(id)!.name,tick:game.currentTick})};
        const eva={play:(id:string)=>sounds.push({listener:listener.name,channel:"EVA",id,tick:game.currentTick})};
        const handler=new SoundHandler(game,{playEffect(){}},eva,sink,game.events,{}, {},listener);
        handler.init();handlers.push(handler);
    }
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>events.push({
        owner:e.target.owner.name,name:e.target.name,tick:game.currentTick,id:e.target.id,
        price:e.target.purchaseValue,spawned:e.target.isSpawned,paid:e.paid
    }));
    const category=vehicle?ObjectType.Vehicle:ObjectType.Infantry;
    const qType=vehicle?QueueType.Vehicles:QueueType.Infantry;
    const count=(owner:any,name:string)=>owner.getOwnedObjects(true).filter((o:any)=>o.name===name&&!o.isDestroyed).length;
    const buy=(owner:any,name:string)=>{
        actor=owner===blue?turns:remote;
        const api=owner===blue?actions:remoteApi;
        const before=events.length;
        api.queueForProduction(qType,category,name,1);step();
        for(let i=0;i<500&&events.length===before;i++)step();
        const expected=mode==="clone"&&owner===blue&&name==="SCOUT"?2:1;
        if(events.length!==before+expected)throw Error(mode+": wrong actual delivery count "+name);
        for(let i=0;i<70;i++)step();
    };
    try{
        for(let i=0;i<30;i++)step();
        let reentered=false;
        if(mode==="unlimbo"){
            const start=game.world.getAllObjects().find(o=>o.name==="SCOUT"&&o.owner===blue)!;
            const carrier=game.world.getAllObjects().find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===20&&o.tile.ry===23)!;
            if(!carrier||!start)throw Error("Authored boarding subjects missing");
            actions.orderUnits([start.id],OrderType.EnterTransport,carrier.id);
            for(let i=0;i<300&&!carrier.transportTrait.units.includes(start);i++)step();
            if(!carrier.transportTrait.units.includes(start)||start.isSpawned)throw Error("No actual boarding");
            actions.orderUnits([carrier.id],OrderType.DeploySelected);
            for(let i=0;i<300&&!start.isSpawned;i++)step();
            if(!start.isSpawned||carrier.transportTrait.units.includes(start))throw Error("No actual evacuation");
            for(let i=0;i<20;i++)step();
            reentered=true;
        }
        const initial={scoutCount:count(blue,"SCOUT"),events:events.length,sounds:sounds.length};
        buy(blue,"SCOUT");buy(amber,"SCOUT");buy(blue,"PLAIN");
        return {initial,reentered,events,sounds,credits:[blue.credits,amber.credits],
            counts:[count(blue,"SCOUT"),count(amber,"SCOUT"),count(blue,"PLAIN")],
            hash:game.getHash(),tick:game.currentTick};
    }finally{for(const h of handlers)h.dispose();turns.dispose();remote.dispose();game.dispose();}
}
