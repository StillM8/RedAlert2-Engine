import { Task } from "@/game/gameobject/task/system/Task";
import { registerTaskStateFactory } from "@/game/gameobject/task/TaskStateRegistry";
import { applyNpatchGroundConversion } from "@/extensions/npatch/TrueConversion";
import { DeployNotAllowedEvent } from "@/game/event/DeployNotAllowedEvent";

/** The documented animation-free ground case is an atomic task. The
 * destination is entirely derived from the object and its edition's rules.
 */
export class NpatchTrueConversionTask extends Task {
    public readonly deterministicType = "npatch-true-conversion";
    constructor(private readonly game: any) { super(); }
    onTick(unit: any): boolean {
        if (!this.isCancelling() && !applyNpatchGroundConversion(this.game, unit)) {
            this.game.events.dispatch(new DeployNotAllowedEvent(unit));
        }
        return true;
    }
}

registerTaskStateFactory("npatch-true-conversion", (_payload, context) => {
    if (!context.game || context.game.rules?.npatchEdition !== "extended-169") {
        throw new Error("Cannot restore NPatch true conversion outside its selected edition");
    }
    return new NpatchTrueConversionTask(context.game);
});
