import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

function robotRun(edition:NpatchEdition,phobos:PhobosEdition="none",ownSounds=true){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
RefundPercent=50%
[AudioVisual]
ActivateSound=CueGlobalOnline
DeactivateSound=CueGlobalOffline
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
TechLevel=-1
Sight=12
[BuildingTypes]
1=CONTROL
[CONTROL]
Owner=Indigo,Ochre
Strength=200
Cost=100
TechLevel=1
Power=100
Adjacent=8
BuildCat=Power
BaseNormal=yes
PowersUnit=VAN
[VAN]
Strength=100
Speed=7
ROT=8
SpeedType=Track
MovementZone=Normal
TechLevel=-1
PoweredUnit=yes
CanPassiveAquire=no
${ownSounds?"ActivateSound=CueRobotOnline\nDeactivateSound=CueRobotOffline":""}
[Clear]
Track=100%
Wheel=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored quiet robot startup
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
1=30026
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,23,0,Guard,None,0,0,0,0,0,0
`);
    const graphics=art.clone().mergeWith(new IniFile("[CONTROL]\nFoundation=1x1"));
    const {game,local,turns,actions}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,phobos);
    const unit=local.getOwnedObjects().find(o=>o.name==="VAN")!;
    const cues:{tick:number;key:string;id:number;offline:boolean}[]=[];
    const sound=new SoundHandler(game,{playEffect(key:any,target:any){if(String(key).startsWith("Cue"))cues.push({tick:game.currentTick,key:String(key),id:target.id,offline:target.robotControlTrait.isOffline()});}},
        {play(){}},{play(){},getSoundSpec(){return undefined;}},game.events,{addSystemMessage(){}},{get:(x:string)=>x},local);
    sound.init();
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(f:()=>boolean,max=1200)=>{for(let n=0;n<max&&!f();n++)step();if(!f())throw Error("Authored robot wait limit");};
    try{
        expect(unit.robotControlTrait).toBeDefined();expect(unit.robotControlTrait.isOffline()).toBe(false);
        for(let i=0;i<45;i++)step();expect(unit.robotControlTrait.isOffline()).toBe(true);expect(unit.moveTrait.isDisabled()).toBe(true);
        const startup=cues.slice(),bank=local.credits;
        const queue=local.production.getQueue(QueueType.Structures);
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,"CONTROL",1);until(()=>queue.status===QueueStatus.Ready);
        expect(queue.getFirst()?.creditsSpent).toBe(100);expect(local.credits).toBe(bank-100);
        actions.placeBuilding("CONTROL",21,20);
        const center=()=>local.getOwnedObjects().find(o=>o.name==="CONTROL"&&o.isSpawned&&!o.isDestroyed);
        until(()=>!!center());expect(unit.robotControlTrait.isOffline()).toBe(true);
        const ctrl=center()!;until(()=>ctrl.buildStatus===BuildStatus.Ready&&!unit.robotControlTrait.isOffline());
        const recovery={tick:game.currentTick,cues:cues.slice()};expect(unit.moveTrait.isDisabled()).toBe(false);
        actions.orderUnits([unit.id],OrderType.Move,24,23);until(()=>unit.tile.rx===24&&unit.tile.ry===23);
        actions.sellBuilding(ctrl.id);until(()=>unit.robotControlTrait.isOffline());const offline={tick:game.currentTick,cues:cues.slice()};
        expect(unit.moveTrait.isDisabled()).toBe(true);until(()=>!game.world.hasObjectId(ctrl.id));
        for(let i=0;i<40;i++)step();expect(unit.robotControlTrait.isOffline()).toBe(true);
        return {startup,recovery,offline,cues:cues.slice(),id:unit.id,bank,afterBank:local.credits};
    }finally{sound.dispose();turns.dispose();game.dispose();}
}
test("B20 actual initial inactive observation is silent, paid power center gives positive post-start cues exactly once",()=>{
    const r=robotRun("extended-169");
    expect(r.startup).toEqual([]);expect(r.recovery.cues.map(x=>x.key)).toEqual(["CueRobotOnline"]);
    expect(r.offline.cues.map(x=>x.key)).toEqual(["CueRobotOnline","CueRobotOffline"]);
    expect(r.cues.map(x=>[x.key,x.id,x.offline])).toEqual([["CueRobotOnline",r.id,false],["CueRobotOffline",r.id,true]]);
    expect(r.cues[0].tick).toBe(r.recovery.tick-1);expect(r.cues[1].tick).toBe(r.offline.tick-1);
    console.log("NPATCH_B20_ROBOT "+JSON.stringify(r));
});
test("B20 no type-specific keys uses AudioVisual, stock and explicit mixed keep legacy silent route",()=>{
    const global=robotRun("extended-169","none",false);expect(global.startup).toEqual([]);expect(global.cues.map(x=>x.key)).toEqual(["CueGlobalOnline","CueGlobalOffline"]);
    for(const r of [robotRun("none"),robotRun("extended-169","0.4.0.2")]){expect(r.startup).toEqual([]);expect(r.cues).toEqual([]);}
});
