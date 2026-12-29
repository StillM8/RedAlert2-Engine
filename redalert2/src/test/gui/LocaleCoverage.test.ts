import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The shipped JSON locale is the application's string floor: the runtime is
 * CSF-free at runtime (the `strip-retail-string-tables` Vite plugin removes
 * general.csf / generalmd.csf from dist/), so `public/res/locale/*.json` is
 * the ONLY text source a player sees before importing their own game files.
 *
 * If a production key is missing there, the UI falls back to echoing the raw
 * key name (see Strings.get(), which warns and returns the requested name),
 * which is a user-visible regression. This test locks that floor down:
 *
 *   1. every statically-referenced production string key exists in en-US.json
 *   2. en-US.json and zh-CN.json carry the same key set, so the two shipped
 *      locales can never silently drift apart
 *   3. the dynamic key families (TXT_LOB_1..8, Tip:Tab1..4) are present, even
 *      though they are built by string concatenation and therefore cannot be
 *      found by the static scan
 *
 * The scan deliberately matches ONLY `strings.get(` / `strings?.get(` /
 * `strings!.get(`. A naive `.get(` regex would also match Map.get(...),
 * Config.get(...), translator.get(...) and friends, producing false
 * positives for keys that are not string-table keys at all.
 */

/** Locate the `redalert2/` project root from this test file's location. */
function findProjectRoot(): string {
    // src/test/gui/LocaleCoverage.test.ts -> src/test/gui -> src/test -> src -> redalert2
    let dir = dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 8; i++) {
        if (existsDirectory(join(dir, "public", "res", "locale"))) {
            return dir;
        }
        const parent = dirname(dir);
        if (parent === dir) {
            break;
        }
        dir = parent;
    }
    throw new Error("Unable to locate the redalert2 project root (public/res/locale not found)");
}

function existsDirectory(path: string): boolean {
    try {
        return statSync(path).isDirectory();
    }
    catch {
        return false;
    }
}

const PROJECT_ROOT = findProjectRoot();
const SRC_ROOT = join(PROJECT_ROOT, "src");
const LOCALE_ROOT = join(PROJECT_ROOT, "public", "res", "locale");

const SOURCE_EXTENSIONS = [".ts", ".tsx"];

/** Recursively collect every production source file, skipping src/test/. */
function collectSourceFiles(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            // Tests may reference keys that only exist for test purposes, and
            // the shipped locale is a production artifact: exclude them.
            if (entry.name === "test") {
                continue;
            }
            collectSourceFiles(full, out);
        }
        else if (SOURCE_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
            out.push(full);
        }
    }
    return out;
}

/**
 * Match the string-table accessor only.  `strings!.get(` (non-null assertion)
 * and `strings?.get(` (optional chaining) are both real call sites.
 */
const STRING_ACCESSOR = /strings\s*[?!]?\s*\.\s*get\s*\(\s*(['"])([^'"]+)\1/g;

/**
 * Collect every statically-referenced string key.
 *
 * Only string literals are collected: a call such as
 * `strings.get("TXT_LOB_" + (lobbyNum + 1))` is dynamic and is handled by the
 * dynamic-family assertions below. The literal prefix of such a call is
 * still collected (it is a valid prefix), which is harmless because the
 * dynamic families are covered explicitly.
 */
function collectProductionKeys(): Set<string> {
    const keys = new Set<string>();
    for (const file of collectSourceFiles(SRC_ROOT)) {
        const source = readFileSync(file, "utf8");
        STRING_ACCESSOR.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = STRING_ACCESSOR.exec(source)) !== null) {
            keys.add(match[2]);
        }
    }
    return keys;
}

function loadLocale(fileName: string): Record<string, string> {
    const path = join(LOCALE_ROOT, fileName);
    return JSON.parse(readFileSync(path, "utf8"));
}

/** The Strings class normalizes keys with toLocaleLowerCase('en-US'). */
function normalizeKey(key: string): string {
    return key.toLocaleLowerCase("en-US");
}

const productionKeys = collectProductionKeys();
const enLocale = loadLocale("en-US.json");
const zhLocale = loadLocale("zh-CN.json");

const enKeys = new Set(Object.keys(enLocale).map(normalizeKey));
const zhKeys = new Set(Object.keys(zhLocale).map(normalizeKey));

describe("locale coverage", () => {
    test("the production source scan finds the expected key families", () => {
        // A guard against the scan silently matching nothing (e.g. a regex
        // that stopped compiling against the current source style).
        expect(productionKeys.size).toBeGreaterThan(400);
        expect(productionKeys.has("GUI:Options")).toBe(true);
        expect(productionKeys.has("ts:disclaimer")).toBe(true);
    });

    test("every statically-referenced production key exists in en-US.json", () => {
        const missing: string[] = [];
        for (const key of productionKeys) {
            if (!enKeys.has(normalizeKey(key))) {
                missing.push(key);
            }
        }
        expect(missing.sort()).toEqual([]);
    });

    test("en-US.json and zh-CN.json carry the same key set", () => {
        const onlyInEn = [...enKeys].filter((key) => !zhKeys.has(key)).sort();
        const onlyInZh = [...zhKeys].filter((key) => !enKeys.has(key)).sort();
        expect({ onlyInEn, onlyInZh }).toEqual({ onlyInEn: [], onlyInZh: [] });
    });

    test("the dynamic lobby channel family TXT_LOB_1..TXT_LOB_8 is present", () => {
        for (let i = 1; i <= 8; i++) {
            const key = `TXT_LOB_${i}`;
            expect(enKeys.has(normalizeKey(key))).toBe(true);
            expect(zhKeys.has(normalizeKey(key))).toBe(true);
            expect(enLocale[key] ?? Object.entries(enLocale).find(
                ([k]) => normalizeKey(k) === normalizeKey(key))?.[1]).toBeTruthy();
        }
    });

    test("the dynamic sidebar tab family Tip:Tab1..Tip:Tab4 is present", () => {
        for (let i = 1; i <= 4; i++) {
            const key = `Tip:Tab${i}`;
            expect(enKeys.has(normalizeKey(key))).toBe(true);
            expect(zhKeys.has(normalizeKey(key))).toBe(true);
            expect(enLocale[key] ?? Object.entries(enLocale).find(
                ([k]) => normalizeKey(k) === normalizeKey(key))?.[1]).toBeTruthy();
        }
    });

    test("no shipped locale value is empty", () => {
        const empty: string[] = [];
        for (const [key, value] of Object.entries(enLocale)) {
            if (typeof value !== "string" || value.trim() === "") {
                empty.push(`en-US:${key}`);
            }
        }
        for (const [key, value] of Object.entries(zhLocale)) {
            if (typeof value !== "string" || value.trim() === "") {
                empty.push(`zh-CN:${key}`);
            }
        }
        expect(empty.sort()).toEqual([]);
    });

    test("the locale files are located next to the project root, not by accident", () => {
        expect(PROJECT_ROOT.endsWith("redalert2")).toBe(true);
        expect(resolve(LOCALE_ROOT)).toContain(join("redalert2", "public", "res", "locale"));
    });
});
