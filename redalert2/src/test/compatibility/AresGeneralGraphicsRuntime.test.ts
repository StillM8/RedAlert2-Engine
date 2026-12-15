import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { GeneralRules } from "@/game/rules/GeneralRules";
import { GraphicsOptions } from "@/gui/screen/options/GraphicsOptions";
import { ModelQuality } from "@/engine/renderable/entity/unit/ModelQuality";

/**
 * Runtime integration for the Antares `[General]` and `[Graphics.Advanced]`
 * keys.
 */
function makeGeneralReader(entries: Record<string, string>): any {
    const section = new IniSection("General");
    for (const [key, value] of Object.entries({
        "PrerequisitePower": "",
        "PrerequisiteFactory": "",
        "PrerequisiteBarracks": "",
        "PrerequisiteRadar": "",
        "PrerequisiteTech": "",
        "PrerequisiteProc": "",
        ...entries,
    })) {
        section.set(key, value);
    }
    return {
        has: (key: string) => section.has(key),
        getNumber: (key: string, defaultValue = 0) => section.getNumber(key, defaultValue),
        getNumberArray: (key: string) => section.getNumberArray(key),
        getString: (key: string) => section.getString(key),
        getArray: (key: string) => section.getArray(key),
        getFixed: (key: string, defaultValue = 0) => section.getFixed(key, defaultValue),
        getBool: (key: string, defaultValue = false) => section.getBool(key, defaultValue),
        entries: section.entries,
    };
}

describe("Ares general and graphics runtime", () => {
    test("Message.SilosNeeded is read from [General]", () => {
        const rules = new GeneralRules();
        rules.readIni(makeGeneralReader({
            "Message.SilosNeeded": "You need a Silo!",
        }) as any);

        expect(rules.messageSilosNeeded).toBe("You need a Silo!");
    });

    test("a vanilla [General] carries no silos message", () => {
        const rules = new GeneralRules();
        rules.readIni(makeGeneralReader({}) as any);

        expect(rules.messageSilosNeeded).toBeUndefined();
    });

    test("Graphics.Advanced forces the renderer path", () => {
        const options = new GraphicsOptions();
        options.models.value = ModelQuality.High;

        const emulation = new IniSection("Graphics.Advanced");
        emulation.set("DirectX.Force", "emulation");
        options.applyAresGraphicsAdvancedIni({ getSection: (name: string) => name === "Graphics.Advanced" ? emulation : undefined } as any);

        expect(options.aresForcedRenderer).toBe("emulation");
        expect(options.models.value).toBe(ModelQuality.Low);
    });

    test("without the section the player's own choice is kept", () => {
        const options = new GraphicsOptions();
        options.models.value = ModelQuality.High;
        options.applyAresGraphicsAdvancedIni({ getSection: () => undefined } as any);

        expect(options.aresForcedRenderer).toBeUndefined();
        expect(options.models.value).toBe(ModelQuality.High);
    });
});
