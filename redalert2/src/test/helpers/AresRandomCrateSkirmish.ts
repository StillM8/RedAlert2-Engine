import { uint8ArrayToBase64String } from "@/util/string";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { PowerupType } from "@/game/type/PowerupType";
import { Prng } from "@/game/Prng";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

export const randomCrateCases=[
    "default-small","default-large","zero","one","range","larger",
    "npatch-zero","phobos-default","bad-negative","bad-fraction"
] as const;
type Mode=typeof randomCrateCases[number];

// A single authored map overlay at (23,27), decoded by the real Format5/80 loader.
function mapCratePack() {
    const index=23+512*27, block=index>>>13, offset=index%8192, packets:number[]=[];
    const fill=(n:number,value:number)=>[0xfe,n&255,n>>>8,value];
    for(let i=0;i<32;i++){
        const payload=i===block?[...fill(offset,255),0x81,0,...fill(8191-offset,255),0x80]:[...fill(8192,255),0x80];
        packets.push(payload.length,0,0,32,...payload);
    }
    return uint8ArrayToBase64String(packets);
}
export function openCrateScenario(mode:Mode, opts:{special?:boolean; shortLife?:boolean; staticOverlay?:boolean; compete?:boolean}={}){
    const table:Record<Mode,{base:number;max:number;authored?:string;npatch?:NpatchEdition;phobos?:PhobosEdition}>={
        "default-small":{base:200,max:900},"default-large":{base:1800,max:900},
        zero:{base:460,max:0,authored:"0"},one:{base:460,max:1,authored:"1"},
        range:{base:460,max:73,authored:"73"},larger:{base:2600,max:1234,authored:"1234"},
        "npatch-zero":{base:460,max:0,authored:"0",npatch:"extended-169"},
        "phobos-default":{base:460,max:900,phobos:"0.4.0.2"},
        "bad-negative":{base:460,max:900,authored:"-10"},
        "bad-fraction":{base:460,max:900,authored:"2.5"},
    };
    const {base,max,authored,npatch="none",phobos="none"}=table[mode];
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[CrateRules]
CrateMaximum=8
CrateMinimum=0
CrateRegen=${opts.shortLife?"0.1":"20"}
CrateImg=TileOverlay0
WaterCrateImg=TileOverlay0
${authored===undefined?"":"RandomCrateMoney="+authored}
[TileOverlay0]
Crate=yes
Land=Clear
[Powerups]
Money=100,<none>,no,${base}
HealBase=10,<none>,no,0
[VehicleTypes]
1=COLLECTOR
[COLLECTOR]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=10
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%
Amphibious=100%`));
    graphics.mergeWith(new IniFile("[COLLECTOR]\nVoxel=yes\n[TileOverlay0]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored money crate pickup
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${opts.staticOverlay?mapCratePack():solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=26018
1=41039
2=25025
3=25027
4=25029
5=25031
6=25033
[Structures]
0=Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,COLLECTOR,128,24,25,0,Guard,None,0,0,0,0,0,0
${opts.compete?"1=Blue,COLLECTOR,128,25,24,0,Guard,None,0,0,0,0,0,0":""}
[Tags]
CRATES=0,Authored crates,CRATES
[Triggers]
CRATES=Blue,<none>,Authored crate spawn,0,1,1,1,0
[Events]
CRATES=1,13,0,1
[Actions]
CRATES=5,108,0,${opts.special?0:6},0,0,0,0,C,108,0,6,0,0,0,0,D,108,0,6,0,0,0,0,E,108,0,6,0,0,0,0,F,108,0,2,0,0,0,0,G`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,npatch,graphics,false,phobos);
    const collector=blue.getOwnedObjects(true).find(o=>o.name==="COLLECTOR") as any;
    if(!collector)throw Error("Authored collector missing");
    const amber=game.getPlayerByName("Amber");
    const observed:any[]=[];
    const off=game.events.subscribe((event:any)=>{
        if(event.type!==EventType.CratePickup)return;
        observed.push({type:event.target.type,source:event.source.id,owner:event.player.name,tile:[event.tile.rx,event.tile.ry],
            credits:event.player.credits,hp:collector.healthTrait.getHitPoints(),tick:game.currentTick,draw:game.prng.getLastRandom(),
            rngHash:game.prng.getHash(),rngIndex:game.prng.captureState().index});
    });
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const crates=()=>game.world.getAllObjects().filter(o=>o.isOverlay()&&(o as any).rules.crate).sort((a,b)=>a.tile.rx-b.tile.rx);
    const dispose=()=>{off();turns.dispose();game.dispose();};
    return {game,blue,amber,collector,actions,tick,crates,observed,dispose,base,max,authored,npatch,phobos};
}
type CrateProbe={special?:boolean;shortLife?:boolean;compete?:boolean;atCleanup?:(game:any)=>void;atCheckpoint?:(game:any,tick:()=>void)=>void;observe?:(game:any)=>void};
export function randomCrateSkirmish(mode:Mode,probe?:CrateProbe){
    const {game,blue,amber,collector,actions,tick:advance,crates,observed,dispose,base,max,authored,npatch,phobos}=openCrateScenario(mode,probe);
    const tick=()=>{advance();probe?.observe?.(game);};
    const eventsBefore=observed.length;
    try{
        const before={credits:blue.credits,otherCredits:amber.credits,hp:collector.healthTrait.getHitPoints(),crateCount:crates().length,picked:blue.cratesPickedUp};
        for(let i=0;i<40&&crates().length!==5;i++)tick();
        const generated=crates().map(o=>({id:o.id,tile:[o.tile.rx,o.tile.ry],type:game.crateGeneratorTrait.peekInsideCrate(o)}));
        if(probe){for(let i=0;i<3;i++)tick();probe.atCheckpoint?.(game,advance);}
        const spawnRngIndex=game.prng.captureState().index;
        const pickups:any[]=[];
        if(probe?.shortLife)for(let i=0;i<180;i++)tick();
        for(const crate of probe?.shortLife?[]:generated){
            const bank=blue.credits,count=observed.length,crateRef=game.getObjectById(crate.id);
            const movers=probe?.compete&&crate===generated[0]?blue.getOwnedObjects(true).filter(o=>o.name==="COLLECTOR").map(o=>o.id):[collector.id];
            for(const mover of movers)actions.orderUnits([mover],OrderType.Move,...crate.tile as [number,number]);
            for(let i=0;i<225&&observed.length===count;i++)tick();
            if(observed.length!==count+1)throw Error("Actual pickup did not complete exactly one crate");
            const e=observed[count];
            for(let i=0;i<90&&collector.unitOrderTrait.hasTasks();i++)tick();
            for(let i=0;i<3;i++)tick();
            pickups.push({...e,delta:e.credits-bank,removed:!game.world.hasObjectId(crate.id)&&game.crateGeneratorTrait.peekInsideCrate(crateRef)===undefined,
                atTile:[collector.tile.rx,collector.tile.ry],picked:blue.cratesPickedUp});
        }
        const after={credits:blue.credits,otherCredits:amber.credits,hp:collector.healthTrait.getHitPoints(),crateCount:crates().length,picked:blue.cratesPickedUp,
            trackedCrates:game.crateGeneratorTrait.captureState().crates.length,actorTasks:collector.unitOrderTrait.hasTasks(),rngHash:game.prng.getHash(),tick:game.currentTick};
        const state=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)})),hash=game.getHash();
        // Same settled world, no outstanding crate registry state. Deliberate
        // reversible displacement of wallet and RNG tests actual restoration.
        const predictor=new Prng(0);predictor.restoreState(state.world.prng);
        const nextExpected=predictor.generateRandom();
        blue.credits+=37;game.generateRandom();
        const displaced=game.getHash()!==hash;
        restoreWorldState(game,state.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
        restoreExtensionState(game,state.extension,{strict:true,superWeaponWorld:game});
        const restored={hashEqual:game.getHash()===hash,credits:blue.credits,rngHash:game.prng.getHash(),nextExpected,nextActual:game.generateRandom()};
        probe?.atCleanup?.(game);
        return {base,max,authored:authored??null,parsedMax:(game.rules.crateRules as any).randomCrateMoney??null,npatch,phobos,collector:collector.id,before,generated,spawnRngIndex,pickups,after,restored,displaced,eventsBefore};
    }finally{dispose();}
}
