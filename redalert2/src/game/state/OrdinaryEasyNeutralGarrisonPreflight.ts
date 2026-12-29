import {EASY_NEUTRAL_GARRISON_TASK,EASY_NEUTRAL_GARRISON_INSIDE_TASK} from "@/game/gameobject/task/OrdinaryEasyNeutralGarrisonCheckpoint";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
import type {WorldStateSnapshot,WorldObjectState,WorldTraitState} from "./WorldStateSnapshot";
import type {ExtensionStateSnapshot} from "./ExtensionStateSnapshot";
import {assertPlayerNeutralGarrisonWire,samePlayerNeutralGarrisonWire,assertPlayerNeutralGarrisonHistoryRecords} from "./PlayerNeutralGarrisonWireEquality";
import {offersNeutralGarrisonTaskTypes} from "./PlayerNeutralGroundGarrisonPreflight";

const same=samePlayerNeutralGarrisonWire;
const typed=(t:any)=>t?.type===EASY_NEUTRAL_GARRISON_TASK||t?.type===EASY_NEUTRAL_GARRISON_INSIDE_TASK;
const object=(v:any):v is Record<string,any>=>!!v&&typeof v==="object";
export function offersEasyNeutralGarrison(snapshot:unknown,actualMarkerOnly=false):boolean{
    return offersNeutralGarrisonTaskTypes(snapshot,EASY_NEUTRAL_GARRISON_TASK,EASY_NEUTRAL_GARRISON_INSIDE_TASK,actualMarkerOnly);
}
interface Witness {actor:any;task:GarrisonBuildingTask;descriptor:any;}
/** Read-only actual pending accepted authority check. Merely emitted bot
 * actions are not admitted Order objects. A known bound intermediate may
 * not be silently rebuilt by generic OrderState or unknown Task restore. */
function liveWitness(game:any):Witness|undefined{
    const bodies=new Set<any>(game?.world?.getAllObjects?.()??[]);
    for(const owner of game?.playerList?.getAll?.()??[])
        for(const body of owner.getOwnedObjects?.(true)??[])
            if(body?.limboData)bodies.add(body);
    const found: {actor:any;task:GarrisonBuildingTask;regularRoot:boolean}[]=[];
    const visited=new WeakSet<object>();
    for(const body of bodies){
        const traits=new Set<any>([body.unitOrderTrait,body.attackTrait,...(body.traits?.getAll?.()??[])]);
        for(const trait of traits){
            if(!trait)continue;
            if(trait.hasAdmittedEasyNeutralGarrisonOrder?.())
                throw Error("Cannot restore admitted ordinary Easy neutral garrison order before its actual task frontier");
            const roots=trait.getTasks?.();
            const work=[...(Array.isArray(roots)?roots:[]).map((task:any)=>({task,root:trait===body.unitOrderTrait})),
                ...(trait.opportunityFireTask?[{task:trait.opportunityFireTask,root:false}]:[])];
            while(work.length){
                const {task,root}=work.pop()!;
                if(!object(task))continue;
                if(task?.constructor===GarrisonBuildingTask&&(task as GarrisonBuildingTask).hasEasyNeutralGarrisonOrigin?.()){
                    found.push({actor:body,task:task as unknown as GarrisonBuildingTask,regularRoot:root===true});
                }
                if(visited.has(task))continue;
                visited.add(task);
                if(Array.isArray(task.children))for(const child of task.children)work.push({task:child,root:false});
            }
        }
    }
    if(!found.length)return;
    if(found.length!==1)throw Error("Invalid ordinary Easy neutral garrison competing bound tasks");
    const {actor,task,regularRoot}=found[0],descriptor=task.captureEasyNeutralGroundGarrisonCheckpoint();
    if(!regularRoot||!actor.isSpawned||!game.world.hasObjectId(actor.id)||game.world.getObjectById(actor.id)!==actor||
        actor.unitOrderTrait?.getCurrentTask?.()!==task||!descriptor)
        throw Error("Cannot restore bound ordinary Easy neutral garrison task outside qualified isolated frontier");
    return {actor,task,descriptor};
}
/** Called before parser/early return. Raw types only trigger rejection or
 * proof obligations; they never authorize an independently absent task. */
