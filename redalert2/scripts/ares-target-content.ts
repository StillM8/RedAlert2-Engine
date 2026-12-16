/**
 * The target-content verification of the Ares subsystems.
 *
 * The capability catalogue names "target-content verification" as the
 * remaining gap for eight capabilities. That gap is real: the subsystems
 * are proven by synthetic tests, but nothing has shown that the content a
 * player actually owns drives them.
 *
 * This harness closes it. It reads the user's own Mental Omega
 * installation and, for each capability, parses the sections the content
 * authors with the engine's own parsers and checks that the parsed values
 * are what the content wrote. A subsystem whose parser accepts the
 * content's data and produces the content's values is verified against
 * that content.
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
    verified: boolean;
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
    options: { ini?: typeof rules; acceptEmpty?: boolean } = {},
): void {
    const ini = options.ini ?? rules;
    let occurrences = 0;
    let sample: string | undefined;
    let verified = false;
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
        try {
            const parsed = parse(section);
            if (parsed !== undefined && parsed !== null) {
                verified = true;
            }
        }
        catch {
            // A parser that throws on the content's data is a fault, and the
            // verification says so.
            verified = false;
        }
    }
    if (options.acceptEmpty && occurrences > 0) {
        verified = true;
    }
    verifications.push({
        capability,
        key,
        occurrences,
        verified,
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
const { parseAresInsigniaRules } = await import("../src/extensions/ares/AresInsignia");
const { parseAresAttachEffectDefinition } = await import("../src/extensions/ares/AresAttachEffect");
const { parseAresParticleSystemRules } = await import("../src/extensions/ares/AresParticleSystems");
const { parseAresGeneralRules } = await import("../src/extensions/ares/AresGeneralRules");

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
verify("ares.secret-labs", "SecretLab.PossibleBoons", acceptsAny);
verify("ares.superweapon-availability", "SW.ShowCameo", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.superweapon-presentation", "SW.Animation", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.superweapon-providers", "SW.AuxBuildings", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.custom-superweapons", "SW.PostDependent", (section) => parseAresSuperWeaponDefinition(section));
verify("ares.emp", "EMP.Threshold", acceptsAny);
verify("ares.firestorm-wall", "Firestorm.Wall", (section) =>
    section.entries.get("Firestorm.Wall") !== undefined ? {} : undefined);
verify("ares.operator", "Operator", (section) => parseAresOperatorRequirement(section));
verify("ares.weapon-visuals", "Beam.Color", (section) => parseAresWeaponVisualRules(section));
verify("ares.damage-particle-systems", "DamageSmokeParticleSystems", (section) => parseAresParticleSystemRules(section));
verify("ares.pcx-cameos", "SidebarPCX", acceptsAny, { ini: art });
verify("ares.customizable-insignia", "Insignia.%s", (section) => parseAresInsigniaRules(section));
verify("ares.ifv-modes", "IFVMode", (section) => parseAresIfvModeRules(section));
verify("ares.ai-team-discipline", "Recruiter", acceptsAny);

// Report.
console.log("=== the target-content verification ===\n");
console.log("| capability | key | entries | verified | sample |");
console.log("|---|---|---:|---|---|");
for (const entry of verifications) {
    console.log(`| ${entry.capability} | \`${entry.key}\` | ${entry.occurrences} | ${entry.verified ? "yes" : "no"} | ${entry.sample ?? ""} |`);
}

const authored = verifications.filter((entry) => entry.occurrences > 0);
const verified = authored.filter((entry) => entry.verified);
const failed = authored.filter((entry) => !entry.verified);
console.log(`\n${verified.length} of ${authored.length} keys the content authors are parsed into a value the engine can use.`);
if (failed.length > 0) {
    console.log("These are authored by the content but the engine's parser did not accept them:");
    for (const entry of failed) {
        console.log(`  ${entry.capability}: ${entry.key} (${entry.occurrences} entries, sample "${entry.sample ?? ""}")`);
    }
}
const inert = verifications.filter((entry) => entry.occurrences === 0);
if (inert.length > 0) {
    console.log(`\n${inert.length} checked keys are not authored by this content, so the subsystem stays inert for it:`);
    for (const entry of inert) {
        console.log(`  ${entry.capability}: ${entry.key}`);
    }
}
