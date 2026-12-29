import { describe, expect, test } from "bun:test";
import { parseCnCNetStatus } from "@/network/cncnet/CnCNetStatusClient";

/**
 * The C&C Net status service.
 *
 * The service reports how many players are online and how many of them are
 * playing each game.
 */
describe("the C&C Net status", () => {
    test("the counts are read from the service's answer", () => {
        const status = parseCnCNetStatus(
            '{"cncnet5":800,"cncnet5_yr":332,"cncnet5_mo":297,"total":800}',
        );
        expect(status.total).toBe(800);
        expect(status.games.cncnet5).toBe(800);
        expect(status.games.cncnet5_yr).toBe(332);
        expect(status.games.cncnet5_mo).toBe(297);
    });

    test("an answer that is not JSON is reported", () => {
        expect(() => parseCnCNetStatus("not json")).toThrow();
    });

    test("a count that is not a number is skipped", () => {
        const status = parseCnCNetStatus('{"cncnet5":12,"broken":"x","total":12}');
        expect(status.total).toBe(12);
        expect(status.games.cncnet5).toBe(12);
        expect(status.games.broken).toBeUndefined();
    });

    test("an answer with no counts is read as empty", () => {
        const status = parseCnCNetStatus("{}");
        expect(status.total).toBe(0);
        expect(Object.keys(status.games).length).toBe(0);
    });
});
