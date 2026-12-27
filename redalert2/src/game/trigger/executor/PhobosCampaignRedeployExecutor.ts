import type {Game} from "@/game/Game";
import {TriggerExecutor} from "../TriggerExecutor";

export class PhobosCampaignRedeployExecutor extends TriggerExecutor {
    execute(context:Game):void {
        // Native Param3 != 0 is scenario-wide, independent of trigger house.
        // The bounded selected profile installs this state only in campaigns.
        context.phobosCampaignRedeploy?.applyOperand(this.action.params[2]);
    }
}
