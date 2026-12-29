import {PLAYER_NEUTRAL_GARRISON_TASK,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,isPlayerNeutralGarrisonHuman,
    type PlayerNeutralGarrisonOrigin} from "@/game/gameobject/task/PlayerNeutralGroundGarrisonCheckpoint";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import type {WorldStateSnapshot,WorldObjectState,WorldTraitState} from "./WorldStateSnapshot";
import type {ExtensionStateSnapshot} from "./ExtensionStateSnapshot";
import {assertPlayerNeutralGarrisonWire,samePlayerNeutralGarrisonWire,readPlayerNeutralGarrisonOwnData,
    assertPlayerNeutralGarrisonHistoryRecords} from "./PlayerNeutralGarrisonWireEquality";

const same=samePlayerNeutralGarrisonWire;
export {assertPlayerNeutralGarrisonWire};
const typed=(t:any)=>t?.type===PLAYER_NEUTRAL_GARRISON_TASK||t?.type===PLAYER_NEUTRAL_GARRISON_INSIDE_TASK;
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&(n as number)>=0;
const object=(v:any):v is Record<string,any>=>!!v&&typeof v==="object";
/** Only traverse known task-bearing collections; tolerate malformed singleton
 * or record-shaped collections so a marker cannot escape early recognition.
 * No arbitrary string search or unrestricted recursive object walk. */
export function offersPlayerNeutralGarrison(snapshot:unknown,actualMarkerOnly=false):boolean{
    return offersNeutralGarrisonTaskTypes(snapshot,PLAYER_NEUTRAL_GARRISON_TASK,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,actualMarkerOnly);
}
/** Same scoped descriptor-only raw scanner; no role grants authority. */
export function offersNeutralGarrisonTaskTypes(snapshot:unknown,parentType:string,insideType:string,actualMarkerOnly=false):boolean{
    if(!object(snapshot))return false;
    let unsafe=false;
    const seen=[new WeakSet<object>(),new WeakSet<object>(),new WeakSet<object>(),new WeakSet<object>()];
    const get=(o:object,k:string):any=>{
        const d=Object.getOwnPropertyDescriptor(o,k);
        if(d&&!("value" in d)){unsafe=true;return undefined;}
        return d?.value;
    };
    const has=(o:object,k:string)=>Object.getOwnPropertyDescriptor(o,k)!==undefined;
    const values=(o:object):any[]=>{
        const result:any[]=[];
        for(const k of Reflect.ownKeys(o)){
            if(k==="length"&&Array.isArray(o))continue;
            const d=Object.getOwnPropertyDescriptor(o,k);
            if(d&&!("value" in d))unsafe=true;
            else if(d?.enumerable)result.push(d.value);
        }
        return result;
    };
    const stack:{v:any;scope:0|1|2|3}[]=[];
    const add=(v:any,scope:0|1|2|3)=>{if(object(v))stack.push({v,scope});};
    const descend=(v:object,scope:0|1|2|3)=>{for(const item of values(v))add(item,scope);};
    add(get(snapshot,"objects"),0);add(get(snapshot,"limboObjects"),0);
    while(stack.length){
        const {v,scope}=stack.pop()!;
        if(seen[scope].has(v))continue;seen[scope].add(v);
        if(scope===0){
            if(has(v,"traits")||has(v,"attachedTraits")){
                add(get(v,"traits"),1);add(get(v,"attachedTraits"),1);
            }else if(!has(v,"id"))descend(v,0); // malformed row collection
        }else if(scope===1){
            if(has(v,"state"))add(get(v,"state"),2);
            else if(!has(v,"key"))descend(v,1); // malformed trait collection
        }else if(scope===2){
            // State may be a malformed array or wrapper around a known task
            // field. Inspect descriptors only; never invoke a getter.
            const type=get(v,"type");
            if(type===parentType||type===insideType)return true;
            if(has(v,"tasks")||has(v,"opportunity")){
                add(get(v,"tasks"),3);add(get(v,"opportunity"),3);
            }else descend(v,2);
        }else{
            const type=get(v,"type");
            if(type===parentType||type===insideType)return true;
            if(has(v,"children"))add(get(v,"children"),3);
            else if(!has(v,"type"))descend(v,3);
        }
    }
    // A getter concealed in a task-bearing raw scope is suspicious, not
    // evidence of authority. Refuse it without executing it.
    return !actualMarkerOnly&&unsafe;
}
/** Before any original manager nested envelope/history access, guard the
 * raw new offered slice, including descriptors on raw action records.
 * Ordinary absent/no-marker and history-only inputs retain their path. */
