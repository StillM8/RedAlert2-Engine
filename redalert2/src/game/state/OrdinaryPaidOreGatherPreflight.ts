import {GatherOreTask} from "@/game/gameobject/task/harvester/GatherOreTask";
import {ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD} from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherType";
import {assertOrdinaryPaidGatherWire,sameOrdinaryPaidGatherWire as same,
    copyOrdinaryPaidGatherRecordBytes} from "@/game/gameobject/task/harvester/OrdinaryPaidGatherWireEquality";
import {isOrdinaryPaidGatherHuman} from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherCheckpoint";
import {UpdateQueueAction,UpdateType} from "@/game/action/UpdateQueueAction";
import {ActionType} from "@/game/action/ActionType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import type {WorldStateSnapshot,WorldObjectState,WorldTraitState} from "./WorldStateSnapshot";
import type {ExtensionStateSnapshot} from "./ExtensionStateSnapshot";

export {assertOrdinaryPaidGatherWire};
const typed=(t:any)=>t?.type===ORDINARY_PAID_ORE_GATHER_TASK||t?.type===ORDINARY_PAID_ORE_GATHER_CHILD;
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==="object";
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&(n as number)>=0;

/** Recognize raw offers only at known task-bearing scopes, including
 * malformed singleton/record/array wrappers. Never execute an accessor in
 * these scopes. Suspicious accessor offers trigger rejection/proof, not
 * authority; no whole-snapshot string search. */
