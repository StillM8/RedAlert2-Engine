import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The superweapon effects' canonical state.
 *
 * The base effect's contract is that every subclass holding mutable tick
 * state must override `getHash`: an active effect whose internal phase or
 * timers differ between peers changes the future ticks, and the fingerprint
 * has to catch that.
 *
 * The contract is only as good as its enforcement, so this reads the
 * effects' sources and requires every one that owns mutable state to mix
 * its state into the hash.
 */
describe("the superweapon effects' canonical state", () => {
    const directory = resolve(import.meta.dir, "../../game/superweapon");

    test("every effect that owns mutable state mixes it into the hash", () => {
        const offenders: string[] = [];
        for (const name of readdirSync(directory)) {
            if (!name.endsWith(".ts") || name === "SuperWeaponEffect.ts") {
                continue;
            }
            const source = readFileSync(resolve(directory, name), "utf8");
            // The mutable fields the effect owns.
            const fields = [...source.matchAll(/^\s+private\s+(?!readonly)([a-zA-Z]+)\s*[=:]/gm)]
                .map((match) => match[1]);
            if (fields.length === 0) {
                continue;
            }
            if (!/getHash\(\)/.test(source)) {
                offenders.push(`${name}: ${fields.join(", ")}`);
                continue;
            }
            // The hash has to mix the field in, not merely exist.
            for (const field of fields) {
                if (!new RegExp(`getHash\\(\\)[\\s\\S]{0,600}this\\.${field}\\b`).test(source)) {
                    offenders.push(`${name}: ${field} is not mixed into the hash`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    test("the base effect says what a subclass has to do", () => {
        const source = readFileSync(resolve(directory, "SuperWeaponEffect.ts"), "utf8");
        expect(source).toContain("MUST override");
    });
});
