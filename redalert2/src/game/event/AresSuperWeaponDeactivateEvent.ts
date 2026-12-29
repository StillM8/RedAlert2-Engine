import { EventType } from "./EventType";

/** Emitted when an active Ares charge-drain superweapon is shut down. */
export class AresSuperWeaponDeactivateEvent {
    public readonly type = EventType.AresSuperWeaponDeactivate;

    constructor(
        public readonly name: string,
        public readonly rules: any,
        public readonly owner: any,
    ) {}
}
