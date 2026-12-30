import { Task } from "@/game/gameobject/task/system/Task";
import { registerTaskStateFactory } from "@/game/gameobject/task/TaskStateRegistry";
import { applyNpatchGroundConversion, npatchGroundConversionFacing, resolveNpatchGroundConversion } from "@/extensions/npatch/TrueConversion";
import { DeployNotAllowedEvent } from "@/game/event/DeployNotAllowedEvent";
import { FacingUtil } from "@/game/gameobject/unit/FacingUtil";

/** The animation-free ordinary ground conversion remains atomic once facing
 * is satisfied. Explicit selected-unmixed facings turn via the existing
 * degree-based increment; the root stays cancellable and revalidates before
 * each increment. No extra unclassified child or mutable task payload. */
export class NpatchTrueConversionTask extends Task {
    public readonly deterministicType = "npatch-true-conversion";
    constructor(private readonly game: any) { super(); }
    onTick(unit: any): boolean {
        const facing = npatchGroundConversionFacing(this.game, unit);
        if (this.isCancelling()) {
            if (typeof facing === "number") unit.spinVelocity = 0;
            return true;
        }
        if (typeof facing === "number") {
            if (!resolveNpatchGroundConversion(this.game, unit)) {
                unit.spinVelocity = 0;
                this.game.events.dispatch(new DeployNotAllowedEvent(unit));
                return true;
            }
            if (unit.direction !== facing) {
                const next = FacingUtil.tick(unit.direction, facing, unit.rules.rot);
                unit.direction = next.facing;
                unit.spinVelocity = next.delta;
                return false;
            }
            unit.spinVelocity = 0;
        }
        if (!applyNpatchGroundConversion(this.game, unit)) this.game.events.dispatch(new DeployNotAllowedEvent(unit));
        return true;
    }
}

registerTaskStateFactory("npatch-true-conversion", (_payload, context) => {
    if (!context.game || context.game.rules?.npatchEdition !== "extended-169") {
        throw new Error("Cannot restore NPatch true conversion outside its selected edition");
    }
    return new NpatchTrueConversionTask(context.game);
});