export function offersOrdinaryPaidOreGather(snapshot:unknown,actualMarkerOnly=false):boolean{
    if(!object(snapshot))return false;
    let unsafe=false;
    const seen=[new WeakSet<object>(),new WeakSet<object>(),new WeakSet<object>(),new WeakSet<object>()];
    const stack:{v:object;scope:0|1|2|3}[]=[];
    const get=(v:object,k:string):unknown=>{
        const d=Object.getOwnPropertyDescriptor(v,k);
        if(d&&!("value" in d)){unsafe=true;return undefined;}
        return d?.value;
    };
    const has=(v:object,k:string)=>Object.getOwnPropertyDescriptor(v,k)!==undefined;
    const add=(v:unknown,scope:0|1|2|3)=>{if(object(v))stack.push({v,scope});};
    const descend=(v:object,scope:0|1|2|3)=>{
        for(const k of Reflect.ownKeys(v)){
            if(k==="length"&&Array.isArray(v))continue;
            const d=Object.getOwnPropertyDescriptor(v,k);
            if(d&&!("value" in d))unsafe=true;
            else if(d?.enumerable)add(d.value,scope);
        }
    };
    add(get(snapshot,"objects"),0);add(get(snapshot,"limboObjects"),0);
    while(stack.length){
        const {v,scope}=stack.pop()!;
        if(seen[scope].has(v))continue;seen[scope].add(v);
        if(scope===0){
            if(has(v,"traits")||has(v,"attachedTraits")){
                add(get(v,"traits"),1);add(get(v,"attachedTraits"),1);
            }else if(!has(v,"id"))descend(v,0);
        }else if(scope===1){
            if(has(v,"state"))add(get(v,"state"),2);else if(!has(v,"key"))descend(v,1);
        }else if(scope===2){
            const type=get(v,"type");
            if(type===ORDINARY_PAID_ORE_GATHER_TASK||type===ORDINARY_PAID_ORE_GATHER_CHILD)return true;
            if(has(v,"tasks")||has(v,"opportunity")){
                add(get(v,"tasks"),3);add(get(v,"opportunity"),3);
            }else descend(v,2);
        }else{
            const type=get(v,"type");
            if(type===ORDINARY_PAID_ORE_GATHER_TASK||type===ORDINARY_PAID_ORE_GATHER_CHILD)return true;
            if(has(v,"children"))add(get(v,"children"),3);else if(!has(v,"type"))descend(v,3);
        }
    }
    return !actualMarkerOnly&&unsafe;
}
interface Witness {actor:any;task:GatherOreTask;descriptor:any}
function qualified(game:any):Witness|undefined{
    const bodies=new Set<any>(game?.world?.getAllObjects?.()??[]);
    for(const owner of game?.playerList?.getAll?.()??[])
        for(const body of owner.getOwnedObjects?.(true)??[])if(body?.limboData)bodies.add(body);
    const found:{actor:any;task:GatherOreTask;regularRoot:boolean}[]=[];
    const seen=new WeakSet<object>();
    for(const body of bodies){
        const traits=new Set<any>([body.unitOrderTrait,body.attackTrait,...(body.traits?.getAll?.()??[])]);
        for(const trait of traits){
            if(!trait)continue;
            const tasks=trait.getTasks?.();
            const work=[...(Array.isArray(tasks)?tasks:[]).map((task:any)=>({task,root:trait===body.unitOrderTrait})),
                ...(trait.opportunityFireTask?[{task:trait.opportunityFireTask,root:false}]:[])];
            while(work.length){
                const {task,root}=work.pop()!;
                if(!object(task))continue;
                if(task.constructor===GatherOreTask&&(task as GatherOreTask).hasOrdinaryPaidGatherCountdownOrigin?.())
                    found.push({actor:body,task:task as unknown as GatherOreTask,regularRoot:root===true});
                if(seen.has(task))continue;seen.add(task);
                if(Array.isArray(task.children))for(const child of task.children)work.push({task:child,root:false});
            }
        }
    }
    if(!found.length)return;
    if(found.length!==1)throw Error("Invalid competing ordinary paid initial ore gather task");
    const {actor,task,regularRoot}=found[0],descriptor=task.captureOrdinaryPaidOreGatherCheckpoint();
    if(!regularRoot||!actor.isSpawned||!game.world.hasObjectId(actor.id)||game.world.getObjectById(actor.id)!==actor||
        actor.unitOrderTrait?.getCurrentTask?.()!==task||!descriptor)
        throw Error("Cannot restore bound ordinary paid initial ore gather outside qualified stationary frontier");
    return {actor,task,descriptor};
}
export function requireOrdinaryPaidOreGatherWitness(game:any,rawWorld:unknown):Witness|undefined{
    const offered=offersOrdinaryPaidOreGather(rawWorld),witness=qualified(game);
    if(offered&&!witness)throw Error("Invalid ordinary paid initial ore gather exact replay witness");
    return witness;
}
interface Mark {row:WorldObjectState;trait:WorldTraitState;attached:boolean;task:any;path:string}
function markers(world:WorldStateSnapshot):Mark[]{
    const found:Mark[]=[];
    function scan(row:WorldObjectState,trait:WorldTraitState,attached:boolean){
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
    }
    for(const row of [...world.objects,...world.limboObjects]){
        for(const trait of row.traits)scan(row,trait,false);
        for(const trait of row.attachedTraits??[])scan(row,trait,true);
    }
    return found;
}
export function validateOrdinaryPaidOreGatherWorld(world:WorldStateSnapshot,witness:Witness|undefined,capture:()=>WorldStateSnapshot):void{
    if(!witness)return;
    const found=markers(world),rows=world.objects.filter(row=>row.id===witness.actor.id),row=rows[0],trait=witness.actor.unitOrderTrait,
        key=trait.deterministicStateKey??trait.stateKey??trait.constructor.name,
        orders=row?.traits.filter(t=>t.key===key)??[];
    const parent=found.find(m=>m.row===row&&!m.attached&&m.trait===orders[0]&&m.path==="tasks/0"&&m.task.type===ORDINARY_PAID_ORE_GATHER_TASK),
        child=found.find(m=>m.row===row&&!m.attached&&m.trait===orders[0]&&m.path==="tasks/0/0"&&m.task.type===ORDINARY_PAID_ORE_GATHER_CHILD);
    if(rows.length!==1||!row.spawned||orders.length!==1||found.length!==2||!parent||!child||
        parent.task.children?.length!==1||parent.task.children[0]!==child.task||!same(parent.task,witness.descriptor)||!same(world,capture()))
        throw Error("Invalid ordinary paid initial ore gather world replay frontier");
}
export function validateOrdinaryPaidOreGatherExtension(extension:ExtensionStateSnapshot,witness:Witness|undefined,capture:()=>ExtensionStateSnapshot):void{
    if(witness&&!same(extension,capture()))throw Error("Invalid ordinary paid initial ore gather extension replay frontier");
}
type Recorded={readonly tick:number;readonly playerId:number;readonly actionType:number;readonly data:Uint8Array};
/** Real human recorded queue action only. Decoding is an observation,
 * never enqueue/process; exact first-load paid origin is rechecked at the
 * independently replayed frontier. No rule for ordinary history-only. */
