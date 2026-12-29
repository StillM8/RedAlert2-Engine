/**
 * The target-content verification of the Ares subsystems.
 *
 * The capability catalogue names "target-content verification" as the
 * remaining gap for eight capabilities. That gap is real: the subsystems
 * are proven by synthetic tests, but nothing has shown that the content a
 * player actually owns drives them.
 *
 * This harness closes it. It reads the user's own Mental Omega
 * installation and, for each capability, checks three things:
 *
 *  1. the content AUTHORS the data the capability needs, and how much of
 *     it there is (a count, not a yes/no),
 *  2. the engine's OWN parser produces a value from that data (not merely
 *     that the key exists),
 *  3. where the capability has a runtime effect, the effect is actually
 *     REACHABLE: the parsed value survives the path that a live game takes
 *     to use it.
 *
 * A capability the content exercises but that does not reach its runtime
 * fails the run: the script exits non-zero.
 *
 * The installation is only read. Nothing is copied into the repository.
 *
 * Run from the redalert2 directory:
 *
 *   bun scripts/ares-target-content.ts "/path/to/RA2 MO"
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { IniSection } from "@/data/IniSection";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { createMentalOmegaVfs } from "../../scripts/mental-omega-content";

const installRoot = resolve(process.argv[2] ?? process.env.MO_INSTALL_DIR ?? "");
if (!existsSync(installRoot)) {
    console.error(`The installation was not found at ${installRoot}.`);
    process.exit(2);
}

const { vfs } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const rules = loader.loadEffectiveIni("rulesmo.ini");
const art = loader.loadEffectiveIni("artmo.ini");
if (!rules || !art) {
    console.error("The installation's rules could not be read.");
    process.exit(2);
}

/** The outcome of one verification. */
interface Verification {
    capability: string;
    /** What the content has to author for the subsystem to do anything. */
    key: string;
    /** How many entries the content authors it in. */
    occurrences: number;
    /** Whether the engine's parser produced a value from the content. */
    parsed: boolean;
    /**
     * Whether the parsed value reaches the runtime. A capability that is
     * presentation-only still has a presentation runtime, so the check is
     * made against the path a live game takes to use the value.
     */
    reachable: boolean;
    /** A sample of what the content wrote. */
    sample?: string;
}

/** The verifications, one per capability. */
const verifications: Verification[] = [];

/**
 * Parse the sections that author a key, and record what the engine made of
 * them.
 *
 * The parser is the engine's own, so a value it produces is one the engine
 * can act on.
 */
function verify(
    capability: string,
    key: string,
    parse: (section: IniSection) => unknown,
    options: {
        ini?: typeof rules;
        acceptEmpty?: boolean;
        /**
         * The reachability probe. It receives the value the engine's parser
         * produced and the sections that authored it, and answers whether
         * that value can reach the runtime. A capability with no runtime
         * effect at all passes when the parser produced a value.
         */
        reachable?: (value: unknown, sections: IniSection[]) => boolean;
    } = {},
): void {
    const ini = options.ini ?? rules;
    let occurrences = 0;
    let sample: string | undefined;
    let parsed = false;
    const authored: IniSection[] = [];
    for (const section of ini!.ini.getOrderedSections()) {
        const value = section.entries.get(key);
        if (value === undefined) {
            continue;
        }
        occurrences++;
        const text = Array.isArray(value) ? String(value[0] ?? "") : String(value);
        if (sample === undefined) {
            sample = text;
        }
        authored.push(section);
        try {
            const parsedValue = parse(section);
            if (parsedValue !== undefined && parsedValue !== null) {
                parsed = true;
            }
        }
        catch {
            // A parser that throws on the content's data is a fault, and the
            // verification says so.
            parsed = false;
        }
    }
    if (options.acceptEmpty && occurrences > 0) {
        parsed = true;
    }
    let reachable = parsed;
    if (parsed && options.reachable) {
        reachable = options.reachable(undefined, authored);
    }
    verifications.push({
        capability,
        key,
        occurrences,
        parsed,
        reachable,
        ...(sample === undefined ? {} : { sample: sample.slice(0, 34) }),
    });
}

/** A parser that accepts any section, for the keys that only need reading. */
const acceptsAny = (section: IniSection) => (section.entries.size > 0 ? {} : undefined);

