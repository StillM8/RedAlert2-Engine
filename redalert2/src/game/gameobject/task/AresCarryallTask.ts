import { MoveTask } from "./move/MoveTask";
import { MoveResult } from "../trait/MoveTrait";
import { ZoneType } from "../unit/ZoneType";
import { registerTaskStateFactory,validateTaskCell,type TaskStateContext } from "./TaskStateRegistry";

/** Ordinary aircraft movement, with the occupied cargo cell as the single
 * permitted hover-stop exception. Recheck all eligibility at contact. */
export class AresCarryallTask extends MoveTask {
    readonly deterministicType = "ares-carryall-move";
    constructor(game:any,tile:any,private readonly pickup?:any) {
        super(game,tile,false,{closeEnoughTiles:0,strictCloseEnough:true});
    }
    protected canStopAtTile(unit:any,tile:any,onBridge:boolean):boolean {
        if (!this.isCancelling() && this.pickup && unit.zone===ZoneType.Air && tile===this.targetTile &&
            this.pickup.tile===tile && unit.carryallTrait?.canLift(this.pickup)) return true;
        return super.canStopAtTile(unit,tile,onBridge);
    }
    onTick(unit:any):boolean {
        const done=super.onTick(unit);
        if (done && !this.isCancelling() && unit.moveTrait.lastMoveResult===MoveResult.Success && unit.tile===this.targetTile) {
            if (this.pickup) unit.carryallTrait?.lift(this.pickup,this.game);
            else unit.carryallTrait?.release(this.targetTile,this.game);
        }
        return done;
    }
    duplicate():AresCarryallTask {return new AresCarryallTask(this.game,this.targetTile,this.pickup);}
    getDeterministicState():Record<string,unknown>{
        return {...super.getDeterministicState(),type:this.deterministicType,pickupId:this.pickup?.id??null};
    }
    static fromState(payload:any,context:TaskStateContext):AresCarryallTask {
        const cell=validateTaskCell(payload?.targetTile,"carryall target");
        const tile=context.resolveTile?.(cell.rx,cell.ry);
        const pickupId=payload?.pickupId;
        if (!tile || (pickupId!==null && (!Number.isSafeInteger(pickupId)||pickupId<0))) throw Error("Invalid carryall task");
        const pickup=pickupId===null?undefined:context.resolveObjectById?.(pickupId);
        if (pickupId!==null && !pickup?.isVehicle?.())throw Error("Invalid carryall pickup target");
        const task=new AresCarryallTask(context.game,tile,pickup);
        task.restoreDeterministicState({...payload,type:"move"},context);
        return task;
    }
}
registerTaskStateFactory("ares-carryall-move",AresCarryallTask.fromState);
