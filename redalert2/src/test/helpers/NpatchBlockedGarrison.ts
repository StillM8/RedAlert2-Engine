import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
import {MoveResult} from "@/game/gameobject/trait/MoveTrait";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface BlockedGarrisonOptions {edition?:NpatchEdition; owned?:boolean; closedAtStart?:boolean;}
const center=[23,22],door=[24,22],parking=[26,24];
const ring=Array.from({length:9},(_,i)=>[center[0]+i%3-1,center[1]+Math.floor(i/3)-1]).filter(([x,y])=>x!==center[0]||y!==center[1]);
const wall=ring.filter(([x,y])=>x!==door[0]||y!==door[1]);
/** Actual infantry occupation and player-issued movement/deploy orders on an
 * independently authored map. The final obstruction is a real vehicle that
 * drives onto and off the only free neighboring tile. */
export function startBlockedGarrison({edition="extended-169",owned=false,closedAtStart=false}:BlockedGarrisonOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[BuildingTypes]
1=SHELTER
2=OBSTACLE
[SHELTER]
Strength=1000
Armor=steel
Cost=1000
Owner=Indigo,Ochre
Sight=8
CanBeOccupied=yes
MaxNumberOccupants=3
[OBSTACLE]
Strength=500
Cost=100
Owner=Indigo,Ochre
Sight=2
Crewed=no
TechLevel=-1
[MECHANIC]
Strength=100
Cost=100
Engineer=no
Occupier=yes
CanPassiveAquire=no
[VAN]
Strength=100
Speed=6
Sight=4
ROT=8
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[OBSTACLE]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored blocked voluntary garrison evacuation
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${owned?"Blue":"Civilian"},SHELTER,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
${(closedAtStart?ring:wall).map(([x,y],i)=>(i+3)+"=Blue,OBSTACLE,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")}
[Units]
0=Blue,VAN,256,26,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0,0
1=Blue,MECHANIC,256,26,22,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const building=game.world.getAllObjects().find(o=>o.name==="SHELTER")!;
    const blocker=local.getOwnedObjects().find(o=>o.name==="VAN")!;
    const people=local.getOwnedObjects().filter(o=>o.name==="MECHANIC").sort((a,b)=>a.id-b.id);
    const garrison=building.garrisonTrait!,originalOwner=building.owner.name;
    const originalOwnerIndex=building.owner.playerListIndex;
    if(!building||!blocker||people.length!==2||!garrison)throw Error("Missing authored shelter objects");
    const attempts:number[]=[],deaths:number[]=[],releases:{id:number;tick:number;at:number[]}[]=[];
    game.events.subscribe(EventType.BuildingEvacuate,(e:any)=>{if(e.target===building)attempts.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(people.includes(e.target))deaths.push(e.target.id);});
    const pos=(o:any)=>[o.tile.rx,o.tile.ry],key=(p:number[])=>p.join(",");
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(people.includes(e.gameObject))releases.push({id:e.gameObject.id,tick:game.currentTick,at:pos(e.gameObject)});});
    const obstacleState=()=>ring.map(([x,y])=>{
        const tile=game.map.tiles.getByMapCoords(x,y)!;
        return {at:[x,y],obstacles:game.map.terrain.findObstacles({tile,onBridge:undefined} as any,people[0]).map(o=>o.obj.id).sort((a,b)=>a-b)};
    });
    const read=()=>({tick:game.currentTick,building:building.id,owner:building.owner.name,originalOwner,originalOwnerIndex,
        hp:building.healthTrait.getHitPoints(),occupation:garrison.captureState(),blocker:{id:blocker.id,at:pos(blocker)},
        exits:obstacleState(),people:people.map(p=>({id:p.id,hp:p.healthTrait.getHitPoints(),spawned:p.isSpawned,dead:p.isDestroyed,
            at:pos(p),owned:local.getOwnedObjects(true).includes(p)})),attempts:attempts.slice(),deaths:deaths.slice(),releases:releases.slice()});
    let trace: string[]|undefined;
    const beginTrace=()=>trace=[];
    const getTrace=()=>trace??[];
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(trace)trace.push(JSON.stringify({state:read(),hash:game.getHash()}));
    }};
    const wait=(predicate:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!predicate();i++)step();if(!predicate())throw Error(label+" "+JSON.stringify(read()));};
    const enter=()=>{
        for(const p of people){
            const prev=garrison.getOccupantCount();
            actions.orderUnits([p.id],OrderType.Occupy,building.id);
            wait(()=>garrison.getOccupantCount()===prev+1,"Infantry didn't enter shelter");
        }
        step(20);
    };
    const move=(to:number[])=>{
        actions.orderUnits([blocker.id],OrderType.Move,to[0],to[1]);
        wait(()=>key(pos(blocker))===key(to),"Door obstruction failed to move");
        step(30);
    };
    const deploy=()=>{
        actions.orderUnits([building.id],OrderType.Deploy,building.id);
        step(30);
    };
    const close=()=>{move(door);if(!obstacleState().every(x=>x.obstacles.length))throw Error("Ring remained open "+JSON.stringify(read()));};
    const open=()=>{move(parking);if(obstacleState().filter(x=>!x.obstacles.length).map(x=>key(x.at)).join(";")!==key(door))throw Error("Expected one actual opening "+JSON.stringify(read()));};
    const attemptBlockedEntry=()=>{
        if(!closedAtStart)throw Error("Blocked entry probe requires the complete static ring");
        const actor=people[0],before=read();
        if(!before.exits.every(e=>e.obstacles.length))throw Error("Missing static entry obstruction");
        actions.orderUnits([actor.id],OrderType.Occupy,building.id);
        wait(()=>actor.unitOrderTrait.getCurrentTask() instanceof GarrisonBuildingTask,
            "Actual Occupy order did not start");
        const approach=actor.unitOrderTrait.getCurrentTask()!;
        wait(()=>actor.moveTrait.lastMoveResult===MoveResult.Fail,
            "Actual approach did not terminate with failure");
        const failed={...read(),result:actor.moveTrait.lastMoveResult,
            outside:!game.map.tileOccupation.isTileOccupiedBy(actor.tile,building),
            childCount:approach.children.length};
        // No Stop or new order may mask a stale entry parent.
        step(20);
        const settled={...read(),idle:actor.unitOrderTrait.isIdle(),parentGone:actor.unitOrderTrait.getCurrentTask()!==approach};
        if(!settled.idle||!settled.parentGone)throw Error("Failed entry parent remained active "+JSON.stringify(settled));
        actions.orderUnits([actor.id],OrderType.Move,25,24);
        wait(()=>key(pos(actor))==="25,24"&&actor.unitOrderTrait.isIdle(),"Fresh movement did not finish");
        return {before,failed,settled,moved:read(),actorId:actor.id};
    };
    return {game,read,step,enter,close,open,deploy,beginTrace,getTrace,attemptBlockedEntry,dispose(){turns.dispose();game.dispose();}};
}
export function runBlockedGarrison(o:BlockedGarrisonOptions={}){
    const g=startBlockedGarrison(o);
    try{
        g.step(25);g.enter();const entered=g.read();g.close();const closed=g.read();
        g.deploy();const first=g.read();g.deploy();const second=g.read();g.step(60);const retained=g.read();
        g.open();const opened=g.read();g.deploy();const evacuated=g.read();g.step(45);
        g.enter();const reentered=g.read();
        return {entered,closed,first,second,retained,opened,evacuated,reentered};
    }finally{g.dispose();}
}
export function rebindBlockedGarrison(){
    const a=startBlockedGarrison(),b=startBlockedGarrison();
    try{
        for(const g of [a,b]){g.step(25);g.enter();g.close();g.deploy();}
        restoreExtensionState(b.game,JSON.parse(JSON.stringify(captureExtensionState(a.game))),{strict:true,superWeaponWorld:b.game});
        const pre=a.read(),initialEqual=a.game.getHash()===b.game.getHash()&&JSON.stringify(pre)===JSON.stringify(b.read());
        for(const g of [a,b]){g.beginTrace();g.step(60);g.deploy();g.open();g.deploy();}
        const left=a.getTrace(),right=b.getTrace();
        const after=a.read();
        return {pre,after,compared:left.length,equal:initialEqual&&left.length===right.length&&left.every((s,i)=>s===right[i])};
    }finally{a.dispose();b.dispose();}
}