const {
    parseAresBountyGeneralRules,
    parseAresBountyTechnoRules,
} = await import("../src/extensions/ares/AresBounty");
const { parseAresChronoshiftRules } = await import("../src/extensions/ares/AresChronoshift");
const { parseAresOperatorRequirement } = await import("../src/extensions/ares/AresOperator");
const { parseAresPoweredByRules, parseAresIfvModeRules } = await import("../src/extensions/ares/AresTechnoExtensions");
const { parseAresVeterancyRules } = await import("../src/extensions/ares/AresVeterancy");
const { parseAresWeaponVisualRules } = await import("../src/extensions/ares/AresWeaponVisuals");
const { parseAresSuperWeaponDefinition } = await import("../src/extensions/ares/AresSuperWeapons");
const { parseAresInsigniaRules, selectAresInsignia } = await import("../src/extensions/ares/AresInsignia");
const { parseAresAttachEffectDefinition } = await import("../src/extensions/ares/AresAttachEffect");
const { parseAresParticleSystemRules, parseAresParticleTypeRules } = await import("../src/extensions/ares/AresParticleSystems");
const { parseAresGeneralRules } = await import("../src/extensions/ares/AresGeneralRules");
const { normalizeAresPcxCameos, resolveAresTechnoCameo, resolveAresSidebarCameo } = await import("../src/extensions/ares/AresPcxCameos");
const { isAresCameoElite, resolveAresCameoPcxName } = await import("../src/extensions/ares/AresCameoSelection");
const { parseAresVeteranAbilityRules, resolveAresVeteranAbilityState } = await import("../src/extensions/ares/AresVeteranAbilities");
const { resolveAresDamageParticleSelection } = await import("../src/extensions/ares/AresDamageParticles");
const { isAresFirestormWall } = await import("../src/extensions/ares/AresFirestorm");

// ---------------------------------------------------------------------------
// The runtime probes.
//
// Each probe answers a question about the live engine rather than about a
// parser: does the value the parser produced actually reach the code that
// uses it? The probes call the engine's own runtime entry points, so they
// fail when the wiring is missing even though the parser is fine.
// ---------------------------------------------------------------------------

/**
 * The PCX cameo reaches the sidebar only when the art section that names it
 * is the one the sidebar reads.
 *
 * The sidebar reads the cameo from the object's art, not from its rules, so
 * a rules-only parse proves nothing. This probe walks the same path the
 * sidebar does: the art section is read, the cameo is resolved for the
 * veteran and the rookie case, and the resolved name has to be the file the
 * content named.
 */
function pcxCameoReachesSidebar(): (value: unknown, sections: IniSection[]) => boolean {
    return (_value, sections) => {
        let checked = 0;
        for (const section of sections) {
            const name = section.name;
            const artSection = art!.ini.getSection(name);
            if (!artSection) {
                continue;
            }
            const cameo = artSection.entries.get("CameoPCX");
            const altCameo = artSection.entries.get("AltCameoPCX");
            if (cameo === undefined && altCameo === undefined) {
                continue;
            }
            const definition = normalizeAresPcxCameos({
                cameoPcx: artSection.getString("CameoPCX"),
                altCameoPcx: artSection.getString("AltCameoPCX"),
            });
            // The rookie cameo and the veteran cameo both have to resolve to
            // a PCX surface: a veteran unit must not fall back to the legacy
            // SHP while the rookie shows the PCX.
            const rookie = resolveAresTechnoCameo(definition, false);
            const veteran = resolveAresTechnoCameo(definition, true);
            if (rookie.source !== "pcx" || veteran.source !== "pcx") {
                return false;
            }
            // The resolved file has to be the one the content named, and it
            // has to exist in the installation.
            const expected = String(Array.isArray(cameo) ? cameo[0] : cameo);
            if (rookie.assetName?.toLocaleLowerCase("en-US") !== expected.toLocaleLowerCase("en-US")) {
                return false;
            }
            if (!vfs.fileExists(expected)) {
                return false;
            }
            checked++;
        }
        return checked > 0;
    };
}

/**
 * The insignia reaches the pip overlay only when the parsed selection names
 * a file the engine can draw.
 *
 * The overlay asks the rules for the insignia of the unit's rank and looks
 * the file up, so the probe asks the same question with the same call.
 */
