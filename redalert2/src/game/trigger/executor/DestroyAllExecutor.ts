import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";

// Scripted house loss is uncredited: the selected owner is not an attacker.
export class DestroyAllExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (!object.isDestroyed && !object.isDisposed) {
                context.destroyObject(object, undefined, true);
            }
        }
    }
}
