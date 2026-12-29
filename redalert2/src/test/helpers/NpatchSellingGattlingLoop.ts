import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {WorldSound} from "@/engine/sound/WorldSound";
import {SoundControl} from "@/engine/sound/SoundSpecs";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {EventDispatcher} from "@/util/event";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

const noop=()=>{};
type Mode="gattling"|"ordinary"|"one-shot";
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));

/** Actual passive weapon fire, foreign owner's rejected sell input and paid
 * owner sale. The production SoundHandler and WorldSound are real; the final
 * playback device is replaced by symbolic id/handle recording, never audio. */
export async function runSellingGattlingLoop(edition:NpatchEdition="extended-169",mode:Mode="gattling"){
    const loop=mode!=="one-shot";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildupTime=0.03
RefundPercent=50%
[BuildingTypes]
1=PROBEGAT
2=OTHERGUN
[PROBEGAT]
Strength=500
Armor=steel
Cost=200
Soylent=100
Owner=Indigo,Ochre
Sight=14
GuardRange=12
Turret=yes
CanPassiveAquire=yes
CanRetaliate=no
IsGattling=${mode!=="ordinary"?"yes":"no"}
${mode!=="ordinary"?"WeaponCount=2\nWeaponStages=1\nStage1=100\nEliteStage1=100\nRateUp=1\nRateDown=1\nWeapon1=ProbeShot\nWeapon2=ProbeAir":"Primary=ProbeShot"}
[OTHERGUN]
Strength=500
Armor=steel
Cost=200
Soylent=100
Owner=Indigo,Ochre
Sight=14
GuardRange=12
Turret=yes
CanPassiveAquire=yes
CanRetaliate=no
Primary=OtherShot
[ProbeShot]
Damage=2
ROF=4
Range=12
Speed=100
Projectile=ProbeGround
Warhead=DAMAGE
Report=ProbeReport
[ProbeAir]
Damage=2
ROF=4
Range=12
Speed=100
Projectile=ProbeAirProj
Warhead=DAMAGE
Report=ProbeReport
[OtherShot]
Damage=2
ROF=4
Range=12
Speed=100
Projectile=ProbeGround
Warhead=DAMAGE
Report=OtherReport
[ProbeGround]
Inviso=yes
AG=yes
[ProbeAirProj]
Inviso=yes
AA=yes
[VAN]
Strength=10000
Armor=steel
ThreatPosed=10
CanPassiveAquire=no
CanRetaliate=no
[DEPOT]
Strength=10000
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[PROBEGAT]\nFoundation=1x1\n[OTHERGUN]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored selling firing cannon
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Blue,PROBEGAT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0,0
2=Blue,OTHERGUN,256,22,23,0,None,0,0,1,Guard,0,0,0,0,0,0
3=Amber,DEPOT,256,29,24,0,None,0,0,1,Guard,0,0,0,0,0,0
[Units]
0=Amber,VAN,256,26,23,0,Guard,None,0,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const remote=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects() as any[],host=objects.find(o=>o.name==="PROBEGAT"),other=objects.find(o=>o.name==="OTHERGUN");
    const target=objects.find(o=>o.name==="VAN");
    if(!host||!other||!target)throw Error("Missing authored passive cannons/target");
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,remote.name);
    const remoteTurns=new SoloPlayTurnManager(game,remote,queue,undefined,{recordActions(){}});remoteTurns.init();
    const remoteActions=new ActionsApi(game as any,factory,queue,remote);
    const specs=new Map<any,any>(), trace:any[]=[],shots:any[]=[],statusEvents:any[]=[],sales:any[]=[],hashes:number[]=[];
    const handles=new Map<number,{playing:boolean,name:string,owner:string,object:number,stops:number}>();
    let seq=0,object:any,owner:any;
    const sink={
        getSoundSpec(id:any){
            if(!specs.has(id))specs.set(id,{name:String(id),type:[],control:new Set(id==="OtherReport"||id==="ProbeReport"&&loop?[SoundControl.Loop]:[]),volume:100,limit:0});
            return specs.get(id);
        },
        playWithOptions(spec:any,channel:any,_volume:number,_pan:number,_limit:number,loops:number){
            if(spec.name!=="ProbeReport"&&spec.name!=="OtherReport")return undefined;
            const id=++seq,entry={playing:loops>0,name:spec.name,owner:owner?.name,object:object?.id??-1,stops:0};
            trace.push({kind:"start",id,tick:game.currentTick,object:entry.object,owner:entry.owner,name:entry.name,channel,loop:loops>0});
            if(!entry.playing)return undefined;
            handles.set(id,entry);
            return {isPlaying:()=>entry.playing,stop(){if(entry.playing){entry.playing=false;entry.stops++;trace.push({kind:"stop",id,tick:game.currentTick,object:entry.object,owner:entry.owner,name:entry.name});}},setVolume:noop,setPan:noop};
        },
        play:noop
    };
    const frame=new EventDispatcher();
    const worldSound=new WorldSound(sink as any,local,undefined as any,undefined as any,undefined as any,game.world as any,undefined as any,{onFrame:frame.asEvent()} as any);
    worldSound.init();
    const observed={playEffect(key:any,target:any,player:any,gain?:number,loopGain?:number){
        object=target;owner=player;try{return worldSound.playEffect(key,target,player,gain,loopGain);}finally{object=owner=undefined;}
    }};
    const sound=new SoundHandler(game,observed,{play:noop},sink,game.events,{addSystemMessage:noop},{get:(key:string)=>key},local);
    sound.init();
    const active=(target:any)=>[...handles.entries()].filter(([,v])=>v.object===target.id&&v.playing).map(([id])=>id);
    const statuses=()=>({host:host.buildStatus,spawned:host.isSpawned,disabled:host.attackTrait.isDisabled(),hostActive:active(host),otherActive:active(other),credits:local.credits});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===host||e.gameObject===other)shots.push({tick:game.currentTick,object:e.gameObject.id,owner:e.gameObject.owner.name,name:e.weapon.name});});
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{if(e.target===host&&e.status===BuildStatus.BuildDown)statusEvents.push({tick:game.currentTick,object:host.id,owner:host.owner.name,...statuses()});});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===host)sales.push({tick:game.currentTick,object:host.id,owner:e.target.owner.name,...statuses()});});
    const step=(manager=turns)=>{manager.doGameTurn(game.currentTick*manager.getTurnMillis());hashes.push(game.getHash());};
    const until=(p:()=>boolean,name:string,n=250)=>{for(let i=0;i<n&&!p();i++)step();if(!p())throw Error(name+" "+JSON.stringify({status:statuses(),shots,trace}));};
    try{
        until(()=>shots.some(s=>s.object===host.id)&&shots.some(s=>s.object===other.id),"No actual passive fire");
        const initial=statuses(),firstShots=shots.slice();
        if(loop&&initial.hostActive.length!==1)throw Error("No actual host loop");
        if(initial.otherActive.length!==1)throw Error("No independent actual loop");
        remoteActions.sellBuilding(host.id);step(remoteTurns);const foreign=statuses();
        if(statusEvents.length||sales.length)throw Error("Unauthorized sale occurred");
        actions.sellBuilding(host.id);step();const buildDown=statuses();
        if(statusEvents.length!==1||buildDown.host!==BuildStatus.BuildDown||!buildDown.spawned||!buildDown.disabled)throw Error("Owner did not start real build-down "+JSON.stringify({statusEvents,buildDown}));
        // Ordinary live polling is retained; verify the legacy stop after a
        // real interval without injecting a timer callback or audio device.
        await pause(160);const afterPoll=statuses();
        until(()=>sales.length===1,"Actual sale completion missing");
        const sold=statuses();
        for(let i=0;i<5;i++)step();
        const final=statuses();
        const hostShotAfter=shots.filter(s=>s.object===host.id&&s.tick>=statusEvents[0].tick);
        return {edition,mode,host:host.id,other:other.id,initial,foreign,buildDown,afterPoll,sold,final,
            statusEvents,sales,firstShots,shots,hostShotAfter,trace:trace.slice(),hashes,
            hostStops:[...handles.values()].filter(v=>v.object===host.id).reduce((n,v)=>n+v.stops,0),
            otherStops:[...handles.values()].filter(v=>v.object===other.id).reduce((n,v)=>n+v.stops,0)};
    }finally{sound.dispose();worldSound.dispose();remoteTurns.dispose();turns.dispose();game.dispose();}
}
