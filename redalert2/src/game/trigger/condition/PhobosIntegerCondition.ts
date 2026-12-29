import type { Game } from "@/game/Game";
import { TriggerCondition } from "../TriggerCondition";

export class PhobosIntegerCondition extends TriggerCondition {
    check(context: Game): boolean {
        return context.triggers.phobosVariables?.matches(this.event.type,this.event.params) ?? false;
    }
}
