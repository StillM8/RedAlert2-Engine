import { EventType } from "./EventType";

export type AresSuperWeaponMessageStage =
    | "abort"
    | "insufficientFunds"
    | "cannotFire"
    | "impatient"
    | "selectTarget";

/**
 * Failure messages that do not have a corresponding vanilla event.  Keeping
 * these on the simulation event bus lets every presentation host render the
 * authored Ares label without teaching the simulation about UI or CSF data.
 *
 * The `impatient` and `selectTarget` stages are not failures: they are the
 * two lines a player hears while poking at a superweapon that is not ready
 * yet, and the prompt that asks where to strike.
 */
export class AresSuperWeaponMessageEvent {
    public readonly type: EventType;

    constructor(
        public readonly stage: AresSuperWeaponMessageStage,
        public readonly owner: any,
        public readonly rules: any,
        public readonly atTile?: any,
    ) {
        this.type = EventType.AresSuperWeaponMessage;
    }
}
