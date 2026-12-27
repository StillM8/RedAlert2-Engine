import { Order } from "./Order";
import { OrderType } from "./OrderType";
import { OrderFeedbackType } from "./OrderFeedbackType";
import { PointerType } from "@/engine/type/PointerType";
import { AresCarryallTask } from "@/game/gameobject/task/AresCarryallTask";

export class AresCarryallOrder extends Order {
    constructor(private readonly game:any){
        super(OrderType.Carryall);
        this.targetOptional=false;
        this.feedbackType=OrderFeedbackType.Move;
        this.terminal=true;
        this.singleSelectionRequired=true;
    }
    isValid():boolean {
        const hold=this.sourceObject?.carryallTrait;
        if (!hold||!this.target?.tile) return false;
        return hold.cargo ? !this.target.obj :
            !!this.target.obj?.isVehicle?.() && this.target.obj.owner === this.sourceObject.owner;
    }
    isAllowed():boolean {
        if (!this.isValid()) return false;
        const hold=this.sourceObject.carryallTrait;
        return hold.cargo ? hold.canRelease(this.target.tile,this.game) : hold.canLift(this.target.obj);
    }
    getPointerType(mini:boolean):PointerType {
        return mini ? (this.isAllowed()?PointerType.MoveMini:PointerType.NoActionMini) :
            (this.isAllowed()?PointerType.Move:PointerType.NoMove);
    }
    process():AresCarryallTask[]{
        if (!this.isAllowed()) return [];
        return [new AresCarryallTask(this.game,this.target.tile,this.target.obj)];
    }
}
