import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createRetailVfs } from "../../../../scripts/retail-content";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { getGameProfile } from "@/engine/GameProfile";
import { Rules } from "@/game/rules/Rules";
import { Art } from "@/game/art/Art";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";

/**
 * Live-content check against a user's own retail Red Alert 2 / Yuri's
 * Revenge installation.
 *
 * This is the guard for the project's core promise: the Ares compatibility
 * layer is ADDITIVE. Vanilla RA2 and vanilla YR must load and play exactly as
 * they do without any Ares data.
 *
 * The assertions below are deliberately about the VANILLA contract:
 *  - the retail rules build a complete model,
 *  - every retail object type resolves to rules AND to art,
 *  - the retail country catalog is intact,
 *  - and no Ares-only payload leaks into vanilla rules.
 *
 * The installation is READ-ONLY and is never copied or committed. When it is
 * absent the test skips rather than failing, so a clean checkout stays green.
 */
const RETAIL_INSTALL = process.env.RA2_RETAIL_DIR ?? "/mnt/misc/Games/Red Alerts/RA2 Cncnet";
const RETAIL_AVAILABLE = existsSync(join(RETAIL_INSTALL, "ra2.mix"));

/** Retail object types per engine type, read from the rules model. */
function resolvedTypes(rules: Rules): Map<ObjectType, string[]> {
    return new Map<ObjectType, string[]>([
        [ObjectType.Infantry, [...rules.infantryRules.keys()]],
        [ObjectType.Vehicle, [...rules.vehicleRules.keys()]],
        [ObjectType.Building, [...rules.buildingRules.keys()]],
        [ObjectType.Aircraft, [...rules.aircraftRules.keys()]],
    ]);
}

describe.skipIf(!RETAIL_AVAILABLE)("retail Red Alert 2 / Yuri's Revenge content", () => {
    test("the retail rules build a complete model", async () => {
        const { vfs, archives } = await createRetailVfs(RETAIL_INSTALL);
        expect(archives).toContain("ra2.mix");

        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rules.ini");
        expect(rulesIni).toBeDefined();
        const artIni = loader.loadEffectiveIni("art.ini");
        expect(artIni).toBeDefined();

        const rules = new Rules(rulesIni!.ini.clone());

        // The vanilla profile must not enable the Ares runtime.
        expect(getGameProfile("ra2").extensionRuntime).toBeUndefined();
        expect(getGameProfile("yr").extensionRuntime).toBeUndefined();

        // The retail object catalog must be present.
        const types = resolvedTypes(rules);
        expect(types.get(ObjectType.Infantry)!.length).toBeGreaterThan(10);
        expect(types.get(ObjectType.Vehicle)!.length).toBeGreaterThan(10);
        expect(types.get(ObjectType.Building)!.length).toBeGreaterThan(10);
        expect(types.get(ObjectType.Aircraft)!.length).toBeGreaterThan(0);

        // The retail country catalog must be intact: the Mods menu and the
        // lobby select by country.
        expect(rules.getMultiplayerCountries().length).toBeGreaterThan(2);
    }, 180_000);

    test("official multiplayer maps keep their real starts instead of entering campaign validation", async () => {
        const { vfs } = await createRetailVfs(RETAIL_INSTALL);
        for (const [filename, starts] of [["mp02t2.map", 2], ["mp03t4.map", 4]] as const) {
            const map = new MapFile(vfs.openFile(filename));
            expect(map.getSection("Basic")?.getBool("MultiplayerOnly")).toBe(true);
            expect(map.isCampaign).toBe(false);
            expect(map.startingLocations).toHaveLength(starts);
        }
    }, 180_000);

    test("every retail object type resolves to rules and to art", async () => {
        const { vfs } = await createRetailVfs(RETAIL_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rules.ini")!;
        const artIni = loader.loadEffectiveIni("art.ini")!;
        const rules = new Rules(rulesIni.ini.clone());
        const art = new Art(rules, artIni.ini, new IniFile() as any, { debug: () => { } });

        let checked = 0;
        for (const [type, names] of resolvedTypes(rules)) {
            for (const name of names) {
                expect(rules.hasObject(name, type)).toBe(true);
                expect(rules.getObject(name, type)).toBeDefined();
                checked++;
            }
        }
        expect(checked).toBeGreaterThan(100);

        // Retail art must resolve for every type the rules declare. A
        // vanilla game with missing art renders an empty battlefield.
        //
        // The retail rules ship a few deliberately art-less dummies that the
        // game never spawns (a weed sprite, a death dummy, a gap dummy).
        // They are authored that way, so they are excluded rather than
        // reported as gaps.
        const retailDummies = new Set(["WEEDGUY", "DeathDummy", "GADUMY"]);
        const missingArt: string[] = [];
        for (const [type, names] of resolvedTypes(rules)) {
            for (const name of names) {
                if (retailDummies.has(name)) continue;
                if (!art.hasObject(name, type)) missingArt.push(`${ObjectType[type]} ${name}`);
            }
        }
        expect(missingArt).toEqual([]);
    }, 180_000);

    test("no Ares-only payload leaks into vanilla rules", async () => {
        const { vfs } = await createRetailVfs(RETAIL_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rules.ini")!;
        const rules = new Rules(rulesIni.ini.clone());

        // The retail rules contain no Ares section, so the optional Ares
        // payloads must all be absent. If any of these were populated for
        // vanilla content, the Ares layer would be changing the original
        // game rather than extending it.
        for (const name of [...rules.infantryRules.keys(), ...rules.vehicleRules.keys()]) {
            const objectRules = rules.hasObject(name, ObjectType.Infantry)
                ? rules.getObject(name, ObjectType.Infantry)
                : rules.getObject(name, ObjectType.Vehicle);
            expect((objectRules as any).aresChronoshift).toBeUndefined();
            expect((objectRules as any).aresAttachEffect).toBeUndefined();
            expect((objectRules as any).aresUrbanCombat).toBeUndefined();
            expect((objectRules as any).aresBounty).toBeUndefined();
            expect((objectRules as any).aresChronoPrison).toBeUndefined();
        }

        // And the general rules carry no Ares enabler list.
        expect(rules.general.bountyEnablers).toEqual([]);

        // Every optional Ares payload must be absent from vanilla objects.
        // A payload full of default-false flags is still a payload: any
        // future code that tests `if (rules.aresChronoPrison)` would then
        // misfire on vanilla content, and the two would be
        // indistinguishable. Check every payload the engine can attach.
        const optionalPayloads = [
            "aresChronoshift",
            "aresAttachEffect",
            "aresUrbanCombat",
            "aresBounty",
            "aresChronoPrison",
            "aresVeterancy",
            "aresSpotlight",
            "aresInsignia",
            "aresDamageParticles",
            "aresCustomMissile",
        ];
        const leaking: string[] = [];
        for (const map of [rules.infantryRules, rules.vehicleRules, rules.buildingRules, rules.aircraftRules]) {
            for (const [name, objectRules] of map) {
                for (const payload of optionalPayloads) {
                    if ((objectRules as any)[payload] !== undefined) leaking.push(`${name}.${payload}`);
                }
            }
        }
        expect(leaking).toEqual([]);
    }, 180_000);
});
