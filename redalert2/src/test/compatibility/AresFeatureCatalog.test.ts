import { describe, expect, test } from "bun:test";
import {
    ARES_DOCUMENTATION_DOCUMENTS,
    ARES_DOCUMENTATION_ROOTS,
    ARES_FEATURE_CATALOG,
    ARES_IMPLEMENTATION_CAPABILITIES,
    getAresImplementationCapability,
    getAresCatalogSummary,
    getAresCapabilityGaps,
} from "@/extensions/ares/AresFeatureCatalog";
import { resolveAresCapabilityOrder } from "@/extensions/ares/AresCapabilityDependencies";
import { createDefaultAresFeatureRegistry } from "@/extensions/ares/AresFeatureRegistry";

describe("Ares documentation catalog", () => {
    test("contains the complete official leaf-document inventory", () => {
        const paths = ARES_DOCUMENTATION_DOCUMENTS.map((document) => document.path);
        expect(paths.length).toBe(133);
        expect(new Set(paths).size).toBe(paths.length);
        expect(paths.every((path) => path.endsWith(".rst"))).toBe(true);
        expect(paths).toContain("new/superweapons.rst");
        expect(ARES_DOCUMENTATION_ROOTS).toContain("new/index.rst");
        expect(ARES_DOCUMENTATION_ROOTS).toContain("restored/index.rst");
    });

    test("records independent parser/runtime/verification status", () => {
        const armor = ARES_FEATURE_CATALOG.find((feature) => feature.id === "ares.additional-armor-types");
        const emp = ARES_FEATURE_CATALOG.find((feature) => feature.id === "ares.emp");
        expect(armor?.parserStatus).toBe("complete");
        expect(armor?.runtimeStatus).toBe("complete");
        expect(armor?.verificationStatus).toBe("synthetic");
        expect(emp?.parserStatus).toBe("complete");
        expect(emp?.runtimeStatus).toBe("partial");
    });

    test("maps the implemented presentation and infantry capability leaves", () => {
        const ids = [
            "ares.alternate-theater-art",
            "ares.custom-cameo-palettes",
            "ares.customizable-insignia",
            "ares.customizable-parachute-animations",
            "ares.hardcoded-unit-properties",
            "ares.ifv-modes",
            "ares.powered-by",
            "ares.radar-jammers",
        ];
        const registry = createDefaultAresFeatureRegistry();
        for (const id of ids) {
            expect(ARES_FEATURE_CATALOG.some((feature) => feature.id === id)).toBe(true);
            expect(registry.has(id)).toBe(true);
        }
    });

    test("reports a stable category summary", () => {
        const summary = getAresCatalogSummary();
        expect(summary.documents).toBe(133);
        expect(summary.capabilities).toBe(133);
        expect(summary.categories.new).toBeGreaterThan(0);
        expect(summary.categories.restored).toBeGreaterThan(0);
        expect(summary.categories.bugfix).toBeGreaterThan(0);
        expect(summary.categories.ui).toBeGreaterThan(0);
    });

    test("tracks per-projectile ballistic scatter as a verified projectile capability", () => {
        const ballistic = ARES_FEATURE_CATALOG.find((feature) =>
            feature.sourceDocuments.includes("new/projectiles/ballisticscatter.rst"));

        expect(ballistic?.id).toBe("ares.projectile-extensions");
        expect(ballistic?.documentedKeys).toContain("[Projectile]BallisticScatter.Min");
        expect(ballistic?.documentedKeys).toContain("[Projectile]BallisticScatter.Max");
        expect(ballistic?.parserStatus).toBe("complete");
        expect(ballistic?.runtimeStatus).toBe("complete");
        expect(ballistic?.tests).toContain("AresProjectileExtensions.test.ts");
    });

    test("tracks damage-particle implementation metadata separately from the leaf inventory", () => {
        const damageParticles = getAresImplementationCapability("ares.damage-particle-systems");
        expect(damageParticles?.sourceDocuments).toContain("new/damageparticlesystems.rst");
        expect(damageParticles?.documentedKeys).toContain("DamageParticleSystems");
        expect(damageParticles?.runtimeStatus).toBe("partial");
        expect(damageParticles?.tests).toContain("AresDamageParticlesTechnoIntegration.test.ts");
    });

    test("records RadarJamRadius as implemented while retaining verification limits", () => {
        const jammers = ARES_FEATURE_CATALOG.find((feature) => feature.id === "ares.radar-jammers");
        expect(jammers?.sourceDocuments).toContain("new/radarjammers.rst");
        expect(jammers?.documentedKeys).toContain("RadarJamRadius");
        expect(jammers?.runtimeStatus).toBe("complete");
        expect(jammers?.multiplayerStatus).toBe("partial");
        expect(jammers?.tests).toContain("AresRadarJammer.test.ts");
    });
    test("no capability note names a gap that the same note then covers", () => {
        // A note that says a gap is open and then describes the work as
        // done is worse than no note at all: it tells two readers different
        // things about the same capability.
        const contradictions: string[] = [];
        for (const feature of [...ARES_IMPLEMENTATION_CAPABILITIES, ...ARES_FEATURE_CATALOG]) {
            const notes = feature.notes ?? "";
            const gaps = notes.match(
                /[Tt]he remaining (?:AI |runtime |presentation |multiplayer |network |persistence )?gap is ([^.]+)\./g,
            );
            for (const gap of gaps ?? []) {
                const subject = gap.replace(/^[Tt]he remaining (?:AI |runtime |presentation |multiplayer |network |persistence )?gap is /, "").trim();
                // The last word of the subject is the noun the rest of the
                // note would have to mention for the note to be covering
                // it: "the remaining gap is target-content verification" is
                // covered by a later sentence about the verification.
                // The subject is the phrase the rest of the note would have
                // to cover, so it has to be specific enough to mean
                // something: a single common word like "stat" says nothing.
                const words = subject.replace(/[.]$/, "").split(/[ ,(]+/).filter(Boolean);
                if (words.length < 2) {
                    continue;
                }
                const keyword = (words[words.length - 1] ?? "").replace(/[`'"\[]/g, "").toLocaleLowerCase("en-US");
                if (keyword.length < 6) {
                    continue;
                }
                // The half of the note that follows the gap statement, and
                // the half that precedes it: a note may cover the gap either
                // before or after naming it.
                const start = notes.indexOf(gap);
                const before = notes.slice(0, start);
                const after = notes.slice(start + gap.length);
                const covered =
                    after.toLocaleLowerCase("en-US").includes(keyword) ||
                    before.toLocaleLowerCase("en-US").includes(keyword);
                if (covered) {
                    contradictions.push(`${feature.id}: "${subject}"`);
                }
            }
        }
        expect(contradictions).toEqual([]);
    });

    test("a certification sits on the capability it certifies", () => {
        // A certification that names a subsystem belongs to that
        // subsystem's capability. One that names another one is a note that
        // drifted, and it tells a reader the wrong thing.
        const misplaced: string[] = [];
        for (const feature of ARES_IMPLEMENTATION_CAPABILITIES) {
            const notes = feature.notes ?? "";
            if (notes.includes("The wave's state is certified in the two-client lockstep") &&
                feature.id !== "ares.weapon-visuals") {
                misplaced.push(`${feature.id}: the wave's certification`);
            }
            if (notes.includes("The EMP's remaining time and its paralysis are certified in the two-client lockstep") &&
                feature.id !== "ares.emp") {
                misplaced.push(`${feature.id}: the EMP's certification`);
            }
        }
        expect(misplaced).toEqual([]);
    });

    test("produces actionable dimension-level gaps without hiding partial support", () => {
        const gaps = getAresCapabilityGaps();
        const particles = gaps.find((gap) => gap.capabilityId === "ares.superweapons");
        expect(particles?.dimensions).toContain("runtime");
        expect(particles?.dimensions).toContain("saveLoad");
        expect(particles?.sourceDocuments).toContain("new/superweapons.rst");
        expect(gaps.some((gap) => gap.targetModUsage === "required")).toBe(true);
    });
});

describe("Ares capability dependency graph", () => {
    test("resolves dependency-first order deterministically", () => {
        const ids = [
            "ares.superweapon-sonar-pulse",
            "ares.superweapons",
            "ares.target-filters",
            "ares.dynamic-sides-countries",
            "ares.effective-ini",
        ];
        const order = resolveAresCapabilityOrder(ids);
        expect(order.indexOf("ares.effective-ini")).toBeLessThan(order.indexOf("ares.dynamic-sides-countries"));
        expect(order.indexOf("ares.dynamic-sides-countries")).toBeLessThan(order.indexOf("ares.target-filters"));
        expect(order.indexOf("ares.target-filters")).toBeLessThan(order.indexOf("ares.superweapons"));
        expect(order.indexOf("ares.superweapons")).toBeLessThan(order.indexOf("ares.superweapon-sonar-pulse"));
        expect(resolveAresCapabilityOrder(ids)).toEqual(order);
    });
});
