import {PLAYER_GARRISON_TASK,supportsPlayerGroundGarrison,supportedPlayerGarrisonInside,validatePlayerGarrisonParent} from "./PlayerGroundGarrisonCheckpoint";
import {registerTaskStateFactory,captureTaskCell,type TaskStateContext} from "./TaskStateRegistry";
import {TaskStatus} from "./system/TaskStatus";
import {MoveInsideTask} from "./move/MoveInsideTask";
import { BuildingGarrisonEvent } from "@/game/event/BuildingGarrisonEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class GarrisonBuildingTask extends EnterBuildingTask {
    private checkpointActor?:any;
    constructor(game:any,target:any,private readonly playerOrder=false){super(game,target);}
    static forPlayerOrder(game:any,target:any):GarrisonBuildingTask{return new GarrisonBuildingTask(game,target,true);}
    onStart(actor:any):void{if(this.playerOrder)this.checkpointActor=actor;}
    /** Exact ordinary, explicit, single, already-started empty-host approach. */
    capturePlayerGroundGarrisonCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||!supportsPlayerGroundGarrison(this.game,actor,host)||
            this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerGarrisonInside(actor,host);
        if(!supportedPlayerGarrisonInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_GARRISON_TASK,version:1,actor:actor.id,host:host.id,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    getDeterministicState():Record<string,unknown>{return this.capturePlayerGroundGarrisonCheckpoint()??super.getDeterministicState();}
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
        const finished = super.onTick(unit);
        // An accepted garrison entry transfers the infantry into limbo. It
        // will no longer tick its order queue there, so finish this entry
        // task now instead of leaving a frozen, non-restorable approach.
        return finished || (!unit.isSpawned &&
            this.target.garrisonTrait?.getOccupantsInEntryOrder().includes(unit));
    }
    isAllowed(e: any): boolean {
        const garrison = this.target.garrisonTrait;
        return (!this.target.isDestroyed &&
            !!garrison &&
            garrison.canAcceptOccupant(e, this.game));
    }
    onEnter(e: any): void {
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
