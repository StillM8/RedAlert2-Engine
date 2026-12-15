import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniFile";
import { parseAresSuperWeaponDefinition, createAresLightningStormSettings } from "@/extensions/ares/AresSuperWeapons";

/**
 * The remaining authored superweapon keys.
 *
 * The Antares 3.0p1 source is the authority for the semantics:
 *
 *  - `Nuke.TakeOff` is the animation the missile plays as it leaves the
 *    silo, and `Nuke.PsiWarning` is the animation that warns of an
 *    incoming strike.
 *  - `Lightning.Clouds`, `Lightning.Bolts` and `Lightning.Debris` are the
 *    authored animation lists the storm draws from; `Lightning.DebrisMin` and
 *    `Lightning.DebrisMax` bound how much debris a strike leaves behind,
 *    `Lightning.BoltExplosion` is the explosion at the strike point and
 *    `Lightning.CloudHeight` is the height the clouds are drawn at.
 *
 * A content that authors none of these keys keeps the vanilla behaviour.
 */
function section(entries: Record<string, string>): IniSection {
    const result = new IniSection("TestSW");
    for (const [key, value] of Object.entries(entries)) {
        result.set(key, value);
    }
    return result;
}

describe("Ares custom superweapon presentation keys", () => {
    test("the nuke keys are read from the section", () => {
        const definition = parseAresSuperWeaponDefinition(section({
            "Type": "MultiMissile",
            "Nuke.TakeOff": "NUKEUP",
            "Nuke.PsiWarning": "PSIWARN2",
        }))!;
        expect(definition.nukeTakeOff).toBe("NUKEUP");
        expect(definition.nukePsiWarning).toBe("PSIWARN2");
    });

    test("the lightning presentation keys are read from the section", () => {
        const definition = parseAresSuperWeaponDefinition(section({
            "Type": "LightningStorm",
            "Lightning.Clouds": "CLOUD1, CLOUD2",
            "Lightning.Bolts": "BOLT1,BOLT2",
            "Lightning.Debris": "DEBRIS1",
            "Lightning.DebrisMin": "3",
            "Lightning.DebrisMax": "7",
            "Lightning.BoltExplosion": "BOOM",
            "Lightning.CloudHeight": "1200",
            "Lightning.Sounds": "THUNDER",
            "Lightning.PrintText": "yes",
        }))!;
        expect(definition.lightningClouds).toEqual(["CLOUD1", "CLOUD2"]);
        expect(definition.lightningBolts).toEqual(["BOLT1", "BOLT2"]);
        expect(definition.lightningDebris).toEqual(["DEBRIS1"]);
        expect(definition.lightningDebrisMin).toBe(3);
        expect(definition.lightningDebrisMax).toBe(7);
        expect(definition.lightningBoltExplosion).toBe("BOOM");
        expect(definition.lightningCloudHeight).toBe(1200);
        expect(definition.lightningSounds).toEqual(["THUNDER"]);
        expect(definition.lightningPrintText).toBe(true);
    });

    test("the lightning settings carry the presentation into the effect", () => {
        const definition = parseAresSuperWeaponDefinition(section({
            "Type": "LightningStorm",
            "Lightning.Bolts": "BOLT1",
            "Lightning.Debris": "DEBRIS1",
            "Lightning.DebrisMin": "2",
            "Lightning.DebrisMax": "4",
        }))!;
        const settings = createAresLightningStormSettings(definition);
        expect(settings.bolts).toEqual(["BOLT1"]);
        expect(settings.debris).toEqual(["DEBRIS1"]);
        expect(settings.debrisMin).toBe(2);
        expect(settings.debrisMax).toBe(4);
    });

    test("a section without the presentation keys yields no presentation", () => {
        const definition = parseAresSuperWeaponDefinition(section({
            "Type": "GenericWarhead",
            "Name": "Boom",
        }))!;
        expect(definition.lightningClouds).toBeUndefined();
        expect(definition.lightningBolts).toBeUndefined();
        expect(definition.lightningDebris).toBeUndefined();
        expect(definition.lightningBoltExplosion).toBeUndefined();
        expect(definition.nukeTakeOff).toBeUndefined();
        expect(definition.nukePsiWarning).toBeUndefined();

        const settings = createAresLightningStormSettings(definition);
        expect(settings.bolts).toBeUndefined();
        expect(settings.debris).toBeUndefined();
    });

    test("the Dominator.Captures plural spelling is read as an alias", () => {
        const singular = parseAresSuperWeaponDefinition(section({
            "Type": "PsychicDominator",
            "Name": "Dom",
            "Dominator.Capture": "no",
        }))!;
        expect(singular.dominatorCapture).toBe(false);

        const plural = parseAresSuperWeaponDefinition(section({
            "Type": "PsychicDominator",
            "Name": "Dom",
            "Dominator.Captures": "no",
        }))!;
        expect(plural.dominatorCaptures).toBe(false);
        // The alias feeds the canonical field, so the effect sees it.
        expect(plural.dominatorCapture).toBe(false);
    });
});
