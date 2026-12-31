import type {GameObject} from "@/game/gameobject/GameObject";
import type {Task} from "@/game/gameobject/task/system/Task";
import type {ScatterTask} from "@/game/gameobject/task/ScatterTask";
import type {OrdinaryHospitalTreatment} from "@/game/rules/YrOrdinaryHospitalTreatmentPolicy";
import {fnv32aStrings} from "@/util/math";

export type OrdinaryHospitalClock=OrdinaryHospitalTreatment&{nextPulseTick:number};
type Phase={kind:"pending";task:Task}|{kind:"held";clock?:OrdinaryHospitalClock}|{kind:"exit";task:ScatterTask};
interface Record {
    readonly actor:GameObject;
    readonly hostId:number;
    readonly hostOwnerAtAdmission:number;
    phase:Phase;
}

/** The actual selected task/holder is a per-Game simulation witness, not a
 * restorable codec. It survives the host's ordinary sale/unspawn/disposal.
 * In particular an independently removed host does not make a known,
 * still-living held actor representable in a snapshot. Never infer a holder
 * from bare limbo rows or resolve a removed host to a replacement object. */
export class YrOrdinaryHospitalTreatmentRuntime {
    private readonly records=new Map<number,Record>();
    private taskPresent(actor:GameObject,task:Task):boolean{
        return actor.unitOrderTrait?.getTasks?.().includes(task)===true;
    }
    private isActive(record:Record):boolean{
        // Actual actor terminal disposal retires the witness. A holder that
        // vanished, changed owner or stopped ticking does not. Keep the
        // held phase until an explicit existing normal exit or actual actor
        // terminal disposal, including synchronous unlimbo/spawn callbacks.
        if(record.actor.isDisposed)return false;
        return record.phase.kind==="held"||this.taskPresent(record.actor,record.phase.task);
    }
    private exact(host:GameObject,actor:GameObject):Record|undefined{
        const record=this.records.get(actor.id);
        return record&&record.actor===actor&&record.hostId===host.id?record:undefined;
    }
    hasForHost(hostId:number):boolean{
        for(const r of this.records.values())if(r.hostId===hostId&&this.isActive(r))return true;
        return false;
    }
    beginPending(host:GameObject,actor:GameObject,task:Task):void{
        if(actor.isDisposed||!this.taskPresent(actor,task))return;
        const prior=this.records.get(actor.id);
        if(prior&&this.isActive(prior))return;
        this.records.set(actor.id,{actor,hostId:host.id,hostOwnerAtAdmission:host.owner.playerListIndex,phase:{kind:"pending",task}});
    }
    isExactPending(host:GameObject,actor:GameObject,task:Task):boolean{
        const r=this.exact(host,actor);
        return !!r&&this.isActive(r)&&r.phase.kind==="pending"&&r.phase.task===task;
    }
    dropPending(host:GameObject,actor:GameObject,task:Task):void{
        if(this.isExactPending(host,actor,task))this.records.delete(actor.id);
    }
    /** The same exact clock object is advanced by the actual HospitalTrait.
     * If the already-identified task physically entered during an unexpected
     * host removal, keep a known unresolved held witness without inventing
     * a new clock, occupant ejection, damage or rescue behavior. */
    bindHeld(host:GameObject,actor:GameObject,task:Task,clock:OrdinaryHospitalClock|undefined):boolean{
        const r=this.exact(host,actor);
        if(!r||!this.isExactPending(host,actor,task)||actor.isSpawned||actor.isDisposed||
            actor.limboData?.containerEntry!==true||actor.limboData.inTransport===true)return false;
        r.phase={kind:"held",clock};return true;
    }
    /** Only the real ordinary evacuation's exact already-queued task can
     * retire a living held actor into the outgoing phase. Destruction is
     * observed, not manufactured here; no new action/order/codec. */
    completeHeld(host:GameObject,actor:GameObject,exit:ScatterTask|undefined):void{
        const r=this.exact(host,actor);
        if(!r||r.phase.kind!=="held")return;
        if(actor.isDisposed){this.records.delete(actor.id);return;}
        if(exit&&actor.isSpawned&&this.taskPresent(actor,exit))r.phase={kind:"exit",task:exit};
    }
    hasPersistenceHold():boolean{
        for(const r of this.records.values())if(this.isActive(r))return true;
        return false;
    }
    prune():void{
        for(const [id,record] of this.records)if(!this.isActive(record))this.records.delete(id);
    }
    dispose():void{this.records.clear();}
    /** Pure deterministic diagnostic scalars, intentionally not named
     * captureState/restoreState and never inserted into either envelope. */
    getHashParts(game:any):number[]{
        if(this.records.size===0)return [];
        const records=[...this.records.values()].filter(r=>this.isActive(r)).sort((a,b)=>a.actor.id-b.actor.id);
        if(!records.length)return []; // exact historical hash when empty
        const values:(string|number)[]=["YrOrdinaryHospitalTreatment",records.length];
        const world=game.getWorld();
        for(const record of records){
            const actor=record.actor,p=record.phase;
            // Resolve the actual current live host only. No disposed host
            // object is kept or read for a removed-host limbo witness.
            const live=world.hasObjectId(record.hostId)?world.getObjectById(record.hostId):undefined;
            const host=live?.isSpawned&&!live.isDisposed&&live.hospitalTrait?live:undefined;
            const queue:number[]=host?.hospitalTrait.getQueueIds()??[];
            values.push(actor.id,actor.owner?.playerListIndex??-1,record.hostId,record.hostOwnerAtAdmission,
                host?1:0,host?.owner?.playerListIndex??-1,host?.buildStatus??-1,queue.length,...queue,
                p.kind,p.kind==="held"?-1:p.task.status,
                p.kind==="held"?p.clock?.frames??-1:-1,p.kind==="held"?p.clock?.step??-1:-1,
                p.kind==="held"?p.clock?.nextPulseTick??-1:-1,
                actor.isSpawned?1:0,actor.isDestroyed?1:0,
                actor.owner?.getOwnedObjects?.(true)?.includes(actor)===true?1:0,
                actor.limboData?.containerEntry===true?1:0,actor.limboData?.inTransport===true?1:0,
                actor.healthTrait?.getHitPoints?.()??-1,actor.healthTrait?.getProjectedHitPoints?.()??-1,
                actor.healthTrait?.getMaxHitPoints?.()??-1);
        }
        return [fnv32aStrings(values)];
    }
}
