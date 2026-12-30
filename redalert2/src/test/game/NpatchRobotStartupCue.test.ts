import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {EventType} from "@/game/event/EventType";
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
    // The ordinary skirmish start supplies BaseUnit=VAN to both houses
    // in addition to the explicit map robot. Observe all three, not just
    // the selected unit or duplicate symbolic cue names.
    type RobotRow={id:number;name:string;owner:string;tile:number[];offline:boolean;disabled:boolean;spawned:boolean};
    type RobotEvent={tick:number;id:number;owner:string;offline:boolean};
    const robots=():RobotRow[]=>["Blue","Amber"].flatMap(name=>game.getPlayerByName(name).getOwnedObjects()
        .filter(o=>o.robotControlTrait).map(o=>({id:o.id,name:o.name,owner:o.owner.name,tile:[o.tile.rx,o.tile.ry],offline:o.robotControlTrait.isOffline(),disabled:o.moveTrait.isDisabled(),spawned:o.isSpawned})));
    const cues:(RobotEvent&{key:string;suppliedOwner:string})[]=[],events:RobotEvent[]=[];
    const sound=new SoundHandler(game,{playEffect(key:any,target:any,owner:any){if(String(key).startsWith("Cue"))cues.push({tick:game.currentTick,key:String(key),id:target.id,owner:target.owner.name,suppliedOwner:owner?.name,offline:target.robotControlTrait.isOffline()});}},
        {play(){}},{play(){},getSoundSpec(){return undefined;}},game.events,{addSystemMessage(){}},{get:(x:string)=>x},local);
    sound.init();
    const unobserve=game.events.subscribe(EventType.NpatchRobotPowerCue,(e:any)=>events.push({tick:game.currentTick,id:e.target.id,owner:e.target.owner.name,offline:e.offline}));
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(f:()=>boolean,max=1200)=>{for(let n=0;n<max&&!f();n++)step();if(!f())throw Error("Authored robot wait limit");};
    try{
        expect(unit.robotControlTrait).toBeDefined();expect(unit.robotControlTrait.isOffline()).toBe(false);
        const initial=robots();
        expect(initial).toEqual([
            {id:3,name:"VAN",owner:"Blue",tile:[22,23],offline:false,disabled:false,spawned:true},
            {id:4,name:"VAN",owner:"Blue",tile:[19,19],offline:false,disabled:false,spawned:true},
            {id:5,name:"VAN",owner:"Amber",tile:[26,30],offline:false,disabled:false,spawned:true},
        ]);
        expect(unit.id).toBe(3);
        for(let i=0;i<45;i++)step();expect(unit.robotControlTrait.isOffline()).toBe(true);expect(unit.moveTrait.isDisabled()).toBe(true);
        expect(robots()).toEqual(initial.map(r=>({...r,offline:true,disabled:true})));
        const startup=cues.slice(),startupEvents=events.slice(),bank=local.credits;
        expect(startup).toEqual([]);expect(startupEvents).toEqual([]);
        const queue=local.production.getQueue(QueueType.Structures);
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,"CONTROL",1);until(()=>queue.status===QueueStatus.Ready);
        expect(queue.getFirst()?.creditsSpent).toBe(100);expect(local.credits).toBe(bank-100);
        actions.placeBuilding("CONTROL",21,20);
        const center=()=>local.getOwnedObjects().find(o=>o.name==="CONTROL"&&o.isSpawned&&!o.isDestroyed);
        until(()=>!!center());expect(unit.robotControlTrait.isOffline()).toBe(true);
        const ctrl=center()!;until(()=>ctrl.buildStatus===BuildStatus.Ready&&!unit.robotControlTrait.isOffline());
        const recovery={tick:game.currentTick,cues:cues.slice(),events:events.slice(),robots:robots()};expect(unit.moveTrait.isDisabled()).toBe(false);
        expect(recovery.robots).toEqual(initial.map(r=>({...r,offline:r.owner==="Amber",disabled:r.owner==="Amber"})));
        actions.orderUnits([unit.id],OrderType.Move,24,23);until(()=>unit.tile.rx===24&&unit.tile.ry===23);
        expect(robots()).toEqual(recovery.robots.map(r=>r.id===unit.id?{...r,tile:[24,23]}:r));
        actions.sellBuilding(ctrl.id);until(()=>unit.robotControlTrait.isOffline());const offline={tick:game.currentTick,cues:cues.slice(),events:events.slice(),robots:robots()};
        expect(offline.robots).toEqual(initial.map(r=>({...r,tile:r.id===unit.id?[24,23]:r.tile,offline:true,disabled:true})));
        expect(unit.moveTrait.isDisabled()).toBe(true);until(()=>!game.world.hasObjectId(ctrl.id));
        for(let i=0;i<40;i++)step();expect(unit.robotControlTrait.isOffline()).toBe(true);
        return {initial,startup,startupEvents,recovery,offline,cues:cues.slice(),events:events.slice(),id:unit.id,bank,afterBank:local.credits};
    }finally{unobserve();sound.dispose();turns.dispose();game.dispose();}
}
function expectGenuinePairs(r:ReturnType<typeof robotRun>,online:string,off:string){
    // Two genuine Blue robots transition once each at the same checked
    // tick; Amber never obtains control. The original selected robot
    // remains the one explicitly moved above.
    expect([r.recovery.tick,r.offline.tick]).toEqual([113,161]);
    const onRows=[3,4].map(id=>({tick:r.recovery.tick-1,id,owner:"Blue",offline:false}));
    const offRows=[3,4].map(id=>({tick:r.offline.tick-1,id,owner:"Blue",offline:true}));
    const cueOn=onRows.map(e=>({...e,key:online,suppliedOwner:"Blue"}));
    const cueOff=offRows.map(e=>({...e,key:off,suppliedOwner:"Blue"}));
    expect(r.recovery.events).toEqual(onRows);expect(r.recovery.cues).toEqual(cueOn);
    expect(r.offline.events).toEqual([...onRows,...offRows]);expect(r.offline.cues).toEqual([...cueOn,...cueOff]);
    expect(r.events).toEqual([...onRows,...offRows]);expect(r.cues).toEqual([...cueOn,...cueOff]);
}
test("B20 actual initial inactive observation is silent, paid power center gives positive post-start cues exactly once",()=>{
    const r=robotRun("extended-169");
    expectGenuinePairs(r,"CueRobotOnline","CueRobotOffline");
    console.log("NPATCH_B20_ROBOT "+JSON.stringify(r));
});
test("B20 no type-specific keys uses AudioVisual, stock and explicit mixed keep legacy silent route",()=>{
    const global=robotRun("extended-169","none",false);expectGenuinePairs(global,"CueGlobalOnline","CueGlobalOffline");
    for(const r of [robotRun("none"),robotRun("extended-169","0.4.0.2")]){
        expect(r.startup).toEqual([]);expect(r.startupEvents).toEqual([]);
        expect(r.recovery.cues).toEqual([]);expect(r.recovery.events).toEqual([]);
        expect(r.offline.cues).toEqual([]);expect(r.offline.events).toEqual([]);
        expect(r.cues).toEqual([]);expect(r.events).toEqual([]);
    }
});