export function guardOfferedNeutralGarrisonResume(container:unknown,
    recordKey:"records"|"actionRecords",frontierKey:"untilTick"|"finishedTick",
    offers:(world:unknown)=>boolean=offersPlayerNeutralGarrison){
    const world=readPlayerNeutralGarrisonOwnData(container,"worldState");
    if(!offers(world))return;
    assertPlayerNeutralGarrisonWire(world);
    const extension=readPlayerNeutralGarrisonOwnData(container,"extensionState");
    if(extension!==undefined)assertPlayerNeutralGarrisonWire(extension);
    const records=readPlayerNeutralGarrisonOwnData(container,recordKey);
    assertPlayerNeutralGarrisonHistoryRecords(records);
    const frontier=readPlayerNeutralGarrisonOwnData(container,frontierKey);
    if(!natural(frontier))throw Error("Invalid player neutral garrison resume frontier");
    for(const key of ["hashCheckpoints",...(recordKey==="actionRecords"?["eventRecords"]:[])]){
        const data=readPlayerNeutralGarrisonOwnData(container,key);
        if(data!==undefined)assertPlayerNeutralGarrisonWire(data);
    }
    return {records,frontier};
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
            if(trait.hasAdmittedNeutralGarrisonOrder?.())
                throw Error("Cannot restore admitted player neutral garrison order before its actual task frontier");
            const roots=trait.getTasks?.();
            const work=[...(Array.isArray(roots)?roots:[]).map((task:any)=>({task,root:trait===body.unitOrderTrait})),
                ...(trait.opportunityFireTask?[{task:trait.opportunityFireTask,root:false}]:[])];
            while(work.length){
                const {task,root}=work.pop()!;
                if(!object(task))continue;
                if(task?.constructor===GarrisonBuildingTask&&(task as GarrisonBuildingTask).hasPlayerNeutralGarrisonOrigin?.()){
                    found.push({actor:body,task:task as unknown as GarrisonBuildingTask,regularRoot:root===true});
                }
                if(visited.has(task))continue;
                visited.add(task);
                if(Array.isArray(task.children))for(const child of task.children)work.push({task:child,root:false});
            }
        }
    }
    if(!found.length)return;
    if(found.length!==1)throw Error("Invalid player neutral garrison competing bound tasks");
    const {actor,task,regularRoot}=found[0],descriptor=task.capturePlayerNeutralGroundGarrisonCheckpoint();
    if(!regularRoot||!actor.isSpawned||!game.world.hasObjectId(actor.id)||game.world.getObjectById(actor.id)!==actor||
        actor.unitOrderTrait?.getCurrentTask?.()!==task||!descriptor)
        throw Error("Cannot restore bound player neutral garrison task outside qualified isolated frontier");
    return {actor,task,descriptor};
}
/** Called before parser/early return. Raw types only trigger rejection or
 * proof obligations; they never authorize an independently absent task. */
