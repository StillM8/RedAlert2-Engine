import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { TauntPlayback } from "@/gui/screen/game/TauntPlayback";
import { CountryRules } from "@/game/rules/CountryRules";
import { AresSideRegistry } from "@/extensions/ares/AresSides";

/**
 * Runtime integration for the Antares country file keys.
 *
 * The reference is `src/Ext/HouseType/Body.cpp` and
 * `src/Ext/HouseType/Hooks.cpp` (`StripClass_Draw_DrawObserverFlag`).
 */
describe("Ares country file runtime", () => {
    function country(section: IniSection): CountryRules {
        const registry = AresSideRegistry.fromIni({
            getSection: (name: string) => name === "GDI" ? { entries: new Map() } : undefined,
        } as any);
        return new CountryRules("GDI").readIni(section as any, registry);
    }

    test("File.Taunt names the taunt file pattern", () => {
        const section = new IniSection("GDI");
        section.set("Side", "GDI");
        section.set("File.Taunt", "taunts\\tauge%02i.wav");
        const rules = country(section);

        expect(rules.aresFiles?.taunt).toBe("taunts\\tauge%02i.wav");
    });

    test("the authored taunt pattern is used instead of the retail code", () => {
        const playback = new TauntPlayback({ playWavFile: () => undefined }, { get: async () => undefined });
        const player = {
            country: {
                name: "Germans",
                aresFiles: { taunt: "taunts\\tauge%02i.wav" },
            },
        };

        const fileName = (playback as any).getTauntFileName("Germans", 7, "taunts\\tauge%02i.wav");
        expect(fileName).toBe("tauge07.wav");
    });

    test("without an authored pattern the retail country code is used", () => {
        const playback = new TauntPlayback({ playWavFile: () => undefined }, { get: async () => undefined });

        const fileName = (playback as any).getTauntFileName("Germans", 7, undefined);
        expect(fileName).toBe("tauge07.wav");
    });

    test("the observer files are read", () => {
        const section = new IniSection("GDI");
        section.set("Side", "GDI");
        section.set("File.ObserverFlag", "OBS.SHP");
        section.set("File.ObserverBackground", "OBSBG.SHP");
        section.set("File.ObserverFlagAltPalette", "OBS.PAL");
        const rules = country(section);

        expect(rules.aresFiles?.observerFlag).toBe("OBS.SHP");
        expect(rules.aresFiles?.observerBackground).toBe("OBSBG.SHP");
        expect(rules.aresFiles?.observerFlagAltPalette).toBe("OBS.PAL");
    });
});
