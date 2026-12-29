import { fnv32aStrings } from "@/util/math";
import type { AresTunnelType } from "@/extensions/ares/AresTunnelTypes";
interface TunnelState {version:1;networks:{name:string;passengers:number[]}[];}
/** One FIFO per actual house and declared tunnel type. Only this trait owns
 * the list; every entrance in a house references the same canonical roster. */
export class AresTunnelNetworksTrait {
    readonly deterministicStateKey="ares-tunnel-networks";
    private queues=new Map<string,any[]>();
    constructor(private readonly owner:any,private readonly types:ReadonlyMap<string,AresTunnelType>){}
    getPassengers(name:string):readonly any[]{return [...(this.queues.get(name)??[])];}
    isRegisteredOccupant(passenger:any):boolean{
        const type=passenger?.limboData?.tunnelType;
        return typeof type==="string"&&passenger.owner===this.owner&&this.queues.get(type)?.includes(passenger)===true;
    }
    /** Other ordinary destruction routes (e.g. trigger 121) can destroy an
     * owned limbo unit even while tunnel entrances survive. Never retain a
     * destroyed reference or award a second kill from roster cleanup. */
    forgetDestroyedOccupant(passenger:any):void{
        if(passenger?.isDestroyed!==true||!this.isRegisteredOccupant(passenger))return;
        const type=passenger.limboData.tunnelType;
        this.remove(type,passenger);
        delete passenger.limboData.tunnelType;
    }
    canEnter(name:string,passenger:any):boolean{
        const type=this.types.get(name);
        const size=Number(passenger?.rules?.size);
        return !!type&&passenger?.owner===this.owner&&passenger.isSpawned&&!passenger.isDestroyed&&!passenger.isDisposed&&!passenger.limboData&&
            (passenger.isInfantry?.()||passenger.isVehicle?.())&&Number.isFinite(size)&&size>0&&size<=type.maxSize&&
            (this.queues.get(name)?.length??0)<type.passengers&&![...this.queues.values()].some(q=>q.includes(passenger));
    }
    add(name:string,passenger:any,atHead=false):void{
        const type=this.types.get(name),queue=this.queues.get(name)??[],size=Number(passenger?.rules?.size);
        if(!type||queue.length>=type.passengers||[...this.queues.values()].some(q=>q.includes(passenger))||
            passenger?.owner!==this.owner||passenger.isSpawned||passenger.isDestroyed||passenger.isDisposed||
            passenger.limboData?.tunnelType!==name||passenger.limboData?.inTransport!==true||
            !Number.isFinite(size)||size<=0||size>type.maxSize)throw Error("Invalid Ares tunnel passenger");
        if(atHead)queue.unshift(passenger);else queue.push(passenger);
        this.queues.set(name,queue);
    }
    remove(name:string,passenger:any):void{
        const q=this.queues.get(name);
        const i=q?.indexOf(passenger)??-1;
        if(i<0)throw Error("Unresolved Ares tunnel passenger");
        q!.splice(i,1);if(!q!.length)this.queues.delete(name);
    }
    private validateOwnerMarkers(queues:ReadonlyMap<string,any[]>):void{
        for(const unit of this.owner.getOwnedObjects?.(true)??[]){
            const marker=unit.limboData?.tunnelType;
            if(marker!==undefined&&(!queues.get(marker)?.includes(unit)||unit.owner!==this.owner||unit.isSpawned)){
                throw Error("Unresolved Ares tunnel occupant marker "+unit.id);
            }
        }
    }
    captureState():TunnelState{
        this.validateOwnerMarkers(this.queues);
        const used=new Set<number>();
        const networks=[...this.queues].sort(([a],[b])=>a.localeCompare(b,"en")).map(([name,queue])=>({
            name,passengers:queue.map(passenger=>{
                if(!Number.isSafeInteger(passenger.id)||used.has(passenger.id)||passenger.owner!==this.owner||
                    passenger.isSpawned||!passenger.limboData?.inTransport||passenger.limboData.tunnelType!==name||passenger.isDestroyed||passenger.isDisposed)
                    throw Error("Invalid live Ares tunnel roster");
                used.add(passenger.id);return passenger.id;
            })
        }));
        return {version:1,networks};
    }
    restoreState(state:unknown,context:{resolveObjectById?:(id:number)=>any}={}):void{
        const value=state as TunnelState;
        if(value?.version!==1||!Array.isArray(value.networks))throw Error("Invalid Ares tunnel network state");
        const prepared=new Map<string,any[]>(),ids=new Set<number>();
        for(const entry of value.networks){
            const type=this.types.get(entry?.name);
            if(!type||prepared.has(entry.name)||!Array.isArray(entry.passengers)||!entry.passengers.length||entry.passengers.length>type.passengers)
                throw Error("Unresolved or overfull Ares tunnel network");
            const queue=entry.passengers.map(id=>{
                if(!Number.isSafeInteger(id)||ids.has(id))throw Error("Invalid or duplicate Ares tunnel passenger ID");
                const passenger=context.resolveObjectById?.(id),size=Number(passenger?.rules?.size);
                if(!passenger||passenger.id!==id||passenger.owner!==this.owner||passenger.isSpawned||passenger.isDestroyed||passenger.isDisposed||
                    !passenger.limboData?.inTransport||passenger.limboData.tunnelType!==entry.name||!(passenger.isInfantry?.()||passenger.isVehicle?.())||!Number.isFinite(size)||size<=0||size>type.maxSize)
                    throw Error("Unresolved Ares tunnel passenger "+id);
                ids.add(id);return passenger;
            });
            prepared.set(entry.name,queue);
        }
        this.validateOwnerMarkers(prepared);
        this.queues=prepared;
    }
    getHash():number{
        // Limboed units are absent from the world's spawned-object hash.
        // Cover their actual deterministic state as well as FIFO identity,
        // without scanning every unrelated house object on every frame.
        return this.queues.size?fnv32aStrings([this.deterministicStateKey,
            ...[...this.queues].sort(([a],[b])=>a.localeCompare(b,"en")).flatMap(([name,queue])=>
                [name,queue.length,...queue.flatMap(unit=>[unit.id,unit.getHash()])])]):0;
    }
}