export function requirePlayerNeutralGarrisonWitness(game:any,rawWorld:unknown):Witness|undefined{
    const offered=offersPlayerNeutralGarrison(rawWorld),actual=liveWitness(game);
    if(offered&&!actual)throw Error("Invalid player neutral garrison exact replay witness");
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
export function validatePlayerNeutralGarrisonWorld(parsed:WorldStateSnapshot,witness:Witness|undefined,captureWorld:()=>WorldStateSnapshot):void{
    if(!witness)return;
    const {actor,descriptor}=witness,marks=exactMarkers(parsed),rows=parsed.objects.filter(o=>o.id===actor.id),row=rows[0],
        key=actor.unitOrderTrait.deterministicStateKey??actor.unitOrderTrait.stateKey??actor.unitOrderTrait.constructor.name;
    const order=row?.traits.filter(t=>t.key===key)??[];
    const parent=marks.find(m=>m.row===row&&!m.attached&&m.trait===order[0]&&m.path==="tasks/0"&&m.task.type===PLAYER_NEUTRAL_GARRISON_TASK);
    const child=marks.find(m=>m.row===row&&!m.attached&&m.trait===order[0]&&m.path==="tasks/0/0"&&m.task.type===PLAYER_NEUTRAL_GARRISON_INSIDE_TASK);
    if(rows.length!==1||!row.spawned||order.length!==1||marks.length!==2||!parent||!child||
        parent.task.children?.length!==1||parent.task.children[0]!==child.task||
        !same(parent.task,descriptor)||!same(parsed,captureWorld()))
        throw Error("Invalid player neutral garrison world replay frontier");
}
export function validatePlayerNeutralGarrisonExtension(parsed:ExtensionStateSnapshot,witness:Witness|undefined,
    captureExtension:()=>ExtensionStateSnapshot):void{
    if(witness&&!same(parsed,captureExtension()))throw Error("Invalid player neutral garrison extension replay frontier");
}

type Recorded={readonly tick:number;readonly playerId:number;readonly actionType:number;readonly data:Uint8Array};
/** Initial qualified two-human proof only: the genuine single actual Select
 * and nonqueued Occupy record, not any history inferred from a saved marker.
 * Before catch-up validate shape/canonical owner; at frontier additionally
 * bind exact actual independently replayed accepted origin and host cell. */
export function validatePlayerNeutralGarrisonHistory(game:any,frontier:number,
    groups:Iterable<readonly Recorded[]>,witness?:Witness):void{
    const records:Recorded[]=[];
    for(const group of groups){
        assertPlayerNeutralGarrisonHistoryRecords(group);
        records.push(...group);
    }
    const [select,order]=records,players=game?.playerList?.getAll?.(),owner=players?.[select?.playerId];
    if(!natural(frontier)||records.length!==2||!select||!order||!natural(select.tick)||select.tick>=frontier||
        order.tick!==select.tick||!natural(select.playerId)||order.playerId!==select.playerId||
        !isPlayerNeutralGarrisonHuman(game,owner)||select.actionType!==ActionType.SelectUnits||order.actionType!==ActionType.OrderUnits||
        !(select.data instanceof Uint8Array)||select.data.byteLength!==4||!(order.data instanceof Uint8Array)||order.data.byteLength!==11||
        order.data[0]!==OrderType.Occupy||order.data[1]!==4||order.data[6]!==0)
        throw Error("Invalid player neutral garrison recorded direct Select/Occupy");
    const sv=new DataView(select.data.buffer,select.data.byteOffset,select.data.byteLength),ov=new DataView(order.data.buffer,order.data.byteOffset,order.data.byteLength),
        actorId=sv.getUint32(0,true),hostId=ov.getUint32(7,true);
    // Initial demonstrated history contains no production or other commands:
    // these exact owned map bodies already exist at the independent start.
    const actor=game.world?.hasObjectId(actorId)?game.world.getObjectById(actorId):undefined;
    const host=game.world?.hasObjectId(hostId)?game.world.getObjectById(hostId):undefined;
    if(!actor||!host||actor===host||actor.owner!==owner||host.owner!==game.getCivilianPlayer?.()||
        ov.getUint16(2,true)!==host.tile?.rx||ov.getUint16(4,true)!==host.tile?.ry)
        throw Error("Invalid player neutral garrison recorded actor and neutral target");
    if(witness){
        const origin=witness.descriptor.origin as PlayerNeutralGarrisonOrigin;
        if(origin.actorOwner!==select.playerId||origin.admissionTick!==select.tick||witness.actor!==actor||witness.task.target!==host)
            throw Error("Invalid player neutral garrison actual direct order history");
    }
}
export function preflightPlayerNeutralGarrisonResume(game:any,world:unknown,extension:unknown,
    validateWorld:(s:unknown)=>WorldStateSnapshot,validateExtension:(s:unknown)=>ExtensionStateSnapshot,
    captureWorld:()=>WorldStateSnapshot,captureExtension:()=>ExtensionStateSnapshot,records:Iterable<readonly Recorded[]>):void{
    // Ordinary no-envelope replay/history-only remains unchanged, including
    // actual pending or intermediate origin. An offered snapshot does not.
    if(world===undefined&&extension===undefined)return;
    const witness=requirePlayerNeutralGarrisonWitness(game,world);
    if(!witness)return;
    if(world===undefined||extension===undefined)throw Error("Missing player neutral garrison checkpoint envelope");
    assertPlayerNeutralGarrisonWire(world);assertPlayerNeutralGarrisonWire(extension);
    const parsedWorld=validateWorld(world),parsedExtension=validateExtension(extension);
    validatePlayerNeutralGarrisonHistory(game,game.currentTick,records,witness);
    validatePlayerNeutralGarrisonWorld(parsedWorld,witness,captureWorld);
    validatePlayerNeutralGarrisonExtension(parsedExtension,witness,captureExtension);
}
