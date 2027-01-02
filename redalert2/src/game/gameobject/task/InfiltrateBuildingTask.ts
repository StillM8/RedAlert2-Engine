import {stockTeamSpyWaypointTaskAllowed} from "./StockTeamSpyWaypointGuard";
import { Building, BuildStatus } from "@/game/gameobject/Building";
import { BuildingInfiltrationEvent } from "@/game/event/BuildingInfiltrationEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
import { applyAresSabotage, requestsAresSabotage, canAresSabotage } from "@/game/gameobject/trait/AresSaboteurTrait";
export class InfiltrateBuildingTask extends EnterBuildingTask {
    onTick(e:any):boolean {
        if(!stockTeamSpyWaypointTaskAllowed(this,e))this.cancel();
        return super.onTick(e);
    }
    isAllowed(e: any): boolean {
        if(!stockTeamSpyWaypointTaskAllowed(this,e))return false;
        if (requestsAresSabotage(e)) return canAresSabotage(e, this.target, this.game);
        return (e.rules.infiltrate &&
            this.target.rules.spyable &&
            !this.target.isDestroyed &&
            this.target.buildStatus !== BuildStatus.BuildDown &&
            !this.game.areFriendly(e, this.target));
    }
    onEnter(e: any): boolean | void {
        if(!stockTeamSpyWaypointTaskAllowed(this,e))return false;
        if (requestsAresSabotage(e)) {
            if (!applyAresSabotage(e, this.target, this.game)) return false;
            // EnterBuildingTask emitted EnterObject for the trigger. The
            // demolition is not an ordinary spy infiltration event.
            this.game.unspawnObject(e);
            return;
        }
        this.game.unspawnObject(e);
        e.agentTrait?.infiltrate(e, this.target, this.game);
        this.game.events.dispatch(new BuildingInfiltrationEvent(this.target, e));
    }
}
