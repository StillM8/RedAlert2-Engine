import { Coords } from "@/game/Coords";
import { Vector3 } from "@/game/math/Vector3";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { Task } from "@/game/gameobject/task/system/Task";
import type { AresFallRateRules } from "@/extensions/ares/AresTechnoUnitRules";
import { isAresBombType } from "@/extensions/ares/AresTechnoUnitRules";
export class ParadropTask extends Task {
    private game: any;
    constructor(game: any) {
        super();
        this.game = game;
    }
    /**
     * Antares `FallRate.*` (src/Misc/Locomotors.cpp, ObjectClass_Update_MaxFallRate):
     *
     *  - `FallRate.Parachute` / `FallRate.NoParachute` are the per-frame fall
     *    speeds while the parachute animation runs and after it has finished.
     *  - `FallRate.ParachuteMax` / `FallRate.NoParachuteMax` override the
     *    global `ParachuteMaxFallRate` / `NoParachuteMaxFallRate` caps.
     *
     * Without those keys the retail global values apply unchanged.
     */
    private resolveFallRate(e: any): { rate: number; maxRate: number } {
        const general = this.game.rules.general;
        const rules: AresFallRateRules | undefined = e.rules?.aresUnit?.fallRate;
        const parachuted = e.parachuteAnimationFinished !== true;
        const globalMax = Math.abs(parachuted
            ? general.parachuteMaxFallRate
            : general.noParachuteMaxFallRate);
        if (!rules) {
            return { rate: globalMax, maxRate: globalMax };
        }
        const authoredMax = parachuted ? rules.parachuteMax : rules.noParachuteMax;
        const maxRate = authoredMax !== undefined
            ? Math.abs(authoredMax)
            : globalMax;
        const rate = Math.abs(parachuted ? rules.parachute : rules.noParachute);
        return { rate: rate > 0 ? rate : maxRate, maxRate };
    }
    onTick(e: any): boolean {
        const { rate: fallRate, maxRate } = this.resolveFallRate(e);
        const bridge = e.tile.onBridgeLandType
            ? this.game.map.tileOccupation.getBridgeOnTile(e.tile)
            : undefined;
        const bridgeElevation = bridge?.tileElevation ?? 0;
        const bridgeHeight = Coords.tileHeightToWorld(bridgeElevation);
        const currentElevation = e.tileElevation;
        const currentHeight = Coords.tileHeightToWorld(currentElevation);
        if (bridgeHeight < Math.max(bridgeHeight, currentHeight - fallRate)) {
            e.position.moveByLeptons3(new Vector3(0, -fallRate, 0));
            e.moveTrait.handleElevationChange(currentElevation, this.game);
            return false;
        }
        e.position.tileElevation = bridgeElevation;
        e.onBridge = !!bridge;
        e.zone = this.game.map.getTileZone(e.tile, !e.onBridge);
        if (e.isInfantry?.() === true) {
            e.stance = StanceType.None;
        }
        // Antares `IsBomb`: a unit flagged as a bomb detonates when it
        // reaches the ground.
        if (isAresBombType(e.rules)) {
            this.game.destroyObject(e, undefined, true);
            return true;
        }
        if (!this.game.map.terrain.getPassableSpeed(e.tile, e.rules.speedType, e.isInfantry?.() === true, e.onBridge)) {
            if (e.isInfantry?.() === true) {
                e.infDeathType = InfDeathType.None;
            }
            this.game.destroyObject(e, undefined, true);
        }
        return true;
    }
}
