import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {Sound} from "@/engine/sound/Sound";
import {WorldSound} from "@/engine/sound/WorldSound";
import {SoundType} from "@/engine/sound/SoundSpecs";
import {ChannelType} from "@/engine/sound/ChannelType";
import {EventDispatcher} from "@/util/event";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export const cloningSoundCases=["authored","stock","no-key","none-key","blocked","nonclone","custom","phobos","remote"] as const;
export type CloningSoundCase=typeof cloningSoundCases[number];
const noop=()=>{};
/** Actual paid infantry delivery, legal free clone exits and source-specific
 * authored sound specs. Only the final playback backend is symbolic. */
export function runCloningSound(mode:CloningSoundCase){
    const edition=mode==="stock"?"none":"extended-169",phobos=mode==="phobos"?"0.4.0.2":"none";
    const sourceKeys=mode==="no-key"?["",""]:mode==="none-key"?["CreateUnitSound=none","CreateUnitSound=<none>"]:
        ["cReAtEuNiTsOuNd= ProbeVatLeft ","CreateUnitSound=ProbeVatRight"];
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=.3
MaximumQueuedObjects=5
CreateUnitSound=WrongGeneral
[AudioVisual]
CreateUnitSound=WrongGlobal
IsVoiceCreatedGlobal=no
BuildingSlam=ProbeUnused
SellSound=ProbeUnused
BuildingGarrisonedSound=ProbeUnused
BuildingRepairedSound=ProbeUnused
SpySatActivationSound=ProbeUnused
SpySatDeactivationSound=ProbeUnused
[BuildingTypes]
1=VATLEFT
2=VATRIGHT
3=CUSTOM
5=VATFOREIGN
4=BLOCK
[VATFOREIGN]
Owner=Indigo,Ochre
Strength=300
Cloning=yes
CreateUnitSound=ProbeForeign
[VATLEFT]
Owner=Indigo,Ochre
Strength=300
Cloning=yes
${sourceKeys[0]}
[VATRIGHT]
Owner=Indigo,Ochre
Strength=300
Cloning=yes
${sourceKeys[1]}
[CUSTOM]
Owner=Indigo,Ochre
Strength=300
CloningFacility=yes
CreateUnitSound=WrongCustom
[BLOCK]
Owner=Indigo,Ochre
Strength=300
[DEPOT]
Factory=InfantryType
Power=100
CreateUnitSound=WrongPaid
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=DEPOT
CanPassiveAquire=no
CanRetaliate=no
Cloneable=${mode==="nonclone"?"no":"yes"}
${mode==="custom"?"ClonedAt=CUSTOM":""}
VoiceCreated=ProbePaidVoice
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[VATLEFT]\nFoundation=1x1\n[VATRIGHT]\nFoundation=1x1\n[CUSTOM]\nFoundation=1x1\n[VATFOREIGN]\nFoundation=1x1\n[BLOCK]\nFoundation=1x1\n[SCOUT]"));
    const placements=["Blue,DEPOT,256,19,22","Amber,DEPOT,256,30,27",
        "Blue,VATLEFT,256,22,23","Blue,VATRIGHT,256,26,23","Blue,CUSTOM,256,24,26","Amber,VATFOREIGN,256,29,29"];
    if(mode==="blocked")for(let x=21;x<=23;x++)for(let y=22;y<=24;y++)if(x!==22||y!==23)placements.push(`Blue,BLOCK,256,${x},${y}`);
    const map=new MapFile().fromString(`[Basic]
Name=Authored clone creation notification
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
${placements.map((s,i)=>i+"="+s+",0,None,0,0,1,Guard,0,0,0,0,0,0").join("\n")}
[Infantry]
0=Blue,SCOUT,256,18,23,1,Guard,0,None,0,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,phobos);
    const amber=game.getPlayerByName("Amber"),all=game.world.getAllObjects() as any[];
    const facilities=["VATLEFT","VATRIGHT","CUSTOM","VATFOREIGN"].map(name=>all.find(o=>o.name===name));
    const ids=Object.fromEntries(facilities.map(o=>[o.name,o.id]));
    const payer=mode==="remote"?amber:blue;
    const initialCredits=payer.credits;
    const remoteFactory=new ActionFactory(),remoteQueue=new ActionQueue();
    new ActionFactoryReg().register(remoteFactory,game,amber.name);
    const remoteTurns=new SoloPlayTurnManager(game,amber,remoteQueue,undefined,{recordActions(){}});remoteTurns.init();
    const remoteActions=new ActionsApi(game as any,remoteFactory,remoteQueue,amber);
    const activeTurns=mode==="remote"?remoteTurns:turns,activeActions=mode==="remote"?remoteActions:actions;
    const voices:any[]=[],generated:any[]=[],ownedEvents:any[]=[],rows:number[]=[];
    const handlers:SoundHandler[]=[],worldSounds:WorldSound[]=[];
    let context:any;
    // Observe before the listeners; this is genuine event provenance and
    // records the clone's actual legal emerging tile, not a fabricated event.
    const clear=game.events.subscribe((e:any)=>{
        if(e.type!==EventType.FactoryProduceUnit)return;
        const unit=e.target,near=facilities.find(o=>Math.max(Math.abs(o.tile.rx-unit.tile.rx),Math.abs(o.tile.ry-unit.tile.ry))===1);
        // Near is test-only exit evidence; the candidate source must be the
        // explicit event facility, never a production proximity heuristic.
        const payload={tick:game.currentTick,id:unit.id,name:unit.name,owner:unit.owner.name,paid:e.paid,spawned:unit.isSpawned,
            price:unit.purchaseValue,tile:[unit.tile.rx,unit.tile.ry],near:near?.name??null,
            source:e.cloningSource?.name??null,sourceId:e.cloningSource?.id??null};
        ownedEvents.push(payload);context=payload;
    });
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject.name==="SCOUT")generated.push({tick:game.currentTick,id:e.gameObject.id,owner:e.gameObject.owner.name});});
    for(const listener of [blue,amber]){
        const specs=new Map<string,any>();
        const resolver=new Sound(undefined as any,undefined as any,{getSpec(name:string){
            if(!specs.has(name))specs.set(name,{name,type:name==="ProbeVatLeft"||name==="ProbeForeign"?[SoundType.Player]:[],control:new Set(),volume:100,limit:0});
            return specs.get(name);
        }} as any,game.rules.audioVisual as any,undefined as any);
        let target:any,owner:any;
        const sink={
            getSoundSpec:(id:any)=>resolver.getSoundSpec(id),
            playWithOptions(spec:any,channel:any,volume:number,_pan:number,_limit:number,loops:number){
                voices.push({listener:listener.name,channel:ChannelType[channel],name:spec.name,tick:game.currentTick,
                    target:target?.name??null,targetId:target?.id??null,owner:owner?.name??null,unit:context?.id??null,volume,loops});
                return undefined;
            },
            play(id:any,channel:any){
                const spec=resolver.getSoundSpec(id);
                if(spec)voices.push({listener:listener.name,channel:ChannelType[channel],name:spec.name,tick:game.currentTick,
                    target:null,targetId:null,owner:null,unit:context?.id??null,volume:1,loops:0});
            }
        };
        const frame=new EventDispatcher();
        const worldSound=new WorldSound(sink as any,listener,undefined as any,undefined as any,undefined as any,game.world as any,undefined as any,{onFrame:frame.asEvent()} as any);
        worldSound.init();worldSounds.push(worldSound);
        const observed={playEffect(id:any,obj:any,player:any,gain?:number,loopGain?:number){
            target=obj;owner=player;try{return worldSound.playEffect(id,obj,player,gain,loopGain);}finally{target=owner=undefined;}
        }};
        const eva={play:(name:string)=>voices.push({listener:listener.name,channel:"EVA",name,tick:game.currentTick,unit:context?.id??null})};
        const h=new SoundHandler(game,observed,eva,sink,game.events,{addSystemMessage:noop},{get:(k:string)=>k},listener);
        h.init();handlers.push(h);
    }
    const step=()=>{activeTurns.doGameTurn(game.currentTick*activeTurns.getTurnMillis());rows.push(game.getHash());};
    try{
        for(let i=0;i<30;i++)step();
        const initial={credits:payer.credits,events:ownedEvents.length,sounds:voices.length};
        activeActions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
        step();for(let i=0;i<500&&!ownedEvents.some(e=>e.paid);i++)step();
        if(!ownedEvents.some(e=>e.paid))throw Error("No genuine paid delivery");
        for(let i=0;i<60;i++)step();
        return {edition,mode,initial,initialCredits,credits:payer.credits,events:ownedEvents,generated,voices:voices.slice(),ids,
            actualVat:facilities.map(f=>[f.name,f.rules.cloning,!!f.factoryTrait?.isCloningVats]),rows,tick:game.currentTick,
            scoutCount:payer.getOwnedObjects(true).filter(o=>o.name==="SCOUT"&&!o.isDestroyed).length};
    }finally{clear();handlers.forEach(h=>h.dispose());worldSounds.forEach(w=>w.dispose());remoteTurns.dispose();turns.dispose();game.dispose();}
}
