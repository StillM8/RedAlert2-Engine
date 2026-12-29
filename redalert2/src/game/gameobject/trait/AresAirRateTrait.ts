import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { GameObject } from "@/game/gameobject/GameObject";
import { World } from "@/game/World";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { getAresAirRate } from "@/extensions/ares/AresTechnoUnitRules";

/**
 * Antares 3.0p1 `AirRate` TechnoType key.
 *
 * Antares' src/Ext/Techno/Hooks.cpp advances the unit's animation while it
 * is airborne only every `AirRate` frames:
 *
 *     if(pExt->AirRate && pThis->GetHeight() > 0) {
 *         return (Unsorted::CurrentFrame % pExt->AirRate) ? NoChange : Advance;
 *     }
 *
 * The engine keeps the airborne animation frame in the simulation so the
 * result is identical on every lockstep peer. The trait owns the frame
 * counter and exposes it to the renderer.
 */
export class AresAirRateTrait {
    private gameObject: GameObject;
    private airRate: number;
    /** Current animation frame of the airborne unit. */
    private frame: number = 0;
    /** Whether the frame advanced on the most recent tick. */
    private advanced: boolean = true;
    constructor(gameObject: GameObject) {
        this.gameObject = gameObject;
        this.airRate = getAresAirRate(gameObject.rules) ?? 0;
    }
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        if (this.airRate <= 0) {
            this.advanced = true;
            return;
        }
        // Antares only advances the animation while the unit is airborne.
        if (!this.isAirborne(gameObject)) {
            this.advanced = false;
            return;
        }
        if (world.currentTick % this.airRate === 0) {
            this.frame++;
            this.advanced = true;
        }
        else {
            this.advanced = false;
        }
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * The airborne animation frame is part of the simulation, so two clients
     * that disagree about it show different frames.
     */
    getHash(): number {
        return fnv32aStrings([
            "AresAirRateTrait",
            this.airRate,
            this.frame,
            this.advanced ? 1 : 0,
        ]);
    }
    /** The current airborne animation frame. */
    getFrame(): number {
        return this.frame;
    }
    /**
     * Whether the animation frame advanced during the last tick. The
     * renderer uses this to skip redundant work.
     */
    didAdvance(): boolean {
        return this.advanced;
    }
    private isAirborne(gameObject: GameObject): boolean {
        return (gameObject as any).zone === ZoneType.Air;
    }
}
