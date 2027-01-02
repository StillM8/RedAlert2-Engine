import {stockTeamBattleBunkerTaskAllowed} from "./StockTeamBattleBunkerGuard";
import {PLAYER_GARRISON_TASK,supportsPlayerGroundGarrison,supportedPlayerGarrisonInside,validatePlayerGarrisonParent} from "./PlayerGroundGarrisonCheckpoint";
import {registerTaskStateFactory,captureTaskCell,type TaskStateContext} from "./TaskStateRegistry";
import {PLAYER_NEUTRAL_GARRISON_TASK,capturePlayerNeutralGarrisonOrigin,startPlayerNeutralGarrisonBinding,
    supportedPlayerNeutralGarrisonInside,validatePlayerNeutralGarrisonParent} from "./PlayerNeutralGroundGarrisonCheckpoint";
import type {NeutralGarrisonBinding} from "./PlayerNeutralGarrisonOrderOrigin";
import type {EasyNeutralGarrisonBinding} from "./OrdinaryEasyNeutralGarrisonOrigin";
import {EASY_NEUTRAL_GARRISON_TASK,captureEasyNeutralGarrisonOrigin,startEasyNeutralGarrisonBinding,
    supportedEasyNeutralGarrisonInside,validateEasyNeutralGarrisonParent} from "./OrdinaryEasyNeutralGarrisonCheckpoint";
