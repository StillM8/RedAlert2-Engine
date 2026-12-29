import { describe, expect, test } from "bun:test";
import {
    resolveAiTeamDecisions,
    resolveAiTeamDecisionsOf,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTeamDecisions";

/**
 * The retail team keys that decide what a team does.
 *
 * The `TeamType.Whiner` makes a team member invoke the AI's base-attacked
 * response, so it turns back to defend rather than staying with its squad.
 */
describe("the retail team decisions", () => {
    test("a whiner turns back to defend the base", () => {
        const decisions = resolveAiTeamDecisions({ whiner: true });
        expect(decisions.whines).toBe(true);
    });

    test("a team that is not a whiner does not turn back", () => {
        const decisions = resolveAiTeamDecisions({});
        expect(decisions.whines).toBe(false);
    });

    test("the team type carries the whiner key through", () => {
        const teamType = { id: "MYTEAM", whiner: true } as any;
        expect(resolveAiTeamDecisionsOf(teamType).whines).toBe(true);
    });

    test("a team that complains about the player does so", () => {
        // The retail TeamType.Annoyance makes the team complain instead of
        // pressing the attack.
        const decisions = resolveAiTeamDecisions({ annoyance: true });
        expect(decisions.complains).toBe(true);
    });

    test("a team that is not annoyed does not complain", () => {
        const decisions = resolveAiTeamDecisions({});
        expect(decisions.complains).toBe(false);
        expect(decisions.complainsAboutOrders).toBe(false);
    });

    test("a team the trigger database does not know keeps the ordinary decisions", () => {
        const decisions = resolveAiTeamDecisionsOf(null);
        expect(decisions.whines).toBe(false);
        expect(decisions.takesVehicles).toBe(false);
        expect(decisions.garrisonsStructure).toBe(false);
    });
});
