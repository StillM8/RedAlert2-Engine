import { Task } from "@/game/gameobject/task/system/Task";
import { Building, BuildStatus } from "@/game/gameobject/Building";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { resolveAresBuildingSellTime } from "@/extensions/ares/AresBuildingExtensions";
export class PackBuildingTask extends Task {
    private game: any;
    constructor(game: any) {
        super();
        this.game = game;
    }
    onTick(unit: any): boolean {
        if (unit.buildStatus !== BuildStatus.BuildDown && !unit.rules.wall) {
            unit.setBuildStatus(BuildStatus.BuildDown, this.game);
            // Antares `SellTime` overrides the sell duration of this building;
            // it falls back to the building's `BuildupTime` and then to the
            // global `[General]BuildupTime`.
            const sellTime = resolveAresBuildingSellTime(
                unit.rules as any,
                this.game.rules.general.buildupTime,
            );
            this.children.push(new WaitMinutesTask(sellTime));
            return false;
        }
        return true;
    }
}