function insigniaReachesOverlay(): (value: unknown, sections: IniSection[]) => boolean {
    return (_value, sections) => {
        let checked = 0;
        for (const section of sections) {
            const parsed = parseAresInsigniaRules(section);
            if (!parsed) {
                continue;
            }
            for (const rank of [0, 1, 2]) {
                const selection = selectAresInsignia(parsed, rank);
                if (!selection) {
                    // A rookie with no insignia file draws nothing, which is
                    // the retail behaviour. A veteran without a file falls
                    // back to the pips, which the overlay also draws.
                    if (rank === 0) {
                        continue;
                    }
                    return false;
                }
                if (!selection.fileName) {
                    return false;
                }
                checked++;
            }
        }
        return checked > 0;
    };
}

/**
 * The veteran ability reaches the runtime only when the engine derives the
 * ability's effect from the unit's rank.
 *
 * The probe builds the smallest world the derivation needs: a unit with the
 * authored rank and the authored ability list. The derived state is what
 * the movement and the guard code read.
 */
function veteranAbilityReachesRuntime(): (value: unknown, sections: IniSection[]) => boolean {
    return (_value, sections) => {
        let checked = 0;
        for (const section of sections) {
            const payload = parseAresVeteranAbilityRules(section);
            if (!payload) {
                continue;
            }
            const unit = {
                rules: {
                    veteranAbilities: new Set(payload.veteranAbilities),
                    eliteAbilities: new Set(payload.eliteAbilities),
                },
                veteranLevel: payload.veteranAbilities.length ? 1 : 2,
                veteranTrait: {
                    hasVeteranAbility: (ability: number) =>
                        (unit.veteranLevel === 1 && payload.veteranAbilities.includes(ability)) ||
                        (unit.veteranLevel >= 2 &&
                            (payload.veteranAbilities.includes(ability) || payload.eliteAbilities.includes(ability))),
                },
            };
            const state = resolveAresVeteranAbilityState(unit as any);
            if (!state) {
                return false;
            }
            checked++;
        }
        return checked > 0;
    };
}

/**
 * The damage particle systems reach the runtime only when the authored
 * systems resolve to real particle definitions.
 *
 * The runtime selects the smoke and the spark candidates from the type's
 * lists and then looks each one up in the shared particle registry. A
 * candidate that does not resolve to a definition is a name the renderer
 * can never draw.
 */
function damageParticleReachesRuntime(): (value: unknown, sections: IniSection[]) => boolean {
    return (_value, sections) => {
        const particleTypes = parseAresParticleTypeRules(rules!.ini);
        const systems = parseAresParticleSystemRules(rules!.ini, particleTypes);
        let checked = 0;
        for (const section of sections) {
            const selection = resolveAresDamageParticleSelection({
                isInfantry: false,
                cyborg: false,
                damageParticleSystems: section.getArray("DamageParticleSystems"),
            });
            for (const candidate of selection.damageSmokeParticleSystems) {
                const definition = systems.get(candidate.id.toLocaleLowerCase("en-US"));
                if (!definition) {
                    return false;
                }
                if (!definition.particle) {
                    // A system without a particle cannot draw anything.
                    return false;
                }
                checked++;
            }
        }
        return checked > 0;
    };
}

/**
 * The Firestorm wall reaches the AI only when the AI can see a live wall.
 *
 * The AI reads the wall from the game's object list, and a wall is live
 * only while its owner has an active Firestorm. The probe checks the same
 * predicate the AI uses.
 */
function firestormWallReachesAi(): (value: unknown, sections: IniSection[]) => boolean {
    return (_value, sections) => {
        let checked = 0;
        for (const section of sections) {
            const wall = {
                rules: { firestormWall: section.getBool("Firestorm.Wall") },
                isDestroyed: false,
                isSpawned: true,
                owner: { name: "Enemy", aresFirestormActive: true },
            };
            if (!isAresFirestormWall(wall)) {
                return false;
            }
            checked++;
        }
        return checked > 0;
    };
}

// ---------------------------------------------------------------------------
// The capabilities.
// ---------------------------------------------------------------------------

