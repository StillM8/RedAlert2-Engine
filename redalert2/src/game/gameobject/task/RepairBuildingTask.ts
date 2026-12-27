import {PLAYER_ENGINEER_REPAIR_TASK,supportsPlayerEngineerRepair,supportedPlayerEngineerInside,validatePlayerEngineerParent} from "./PlayerEngineerRepairCheckpoint";
import {registerTaskStateFactory,captureTaskCell,type TaskStateContext} from "./TaskStateRegistry";
import {TaskStatus} from "./system/TaskStatus";
import {MoveInsideTask} from "./move/MoveInsideTask";
import {isAresEngineerRepairable} from "@/extensions/ares/AresBuildingExtensions";
import { BuildingRepairFullEvent } from "@/game/event/BuildingRepairFullEvent";
import { BridgeRepairEvent } from "@/game/event/BridgeRepairEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class RepairBuildingTask extends EnterBuildingTask {
    private checkpointActor?:any;
    constructor(game:any,target:any,private readonly playerOrder=false){super(game,target);}
    static forPlayerOrder(game:any,target:any):RepairBuildingTask{return new RepairBuildingTask(game,target,true);}
    onStart(actor:any):void{if(this.playerOrder)this.checkpointActor=actor;}
    /** Only the explicit ordinary repair approach, not consumption, failed
     * entry cleanup, bridge repair, rubble restoration or neutral claims. */
    capturePlayerEngineerRepairCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||!supportsPlayerEngineerRepair(this.game,actor,host)||
            this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerEngineerInside(actor,host);
        if(!supportedPlayerEngineerInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_ENGINEER_REPAIR_TASK,version:1,actor:actor.id,host:host.id,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    getDeterministicState():Record<string,unknown>{return this.capturePlayerEngineerRepairCheckpoint()??super.getDeterministicState();}
    static fromPlayerEngineerRepair(payload:any,context:TaskStateContext):RepairBuildingTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)throw Error("Invalid player engineer repair actor or host");
        validatePlayerEngineerParent(payload,context,actor,host);
        const task=RepairBuildingTask.forPlayerOrder(context.game,host);
        task.checkpointActor=actor;
        task.movePerformed=true;
        task.lastOutsideTile=payload.lastOutsideTile?host.tile:undefined;
        return task;
    }
    isAllowed(e: any): boolean {
        if (this.target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(this.target)) {
            return !!e.rules.engineer && !this.target.isDestroyed;
        }
        return this.target.cabHutTrait
            ? this.target.cabHutTrait.canRepairBridge()
            : e.rules.engineer &&
                !this.target.isDestroyed &&
                isAresEngineerRepairable(this.target.rules) &&
                this.target.healthTrait.health < 100 &&
                ((!this.target.owner.isCombatant() &&
                    !!this.target.garrisonTrait) ||
                    this.game.areFriendly(e, this.target));
    }
    onEnter(e: any): false | void {
        // Recheck after EnterObjectEvent, before consuming the engineer.
        if (!this.isAllowed(e)) return false;
        if (this.target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(this.target)) {
            // Ares explicitly preserves the engineer after restoring advanced
            // rubble; do not unspawn/consume it like ordinary engineer repair.
            const restored = this.target.aresAdvancedRubbleTrait.repairWithEngineer(
                this.target,
                e,
                this.game,
            );
            if (restored) {
                this.game.events.dispatch(new BuildingRepairFullEvent(restored, e.owner));
            }
            return;
        }
        this.game.unspawnObject(e);
        if (this.target.cabHutTrait) {
            this.target.cabHutTrait.repairBridge(this.game, e.owner);
            this.game.events.dispatch(new BridgeRepairEvent(e.owner, this.target.centerTile));
        }
        else {
            this.target.healthTrait.healToFull(e, this.game);
            this.game.events.dispatch(new BuildingRepairFullEvent(this.target, e.owner));
        }
    }
}

registerTaskStateFactory(PLAYER_ENGINEER_REPAIR_TASK,RepairBuildingTask.fromPlayerEngineerRepair);
