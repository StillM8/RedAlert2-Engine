import { getEngineerBuildingAction, type EngineerBuildingAction } from "@/extensions/ares/AresMultiEngineer";
import { BuildingCaptureEvent } from "@/game/event/BuildingCaptureEvent";
import { Warhead } from "@/game/Warhead";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class CaptureBuildingTask extends EnterBuildingTask {
    private actionFor(engineer: any): EngineerBuildingAction {
        if (!engineer.rules.engineer || !this.target?.rules.capturable || this.game.areFriendly(engineer, this.target)) return { kind: "none" };
        return getEngineerBuildingAction(this.game, this.target);
    }
    isAllowed(engineer: any): boolean {
        return this.actionFor(engineer).kind !== "none";
    }
    onEnter(t: any): false | void {
        // Health and ownership can change after a move order or even in an
        // EnterObjectEvent handler. Failed entry moves the engineer back out.
        const action = this.actionFor(t);
        if (action.kind === "none") return false;
        this.game.unspawnObject(t);
        if (action.kind === "damage") {
            const c4 = this.game.rules.getWarhead(this.game.rules.combatDamage.c4Warhead);
            // Direct target damage retains attack/death attribution without
            // detonation radius, armor modifiers or a forced minimum HP.
            new Warhead(c4).inflictDamage(action.amount, this.target,
                { player: t.owner, obj: t, weapon: undefined } as any, this.game, false, { fixedAmount: true });
            return;
        }
        t.owner.buildingsCaptured++;
        const previousOwner = this.target.owner;
        this.game.changeObjectOwner(this.target, t.owner);
        // A conventional engineer capture establishes a new true owner. This
        // is distinct from Ares Bunker.Raidable's temporary garrison ownership.
        this.target.garrisonTrait?.setTrueOwner?.(t.owner);
        if (this.target.rules.factoryOwnersPermanent) {
            t.owner.production?.addPermanentFactoryOwnerPlans(this.target.initialFactoryOwnerId);
        }
        this.game.events.dispatch(new BuildingCaptureEvent(this.target, previousOwner));
    }
}
