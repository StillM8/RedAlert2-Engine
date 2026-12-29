import { describe, expect, test } from "bun:test";
import {
    isSplitPartName,
    MAX_STORED_FILE_BYTES,
    orderedSplitParts,
    splitPartIndex,
    splitPartName,
    splitPartSourceName,
} from "@/content/largeContentFiles";

/**
 * The naming scheme for an archive that is too large for the browser to store
 * as one file.
 */
describe("Split content files", () => {
    test("a part is named after the file it belongs to", () => {
        expect(splitPartName("ra2.mix", 0)).toBe("ra2.mix.part000");
        expect(splitPartName("ra2.mix", 12)).toBe("ra2.mix.part012");
    });

    test("a part is recognised as a part", () => {
        expect(isSplitPartName("ra2.mix.part000")).toBe(true);
        expect(isSplitPartName("ra2.mix")).toBe(false);
        expect(isSplitPartName("part000")).toBe(false);
    });

    test("a part carries its index", () => {
        expect(splitPartIndex("ra2.mix.part007")).toBe(7);
        expect(splitPartIndex("ra2.mix")).toBeUndefined();
        expect(splitPartIndex("ra2.mix.partabc")).toBeUndefined();
    });

    test("the source file of a part is recovered", () => {
        expect(splitPartSourceName("ra2.mix.part003")).toBe("ra2.mix");
        expect(splitPartSourceName("ra2.mix")).toBe("ra2.mix");
    });

    test("the parts of a file are ordered by their index, not by their name", () => {
        const candidates = [
            "ra2.mix.part010",
            "ra2.mix.part002",
            "ra2.mix.part000",
            "other.mix.part001",
        ];
        expect(orderedSplitParts(candidates, "ra2.mix")).toEqual([
            "ra2.mix.part000",
            "ra2.mix.part002",
            "ra2.mix.part010",
        ]);
    });

    test("the part size stays inside what a browser will store", () => {
        // Chromium refuses a single file past roughly 400 MiB, so a part has
        // to be comfortably smaller than that.
        expect(MAX_STORED_FILE_BYTES).toBeLessThan(400 * 1024 * 1024);
        expect(MAX_STORED_FILE_BYTES).toBeGreaterThan(0);
    });
});
