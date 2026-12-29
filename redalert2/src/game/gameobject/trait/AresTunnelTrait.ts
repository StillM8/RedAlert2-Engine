import { NotifyDestroy } from "./interface/NotifyDestroy";
import { NotifyUnspawn } from "./interface/NotifyUnspawn";
import { NotifySell } from "./interface/NotifySell";
import { EnterTransportEvent } from "@/game/event/EnterTransportEvent";
import { LeaveTransportEvent } from "@/game/event/LeaveTransportEvent";
import { BuildStatus } from "@/game/gameobject/Building";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { normalizeAresTunnelName,type AresTunnelType } from "@/extensions/ares/AresTunnelTypes";
import type { AresTunnelNetworksTrait } from "@/game/player/trait/AresTunnelNetworksTrait";

/** Raw authored identity, for diagnostics/lookup. Runtime entrance requires a
 * declared type and a valid BuildingType (see resolveAresTunnelType). */
export function getAresTunnelType(building:any):string|undefined{
    return normalizeAresTunnelName(building?.rules?.aresBuilding?.tunnel)||undefined;
}
export function isAresTunnelBuilding(building:any):boolean{return getAresTunnelType(building)!==undefined;}
export function findAresTunnelNetwork(building:any):any[]{
    const type=getAresTunnelType(building),owner=building?.owner;
    if(!type||!owner?.buildings)return [];
    return [...owner.buildings as Iterable<any>].filter(candidate=>candidate!==building&&!candidate.isDestroyed&&candidate.isSpawned&&getAresTunnelType(candidate)===type)
        .sort((a,b)=>String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase(),"en")||a.id-b.id);
}
/** An ordinary ground tunnel entrance. Passenger state lives once on the
 * current house, not on a chosen building. There is no movement/intermediate
 * travel between entrances. */
export class AresTunnelTrait implements NotifyDestroy,NotifyUnspawn,NotifySell {
    constructor(private readonly building:any,readonly definition:AresTunnelType){}
    private network(owner=this.building.owner):AresTunnelNetworksTrait|undefined{return owner?.aresTunnelNetworksTrait;}
    private otherEntrances(owner=this.building.owner):boolean{
        return [...(owner?.buildings??[])].some((b:any)=>b!==this.building&&b.owner===owner&&b.isSpawned&&!b.isDestroyed&&!b.isDisposed&&
            b.tunnelTrait?.definition.name===this.definition.name);
    }
    private isReady():boolean{
        const b=this.building;
        return !!(b.isSpawned&&!b.isDestroyed&&!b.isDisposed&&b.buildStatus===BuildStatus.Ready&&!b.warpedOutTrait?.isActive?.());
    }
    getPassengers():readonly any[]{return this.network()?.getPassengers(this.definition.name)??[];}
    hasPassenger(passenger:any):boolean{return this.getPassengers().includes(passenger);}
    canEnter(passenger:any):boolean{
        const size=Number(passenger?.rules?.size);
        return this.isReady()&&passenger?.owner===this.building.owner&&passenger.zone===ZoneType.Ground&&
            !passenger.onBridge&&!passenger.rules?.balloonHover&&!passenger.rules?.naval&&
            !passenger.mindControllableTrait?.isActive?.()&&!passenger.mindControllerTrait?.isActive?.()&&
            !(passenger.transportTrait?.units?.length)&&size<=this.building.rules.sizeLimit&&
            this.network()?.canEnter(this.definition.name,passenger)===true;
    }
    enterTunnel(passenger:any,world:any):boolean{
        if(!this.canEnter(passenger))return false;
        const group=world.getUnitSelection()?.getOrCreateSelectionModel(passenger)?.getControlGroupNumber();
        world.limboObject(passenger,{selected:false,controlGroup:group,inTransport:true});
        passenger.limboData.tunnelType=this.definition.name;
        this.network()!.add(this.definition.name,passenger);
        world.events.dispatch(new EnterTransportEvent(this.building));
        return true;
    }
    canEject():boolean{return this.isReady()&&this.getPassengers().length>0;}
    private exitTile(passenger:any,world:any):any{
        const map=world.map,b=this.building;
        // Ordinary ground perimeter only. No teleport into a blocked structure,
        // water, bridge or occupied cell; a blocked ejection keeps the roster.
        return new RadialTileFinder(map.tiles,map.mapBounds,b.tile,b.getFoundation(),1,1,tile=>
            !map.tileOccupation.getBridgeOnTile(tile)&&map.getTileZone(tile,true)===ZoneType.Ground&&
            map.terrain.getPassableSpeed(tile,passenger.rules.speedType,passenger.isInfantry(),false)>0&&
            map.terrain.findObstacles({tile,onBridge:undefined},passenger).length===0
        ).getNextTile();
    }
    private release(passenger:any,world:any,network:AresTunnelNetworksTrait):boolean{
        const tile=this.exitTile(passenger,world);
        if(!tile)return false;
        if(passenger.limboData?.tunnelType!==this.definition.name)throw Error("Unresolved Ares tunnel occupant");
        passenger.position.tileElevation=0;passenger.onBridge=false;passenger.zone=ZoneType.Ground;
        const limbo=passenger.limboData;
        network.remove(this.definition.name,passenger);
        delete limbo.tunnelType;
        try{world.unlimboObject(passenger,tile);}
        catch(error){
            // Preserve the FIFO head if the expected normal spawn did not
            // occur. Do not duplicate an already-spawned object on failure.
            if(!passenger.isSpawned){
                passenger.limboData=limbo;
                limbo.tunnelType=this.definition.name;
                network.add(this.definition.name,passenger,true);
            }
            throw error;
        }
        return true;
    }
    /** Eject FIFO through this selected entrance. A blocked head stays in
     * limbo; never drop or silently discard it when attempting an exit. */
    ejectAll(world:any,allowInactive=false,owner=this.building.owner):number{
        if(!allowInactive&&!this.canEject())return 0;
        const network=this.network(owner);
        if(!network)return 0;
        let count=0;
        for(const unit of network.getPassengers(this.definition.name)){
            if(!this.release(unit,world,network))break;
            count++;
        }
        if(count)world.events.dispatch(new LeaveTransportEvent(this.building));
        return count;
    }
    private destroyRoster(world:any,killer:any,owner=this.building.owner):void{
        const network=this.network(owner);
        if(!network)return;
        for(const unit of network.getPassengers(this.definition.name)){
            network.remove(this.definition.name,unit);
            if(unit.limboData)delete unit.limboData.tunnelType;
            // Occupants are already owned but limboed; Game.destroyObject
            // performs normal kill attribution and removes ownership once.
            world.destroyObject(unit,killer,true);
        }
    }
    [NotifyDestroy.onDestroy](_target:any,world:any,killer:any):void{
        if(!this.otherEntrances())this.destroyRoster(world,killer);
    }
    [NotifySell.onSell](_target:any,world:any):void{
        if(!this.otherEntrances())this.ejectAll(world,true);
    }
    [NotifyUnspawn.onUnspawn](_target:any,world:any):void{
        if(!this.otherEntrances()){
            // Last sold/deleted entrance tries adjacent legal cells. Any
            // impossible remainder is cleaned up without awarding a phantom kill.
            this.ejectAll(world,true);this.destroyRoster(world,undefined);
        }
    }
    wouldOrphanOnOwnerChange():boolean{
        return this.getPassengers().length>0&&!this.otherEntrances();
    }
}
