import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createMentalOmegaVfs } from "../../../../scripts/mental-omega-content";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { parseAresBountyGeneralRules, parseAresBountyTechnoRules } from "@/extensions/ares/AresBounty";
import { parseAresChronoshiftRules } from "@/extensions/ares/AresChronoshift";
import { parseAresIfvModeRules, parseAresPoweredByRules } from "@/extensions/ares/AresTechnoExtensions";
import { parseAresInsigniaRules } from "@/extensions/ares/AresInsignia";
import { parseAresSuperWeaponDefinition } from "@/extensions/ares/AresSuperWeapons";
import { parseAresVeterancyRules } from "@/extensions/ares/AresVeterancy";
import { parseAresWeaponVisualRules } from "@/extensions/ares/AresWeaponVisuals";

/**
 * The target-content verification of the Ares subsystems.
 *
 * The capability catalogue names "target-content verification" as the
 * remaining gap for several capabilities. That gap is real: the subsystems
 * are proven by synthetic tests, but nothing has shown that the content a
 * player actually owns drives them.
 *
 * These tests read the player's own Mental Omega installation and check
 * that the engine's own parsers consume the content's data as written.
 *
 * The installation is only read. Nothing is copied into the repository.
 */
const MO_INSTALL = process.env.MO_INSTALL_DIR ?? "/mnt/misc/Games/Red Alerts/RA2 MO";
const MO_AVAILABLE = existsSync(join(MO_INSTALL, "ra2md.mix"));

/**
 * The rules the content ships.
 *
 * The installation is read once and kept, because reading the archives takes
 * a while and every test wants the same data.
 */
let cachedContent: { rules: any; art: any } | undefined;

function readContent(): { rules: any; art: any } {
    if (!cachedContent) {
        const { vfs } = createMentalOmegaVfs(MO_INSTALL);
        const loader = new IniSourceLoader(vfs);
        cachedContent = {
            rules: loader.loadEffectiveIni("rulesmo.ini"),
            art: loader.loadEffectiveIni("artmo.ini"),
        };
    }
    return cachedContent;
}

/**
 * Every entry of a section that authors a key.
 *
 * The section is passed to the parser, so the parser sees the content's own
 * data rather than a fixture.
 */
function sectionsWithKey(ini: any, key: string): any[] {
    const sections: any[] = [];
    for (const section of ini.ini.getOrderedSections()) {
        if (section.entries.has(key)) {
            sections.push(section);
        }
    }
    return sections;
}

describe.skipIf(!MO_AVAILABLE)("the Ares subsystems against the real Mental Omega content", () => {
    test("the chronoshift rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "Chronoshift.Allow");
        expect(sections.length).toBeGreaterThan(100);

        let allowed = 0;
        let forbidden = 0;
        for (const section of sections) {
            const parsed = parseAresChronoshiftRules(section);
            expect(parsed).toBeDefined();
            if (parsed.allow) allowed++;
            else forbidden++;
        }
        // The content authors both, so both have to be read.
        expect(allowed).toBeGreaterThan(0);
        expect(forbidden).toBeGreaterThan(0);
    }, 180_000);

    test("the bounty rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const general = parseAresBountyGeneralRules(rules.ini.getSection("General")!);
        expect(general.enablers.length).toBeGreaterThan(0);

        const sections = sectionsWithKey(rules, "Bounty");
        expect(sections.length).toBeGreaterThan(100);
        let withBounty = 0;
        for (const section of sections) {
            const parsed = parseAresBountyTechnoRules(section);
            expect(parsed).toBeDefined();
            if (parsed) withBounty++;
        }
        expect(withBounty).toBeGreaterThan(0);
    }, 180_000);

    test("the IFV mode rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "IFVMode");
        expect(sections.length).toBeGreaterThan(100);
        for (const section of sections.slice(0, 40)) {
            const parsed = parseAresIfvModeRules(section);
            expect(parsed).toBeDefined();
            expect(Number.isSafeInteger(parsed.ifvMode)).toBe(true);
        }
    }, 180_000);

    test("the veteran ability rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "VeteranAbilities");
        expect(sections.length).toBeGreaterThan(100);
        // The abilities are read by the veterancy payload, which only exists
        // for a section that authors the Experience keys as well.
        let withPayload = 0;
        for (const section of sections) {
            const parsed = parseAresVeterancyRules(section);
            if (parsed) withPayload++;
        }
        expect(withPayload).toBeGreaterThan(0);

        const experienceSections = sectionsWithKey(rules, "Experience.PromotePassengers");
        expect(experienceSections.length).toBeGreaterThan(0);
        for (const section of experienceSections.slice(0, 40)) {
            expect(parseAresVeterancyRules(section)).toBeDefined();
        }
    }, 180_000);

    test("the powered by rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "PoweredBy");
        expect(sections.length).toBeGreaterThan(0);
        for (const section of sections) {
            const parsed = parseAresPoweredByRules(section);
            expect(parsed).toBeDefined();
            expect(Array.isArray(parsed.providers)).toBe(true);
        }
    }, 180_000);

    test("the weapon visual rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "Beam.Color");
        expect(sections.length).toBeGreaterThan(0);
        for (const section of sections) {
            const parsed = parseAresWeaponVisualRules(section);
            expect(parsed).toBeDefined();
        }
    }, 180_000);

    test("the superweapon definitions are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "SW.AITargeting");
        expect(sections.length).toBeGreaterThan(50);
        let withTargeting = 0;
        for (const section of sections) {
            const parsed = parseAresSuperWeaponDefinition(section);
            expect(parsed).toBeDefined();
            if (parsed.swAITargeting !== undefined) withTargeting++;
        }
        expect(withTargeting).toBeGreaterThan(0);
    }, 180_000);

    test("the vehicle thief rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "VehicleThief.Allowed");
        expect(sections.length).toBeGreaterThan(100);
        let forbidden = 0;
        for (const section of sections.slice(0, 60)) {
            const techno = new TechnoRules(
                ObjectType.Vehicle,
                section,
                0,
                {},
                new ArmorRegistry(),
            );
            expect(techno.hijackerAllowed).toBeDefined();
            if (!techno.hijackerAllowed) forbidden++;
        }
        // The content forbids the theft on some types, so the flag has to be
        // read both ways.
        expect(forbidden).toBeGreaterThan(0);
    }, 180_000);

    test("the killing driver rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "KillDriver");
        expect(sections.length).toBeGreaterThan(0);
        for (const section of sections) {
            const warhead = new WarheadRules(section);
            expect(warhead.killDriver).toBe(true);
        }
    }, 180_000);

    test("the insignia rules are read as the content wrote them", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "Insignia.%s");
        // The content does not author the insignia, so the subsystem stays
        // inert for it. The parser still has to accept a section that does.
        for (const section of sections) {
            expect(parseAresInsigniaRules(section)).toBeDefined();
        }
    }, 180_000);

    test("the techno rules accept the content's own sections", () => {
        const { rules } = readContent();
        const sections = sectionsWithKey(rules, "PoweredBy");
        expect(sections.length).toBeGreaterThan(0);
        for (const section of sections) {
            const techno = new TechnoRules(
                ObjectType.Vehicle,
                section,
                0,
                {},
                new ArmorRegistry(),
            );
            // The powered-by payload is read from the type's own rules.
            expect(techno.ares?.poweredBy).toBeDefined();
        }
    }, 180_000);
});