export function requireEasyNeutralGarrisonWitness(game:any,rawWorld:unknown):Witness|undefined{
    const offered=offersEasyNeutralGarrison(rawWorld),actual=liveWitness(game);
    if(offered&&!actual)throw Error("Invalid ordinary Easy neutral garrison exact replay witness");
    return actual;
}
interface Found {row:WorldObjectState;trait:WorldTraitState;attached:boolean;task:any;path:string}
function exactMarkers(world:WorldStateSnapshot):Found[]{
    const found:Found[]=[];
    const scan=(row:WorldObjectState,trait:WorldTraitState,attached:boolean)=>{
        const state=trait.state as any,stack:{task:any;path:string}[]=[];
        if(Array.isArray(state?.tasks))state.tasks.forEach((task:any,i:number)=>stack.push({task,path:"tasks/"+i}));
        if(state?.opportunity)stack.push({task:state.opportunity,path:"opportunity"});
        const seen=new WeakSet<object>();
        while(stack.length){
            const {task,path}=stack.pop()!;
            if(!object(task))continue;
            if(typed(task))found.push({row,trait,attached,task,path});
            if(seen.has(task))continue;seen.add(task);
            if(Array.isArray(task.children))task.children.forEach((child:any,i:number)=>stack.push({task:child,path:path+"/"+i}));
        }
    };
    for(const row of [...world.objects,...world.limboObjects]){
        for(const trait of row.traits)scan(row,trait,false);
        for(const trait of row.attachedTraits??[])scan(row,trait,true);
    }
    return found;
}
export function validateEasyNeutralGarrisonWorld(parsed:WorldStateSnapshot,witness:Witness|undefined,captureWorld:()=>WorldStateSnapshot):void{
    if(!witness)return;
    const {actor,descriptor}=witness,marks=exactMarkers(parsed),rows=parsed.objects.filter(o=>o.id===actor.id),row=rows[0],
        key=actor.unitOrderTrait.deterministicStateKey??actor.unitOrderTrait.stateKey??actor.unitOrderTrait.constructor.name;
    const order=row?.traits.filter(t=>t.key===key)??[];
    const parent=marks.find(m=>m.row===row&&!m.attached&&m.trait===order[0]&&m.path==="tasks/0"&&m.task.type===EASY_NEUTRAL_GARRISON_TASK);
    const child=marks.find(m=>m.row===row&&!m.attached&&m.trait===order[0]&&m.path==="tasks/0/0"&&m.task.type===EASY_NEUTRAL_GARRISON_INSIDE_TASK);
    if(rows.length!==1||!row.spawned||order.length!==1||marks.length!==2||!parent||!child||
        parent.task.children?.length!==1||parent.task.children[0]!==child.task||
        !same(parent.task,descriptor)||!same(parsed,captureWorld()))
        throw Error("Invalid ordinary Easy neutral garrison world replay frontier");
}
export function validateEasyNeutralGarrisonExtension(parsed:ExtensionStateSnapshot,witness:Witness|undefined,
    captureExtension:()=>ExtensionStateSnapshot):void{
    if(witness&&!same(parsed,captureExtension()))throw Error("Invalid ordinary Easy neutral garrison extension replay frontier");
}


/** In this first demonstrated Easy slice history is entirely regenerated by
 * the actual built-in controller. No recorded AI/human command is allowed
 * to masquerade as its original emission. This is scoped to offered/live
 * Easy active checkpoints, not ordinary pure replay. */
export function validateEasyNeutralGarrisonHistory(groups:Iterable<readonly unknown[]>):void{
    for(const group of groups){
        assertPlayerNeutralGarrisonHistoryRecords(group);
        if(group.length!==0)throw Error("Invalid ordinary Easy neutral garrison recorded input");
    }
}
export function preflightEasyNeutralGarrisonResume(game:any,world:unknown,extension:unknown,
    validateWorld:(s:unknown)=>WorldStateSnapshot,validateExtension:(s:unknown)=>ExtensionStateSnapshot,
    captureWorld:()=>WorldStateSnapshot,captureExtension:()=>ExtensionStateSnapshot,records:Iterable<readonly unknown[]>):void{
    // No-envelopes history replay never mutates a snapshot. Pre-admission
    // emitted pairs are not accepted Order/task origin, and remain ordinary.
    if(world===undefined&&extension===undefined)return;
    const witness=requireEasyNeutralGarrisonWitness(game,world);
    if(!witness)return;
    if(world===undefined||extension===undefined)throw Error("Missing ordinary Easy neutral garrison checkpoint envelope");
    assertPlayerNeutralGarrisonWire(world);assertPlayerNeutralGarrisonWire(extension);
    const parsedWorld=validateWorld(world),parsedExtension=validateExtension(extension);
    validateEasyNeutralGarrisonHistory(records);
    validateEasyNeutralGarrisonWorld(parsedWorld,witness,captureWorld);
    validateEasyNeutralGarrisonExtension(parsedExtension,witness,captureExtension);
}
