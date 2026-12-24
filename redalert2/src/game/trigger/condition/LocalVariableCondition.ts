import { scriptVariableId } from "@/game/trigger/MissionVariableId";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

export class LocalVariableCondition extends TriggerCondition {
    private readonly variableIndex: number | undefined;

    constructor(event: any, trigger: any, private readonly expected: boolean) {
        super(event, trigger);
        this.blocking = true;
        this.variableIndex = scriptVariableId(event.params?.[1]);
    }

    check(context: any, events: any[]): boolean {
        return this.variableIndex !== undefined && context.triggers.getLocalVariable(this.variableIndex) === this.expected;
    }
}
