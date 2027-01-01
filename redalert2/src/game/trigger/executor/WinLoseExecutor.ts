import {stockYrTriggerOutcomeWitness} from "@/game/rules/YrStockTriggerOutcomePolicy";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";

export class WinLoseExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly outcome: "won" | "lost") {
        super(action, trigger);
    }

    execute(context: any): void {
        const witness=stockYrTriggerOutcomeWitness(context,this.action.params[1]);
        const player = witness?witness.target:resolveHousePlayer(context, this.action.params[1]);
        context.triggerOutcome = {
            outcome: this.outcome,
            player: player?.name,
            playerIndex: player ? context.getPlayerNumber?.(player) : undefined,
            ...(witness?{nativeHumanTypeMatch:witness.humanTypeMatch}:{}),
        };
        context.end();
    }
}