import {TaskStatus} from "./system/TaskStatus";
import {MoveInsideTask} from "./move/MoveInsideTask";
import { BuildingGarrisonEvent } from "@/game/event/BuildingGarrisonEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class GarrisonBuildingTask extends EnterBuildingTask {
    private checkpointActor?:any;
    private neutralStartedTick?:number;
    private easyNeutralStartedTick?:number;
    constructor(game:any,target:any,private readonly playerOrder=false,private neutralBinding?:NeutralGarrisonBinding,
        private easyNeutralBinding?:EasyNeutralGarrisonBinding){super(game,target);}
    static forPlayerOrder(game:any,target:any,neutralBinding?:NeutralGarrisonBinding,easyNeutralBinding?:EasyNeutralGarrisonBinding):GarrisonBuildingTask{
        return new GarrisonBuildingTask(game,target,true,neutralBinding,easyNeutralBinding);
    }
    /** The binding can exist before the task is isolated or even started. A
     * strict checkpoint may not lose that actual accepted authority. */
    hasPlayerNeutralGarrisonOrigin():boolean{return !!this.neutralBinding;}
    hasEasyNeutralGarrisonOrigin():boolean{return !!this.easyNeutralBinding;}
    onStart(actor:any):void{
        if(this.playerOrder)this.checkpointActor=actor;
        if(this.neutralBinding){
            this.neutralStartedTick=startPlayerNeutralGarrisonBinding(this.game,this.neutralBinding,actor,this.target);
            if(this.neutralStartedTick===undefined&&actor.owner===this.target.owner)this.neutralBinding=undefined;
        }
        if(this.easyNeutralBinding){
            this.easyNeutralStartedTick=startEasyNeutralGarrisonBinding(this.game,this.easyNeutralBinding,actor,this.target);
            if(this.easyNeutralStartedTick===undefined&&actor.owner===this.target.owner)this.easyNeutralBinding=undefined;
        }
    }
    /** Exact ordinary, explicit, single, already-started empty-host approach. */
    capturePlayerGroundGarrisonCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||this.neutralBinding||this.easyNeutralBinding||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||!supportsPlayerGroundGarrison(this.game,actor,host)||
            this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerGarrisonInside(actor,host);
        if(!supportedPlayerGarrisonInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_GARRISON_TASK,version:1,actor:actor.id,host:host.id,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    capturePlayerNeutralGroundGarrisonCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||!this.neutralBinding||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const origin=capturePlayerNeutralGarrisonOrigin(this.game,this.neutralBinding,this.neutralStartedTick,actor,host);
        if(!origin)return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerNeutralGarrisonInside(actor,host);
        if(!supportedPlayerNeutralGarrisonInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_NEUTRAL_GARRISON_TASK,version:1,actor:actor.id,host:host.id,origin,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    captureEasyNeutralGroundGarrisonCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||!this.easyNeutralBinding||this.neutralBinding||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const origin=captureEasyNeutralGarrisonOrigin(this.game,this.easyNeutralBinding,this.easyNeutralStartedTick,actor,host);
        if(!origin)return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).captureEasyNeutralGarrisonInside(actor,host);
        if(!supportedEasyNeutralGarrisonInside(child,actor,host,this.game,origin))return undefined;
        return {...base,type:EASY_NEUTRAL_GARRISON_TASK,version:1,actor:actor.id,host:host.id,origin,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    getDeterministicState():Record<string,unknown>{
        return this.capturePlayerGroundGarrisonCheckpoint()??this.capturePlayerNeutralGroundGarrisonCheckpoint()??
            this.captureEasyNeutralGroundGarrisonCheckpoint()??super.getDeterministicState();
    }
    static fromEasyNeutralGroundGarrison(payload:any,context:TaskStateContext):GarrisonBuildingTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),live=actor?.unitOrderTrait?.getCurrentTask?.();
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor||live?.constructor!==GarrisonBuildingTask||
            !live.easyNeutralBinding||live.easyNeutralStartedTick===undefined)throw Error("Invalid ordinary Easy neutral garrison replay source");
        validateEasyNeutralGarrisonParent(payload,context,actor,host);
        const task=GarrisonBuildingTask.forPlayerOrder(context.game,host,undefined,live.easyNeutralBinding);
        task.checkpointActor=actor;task.easyNeutralStartedTick=live.easyNeutralStartedTick;
        task.movePerformed=true;task.lastOutsideTile=payload.lastOutsideTile?host.tile:undefined;
        return task;
    }
    static fromPlayerNeutralGroundGarrison(payload:any,context:TaskStateContext):GarrisonBuildingTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),live=actor?.unitOrderTrait?.getCurrentTask?.();
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor||live?.constructor!==GarrisonBuildingTask||
            !live.neutralBinding||live.neutralStartedTick===undefined)throw Error("Invalid player neutral ground garrison replay source");
        validatePlayerNeutralGarrisonParent(payload,context,actor,host);
        // Actual independently replayed task still owns the unmodified origin.
        // Restore does not invoke onStart / onEnter or adopt a serialized receipt.
        const task=GarrisonBuildingTask.forPlayerOrder(context.game,host,live.neutralBinding);
        task.checkpointActor=actor;
        task.neutralStartedTick=live.neutralStartedTick;
        task.movePerformed=true;
        task.lastOutsideTile=payload.lastOutsideTile?host.tile:undefined;
        return task;
    }
    static fromPlayerGroundGarrison(payload:any,context:TaskStateContext):GarrisonBuildingTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)throw Error("Invalid player ground garrison actor or host");
        validatePlayerGarrisonParent(payload,context,actor,host);
        const task=GarrisonBuildingTask.forPlayerOrder(context.game,host);
        task.checkpointActor=actor;
        task.movePerformed=true;
        task.lastOutsideTile=payload.lastOutsideTile?host.tile:undefined;
        return task;
    }
    onTick(unit: any): boolean {
        if(!stockTeamBattleBunkerTaskAllowed(this,unit))this.cancel();
        const finished = super.onTick(unit);
        // An accepted garrison entry transfers the infantry into limbo. It
        // will no longer tick its order queue there, so finish this entry
        // task now instead of leaving a frozen, non-restorable approach.
        return finished || (!unit.isSpawned &&
            this.target.garrisonTrait?.getOccupantsInEntryOrder().includes(unit));
    }
    isAllowed(e: any): boolean {
        if(!stockTeamBattleBunkerTaskAllowed(this,e))return false;
        const garrison = this.target.garrisonTrait;
        return (!this.target.isDestroyed &&
            !!garrison &&
            garrison.canAcceptOccupant(e, this.game));
    }
    onEnter(e: any): boolean|void {
        if(!stockTeamBattleBunkerTaskAllowed(this,e))return false;
        this.game.limboObject(e, {
            selected: false,
            controlGroup: this.game
                .getUnitSelection()
                .getOrCreateSelectionModel(e)
                .getControlGroupNumber(),
            containerEntry: true,
        });
        const garrison = this.target.garrisonTrait;
        // Retail neutral structures and Ares Bunker.Raidable both use
        // temporary ownership: the entering infantry's owner controls the
        // building until the final occupant leaves, then it reverts.
        const claimTemporary = garrison.getOccupantCount() === 0 &&
            (this.target.owner.isNeutral ||
                (this.target.rules.aresUrbanCombat?.bunkerRaidable === true &&
                    !this.game.areFriendly(e, this.target)));
        if (claimTemporary) {
            e.owner.buildingsCaptured++;
            garrison.beginTemporaryOccupation(e.owner, this.game);
            this.game.events.dispatch(new BuildingGarrisonEvent(this.target));
        }
        garrison.addOccupant(e, this.game);
    }
}

registerTaskStateFactory(PLAYER_GARRISON_TASK,GarrisonBuildingTask.fromPlayerGroundGarrison);
registerTaskStateFactory(PLAYER_NEUTRAL_GARRISON_TASK,GarrisonBuildingTask.fromPlayerNeutralGroundGarrison);
registerTaskStateFactory(EASY_NEUTRAL_GARRISON_TASK,GarrisonBuildingTask.fromEasyNeutralGroundGarrison);