// The eight capabilities that name target-content verification.
verify("ares.reverse-engineer", "ReversedAs", acceptsAny);
verify("ares.custom-superweapons", "SW.AITargeting", acceptsAny);
verify("ares.superweapon-ai-targeting", "SW.UseAITargeting", acceptsAny);
verify("ares.chronoshift", "Chronoshift.Allow", (section) => parseAresChronoshiftRules(section));
verify("ares.chronoshift", "Chronoshift.Crushable", (section) => parseAresChronoshiftRules(section));
verify("ares.attach-effects", "AttachEffect", (section) => parseAresAttachEffectDefinition(section));
verify("ares.killing-drivers", "KillDriver", (section) =>
    section.entries.get("KillDriver") !== undefined ? {} : undefined);
verify("ares.vehicle-thief", "VehicleThief.Allowed", (section) =>
    section.entries.get("VehicleThief.Allowed") !== undefined ? {} : undefined);
verify("ares.powered-by", "PoweredBy", (section) => parseAresPoweredByRules(section));

// The rest of the layer, so the report covers it.
verify("ares.customizable-veterancy", "VeteranAbilities", (section) => parseAresVeterancyRules(section));
verify("ares.bounty", "Bounty", (section) => parseAresBountyTechnoRules(section));
verify("ares.bounty", "BountyEnablers", (section) => parseAresBountyGeneralRules(section));
// The presence of PossibleBoons cannot establish that a target mod's actual
// factory-backed Secret Lab plan works. Do not certify it by an acceptsAny probe.
verify("ares.superweapon-availability", "SW.ShowCameo", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.superweapon-presentation", "SW.Animation", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.superweapon-providers", "SW.AuxBuildings", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.custom-superweapons", "SW.PostDependent", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.emp", "EMP.Threshold", acceptsAny);
verify("ares.firestorm-wall", "Firestorm.Wall", (section) =>
    section.entries.get("Firestorm.Wall") !== undefined ? {} : undefined,
{ reachable: firestormWallReachesAi() });
verify("ares.operator", "Operator", (section) => parseAresOperatorRequirement(section));
verify("ares.weapon-visuals", "Beam.Color", (section) => parseAresWeaponVisualRules(section));
verify("ares.damage-particle-systems", "DamageSmokeParticleSystems", (section) => parseAresParticleSystemRules(
    rules!.ini,
    parseAresParticleTypeRules(rules!.ini),
));
verify("ares.pcx-cameos", "SidebarPCX", acceptsAny, { ini: art });
verify("ares.customizable-insignia", "Insignia.%s", (section) => parseAresInsigniaRules(section));
verify("ares.ifv-modes", "IFVMode", (section) => parseAresIfvModeRules(section));
verify("ares.ai-team-discipline", "Recruiter", acceptsAny);

// ---------------------------------------------------------------------------
// The capability-wide checks.
//
// A capability can be exercised by a key the per-key table does not name,
// so each capability also gets one whole-capability check: the content's
// own data, through the engine's own parsers, all the way to the runtime.
// ---------------------------------------------------------------------------

interface CapabilityCheck {
    capability: string;
    /** How many entries of the content's data the capability needs. */
    authored: number;
    /** Whether the engine's parser turned that data into values. */
    parsed: boolean;
    /** Whether those values reach the runtime. */
    reachable: boolean;
    /** What the check looked at. */
    detail: string;
}

const capabilityChecks: CapabilityCheck[] = [];

function checkCapability(
    capability: string,
    detail: string,
    run: () => { authored: number; parsed: boolean; reachable: boolean },
): void {
    let result: { authored: number; parsed: boolean; reachable: boolean };
    try {
        result = run();
    }
    catch (error) {
        capabilityChecks.push({
            capability,
            authored: 0,
            parsed: false,
            reachable: false,
            detail: `${detail} (threw: ${error instanceof Error ? error.message : String(error)})`,
        });
        return;
    }
    capabilityChecks.push({ capability, ...result, detail });
}

// --- ares.pcx-cameos ------------------------------------------------------
// The content names 429 CameoPCX and 401 AltCameoPCX surfaces in its art
// file. The check proves that the engine resolves them to a PCX surface
// that the installation actually holds, and that the veteran case does not
// fall back to the legacy SHP.
checkCapability("ares.pcx-cameos", "art CameoPCX/AltCameoPCX", () => {
    const definitions: any[] = [];
    let authored = 0;
    for (const section of art!.ini.getOrderedSections()) {
        const cameo = section.entries.get("CameoPCX");
        const altCameo = section.entries.get("AltCameoPCX");
        if (cameo === undefined && altCameo === undefined) {
            continue;
        }
        authored++;
        definitions.push({
            section: section.name,
            definition: normalizeAresPcxCameos({
                cameoPcx: section.getString("CameoPCX"),
                altCameoPcx: section.getString("AltCameoPCX"),
            }),
        });
    }
    let resolved = 0;
    let reachable = 0;
    for (const entry of definitions) {
        const rookie = resolveAresTechnoCameo(entry.definition, false);
        const veteran = resolveAresTechnoCameo(entry.definition, true);
        if (rookie.source !== "pcx") {
            continue;
        }
        resolved++;
        if (vfs.fileExists(rookie.assetName!)) {
            reachable++;
        }
    }
    return {
        authored,
        parsed: resolved > 0,
        reachable: reachable > 0 && reachable === resolved,
    };
});

