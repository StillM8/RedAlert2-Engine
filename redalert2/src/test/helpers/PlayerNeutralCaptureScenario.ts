import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {CaptureBuildingTask} from "@/game/gameobject/task/CaptureBuildingTask";
import {MoveInsideTask} from "@/game/gameobject/task/move/MoveInsideTask";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {campaignCatalog,startBranchingCampaign} from "./BranchingCampaign";
export type CaptureCase="west"|"south"|"hostile"|"multi"|"plans"|"garrison"|"damaged"|"grinder";
export function neutralCaptureScenario(resume?:Replay,mode:CaptureCase="west"){
    const opts=campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts;
    const cell=mode==="south"?[24,24]:[22,22],owner=mode==="hostile"?"Guard":"Civilian";
    const b=startBranchingCampaign(resume,{...opts,multiEngineer:mode==="multi"},1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,25")
        .replace("[Structures]",`[Structures]\n1=${owner},TECHSITE,${mode==="damaged"?128:256},24,22,0,None,0,0,1,Guard,0,0,0,0,0`)
        .replace("[Infantry]",`[Infantry]\n2=Lead,MECHANIC,256,${cell[0]},${cell[1]},1,Guard,0,None,0,0,0,0`),
        {edition:"none",rulesOverlay:new IniFile(`[BuildingTypes]\n3=TECHSITE\n[TECHSITE]\nStrength=200\nOwner=Indigo,Ochre\nCapturable=yes\nSight=5\n${mode==="grinder"?"Grinding=yes":""}\n${mode==="plans"?"FactoryOwners.Permanent=yes":""}\n${mode==="garrison"?"CanBeOccupied=yes\nMaxNumberOccupants=3":""}`),artOverlay:new IniFile("[TECHSITE]\nFoundation=1x1")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const actor=b.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.rx===cell[0]&&o.tile.ry===cell[1]) as any,
        peer=b.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.rx===20&&o.tile.ry===21) as any,
        host=b.game.world.getAllObjects().find((o:any)=>o.name==="TECHSITE") as any;
    const former=host.owner,captures:{tick:number;previous:string;now:string}[]=[],entries:number[]=[];
    b.game.events.subscribe(EventType.BuildingCapture,e=>{if(e.target===host)captures.push({tick:b.game.currentTick,previous:e.oldOwner?.name,now:host.owner.name});});
    b.game.events.subscribe(EventType.EnterObject,e=>{if(e.target===host&&e.source===actor)entries.push(b.game.currentTick);});
    function view(){
        const present=b.game.world.hasObjectId(actor.id),task=present?actor.unitOrderTrait.getCurrentTask():undefined,
            desc=task?.getDeterministicState(),child=task?.children?.[0],move=actor.moveTrait;
        return {tick:b.game.currentTick,hash:b.game.getHash(),rng:b.game.prng.getHash(),rngIndex:b.game.prng.captureState().index,
            hp:host.healthTrait.getHitPoints(),owner:host.owner.name,origin:host.initialFactoryOwnerId,hostOwned:host.owner.getOwnedObjects(true).includes(host),
            formerOwned:former.getOwnedObjects(true).includes(host),newOwned:b.local.getOwnedObjects(true).includes(host),
            captures:b.local.buildingsCaptured,plans:b.local.production?.serializeState?.().permanentFactoryOwnerPlans??[],credits:b.local.credits,
            actorId:actor.id,present,spawned:actor.isSpawned,owned:actor.owner.getOwnedObjects(true).includes(actor),
            occupied:b.game.map.getObjectsOnTile(actor.tile).includes(actor),actorHp:present?actor.healthTrait.getHitPoints():null,
            actorTile:present?[actor.tile.rx,actor.tile.ry]:null,actorLimbo:!!actor.limboData,
            order:desc?.type??null,parent:task?.constructor===CaptureBuildingTask,inside:child?.constructor===MoveInsideTask,
            last:desc?.lastOutsideTile??null,waypoint:present&&move.currentWaypoint?child?.path?.indexOf(move.currentWaypoint)??-1:null,
            reservations:present?(move.reservedPathNodes??[]).map((n:any)=>child?.path?.indexOf(n)??-1):[]};
    }
    return {...b,actor,host,peer,captures,entries,view,
        begin:()=>b.actions.orderUnits([actor.id],OrderType.Capture,host.id),
        advance(tick:number){const rows:ReturnType<typeof view>[]=[];while(b.game.currentTick<tick){b.step();rows.push(view());}return rows;},
        save(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();},
        restore(s:unknown){restoreWorldState(b.game,s,{strict:true,spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t),unspawnObject:o=>b.game.restoreUnspawnedObject(o)});},
        repeat(s:unknown){const game=b.game as any,random=game.generateRandom,int=game.generateRandomInt;let draws=0;
            game.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};game.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
            try{this.restore(s);this.restore(s);return draws;}finally{game.generateRandom=random;game.generateRandomInt=int;}}
    };
}
