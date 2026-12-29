/**
 * Verifies one real, user-owned Mental Omega rules path against the generic
 * Ares runtime model. No proprietary content is copied or written.
 *
 * Usage:
 *   bun scripts/mental-omega-integration.ts /path/to/RA2-MO-install
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { IniFile } from "../redalert2/src/data/IniFile";
import { IniSourceLoader } from "../redalert2/src/engine/IniSourceLoader";
import { getGameProfile } from "../redalert2/src/engine/GameProfile";
import { ShpFile } from "../redalert2/src/data/ShpFile";
import { mergeAresProfileRuleLayer } from "../redalert2/src/extensions/ares/AresBountyRulesLayer";
import { ObjectType } from "../redalert2/src/engine/type/ObjectType";
import { Rules } from "../redalert2/src/game/rules/Rules";
import { parseAresAnimationDamage } from "../redalert2/src/extensions/ares/AresAnimationDamage";
import { parseAresAttachEffectDefinition } from "../redalert2/src/extensions/ares/AresAttachEffect";
import { createMentalOmegaVfs } from "./mental-omega-content";

const installRoot = resolve(process.argv[2] ?? process.env.MO_INSTALL_DIR ?? "");

if (!installRoot || !existsSync(installRoot)) {
    console.error("Usage: bun scripts/mental-omega-integration.ts /path/to/RA2-MO-install");
    process.exit(2);
}

function normalize(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

const { vfs, archives } = createMentalOmegaVfs(installRoot);
const loader = new IniSourceLoader(vfs);
const effectiveRules = loader.loadEffectiveIni("rulesmo.ini")?.ini ??
    (vfs.fileExists("rulesmo.ini") ? new IniFile(vfs.openFile("rulesmo.ini")) : undefined);
const effectiveYrRules = loader.loadEffectiveIni("rulesmd.ini")?.ini ??
    (vfs.fileExists("rulesmd.ini") ? new IniFile(vfs.openFile("rulesmd.ini")) : undefined);

if (!effectiveRules) {
    console.error("FAIL: rulesmo.ini was not found in the mounted Mental Omega MIX layers");
    process.exit(1);
}

const rules = new Rules(effectiveRules, { debug: () => undefined });
const profileRules = effectiveYrRules?.clone();
if (profileRules) {
    mergeAresProfileRuleLayer(
        profileRules,
        effectiveRules,
        getGameProfile("mental-omega").replaceRuleSections,
    );
}
const profileRuntimeRules = profileRules ? new Rules(profileRules, { debug: () => undefined }) : undefined;
const effectiveArt = loader.loadEffectiveIni("artmo.ini")?.ini;
const failures: string[] = [];
const playableCountryMcvStarts = profileRuntimeRules?.getMultiplayerCountries().map((country) => {
    const mcv = profileRuntimeRules.general.baseUnit.find((name) => {
        const unit = profileRuntimeRules.getObject(name, ObjectType.Vehicle);
        return unit.isAvailableTo(country) && unit.hasOwner(country);
    });
    if (!mcv) failures.push(`${country.name}: no multiplayer MCV is available after profile country merge`);
    return { country: country.name, mcv };
}) ?? [];
if (!effectiveYrRules) failures.push("YR base rulesmd.ini was not resolved for profile merge verification");
if (!profileRuntimeRules) failures.push("Mental Omega profile rules could not be merged over YR base rules");
const firestormWallRule = rules.buildingRules.get("FABTRC");
const firestormWallArtName = effectiveArt?.getSection("FABTRC")?.getString("Image") || "FABTRC";
const firestormWallArtFile = `${firestormWallArtName}.shp`;
let firestormWallFrameCount = 0;
if (!firestormWallRule?.firestormWall) {
    failures.push("FABTRC: expected a MO Firestorm wall building");
}
if (!vfs.fileExists(firestormWallArtFile)) {
    failures.push(`FABTRC: Firestorm wall art ${firestormWallArtFile} was not found`);
} else {
    firestormWallFrameCount = ShpFile.fromVirtualFile(vfs.openFile(firestormWallArtFile)).numImages;
    if (firestormWallFrameCount < 48) {
        failures.push(`FABTRC: Firestorm wall art has ${firestormWallFrameCount} frames; active frames 32-47 are required`);
    }
}
const verifiedFirestormWallArt = {
    building: "FABTRC",
    image: firestormWallArtName,
    file: firestormWallArtFile,
    frameCount: firestormWallFrameCount,
    activeFrameRange: [32, 47],
};
const attachedProjectiles = effectiveRules.getOrderedSections()
    .filter((section) => section.has("AttachedSystem"))
    .map((section) => ({
        name: section.name,
        attachedSystem: section.getString("AttachedSystem").trim(),
    }));
const verifiedLoadingScreens = (profileRuntimeRules ?? rules).getMultiplayerCountries().map((country) => {
    const image = country.loadScreen?.replace(/\.png$/i, ".shp");
    const imageExists = !!image && vfs.fileExists(image);
    const palette = country.loadScreenPalette;
    const paletteExists = !palette || vfs.fileExists(palette);
    if (!imageExists) {
        failures.push(`${country.name}: multiplayer loading screen ${image ?? "<unset>"} was not found`);
    }
    if (!paletteExists) {
        failures.push(`${country.name}: multiplayer loading palette ${palette} was not found`);
    }
    return {
        country: country.name,
        image,
        palette,
        imageExists,
        paletteExists,
    };
});
const verified = attachedProjectiles.map(({ name, attachedSystem }) => {
    const projectile = rules.getProjectile(name);
    const system = rules.aresParticleSystemRules.get(normalize(attachedSystem));
    if (!system) {
        failures.push(`${name}: ParticleSystem ${attachedSystem} was not resolved`);
    }
    else if (normalize(system.behavesLike ?? "") !== "smoke") {
        failures.push(`${name}: AttachedSystem ${attachedSystem} is not BehavesLike=Smoke`);
    }
    else if (!system.particle?.image) {
        failures.push(`${name}: AttachedSystem ${attachedSystem} has no Particle.Image`);
    }
    if (projectile.attachedSystem !== attachedSystem) {
        failures.push(`${name}: ProjectileRules lost AttachedSystem=${attachedSystem}`);
    }
    return {
        projectile: name,
        attachedSystem,
        image: system?.particle?.image,
    };
});

const attachedAnimations = [...effectiveRules.getOrderedSections()]
    .map((section) => parseAresAttachEffectDefinition(section).animation)
    .filter((name): name is string => !!name);
const animationDamage = [...new Set(attachedAnimations)].map((name) => {
    const definition = parseAresAnimationDamage(name, effectiveArt?.getSection(name));
    if (!definition) {
        failures.push(`${name}: AttachEffect animation art section was not resolved`);
    }
    return {
        animation: name,
        damage: definition?.damage ?? 0,
        damageDelay: definition?.damageDelay ?? 0,
        warhead: definition?.warhead,
        weapon: definition?.weapon,
    };
});
const standaloneAnimationDamage = (effectiveArt?.getOrderedSections() ?? [])
    .map((section) => parseAresAnimationDamage(section.name, section))
    .filter((definition): definition is NonNullable<typeof definition> => !!definition && definition.damage > 0)
    .map((definition) => ({
        animation: definition.name,
        damage: definition.damage,
        damageDelay: definition.damageDelay,
        warhead: definition.warhead,
        weapon: definition.weapon,
        end: definition.end,
        loopCount: definition.loopCount,
    }));

const targetDamageParticleExpectations = [
    {
        id: "SmallGreySSys",
        system: { behavesLike: "Smoke", spawnFrames: 10, slowdown: 0.0025, spawnCutoff: 13, spawnTranslucencyCutoff: 12.5 },
        particle: { image: "SGRYSMK1", maxEC: 80 },
    },
    {
        id: "SparkSys",
        system: { behavesLike: "Spark", particleCap: 6, sparkSpawnFrames: 1, spawnSparkPercentage: 1 },
        particle: { maxEC: 500 },
    },
];
const verifiedDamageParticleSystems = targetDamageParticleExpectations.map((expected) => {
    const system = rules.aresParticleSystemRules.get(normalize(expected.id));
    if (!system) {
        failures.push(`${expected.id}: target damage ParticleSystem was not resolved`);
        return { id: expected.id, found: false };
    }
    for (const [key, value] of Object.entries(expected.system)) {
        if (system[key as keyof typeof expected.system] !== value) {
            failures.push(`${expected.id}: expected ${key}=${value}, got ${String(system[key as keyof typeof system])}`);
        }
    }
    for (const [key, value] of Object.entries(expected.particle)) {
        if (system.particle?.[key as keyof NonNullable<typeof system.particle>] !== value) {
            failures.push(`${expected.id}: expected Particle.${key}=${value}, got ${String(system.particle?.[key as keyof NonNullable<typeof system.particle>])}`);
        }
    }
    return {
        id: expected.id,
        behavesLike: system.behavesLike,
        particleImage: system.particle?.image,
        particleMaxEC: system.particle?.maxEC,
        spawnFrames: system.spawnFrames,
        slowdown: system.slowdown,
        spawnCutoff: system.spawnCutoff,
        spawnTranslucencyCutoff: system.spawnTranslucencyCutoff,
        sparkSpawnFrames: system.sparkSpawnFrames,
        spawnSparkPercentage: system.spawnSparkPercentage,
    };
});

// Verify rule-data plumbing only; this is not spotlight simulation coverage.
const spotlightSection = effectiveRules.getSection("FASPOT");
const spotlightRules = rules.buildingRules.get("FASPOT")?.aresSpotlight;
if (!spotlightSection || !spotlightRules) {
    failures.push("FASPOT: spotlight source section or parsed rules missing");
} else {
    for (const [key, expected, actual] of [
        ["HasSpotlight", spotlightSection.getBool("HasSpotlight", false), spotlightRules.enabled],
        ["Spotlight.StartHeight", Math.max(0, spotlightSection.getNumber("Spotlight.StartHeight", 430)), spotlightRules.startHeight],
        ["Spotlight.Distance", spotlightSection.getNumber("Spotlight.Distance", 1024), spotlightRules.distance],
    ] as const) {
        if (expected !== actual) failures.push(`FASPOT: ${key} was not preserved in parsed spotlight rules`);
    }
}
const verifiedSpotlightRule = { found: !!spotlightRules, configuration: spotlightRules };

const result = {
    status: failures.length === 0 && attachedProjectiles.length > 0 ? "PASS" : "FAIL",
    archives: archives.length,
    profileCountryMcvStarts: playableCountryMcvStarts,
    projectilesWithAttachedSystem: attachedProjectiles.length,
    verifiedFirestormWallArt,
    verifiedSpotlightRule,
    verifiedDamageParticleSystems,
    verifiedLoadingScreens,
    verified,
    attachedAnimationsWithDamage: animationDamage.filter((entry) => entry.damage > 0),
    standaloneAnimationsWithDamage: standaloneAnimationDamage,
    failures,
    scope: "real YR base plus MO profile rule merge, exact MO multiplayer country catalog, MCV eligibility for every selectable MO country, country-specific loading-screen resolution, rules/art parser, FASPOT spotlight configuration only, shared AttachedSystem and standalone/attached Animation damage resolution; not a rendered match or multiplayer certification",
};
console.log(JSON.stringify(result, null, 2));
process.exitCode = result.status === "PASS" ? 0 : 1;