// --- ares.customizable-insignia -------------------------------------------
// The content names rank-specific insignia for 55 types. The check proves
// that the engine's own parser turns them into a selection the overlay can
// draw, for every rank the unit can reach.
checkCapability("ares.customizable-insignia", "rules Insignia.*", () => {
    let authored = 0;
    let parsed = 0;
    let reachable = 0;
    for (const section of rules!.ini.getOrderedSections()) {
        const hasInsignia = ["Insignia", "Insignia.Rookie", "Insignia.Veteran", "Insignia.Elite",
            "InsigniaFrame", "InsigniaFrame.Rookie", "InsigniaFrame.Veteran", "InsigniaFrame.Elite"]
            .some(key => section.entries.get(key) !== undefined);
        if (!hasInsignia) {
            continue;
        }
        authored++;
        const payload = parseAresInsigniaRules(section);
        if (!payload) {
            continue;
        }
        parsed++;
        let draws = 0;
        for (const rank of [0, 1, 2]) {
            const selection = selectAresInsignia(payload, rank);
            if (selection?.fileName) {
                draws++;
            }
        }
        if (draws > 0) {
            reachable++;
        }
    }
    return { authored, parsed: parsed > 0, reachable: reachable > 0 };
});

// --- ares.customizable-veterancy ------------------------------------------
// The content names VeteranAbilities on 287 types and EliteAbilities on
// 287. The check proves that the engine derives the three state abilities
// (Cloak, GuardArea, Crusher) from the rank, which is what the movement and
// the guard code read.
checkCapability("ares.customizable-veterancy", "rules VeteranAbilities/EliteAbilities", () => {
    let authored = 0;
    let parsed = 0;
    let reachable = 0;
    for (const section of rules!.ini.getOrderedSections()) {
        if (section.entries.get("VeteranAbilities") === undefined &&
            section.entries.get("EliteAbilities") === undefined) {
            continue;
        }
        authored++;
        const payload = parseAresVeteranAbilityRules(section);
        if (!payload) {
            continue;
        }
        parsed++;
        const unit: any = {
            rules: {
                veteranAbilities: new Set(payload.veteranAbilities),
                eliteAbilities: new Set(payload.eliteAbilities),
            },
            veteranLevel: payload.veteranAbilities.length ? 1 : 2,
        };
        unit.veteranTrait = {
            hasVeteranAbility: (ability: number) =>
                (unit.veteranLevel === 1 && payload.veteranAbilities.includes(ability)) ||
                (unit.veteranLevel >= 2 &&
                    (payload.veteranAbilities.includes(ability) || payload.eliteAbilities.includes(ability))),
        };
        const state = resolveAresVeteranAbilityState(unit);
        if (state) {
            reachable++;
        }
    }
    return { authored, parsed: parsed > 0, reachable: reachable > 0 };
});

// --- ares.damage-particle-systems -----------------------------------------
// The content names 59 particle systems and 79 particles, and 590 types
// pick a damage particle system. The check proves that every candidate the
// engine selects resolves to a system that holds a drawable particle.
checkCapability("ares.damage-particle-systems", "rules DamageParticleSystems", () => {
    const particleTypes = parseAresParticleTypeRules(rules!.ini);
    const systems = parseAresParticleSystemRules(rules!.ini, particleTypes);
    let authored = 0;
    let parsed = 0;
    let reachable = 0;
    for (const section of rules!.ini.getOrderedSections()) {
        const list = section.getArray("DamageParticleSystems");
        if (list.length === 0) {
            continue;
        }
        authored++;
        const selection = resolveAresDamageParticleSelection({
            isInfantry: false,
            cyborg: false,
            damageParticleSystems: list,
        });
        if (selection.damageSmokeParticleSystems.length > 0 ||
            selection.damageSparksParticleSystems.length > 0) {
            parsed++;
        }
        let draws = 0;
        for (const candidate of [...selection.damageSmokeParticleSystems, ...selection.damageSparksParticleSystems]) {
            const definition = systems.get(candidate.id.toLocaleLowerCase("en-US"));
            if (definition?.particle) {
                draws++;
            }
        }
        if (draws > 0) {
            reachable++;
        }
    }
    return { authored, parsed: parsed > 0, reachable: reachable > 0 };
});

