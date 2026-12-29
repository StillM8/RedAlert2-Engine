import {IniFile} from "@/data/IniFile";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {RepairBuildingTask} from "@/game/gameobject/task/RepairBuildingTask";
import {MoveInsideTask} from "@/game/gameobject/task/move/MoveInsideTask";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export function engineerRepairScenario(resume?:Replay,mode:"ordinary"|"explicit"|"blocked"|"enemy"|"full"|"occupied"="ordinary",corridor?:"gate"|"wall"){
    const walls:number[][]=[];if(corridor){for(let x=20;x<=27;x++)walls.push([x,21],[x,23]);walls.push([19,22],[28,22]);}
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,25")
        .replace("1=Lead,MECHANIC,256,20,21",corridor?"1=Lead,MECHANIC,256,17,20":"1=Lead,MECHANIC,256,20,21")
        .replace("[Structures]",`[Structures]\n1=${mode==="enemy"?"Guard":"Lead"},WORKSHOP,${mode==="full"?256:128},24,22,0,None,0,0,1,Guard,0,0,0,0,0${walls.map(([x,y],i)=>"\n"+(i+3)+"=Lead,BORDER,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("")}`)
        .replace("[Infantry]",`[Infantry]\n2=Lead,MECHANIC,256,22,22,1,Guard,0,None,0,0,0,0`),
        {edition:"none",rulesOverlay:new IniFile(`[BuildingTypes]\n3=WORKSHOP\n${corridor?"4=BORDER\n[BORDER]\nStrength=700\nOwner=Indigo,Ochre\n":""}[WORKSHOP]\nStrength=200\n${corridor==='gate'?"Gate=yes\nGateDownSound=MixedOpen\nGateUpSound=MixedClose\n":""}Owner=Indigo,Ochre\nRepairable=${mode==="explicit"?"no":"yes"}\n${mode==="ordinary"?"":("EngineerRepairable="+(mode==="blocked"?"no":"yes")+"\n")}Sight=5\n${mode==="occupied"?"CanBeOccupied=yes\nMaxNumberOccupants=3":""}`),artOverlay:new IniFile("[WORKSHOP]\nFoundation=1x1"+(corridor?"\n[BORDER]\nFoundation=1x1":""))});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const actor=b.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.rx===22) as any,
        peer=b.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.rx===20&&o.tile.ry===21) as any,
        host=b.game.world.getAllObjects().find((o:any)=>o.name==="WORKSHOP") as any;
    const events:number[]=[];b.game.events.subscribe(EventType.BuildingRepairFull,e=>{if((e as any).target===host||(e as any).building===host)events.push(b.game.currentTick);});
    function view(){
        const present=b.game.world.hasObjectId(actor.id),task=present?actor.unitOrderTrait.getCurrentTask():undefined,
            desc=task?.getDeterministicState(),child=task?.children?.[0],move=actor.moveTrait;
        return {tick:b.game.currentTick,hash:b.game.getHash(),rng:b.game.prng.getHash(),rngIndex:b.game.prng.captureState().index,
            hp:host.healthTrait.getHitPoints(),owner:host.owner.name,credits:host.owner.credits,
            actorId:actor.id,present,spawned:actor.isSpawned,owned:actor.owner.getOwnedObjects(true).includes(actor),
            occupied:b.game.map.getObjectsOnTile(actor.tile).includes(actor),actorHp:present?actor.healthTrait.getHitPoints():null,
            actorTile:present?[actor.tile.rx,actor.tile.ry]:null,actorLimbo:!!actor.limboData,
            order:desc?.type??null,parent:task?.constructor===RepairBuildingTask,inside:child?.constructor===MoveInsideTask,
            last:desc?.lastOutsideTile??null,waypoint:present&&move.currentWaypoint?child?.path?.indexOf(move.currentWaypoint)??-1:null,
            reservations:present?(move.reservedPathNodes??[]).map((n:any)=>child?.path?.indexOf(n)??-1):[]};
    }
    return {...b,actor,host,peer,events,view,
        advance(tick:number){const rows:ReturnType<typeof view>[]=[];while(b.game.currentTick<tick){b.step();rows.push(view());}return rows;},
        repeat(s:unknown){const game=b.game as any,random=game.generateRandom,int=game.generateRandomInt;let draws=0;
            game.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};game.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
            try{this.restore(s);this.restore(s);return draws;}finally{game.generateRandom=random;game.generateRandomInt=int;}},

        begin:()=>b.actions.orderUnits([actor.id],OrderType.Repair,host.id),
        save(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();},
        restore(s:unknown){restoreWorldState(b.game,s,{strict:true,spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t),unspawnObject:o=>b.game.restoreUnspawnedObject(o)});}
    };
}
