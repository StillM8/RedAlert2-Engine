import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { IniFile } from "@/data/IniFile";
import { parseAresSuperWeaponDefinition } from "@/extensions/ares/AresSuperWeapons";
import { parseAresWeaponVisualRules } from "@/extensions/ares/AresWeaponVisuals";
import { parseAresInsigniaRules, selectAresInsignia } from "@/extensions/ares/AresInsignia";
import { parseAresBountyTechnoRules, selectAresBountyValue } from "@/extensions/ares/AresBounty";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/**
 * Antares 3.0p1 superweapon, weapon-visual, insignia and bounty keys.
 *
 * The reference is `src/Ext/SWType/Body.cpp`, `src/Ext/WeaponType/Body.cpp`,
 * `src/Ext/TechnoType/Body.cpp` and `src/Ext/Techno/Body.cpp`.
 */
describe("Ares superweapon and visual extensions", () => {
    test("Chronosphere.BlastSrc and Chronosphere.BlastDest are read", () => {
        const ini = new IniFile(`
[Chrono]
Type=ChronoSphere
Chronosphere.BlastSrc=CHRONOSRC
Chronosphere.BlastDest=CHRONODST
`);
        const definition = parseAresSuperWeaponDefinition(ini.getSection("Chrono")! as any);

        expect(definition?.chronosphereBlastSrc).toBe("CHRONOSRC");
        expect(definition?.chronosphereBlastDest).toBe("CHRONODST");
    });

    test("the Mutate switches are read", () => {
        const ini = new IniFile(`
[Mutator]
Type=GeneticMutator
Mutate.IgnoreCyborg=yes
Mutate.IgnoreNotHuman=yes
Mutate.KillNatural=yes
`);
        const definition = parseAresSuperWeaponDefinition(ini.getSection("Mutator")! as any);

        expect(definition?.mutateIgnoreCyborg).toBe(true);
        expect(definition?.mutateIgnoreNotHuman).toBe(true);
        expect(definition?.mutateKillNatural).toBe(true);
    });

    test("the ParaDrop keys are read", () => {
        const ini = new IniFile(`
[Paradrop]
Type=ParaDrop
ParaDrop.Aircraft=PDPlane
ParaDrop.Types=GI,E1
ParaDrop.Num=3
`);
        const definition = parseAresSuperWeaponDefinition(ini.getSection("Paradrop")! as any);

        expect(definition?.paraDropAircraft).toBe("PDPlane");
        expect(definition?.paraDropTypes).toEqual(["GI", "E1"]);
        expect(definition?.paraDropNum).toBe(3);
    });

    test("Wave.Intensity is read as a per-channel triple", () => {
        const section = new IniSection("Laser");
        section.set("Wave.IsLaser", "yes");
        section.set("Wave.Intensity", "200,150,100");
        const visuals = parseAresWeaponVisualRules(section as any);

        expect(visuals.waveIntensity).toEqual([200, 150, 100]);
    });

    test("a weapon without Wave.Intensity keeps the default intensity", () => {
        const section = new IniSection("Laser");
        section.set("Wave.IsLaser", "yes");
        const visuals = parseAresWeaponVisualRules(section as any);

        expect(visuals.waveIntensity).toBeUndefined();
    });

    test("the base Insignia key names the file for every rank", () => {
        const section = new IniSection("Insignia");
        section.set("Insignia", "custompip");
        section.set("InsigniaFrame", "12");
        const rules = parseAresInsigniaRules(section as any);

        expect(selectAresInsignia(rules, VeteranLevel.None)).toEqual({ fileName: "custompip", frame: 12 });
        expect(selectAresInsignia(rules, VeteranLevel.Veteran)).toEqual({ fileName: "custompip", frame: 12 });
        expect(selectAresInsignia(rules, VeteranLevel.Elite)).toEqual({ fileName: "custompip", frame: 12 });
    });

    test("a rank-specific Insignia overrides the base key", () => {
        const section = new IniSection("Insignia");
        section.set("Insignia", "custompip");
        section.set("Insignia.Veteran", "vetpip");
        section.set("InsigniaFrame.Veteran", "13");
        const rules = parseAresInsigniaRules(section as any);

        // The rookie rank authors no frame, so the unset frame resolves to 0.
        expect(selectAresInsignia(rules, VeteranLevel.None)).toEqual({ fileName: "custompip", frame: 0 });
        expect(selectAresInsignia(rules, VeteranLevel.Veteran)).toEqual({ fileName: "vetpip", frame: 13 });
    });

    test("Bounty.Value is the base of the rank-specific bounty values", () => {
        const section = new IniSection("Bounty");
        section.set("Bounty", "yes");
        section.set("Bounty.Value", "100");
        section.set("Bounty.EliteValue", "300");
        const rules = parseAresBountyTechnoRules(section as any);

        expect(selectAresBountyValue(rules!, VeteranLevel.None)).toBe(100);
        expect(selectAresBountyValue(rules!, VeteranLevel.Veteran)).toBe(100);
        expect(selectAresBountyValue(rules!, VeteranLevel.Elite)).toBe(300);
    });
});
