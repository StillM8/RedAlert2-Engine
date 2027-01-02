import {PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK,validatePlayerNeutralCaptureParent} from "../PlayerNeutralCaptureCheckpoint";
import {PLAYER_ENGINEER_INSIDE_TASK,validatePlayerEngineerParent} from "../PlayerEngineerRepairCheckpoint";
import {PLAYER_GARRISON_INSIDE_TASK,validatePlayerGarrisonParent} from "../PlayerGroundGarrisonCheckpoint";
import {PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,validatePlayerNeutralGarrisonParent} from "../PlayerNeutralGroundGarrisonCheckpoint";
import {EASY_NEUTRAL_GARRISON_INSIDE_TASK,validateEasyNeutralGarrisonParent} from "../OrdinaryEasyNeutralGarrisonCheckpoint";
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
    /** Only the actual ordinary entry child may explain an early reserved
     * target-cell footprint before the infiltrator's live tile changes. */
    hasStockSpyTargetReservation(actor:any,target:any,tile:any):boolean {
        return this.target===target && target.tile===tile && this.hasBoundGroundReservation(actor,tile);
    }
    /** Only called by the supported explicit first-entry parent. Other
     * building/boarding/AI inside tasks keep the unclassified descriptor. */
    capturePlayerGroundBoardingInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,PLAYER_BOARDING_INSIDE_TASK);
    }
    capturePlayerGarrisonInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,PLAYER_GARRISON_INSIDE_TASK);
    }
    capturePlayerNeutralGarrisonInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK);
    }
    captureEasyNeutralGarrisonInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,EASY_NEUTRAL_GARRISON_INSIDE_TASK);
    }
    capturePlayerEngineerInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,PLAYER_ENGINEER_INSIDE_TASK);
    }
    capturePlayerNeutralCaptureInside(actor:any,host:any):Record<string,unknown>|undefined{
        return this.captureExplicitInside(actor,host,PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK);
    }
    private captureExplicitInside(actor:any,host:any,type:string):Record<string,unknown>|undefined{
        if(this.constructor!==MoveInsideTask||this.target!==host)return undefined;
        const base=super.getDeterministicState();
        const captured=this.status===TaskStatus.NotStarted?base:this.captureBoundOrdinaryPath(base,actor);
        if(this.status!==TaskStatus.NotStarted&&captured.plainMoveState===undefined)return undefined;
        return {...captured,type,version:1,actor:actor.id,host:host.id};
    }
    static fromPlayerGroundBoardingInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player ground boarding inside parent");
        validatePlayerBoardingParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    static fromPlayerGarrisonInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player ground garrison inside parent");
        validatePlayerGarrisonParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    static fromPlayerNeutralGarrisonInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player neutral ground garrison inside parent");
        validatePlayerNeutralGarrisonParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    static fromEasyNeutralGarrisonInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid ordinary Easy neutral garrison inside parent");
        validateEasyNeutralGarrisonParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    static fromPlayerEngineerInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player engineer repair inside parent");
        validatePlayerEngineerParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    static fromPlayerNeutralCaptureInside(payload:any,context:TaskStateContext):MoveInsideTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host),parent=(context.checkpointOrders as any)?.tasks?.[0];
        if(!host||context.resolveObjectById?.(payload.actor)!==actor||parent?.children?.[0]!==payload)
            throw Error("Invalid player neutral capture inside parent");
        validatePlayerNeutralCaptureParent(parent,context,actor,host);
        return MoveInsideTask.restoreExplicitInside(payload,context,host);
    }
    private static restoreExplicitInside(payload:any,context:TaskStateContext,host:any):MoveInsideTask{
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

registerTaskStateFactory(PLAYER_GARRISON_INSIDE_TASK,MoveInsideTask.fromPlayerGarrisonInside);
registerTaskStateFactory(PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,MoveInsideTask.fromPlayerNeutralGarrisonInside);
registerTaskStateFactory(EASY_NEUTRAL_GARRISON_INSIDE_TASK,MoveInsideTask.fromEasyNeutralGarrisonInside);

registerTaskStateFactory(PLAYER_ENGINEER_INSIDE_TASK,MoveInsideTask.fromPlayerEngineerInside);

registerTaskStateFactory(PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK,MoveInsideTask.fromPlayerNeutralCaptureInside);
