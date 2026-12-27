import { hasAresSabotageCharge } from "@/game/gameobject/trait/AresSaboteurTrait";
import { GameSpeed } from "@/game/GameSpeed";
import { EnterObjectEvent } from "@/game/event/EnterObjectEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class PlantC4Task extends EnterBuildingTask {
    constructor(game: any, target: any, private readonly forceAttack = false) {
        super(game, target);
    }
    /** #169 B30: ordinary orders must not plant against a structure whose
     * actual house became friendly during the approach. Intentional force
     * orders and the existing bridge/cab-hut exception remain available. */
    private allowsTargetOwner(e: any): boolean {
        return this.game.rules?.npatchEdition !== "extended-169" ||
            this.forceAttack || !!this.target.cabHutTrait ||
            !this.game.areFriendly(e, this.target);
    }
    isAllowed(e: any): boolean {
        return (!this.target.isDestroyed && !hasAresSabotageCharge(this.target) &&
            !this.target.invulnerableTrait.isActive() && this.allowsTargetOwner(e));
    }
    onEnter(e: any): boolean {
        // EnterBuildingTask dispatches an entry event before calling this
        // hook; recheck the live house before the actual game effect.
        if (!this.allowsTargetOwner(e)) return false;
        const chargeTime = Math.floor(60 *
            this.game.rules.combatDamage.c4Delay *
            GameSpeed.BASE_TICKS_PER_SECOND);
        this.target.c4ChargeTrait.setCharge(chargeTime, {
            player: e.owner,
            obj: e,
        });
        this.game.events.dispatch(new EnterObjectEvent(this.target, e));
        return false;
    }
    getDeterministicState(): Record<string, unknown> {
        const state = super.getDeterministicState();
        // The active enter/return graph is still an unclassified task. Make
        // the new decision inputs visible in #169's live deterministic state
        // without changing old stock descriptors or claiming a restore codec.
        return this.game.rules?.npatchEdition === "extended-169"
            ? { ...state, kind: "npatch-plant-c4", targetId: this.target?.id, forceAttack: this.forceAttack }
            : state;
    }
    getTargetLinesConfig(e: any): {
        target: any;
        pathNodes: any[];
        isAttack: boolean;
    } {
        return { target: this.target, pathNodes: [], isAttack: true };
    }
}
