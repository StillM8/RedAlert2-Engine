import { EnterBuildingTask } from "./EnterBuildingTask";
/** Walk through a normal building entrance, recheck capacity on arrival, and
 * finish the task once the unit is held by its house's tunnel network. */
export class EnterTunnelTask extends EnterBuildingTask {
    protected isAllowed(unit:any):boolean{return this.target.tunnelTrait?.canEnter(unit)===true;}
    protected onEnter(unit:any):boolean{return this.target.tunnelTrait?.enterTunnel(unit,this.game)===true;}
    onTick(unit:any):boolean{
        const done=super.onTick(unit);
        return done||this.target.tunnelTrait?.hasPassenger(unit)===true;
    }
}
