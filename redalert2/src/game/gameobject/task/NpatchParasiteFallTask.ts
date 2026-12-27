import {Task} from "@/game/gameobject/task/system/Task";
import {Coords} from "@/game/Coords";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {DeathType} from "@/game/gameobject/common/DeathType";

/** Actual #169 B26 ejected, non-parachuting vehicle parasite falls to its
 * landing surface. This is not a surviving paradrop or a crash locomotor. */
export class NpatchParasiteFallTask extends Task {
    readonly deterministicType = "npatch-169-parasite-fall";
    constructor(private readonly game: any, private readonly rate: number) {
        super();
        this.setCancellable(false);
    }

    getDeterministicState(): Record<string, unknown> {
        return {...super.getDeterministicState(), rate: this.rate};
    }

    onTick(unit: any): boolean {
        const oldElevation = unit.tileElevation;
        const groundY = Coords.tileHeightToWorld(unit.tile.z);
        const nextY = Math.max(groundY, unit.position.worldPosition.y - this.rate);
        unit.position.setAbsoluteElevationWorld(nextY);
        unit.moveTrait.handleElevationChange(oldElevation, this.game);
        if (nextY > groundY) return false;
        // A fall from a doomed aircraft is fatal on contact. Do not invent
        // a gun, killer, extra damage event or surviving ground order.
        unit.zone = ZoneType.Ground;
        unit.deathType = DeathType.None;
        this.game.destroyObject(unit);
        return true;
    }
}
