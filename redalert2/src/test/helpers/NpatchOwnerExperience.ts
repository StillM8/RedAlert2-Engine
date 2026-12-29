import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

/** Both houses use the same vehicle/infantry types. Only local ownership of
 * the industrial plant varies. Orders go through the normal skirmish queue. */
export function runOwnerExperience(edition:NpatchEdition, bluePlant:boolean, amberPlant:boolean, sellBetween=false, checkpoint?:{bind:(game:any,shooter:any)=>void;trace:number[]}, prices={vehicle:100,infantry:75,unitsBonus:0.5}) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=1
RefundPercent=50%
[BuildingTypes]
1=WORKS
[WORKS]
Strength=100
Cost=200
Owner=Indigo,Ochre
FactoryPlant=yes
UnitsCostBonus=${prices.unitsBonus}
InfantryCostBonus=0.8
[VAN]
Strength=150
Armor=steel
Cost=${prices.vehicle}
Trainable=yes
ROT=15
Sight=14
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
Primary=Pulse
ElitePrimary=Pulse
[Pulse]
Damage=100
ROF=5
Range=10
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Instant]
Inviso=yes
AG=yes
[MECHANIC]
Cost=${prices.infantry}
Strength=8
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[WORKS]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored owner promotion prices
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
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
${bluePlant?"2=Blue,WORKS,256,18,23,0,None,0,0,1,Guard,0,0,0,0,0":""}
${amberPlant?"3=Amber,WORKS,256,27,20,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Amber,MECHANIC,256,24,21,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0
[Units]
0=Blue,VAN,256,22,21,0,Guard,None,0,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===22);
    const targets=objects.filter(o=>o.name==="MECHANIC"&&o.owner!==local).sort((a,b)=>a.id-b.id);
    if(!shooter||targets.length!==2)throw Error("Missing authored combatants");
    const kills:number[]=[],states:Array<{level:number;xp:number}>=[];
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.attackerInfo?.obj===shooter)kills.push(e.target.id);});
    let tracing=false;
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());if(tracing)checkpoint!.trace.push(game.getHash());};
    const until=(condition:()=>boolean)=>{for(let i=0;i<240&&!condition();i++)step();if(!condition())throw Error("Expected skirmish event did not occur");};
    try {
        for(const [i,target] of targets.entries()){
            actions.orderUnits([shooter.id],OrderType.Attack,target.id);
            until(()=>target.isDestroyed);
            states.push(shooter.veteranTrait.captureState());
            if(i===0&&sellBetween){
                const plant=local.getOwnedObjects().find(o=>o.name==="WORKS");
                if(!plant)throw Error("Missing plant to sell");
                actions.sellBuilding(plant.id);until(()=>!game.world.hasObjectId(plant.id));
            }
            if(i===0&&checkpoint){
                // Restore after the first kill and completed sale, not while a
                // terminal infantry target or a build-down still owns a task.
                for(let t=0;t<45;t++)step();
                checkpoint.bind(game,shooter);tracing=true;
            }
        }
        if(tracing)for(let t=0;t<40;t++)step();
        return {states,kills,targets:targets.map(o=>o.id)};
    } finally {turns.dispose();game.dispose();}
}

/** Two independent engine instances, each reproducing the same object
 * roster. Displace the second shooter's actual saved XP before strict rebind.
 * This is a checkpoint test, not a claims test for the full save-game UI. */
export function rebindOwnerExperience(){
    let saved:any,firstHash=0,displaced=false,restored=false,snapshotEqual=false;
    const capture=(game:any)=>JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
    const left:number[]=[],right:number[]=[];
    const source=runOwnerExperience("extended-169",true,true,true,{trace:left,bind:(game)=>{
        saved=capture(game);firstHash=game.getHash();
    }});
    const rebound=runOwnerExperience("extended-169",true,true,true,{trace:right,bind:(game,shooter)=>{
        shooter.veteranTrait.restoreState({level:0,xp:0});displaced=game.getHash()!==firstHash;
        restoreWorldState(game,saved.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
        restoreExtensionState(game,saved.extension,{strict:true,superWeaponWorld:game});
        restored=game.getHash()===firstHash;
        snapshotEqual=JSON.stringify(capture(game))===JSON.stringify(saved);
    }});
    return {source,rebound,displaced,restored,snapshotEqual,left,right};
}
