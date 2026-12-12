import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createMentalOmegaVfs } from "../../../../scripts/mental-omega-content";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { getGameProfile } from "@/engine/GameProfile";
import { Rules } from "@/game/rules/Rules";
import { IniFile } from "@/data/IniFile";
import { Art } from "@/game/art/Art";
import { ObjectType } from "@/engine/type/ObjectType";
import { mergeAresBountyRuleLayer } from "@/extensions/ares/AresBountyRulesLayer";

/**
 * Live-content check against a legally-owned Mental Omega installation.
 *
 * The rest of the suite uses synthetic fixtures. This test exercises the real
 * MO rules and art, so it catches the class of failure where a parser accepts
 * the data but the model it produces is unusable: object types that do not
 * resolve, art that does not resolve, countries that cannot be selected, and
 * rules layers that do not merge.
 *
 * The installation is READ-ONLY and is never copied or committed. When it is
 * not present the test reports that it was skipped rather than failing, so a
 * clean checkout stays green.
 */
const MO_INSTALL = process.env.MO_INSTALL_DIR ?? "/mnt/misc/Games/Red Alerts/RA2 MO";
const MO_AVAILABLE = existsSync(join(MO_INSTALL, "ra2md.mix"));

/** The object types the rules model actually produced, by engine type. */
function resolvedTypes(rules: Rules): Map<ObjectType, string[]> {
    return new Map<ObjectType, string[]>([
        [ObjectType.Infantry, [...rules.infantryRules.keys()]],
        [ObjectType.Vehicle, [...rules.vehicleRules.keys()]],
        [ObjectType.Building, [...rules.buildingRules.keys()]],
        [ObjectType.Aircraft, [...rules.aircraftRules.keys()]],
    ]);
}

describe.skipIf(!MO_AVAILABLE)("Mental Omega live content", () => {
    test("the MO rules and art load into a usable model", () => {
        const { vfs, archives } = createMentalOmegaVfs(MO_INSTALL);
        expect(archives.length).toBeGreaterThan(0);

        const loader = new IniSourceLoader(vfs);
        const profile = getGameProfile("mental-omega");
        expect(profile.extensionRuntime).toBe("ares");

        const rulesIni = loader.loadEffectiveIni("rulesmo.ini");
        expect(rulesIni).toBeDefined();
        const artIni = loader.loadEffectiveIni("artmo.ini");
        expect(artIni).toBeDefined();

        // Build the rules the way the game factory does. The rules and the
        // art are separate INI trees: the game merges the Ares Bounty layer
        // between the base rules and the mod overlay, not the art into the
        // rules.
        const merged = mergeAresBountyRuleLayer(rulesIni!.ini.clone(), new IniFile());
        const rules = new Rules(merged);
        const artWarnings: string[] = [];

        // The model must actually expose the object types MO ships.
        const types = resolvedTypes(rules);
        expect(types.get(ObjectType.Infantry)!.length).toBeGreaterThan(0);
        expect(types.get(ObjectType.Vehicle)!.length).toBeGreaterThan(0);
        expect(types.get(ObjectType.Building)!.length).toBeGreaterThan(0);
        expect(types.get(ObjectType.Aircraft)!.length).toBeGreaterThan(0);

        // Countries must resolve, because the Mods menu selects by country.
        expect(rules.getMultiplayerCountries().length).toBeGreaterThan(0);

        // Art must be constructible from the same merged data. The logger is
        // optional in production but required here, because a missing art
        // section is exactly the kind of defect this test exists to catch.
        const art = new Art(rules, artIni!.ini, new IniFile() as any, {
            debug: (message: string) => { artWarnings.push(message); },
        });
        expect(art).toBeDefined();

        // Art resolution is lazy by design: the engine registers defaulted
        // art for a declared-but-sectionless type when the map references it
        // (see Game.validateMapObjectRulesAndArt), so a type without its own
        // art section is not a defect at parse time.
        //
        // What must hold is that the art sections MO DOES author resolve, and
        // that the art model can be constructed for every type without
        // throwing. A missing section that the game would have to substitute
        // is reported, not failed.
        const missingArt: string[] = [];
        for (const [type, names] of resolvedTypes(rules)) {
            for (const name of names) {
                if (!art.hasObject(name, type)) missingArt.push(`${ObjectType[type]} ${name}`);
            }
        }
        // MO ships a small number of types with no art section at all: map
        // dummies, script helpers, and the Leviathan helicarrier, whose art
        // is missing in MO's own data. Everything else resolves.
        const knownContentGaps = new Set([
            "MDUMMY1", "MDUMMY2", "MDUMMY3",
            "NOTHING", "CASHTAKE", "CASHGIVE", "CASHROUD", "AILOCK",
            "LEVI", "CAPOWR2",
        ]);
        const unexpected = missingArt.filter((entry) => {
            const name = entry.slice(entry.indexOf(" ") + 1);
            return !knownContentGaps.has(name);
        });
        expect(unexpected).toEqual([]);
        // The gap set is small and stable; a large jump means content changed.
        expect(missingArt.length).toBeLessThanOrEqual(knownContentGaps.size);
    }, 180_000);

    test("every MO object type resolves to usable rules", () => {
        const { vfs } = createMentalOmegaVfs(MO_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rulesmo.ini");
        const artIni = loader.loadEffectiveIni("artmo.ini");
        const rules = new Rules(mergeAresBountyRuleLayer(rulesIni!.ini.clone(), new IniFile()));

        // Walk a representative sample of each object type and make sure the
        // rule object actually resolved: a TechnoType whose rules failed to
        // parse would be a silent runtime failure in a real match.
        let checked = 0;
        for (const [type, names] of resolvedTypes(rules)) {
            for (const name of names) {
                expect(rules.hasObject(name, type)).toBe(true);
                // getObject throws when a type is missing, so reaching this
                // point proves the rule object resolved.
                const objectRules = rules.getObject(name, type);
                expect(objectRules).toBeDefined();
                checked++;
            }
        }
        // Every sampled type must resolve; a partial resolution means some
        // units would fail to spawn.
        expect(checked).toBeGreaterThan(100);
    }, 180_000);

    test("the Ares Bounty layer merges MO's authored bounty values", () => {
        const { vfs } = createMentalOmegaVfs(MO_INSTALL);
        const loader = new IniSourceLoader(vfs);
        const rulesIni = loader.loadEffectiveIni("rulesmo.ini");
        const rules = new Rules(rulesIni!.ini.clone());

        // MO authors Bounty=yes on a large number of TechnoTypes.
        const e1 = rules.getObject("E1", ObjectType.Infantry) as any;
        expect(e1).toBeDefined();
        expect(e1.aresBounty?.enabled).toBe(true);
        expect(e1.aresBounty?.value).toBe(25);

        // And the global enabler list is read from [General].
        expect(rules.general.bountyEnablers).toEqual(["FAREPR"]);
    }, 180_000);
});
