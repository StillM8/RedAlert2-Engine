import { scriptVariableId } from "@/game/trigger/MissionVariableId";
import { TriggerExecutor } from '@/game/trigger/TriggerExecutor';
export class GlobalVariableExecutor extends TriggerExecutor {
    private value: boolean;
    private variableIdx: number | undefined;
    constructor(action: any, context: any, value: boolean) {
        super(action, context);
        this.value = value;
        this.variableIdx = scriptVariableId(action.params?.[1]);
    }
    execute(context: any): void {
        if (this.variableIdx !== undefined) context.triggers.toggleGlobalVariable(this.variableIdx, this.value);
    }
}
