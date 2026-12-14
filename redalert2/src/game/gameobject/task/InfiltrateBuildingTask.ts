import { Building, BuildStatus } from "@/game/gameobject/Building";
import { BuildingInfiltrationEvent } from "@/game/event/BuildingInfiltrationEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
import { applyAresSabotage, isAresBuildingSabotagable } from "@/game/gameobject/trait/AresSaboteurTrait";
export class InfiltrateBuildingTask extends EnterBuildingTask {
    isAllowed(e: any): boolean {
        return (e.rules.infiltrate &&
            this.target.rules.spyable &&
            !this.target.isDestroyed &&
            this.target.buildStatus !== BuildStatus.BuildDown &&
            !this.game.areFriendly(e, this.target));
    }
    /**
     * Antares sabotage: an infantry with `Saboteur=yes` sabotages the
     * building instead of spying on it.
     */
    isSabotageAllowed(e: any): boolean {
        return !!e?.rules?.saboteur && isAresBuildingSabotagable(this.target.rules);
    }
    onEnter(e: any): void {
        this.game.unspawnObject(e);
        if (this.isSabotageAllowed(e)) {
            applyAresSabotage(e, this.target, this.game);
            this.game.events.dispatch(new BuildingInfiltrationEvent(this.target, e));
            return;
        }
        e.agentTrait?.infiltrate(e, this.target, this.game);
        this.game.events.dispatch(new BuildingInfiltrationEvent(this.target, e));
    }
}