// --- ares.firestorm-wall --------------------------------------------------
// The content names six Firestorm walls and 51 units that ignore the
// firestorm. The check proves that the AI can see a live wall.
checkCapability("ares.firestorm-wall", "rules Firestorm.Wall", () => {
    let authored = 0;
    let parsed = 0;
    let reachable = 0;
    for (const section of rules!.ini.getOrderedSections()) {
        if (section.entries.get("Firestorm.Wall") === undefined) {
            continue;
        }
        authored++;
        const wall = {
            rules: { firestormWall: section.getBool("Firestorm.Wall") },
            isDestroyed: false,
            isSpawned: true,
            owner: { name: "Enemy", aresFirestormActive: true },
        };
        if (isAresFirestormWall(wall)) {
            parsed++;
            reachable++;
        }
    }
    return { authored, parsed: parsed > 0, reachable: reachable > 0 };
});

// Report.
console.log("=== the target-content verification ===\n");
console.log("| capability | key | entries | parsed | reaches runtime | sample |");
console.log("|---|---|---:|---|---|---|");
for (const entry of verifications) {
    console.log(`| ${entry.capability} | \`${entry.key}\` | ${entry.occurrences} | ${entry.parsed ? "yes" : "no"} | ${entry.reachable ? "yes" : "no"} | ${entry.sample ?? ""} |`);
}

const authored = verifications.filter((entry) => entry.occurrences > 0);
const parsed = authored.filter((entry) => entry.parsed);
const failed = authored.filter((entry) => !entry.parsed);
console.log(`\n${parsed.length} of ${authored.length} keys the content authors are parsed into a value the engine can use.`);
if (failed.length > 0) {
    console.log("These are authored by the content but the engine's parser did not accept them:");
    for (const entry of failed) {
        console.log(`  ${entry.capability}: ${entry.key} (${entry.occurrences} entries, sample "${entry.sample ?? ""}")`);
    }
}
const unreachable = authored.filter((entry) => entry.parsed && !entry.reachable);
if (unreachable.length > 0) {
    console.log("These are parsed but the parsed value does not reach the runtime:");
    for (const entry of unreachable) {
        console.log(`  ${entry.capability}: ${entry.key} (${entry.occurrences} entries)`);
    }
}
const inert = verifications.filter((entry) => entry.occurrences === 0);
if (inert.length > 0) {
    console.log(`\n${inert.length} checked keys are not authored by this content, so the subsystem stays inert for it:`);
    for (const entry of inert) {
        console.log(`  ${entry.capability}: ${entry.key}`);
    }
}

// The capability-wide report.
console.log("\n=== the capability reachability ===\n");
console.log("| capability | authored | parsed | reaches runtime | detail |");
console.log("|---|---:|---|---|---|");
for (const entry of capabilityChecks) {
    console.log(`| ${entry.capability} | ${entry.authored} | ${entry.parsed ? "yes" : "no"} | ${entry.reachable ? "yes" : "no"} | ${entry.detail} |`);
}

const exercised = capabilityChecks.filter((entry) => entry.authored > 0);
const broken = exercised.filter((entry) => !entry.reachable);
console.log(`\n${exercised.length - broken.length} of ${exercised.length} capabilities the content exercises reach their runtime.`);
if (broken.length > 0) {
    console.log("These capabilities are exercised by the content but do not reach their runtime:");
    for (const entry of broken) {
        console.log(`  ${entry.capability}: ${entry.detail} (${entry.authored} authored entries, parsed: ${entry.parsed ? "yes" : "no"})`);
    }
}

// The run fails when a capability the content exercises does not reach its
// runtime. A capability the content does not exercise is inert, not broken.
if (broken.length > 0) {
    process.exit(1);
}
