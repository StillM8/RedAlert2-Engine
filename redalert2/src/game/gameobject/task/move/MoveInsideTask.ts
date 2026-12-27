import {PLAYER_BOARDING_INSIDE_TASK,validatePlayerBoardingParent} from "../PlayerGroundTransportCheckpoint";
import {registerTaskStateFactory,type TaskStateContext} from "../TaskStateRegistry";
import {TaskStatus} from "../system/TaskStatus";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { getNearestFoundationCell } from "@/game/art/Foundation";
export class MoveInsideTask extends MoveTask {
    private target: any;
    static chooseTargetFoundationTile(target: any, game: any) {
        if (target.isBuilding()) {
            const foundation = target.getFoundation();
            const cell = getNearestFoundationCell(foundation, {
                x: Math.floor(foundation.width / 2),
                y: Math.floor(foundation.height / 2),
            });
            let tile = game.map.tiles.getByMapCoords(target.tile.rx + cell.x, target.tile.ry + cell.y) ?? target.centerTile;
            if (!game.map.mapBounds.isWithinBounds(tile)) {
                tile = game.map.tileOccupation
                    .calculateTilesForGameObject(target.tile, target)
                    .find((tile) => game.map.mapBounds.isWithinBounds(tile)) ?? target.tile;
            }
            return tile;
        }
        return target.tile;
    }
    constructor(game: any, target: any) {
        super(game, MoveInsideTask.chooseTargetFoundationTile(target, game), false, {
            ignoredBlockers: [target],
            closeEnoughTiles: 0,
        });
        this.target = target;
    }
    /** Only called by the supported explicit first-entry parent. Other
     * building/boarding/AI inside tasks keep the unclassified descriptor. */
    capturePlayerGroundBoardingInside(actor:any,host:any):Record<string,unknown>|undefined{
        if(this.constructor!==MoveInsideTask||this.target!==host)return undefined;
        const base=super.getDeterministicState();
        const captured=this.status===TaskStatus.NotStarted?base:this.captureBoundOrdinaryPath(base,actor);
        if(this.status!==TaskStatus.NotStarted&&captured.plainMoveState===undefined)return undefined;
        return {...captured,type:PLAYER_BOARDING_INSIDE_TASK,version:1,actor:actor.id,host:host.id};
    }
    static fromPlayerGroundBoardingInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player ground boarding inside parent");
        validatePlayerBoardingParent(parent,context,actor,host);
        const task=new MoveInsideTask(context.game,host);
        if(payload.status===TaskStatus.Running){
            // Reuse the established exact ordinary path/locomotor binding,
            // retaining this real subclass and its actual target behavior.
            const movement={...payload,type:"move"};
            task.restoreDeterministicState(movement,context);
            task.restorePlainCheckpoint(movement,context);
        }
        return task;
    }
    hasReachedDestination(unit: any): boolean {
        return (super.hasReachedDestination(unit) ||
            this.canStopAtTile(unit, unit.tile, unit.onBridge));
    }
    canStopAtTile(unit: any, tile: any, onBridge: any): boolean {
        const isOccupied = this.game.map.tileOccupation.isTileOccupiedBy(tile, this.target);
        return (!this.isCancelling() || !isOccupied) && !(!this.isCancelling() && !isOccupied);
    }
    isCloseEnoughToDest(unit: any, tile: any, onBridge: any): boolean {
        return this.game.map.tileOccupation.isTileOccupiedBy(tile, this.target);
    }
}

registerTaskStateFactory(PLAYER_BOARDING_INSIDE_TASK,MoveInsideTask.fromPlayerGroundBoardingInside);
