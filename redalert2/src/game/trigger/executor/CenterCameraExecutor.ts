import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { TriggerCameraToEvent } from "@/game/event/TriggerRetailActionEvents";

/**
 * Move Camera To Waypoint (retail id 48).
 *
 * The camera moves to a waypoint. The waypoint id is the last parameter for
 * this action, which is where retail puts it.
 */
export class CenterCameraExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            return;
        }
        context.events.dispatch(new TriggerCameraToEvent(tile, Number(this.action.params[1])));
    }
}
