import {PLAYER_NEUTRAL_CAPTURE_TASK,supportsPlayerNeutralCapture,supportedPlayerNeutralCaptureInside,validatePlayerNeutralCaptureParent} from "./PlayerNeutralCaptureCheckpoint";
import {registerTaskStateFactory,captureTaskCell,type TaskStateContext} from "./TaskStateRegistry";
import {TaskStatus} from "./system/TaskStatus";
import {MoveInsideTask} from "./move/MoveInsideTask";
import { grantAresPermanentFactoryPlans } from "@/extensions/ares/AresFactoryPlans";
import { getEngineerBuildingAction, type EngineerBuildingAction } from "@/extensions/ares/AresMultiEngineer";
import { BuildingCaptureEvent } from "@/game/event/BuildingCaptureEvent";
import { Warhead } from "@/game/Warhead";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class CaptureBuildingTask extends EnterBuildingTask {
    private checkpointActor?:any;
    constructor(game:any,target:any,private readonly playerOrder=false){super(game,target);}
    static forPlayerOrder(game:any,target:any):CaptureBuildingTask{return new CaptureBuildingTask(game,target,true);}
    onStart(actor:any):void{if(this.playerOrder)this.checkpointActor=actor;}
    /** This live unsupported route must refuse strict restore even if a save omits its task and queue. */
    isUnsupportedPlayerNeutralGrinderCapture():boolean {
        return this.playerOrder && !!this.checkpointActor && this.target?.rules.grinding===true && this.target.owner?.isNeutral===true;
    }
    /** Only the explicit ordinary neutral-origin immediate capture approach. */
    capturePlayerNeutralCaptureCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||this.status!==TaskStatus.Running||this.aborted||!this.movePerformed||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||!supportsPlayerNeutralCapture(this.game,actor,host)||
            this.children.length!==1||this.children[0].constructor!==MoveInsideTask||
            (this.lastOutsideTile&&(this.lastOutsideTile!==host.tile||actor.tile!==host.tile)))return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerNeutralCaptureInside(actor,host);
        if(!supportedPlayerNeutralCaptureInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_NEUTRAL_CAPTURE_TASK,version:1,actor:actor.id,host:host.id,
            lastOutsideTile:captureTaskCell(this.lastOutsideTile),children:[child]};
    }
    getDeterministicState():Record<string,unknown>{return this.capturePlayerNeutralCaptureCheckpoint()??super.getDeterministicState();}
    static fromPlayerNeutralCapture(payload:any,context:TaskStateContext):CaptureBuildingTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)throw Error("Invalid player neutral capture actor or host");
        validatePlayerNeutralCaptureParent(payload,context,actor,host);
        const task=CaptureBuildingTask.forPlayerOrder(context.game,host);
        task.checkpointActor=actor;
        task.movePerformed=true;
        task.lastOutsideTile=payload.lastOutsideTile?host.tile:undefined;
        return task;
    }
    private actionFor(engineer: any): EngineerBuildingAction {
        if (!engineer.rules.engineer || !this.target?.rules.capturable || this.game.areFriendly(engineer, this.target)) return { kind: "none" };
        return getEngineerBuildingAction(this.game, this.target);
    }
    isAllowed(engineer: any): boolean {
        return this.actionFor(engineer).kind !== "none";
    }
    onEnter(t: any): false | void {
        // Health and ownership can change after a move order or even in an
        // EnterObjectEvent handler. Failed entry moves the engineer back out.
        const action = this.actionFor(t);
        if (action.kind === "none") return false;
        this.game.unspawnObject(t);
        if (action.kind === "damage") {
            const c4 = this.game.rules.getWarhead(this.game.rules.combatDamage.c4Warhead);
            // Direct target damage retains attack/death attribution without
            // detonation radius, armor modifiers or a forced minimum HP.
            new Warhead(c4).inflictDamage(action.amount, this.target,
                { player: t.owner, obj: t, weapon: undefined } as any, this.game, false, { fixedAmount: true });
            return;
        }
        t.owner.buildingsCaptured++;
        const previousOwner = this.target.owner;
        this.game.changeObjectOwner(this.target, t.owner);
        // Only the actual successful ordinary engineer transfer can establish
        // crew capture provenance; the owner notification alone stays held.
        this.target.aresOrdinaryBuildingCrewTrait?.confirmFirstEngineerCapture(this.target,previousOwner,t.owner);
        // #169 B68: an actual engineer capture supersedes temporary control.
        // A damage-only entry returns above; a refused transfer must not break
        // an existing controller link, nor should permanent control be toggled.
        const mindControl = this.target.mindControllableTrait;
        if (this.game.rules.npatchEdition === "extended-169" && this.target.owner === t.owner &&
            mindControl?.getController() && !mindControl.isPermanent()) {
            mindControl.makePermanent(false);
        }
        // A conventional engineer capture establishes a new true owner. This
        // is distinct from Ares Bunker.Raidable's temporary garrison ownership.
        this.target.garrisonTrait?.setTrueOwner?.(t.owner);
        grantAresPermanentFactoryPlans(this.target,t.owner);
        this.game.events.dispatch(new BuildingCaptureEvent(this.target, previousOwner));
    }
}

registerTaskStateFactory(PLAYER_NEUTRAL_CAPTURE_TASK,CaptureBuildingTask.fromPlayerNeutralCapture);
