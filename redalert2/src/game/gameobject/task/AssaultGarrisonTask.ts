import { EnterBuildingTask } from "./EnterBuildingTask";

/** Separate nonoccupier assault approach: the actor does not become a
 * garrison member, and eligibility is checked again at contact. */
export class AssaultGarrisonTask extends EnterBuildingTask {
    protected isAllowed(unit: any): boolean {
        return this.target.garrisonTrait?.canAssaultOccupants(unit, this.game) === true;
    }
    protected onEnter(unit: any): boolean {
        this.target.garrisonTrait?.assaultOccupants(unit, this.game);
        // Use the existing legal return-outside movement path, not a
        // fabricated garrison transfer or a native scatter claim.
        return false;
    }
    getDeterministicState(): Record<string, unknown> {
        // EnterBuildingTask's approach/return phase is not yet restorable.
        // Keep its unclassified marker (strict restore refuses it) but make
        // this active assault's kind and target visible in its live hash.
        return { ...super.getDeterministicState(), kind: "ares-assault-garrison", targetId: this.target?.id };
    }
}
