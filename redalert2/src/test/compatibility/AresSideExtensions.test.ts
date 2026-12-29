import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { resolveCampaignScorePresentation } from "@/extensions/ares/AresSides";
import {
    parseAresCampaignScoreRules,
    parseAresCountryFileRules,
    parseAresSideBaseDefenseRules,
    parseAresStartInMultiplayerRules,
    resolveAresBaseDefenseCounts,
} from "@/extensions/ares/AresSideExtensions";

/**
 * Antares 3.0p1 `[Sides]` and `[Countries]` extension keys.
 *
 * The reference is `src/Ext/Side/Body.cpp` and `src/Ext/HouseType/Body.cpp`.
 */
describe("Ares side and country extensions", () => {
    test("a vanilla side carries no Ares payload", () => {
        expect(parseAresSideBaseDefenseRules(new IniSection("Vanilla"))).toBeUndefined();
        expect(parseAresCampaignScoreRules(new IniSection("Vanilla"))).toBeUndefined();
        expect(parseAresCountryFileRules(new IniSection("Vanilla"))).toBeUndefined();
        expect(parseAresStartInMultiplayerRules(new IniSection("Vanilla"))).toBeUndefined();
    });

    test("AI.BaseDefenseCounts is a per-difficulty list", () => {
        const section = new IniSection("GDI");
        section.set("AI.BaseDefenseCounts", "4,8,12");
        const rules = parseAresSideBaseDefenseRules(section);

        expect(rules?.counts).toEqual([4, 8, 12]);
    });

    test("AI.BaseDefenseCounts overrides the retail budget", () => {
        const section = new IniSection("GDI");
        section.set("AI.BaseDefenseCounts", "4,8,12");
        const authored = parseAresSideBaseDefenseRules(section);
        const retail = [11, 7, 3];

        expect(resolveAresBaseDefenseCounts(authored, retail, 0)).toBe(4);
        expect(resolveAresBaseDefenseCounts(authored, retail, 1)).toBe(8);
        expect(resolveAresBaseDefenseCounts(authored, retail, 2)).toBe(12);
        // Without the key the retail budget applies.
        expect(resolveAresBaseDefenseCounts(undefined, retail, 0)).toBe(11);
        expect(resolveAresBaseDefenseCounts(undefined, retail, 1)).toBe(7);
    });

    test("CampaignScore reads the background, transition and themes", () => {
        const section = new IniSection("GDI");
        section.set("CampaignScore.Background", "SCOREBG.SHP");
        section.set("CampaignScore.Transition", "SCORETR.SHP");
        section.set("CampaignScore.UnderParTheme", "SCORE");
        section.set("CampaignScore.OverParTheme", "SCORE2");
        const rules = parseAresCampaignScoreRules(section);

        expect(rules?.background).toBe("SCOREBG.SHP");
        expect(rules?.transition).toBe("SCORETR.SHP");
        expect(rules?.underParTheme).toBe("SCORE");
        expect(rules?.overParTheme).toBe("SCORE2");
    });

    test("campaign score palette is distinct, trimmed, case-insensitive and optional", () => {
        const section = new IniSection("GDI");
        section.set("cAMPaignScore.PalETte", "  CAMPAIGN-ONLY.PAL  ");
        const campaignScore = parseAresCampaignScoreRules(section);
        expect(campaignScore?.palette).toBe("CAMPAIGN-ONLY.PAL");
        expect(resolveCampaignScorePresentation({campaignScore} as any)?.palette).toBe("CAMPAIGN-ONLY.PAL");
        const blank = new IniSection("GDI");
        blank.set("CampaignScore.Palette", "   ");
        expect(parseAresCampaignScoreRules(blank)).toBeUndefined();
    });

    test("the observer and taunt files are read", () => {
        const section = new IniSection("Yuri");
        section.set("File.ObserverFlag", "OBSFLAG.SHP");
        section.set("File.ObserverBackground", "OBSBG.SHP");
        section.set("File.ObserverFlagAltPalette", "OBS.PAL");
        section.set("File.Taunt", "taunts\\tauyr%02i.wav");
        const rules = parseAresCountryFileRules(section);

        expect(rules?.observerFlag).toBe("OBSFLAG.SHP");
        expect(rules?.observerBackground).toBe("OBSBG.SHP");
        expect(rules?.observerFlagAltPalette).toBe("OBS.PAL");
        expect(rules?.taunt).toBe("taunts\\tauyr%02i.wav");
    });

    test("StartInMultiplayer reads the starting units and the build const", () => {
        const section = new IniSection("Yuri");
        section.set("StartInMultiplayer.Types", "GI,Conscript");
        section.set("StartInMultiplayer.WithConst", "yes");
        const rules = parseAresStartInMultiplayerRules(section);

        expect(rules?.types).toEqual(["GI", "Conscript"]);
        expect(rules?.withConst).toBe(true);
    });
});