export function validateOrdinaryPaidOreGatherHistory(game:any,frontier:number,groups:Iterable<readonly Recorded[]>,witness?:Witness):void{
    const records:Recorded[]=[];
    for(const group of groups){
        // Check descriptors before reading record fields or byte-sequence
        // size/iterator. Internal final grouping cannot establish validity
        // of an originally hostile directly supplied Replay object.
        assertOrdinaryPaidGatherWire(group);
        if(!Array.isArray(group)||records.length+group.length>1)throw Error("Invalid ordinary paid initial ore gather recorded history");
        records.push(...group);
    }
    const r=records[0],owner=game?.playerList?.getAll?.()?.[r?.playerId];
    if(!natural(frontier)||records.length!==1||!r||!natural(r.tick)||r.tick>=frontier||!natural(r.playerId)||
        !isOrdinaryPaidGatherHuman(game,owner)||r.actionType!==ActionType.UpdateQueue||
        !object(r)||Reflect.ownKeys(r).length!==4||!["tick","playerId","actionType","data"].every(k=>Object.prototype.hasOwnProperty.call(r,k)))
        throw Error("Invalid ordinary paid initial ore gather recorded input");
    const bytes=copyOrdinaryPaidGatherRecordBytes(r.data);
    if(bytes.length!==9)throw Error("Invalid ordinary paid initial ore gather recorded operand length");
    const decoded=new UpdateQueueAction(game) as any;decoded.unserialize(bytes);
    const item=decoded.item;
    if(decoded.queueType!==QueueType.Vehicles||decoded.updateType!==UpdateType.Add||decoded.quantity!==1||
        item?.type!==ObjectType.Vehicle||item.harvester!==true||game.rules.getObject(item.name,ObjectType.Vehicle)!==item||
        !same(bytes,decoded.serialize()))
        throw Error("Invalid ordinary paid initial ore gather recorded paid operand");
    if(witness){
        const receipt=witness.descriptor.receipt;
        if(witness.actor.owner!==owner||witness.actor.rules!==item||receipt.owner!==r.playerId||
            receipt.paid.owner!==r.playerId||receipt.paid.actor!==witness.actor.id||!natural(receipt.paid.tick)||
            r.tick>=receipt.paid.tick||receipt.paid.tick>=frontier)
            throw Error("Invalid ordinary paid initial ore gather actual paid history");
    }
}
/** An offered new marker requires a descriptor-safe read of every present
 * envelope and original recorded inputs at manager construction, before the
 * existing manager reads (including pendingSoloCampaignSelections). Do not
 * call an accessor on the containing Replay/SoloResumeData fields either.
 * Normal no-offer/no-envelope history remains on its original path. */
export function guardOfferedOrdinaryPaidOreGatherResume(game:any,container:object,
    frontierKey:"untilTick"|"finishedTick",recordsKey:"records"|"actionRecords"):void{
    const own=(key:string):unknown=>{
        const d=Object.getOwnPropertyDescriptor(container,key);
        if(d&&!("value" in d))throw Error("Invalid ordinary paid initial ore gather resume accessor");
        if(!d){
            for(let proto:object|null=Object.getPrototypeOf(container);proto;proto=Object.getPrototypeOf(proto))
                if(Object.getOwnPropertyDescriptor(proto,key))throw Error("Invalid ordinary paid initial ore gather inherited resume field");
        }
        return d?.value;
    };
    const world=own("worldState");
    if(!offersOrdinaryPaidOreGather(world))return;
    const extension=own("extensionState"),records=own(recordsKey),frontier=own(frontierKey);
    // Guard each original present envelope before ANY structural parser or
    // legacy manager-specific nested read. Missing companion is handled at
    // the actual independently replayed paired frontier.
    assertOrdinaryPaidGatherWire(world);
    if(extension!==undefined)assertOrdinaryPaidGatherWire(extension);
    assertOrdinaryPaidGatherWire(records);
    if(!Array.isArray(records)||!natural(frontier))
        throw Error("Invalid ordinary paid initial ore gather offered history");
    validateOrdinaryPaidOreGatherHistory(game,frontier,[records]);
}
export function preflightOrdinaryPaidOreGatherResume(game:any,world:unknown,extension:unknown,
    validateWorld:(v:unknown)=>WorldStateSnapshot,validateExtension:(v:unknown)=>ExtensionStateSnapshot,
    captureWorld:()=>WorldStateSnapshot,captureExtension:()=>ExtensionStateSnapshot,records:Iterable<readonly Recorded[]>):void{
    if(world===undefined&&extension===undefined)return;
    const witness=requireOrdinaryPaidOreGatherWitness(game,world);
    if(!witness)return;
    if(world===undefined||extension===undefined)throw Error("Missing ordinary paid initial ore gather checkpoint envelope");
    assertOrdinaryPaidGatherWire(world);assertOrdinaryPaidGatherWire(extension);
    const parsedWorld=validateWorld(world),parsedExtension=validateExtension(extension);
    validateOrdinaryPaidOreGatherHistory(game,game.currentTick,records,witness);
    validateOrdinaryPaidOreGatherWorld(parsedWorld,witness,captureWorld);
    validateOrdinaryPaidOreGatherExtension(parsedExtension,witness,captureExtension);
}
