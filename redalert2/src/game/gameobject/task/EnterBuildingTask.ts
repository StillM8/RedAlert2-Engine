import { Task } from "./system/Task";
import { MoveOutsideTask } from "./move/MoveOutsideTask";
import { MoveInsideTask } from "./move/MoveInsideTask";
import { EnterObjectEvent } from "@/game/event/EnterObjectEvent";
export class EnterBuildingTask extends Task {
    protected game: any;
    public target: any;
    protected aborted: boolean = false;
    protected movePerformed: boolean = false;
    public preventOpportunityFire: boolean = false;
    protected lastOutsideTile: any;
    constructor(game: any, target: any) {
        super();
        this.game = game;
        this.target = target;
    }
    protected isTargetUnavailable(): boolean {
        return !this.target ||
            this.target.isDestroyed === true ||
            this.target.isDisposed === true ||
            this.target.warpedOutTrait?.isActive?.() === true;
    }
    private cancelForUnavailableTarget(): boolean {
        this.children.forEach(child => child.cancel());
        this.cancel();
        return true;
    }
    onTick(gameObject: any): boolean {
        if (this.isTargetUnavailable()) {
            return this.cancelForUnavailableTarget();
        }
        if ((this.isCancelling() && (!this.movePerformed || this.children.length === 0)) ||
            this.aborted ||
            gameObject.moveTrait.isDisabled()) {
            return true;
        }
        if (this.movePerformed && this.children.length) {
            if (gameObject.tile === this.lastOutsideTile ||
                this.game.map.tileOccupation.isTileOccupiedBy(gameObject.tile, this.target)) {
                this.lastOutsideTile = gameObject.tile;
            }
            return false;
        }
        if (this.game.map.tileOccupation.isTileOccupiedBy(gameObject.tile, this.target)) {
            if (!this.isAllowed(gameObject) || this.isCancelling()) {
                this.children.push(new MoveOutsideTask(this.game, this.target, this.lastOutsideTile));
                this.aborted = true;
                return false;
            }
            this.game.events.dispatch(new EnterObjectEvent(this.target, gameObject));
            if (this.onEnter(gameObject) === false) {
                this.children.push(new MoveOutsideTask(this.game, this.target, this.lastOutsideTile));
                this.aborted = true;
                return false;
            }
        }
        else if (!this.movePerformed) {
            this.children.push(new MoveInsideTask(this.game, this.target).setBlocking(false));
            this.movePerformed = true;
            this.preventOpportunityFire = true;
        }
        else {
            // The only approach child already finished without entering.
            // Leave the actor outside and release the failed order; keeping
            // this parent alive cannot produce a new approach by itself.
            return true;
        }
        return false;
    }
    getTargetLinesConfig(gameObject: any) {
        return { target: this.target, pathNodes: [] };
    }
    protected isAllowed(gameObject: any): boolean {
        return true;
    }
    protected onEnter(gameObject: any): any {
        return true;
    }
}
