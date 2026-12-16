import { describe, expect, test } from "bun:test";
import {
    aiTeamIsUsable,
    resolveAiTeamDecisions,
    resolveAiTeamDecisionsOf,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTeamDecisions";

/**
 * The retail team keys that the bot had parsed but not acted on.
 *
 * The keys were parsed and carried, but nothing acted on them, so a team
 * authored with them behaved exactly like any other.
 */
describe("the retail team keys", () => {
    test("a team that authors none of the keys keeps the ordinary decisions", () => {
        const decisions = resolveAiTeamDecisions({});
        expect(decisions.mayBeLoaded).toBe(false);
        expect(decisions.requiresFullStrength).toBe(false);
        expect(decisions.createdAutomatically).toBe(false);
        expect(decisions.builtInAdvance).toBe(false);
        expect(decisions.arrivesByDropPod).toBe(false);
        expect(decisions.requestsReinforcements).toBe(false);
        expect(decisions.complains).toBe(false);
        expect(decisions.complainsAboutOrders).toBe(false);
    });

    test("each key leads to its own decision", () => {
        expect(resolveAiTeamDecisions({ loadable: true }).mayBeLoaded).toBe(true);
        expect(resolveAiTeamDecisions({ full: true }).requiresFullStrength).toBe(true);
        expect(resolveAiTeamDecisions({ autocreate: true }).createdAutomatically).toBe(true);
        expect(resolveAiTeamDecisions({ prebuild: true }).builtInAdvance).toBe(true);
        expect(resolveAiTeamDecisions({ droppod: true }).arrivesByDropPod).toBe(true);
        expect(resolveAiTeamDecisions({ reinforce: true }).requestsReinforcements).toBe(true);
        expect(resolveAiTeamDecisions({ annoyance: true }).complains).toBe(true);
        expect(resolveAiTeamDecisions({ whiner: true }).complainsAboutOrders).toBe(true);
    });

    test("one key does not affect the others", () => {
        const decisions = resolveAiTeamDecisions({ loadable: true });
        expect(decisions.mayBeLoaded).toBe(true);
        expect(decisions.requiresFullStrength).toBe(false);
        expect(decisions.builtInAdvance).toBe(false);
    });

    test("a team that is only used at full strength is withheld when the player is behind", () => {
        const teamType = { full: true } as any;
        expect(aiTeamIsUsable(teamType, true)).toBe(true);
        expect(aiTeamIsUsable(teamType, false)).toBe(false);
    });

    test("an ordinary team is used whatever the player's strength", () => {
        const teamType = {} as any;
        expect(aiTeamIsUsable(teamType, true)).toBe(true);
        expect(aiTeamIsUsable(teamType, false)).toBe(true);
    });

    test("a team the trigger database does not know yields the ordinary decisions", () => {
        const decisions = resolveAiTeamDecisionsOf(null);
        expect(decisions.mayBeLoaded).toBe(false);
        expect(decisions.builtInAdvance).toBe(false);
    });

    test("an authored team yields its own decisions", () => {
        const teamType = { loadable: true, prebuild: true } as any;
        const decisions = resolveAiTeamDecisionsOf(teamType);
        expect(decisions.mayBeLoaded).toBe(true);
        expect(decisions.builtInAdvance).toBe(true);
        expect(decisions.requiresFullStrength).toBe(false);
    });
});
