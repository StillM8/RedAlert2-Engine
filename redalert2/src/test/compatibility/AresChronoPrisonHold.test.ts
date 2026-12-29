import { describe, expect, test } from "bun:test";
import {
    aresAbductionHoldAccepts,
    aresAbductorHoldIsUsable,
    readAresAbductionHoldState,
    resolveAresAbductionDisposal,
    resolveAresAbductionOutcome,
} from "@/extensions/ares/AresChronoPrisonHold";
import { aresAbductionCaptures } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

function transport(
    capacity: number,
    occupied: number,
    sizeLimit = 3,
    passengers = 0,
): any {
    return {
        transportTrait: {
            units: new Array(passengers).fill({}),
            getMaxCapacity: () => capacity,
            getOccupiedCapacity: () => occupied,
        },
        rules: { sizeLimit },
    };
}

describe("Ares Chrono Prison hold state", () => {
    test("reads the hold capacity, occupancy and size limit of a transport", () => {
        const hold = readAresAbductionHoldState(transport(5, 2, 3, 1));
        expect(hold.capacity).toBe(5);
        expect(hold.occupied).toBe(2);
        expect(hold.available).toBe(3);
        expect(hold.sizeLimit).toBe(3);
        expect(hold.passengerCount).toBe(1);
    });

    test("a unit with no hold reports a zero capacity", () => {
        const hold = readAresAbductionHoldState({ rules: { sizeLimit: 3 } });
        expect(hold.capacity).toBe(0);
        expect(hold.available).toBe(0);
        expect(aresAbductionHoldAccepts(hold, 1)).toBe(false);
    });

    test("a victim larger than the size limit does not fit", () => {
        const hold = readAresAbductionHoldState(transport(10, 0, 2));
        expect(aresAbductionHoldAccepts(hold, 2)).toBe(true);
        expect(aresAbductionHoldAccepts(hold, 3)).toBe(false);
        expect(resolveAresAbductionDisposal(hold, 3)).toBe("too-large");
    });

    test("a full hold turns the abduction into a plain kill", () => {
        const hold = readAresAbductionHoldState(transport(4, 4, 3));
        expect(hold.available).toBe(0);
        expect(aresAbductionHoldAccepts(hold, 1)).toBe(false);
        expect(resolveAresAbductionDisposal(hold, 1)).toBe("hold-full");
    });

    test("the disposal decision names every outcome", () => {
        expect(resolveAresAbductionDisposal(readAresAbductionHoldState(transport(4, 0, 3)), 1)).toBe("abducted");
        expect(resolveAresAbductionDisposal(readAresAbductionHoldState(transport(4, 0, 3)), 9)).toBe("too-large");
        expect(resolveAresAbductionDisposal(readAresAbductionHoldState(transport(4, 4, 3)), 1)).toBe("hold-full");
        expect(resolveAresAbductionDisposal(readAresAbductionHoldState({}), 1)).toBe("no-hold");
    });

    test("the outcome distinguishes a capture from a kill", () => {
        const roomy = resolveAresAbductionOutcome(transport(6, 0, 3), 2, true);
        expect(roomy.captures).toBe(true);
        expect(roomy.disposal).toBe("abducted");
        expect(roomy.availableCapacity).toBe(6);

        const full = resolveAresAbductionOutcome(transport(6, 6, 3), 2, true);
        expect(full.captures).toBe(false);
        expect(full.disposal).toBe("hold-full");

        const tooBig = resolveAresAbductionOutcome(transport(6, 0, 1), 2, true);
        expect(tooBig.captures).toBe(false);
        expect(tooBig.disposal).toBe("too-large");
    });

    test("an ineligible target is never captured even with room in the hold", () => {
        const outcome = resolveAresAbductionOutcome(transport(6, 0, 3), 1, false);
        expect(outcome.captures).toBe(false);
    });

    test("the bot stops preferring abduction once the hold is full", () => {
        const weapon = { abductor: true };
        expect(aresAbductorHoldIsUsable(weapon, transport(6, 0, 3))).toBe(true);
        expect(aresAbductorHoldIsUsable(weapon, transport(6, 6, 3))).toBe(false);
        expect(aresAbductorHoldIsUsable(weapon, { rules: { sizeLimit: 3 } })).toBe(false);
        expect(aresAbductorHoldIsUsable(null, transport(6, 0, 3))).toBe(false);
    });

    test("the AI only pays the prisoner bonus when the shot really captures", () => {
        const target: any = { rules: { size: 2 } };
        const roomy: any = {
            abductionHold: { capacity: 6, occupied: 0, available: 6, sizeLimit: 3 },
        };
        const full: any = {
            abductionHold: { capacity: 6, occupied: 6, available: 0, sizeLimit: 3 },
        };
        const noHold: any = {};

        expect(aresAbductionCaptures(roomy, target)).toBe(true);
        expect(aresAbductionCaptures(full, target)).toBe(false);
        // Without a hold snapshot the bot cannot tell, so it keeps the
        // runtime's own decision.
        expect(aresAbductionCaptures(noHold, target)).toBe(true);
    });
});
