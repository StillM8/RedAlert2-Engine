import { EngineType } from "@/engine/EngineType";
import type { GameProfileDescriptor } from "@/engine/GameProfile";
import type { WeaponRules } from "@/game/rules/WeaponRules";
import type { ProjectileRules } from "@/game/rules/ProjectileRules";
import type { WarheadRules } from "@/game/rules/WarheadRules";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";

export const YR_ORDINARY_AREA_ARMOR_POLICY = "yr-ordinary-positive-blast-armor-v1" as const;
export type YrOrdinaryAreaArmorPolicy = typeof YR_ORDINARY_AREA_ARMOR_POLICY | "legacy";
export type YrAreaArmorProfile = Readonly<Pick<GameProfileDescriptor, "id" | "engine" | "extensionRuntime"> & {
    activeEngine: EngineType;
    activeMod?: string;
}>;

/** Select from mounted content, never from map keys or recorded/lobby options. */
export function resolveYrOrdinaryAreaArmorPolicy(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrOrdinaryAreaArmorPolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_ORDINARY_AREA_ARMOR_POLICY : "legacy";
}

/** Shared mounted-profile eligibility, independently versioned by each
 * narrow selected-stock simulation correction. */
export function isMountedStockYrLegacyProfile(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): boolean {
    return profile?.id === "yr" && profile.engine === EngineType.YurisRevenge &&
        profile.activeEngine === EngineType.YurisRevenge && profile.activeMod === undefined &&
        profile.extensionRuntime === undefined && engineerPolicy === "legacy" && npatch === "none" && phobos === "none";
}

export interface YrAreaArmorBounds { readonly min: number; readonly max: number; }
interface RuleValueReader { has(key: string): boolean; getString(key: string): string; }
interface RuleSectionReader { getSection(name: string): RuleValueReader | undefined; }

/** Bounds are admission only: this correction neither implements nor changes
 * the engine's separate minimum/cap behavior. Hold invalid or out-of-bound cases. */
export function readYrAreaArmorBounds(section: RuleValueReader | undefined): YrAreaArmorBounds | undefined {
    const read = (key: string, defaultValue: number) => {
        if (!section?.has(key)) return defaultValue;
        const value = section.getString(key)?.trim() ?? "";
        return /^\+?\d+$/.test(value) ? Number(value) : NaN;
    };
    const min = read("MinDamage", 1), max = read("MaxDamage", 1000);
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min <= 0 || max < min || max > 0x7fffffff)
        return undefined;
    return Object.freeze({ min, max });
}

/** Independent semantic calculation, not a port of native implementation.
 * Caller must establish ordinary neutral body/projectile provenance. Hold
 * geometry that needs a float-to-native-lepton conversion, sub-one or cap
 * boundaries, and precision-sensitive cases where binary32 and Number
 * integer truncation do not agree. Undefined preserves the existing path. */
export function yrOrdinaryAreaArmorDamage(raw: number, armor: number, distance: number, spread: number,
    percentAtMax: number, existingBody: number, existingAtDistance: number,
    bounds: YrAreaArmorBounds | undefined): number | undefined {
    if (!bounds || !Number.isSafeInteger(raw) || raw <= 0 || raw > 0x7fffffff ||
        !Number.isSafeInteger(distance) || !Number.isSafeInteger(spread) || distance <= 0 || distance > spread ||
        spread > 0x7fffffff || !Number.isFinite(armor) || armor <= 0 ||
        !Number.isFinite(percentAtMax) || percentAtMax <= 0 || percentAtMax > 1 ||
        !Number.isSafeInteger(existingBody) || !Number.isSafeInteger(existingAtDistance)) return undefined;
    if (existingBody !== Math.floor(raw * armor) || existingBody > bounds.max || existingAtDistance < bounds.min ||
        existingAtDistance > bounds.max) return undefined;
    const scale = 1 - (1 - percentAtMax) * distance / spread;
    const attenuated = Math.floor(raw * scale);
    const candidate = Math.floor(attenuated * armor);
    // Native inputs use float storage. Be conservative where explicit
    // rounded intermediates might change the integer under either precision.
    const f = Math.fround, nativeRaw = f(raw), nativeMin = f(nativeRaw * f(percentAtMax));
    const nativeFalloff = f(f(f(nativeRaw - nativeMin) * f(spread - distance)) / f(spread));
    if (Math.floor(f(nativeFalloff + nativeMin)) !== attenuated ||
        Math.floor(f(f(attenuated) * f(armor))) !== candidate) return undefined;
    if (!Number.isSafeInteger(candidate) || candidate < bounds.min || candidate > bounds.max) return undefined;
    return candidate;
}

/** Do not infer native neutral bias if an actual country/parent/house has
 * another authored value. No new firepower or armor multiplier is applied. */
export function yrAreaArmorNeutralHouse(ini: RuleSectionReader, country: string, houseName?: string): boolean {
    const neutral = (section: RuleValueReader | undefined) => ["Armor", "Firepower"].every(key =>
        !section?.has(key) || /^1(?:\.0*)?$/.test(section.getString(key).trim()));
    if (!neutral(houseName === undefined ? undefined : ini.getSection(houseName))) return false;
    const visited = new Set<string>();
    let name = country;
    for (let n = 0; n < 8 && name; n++) {
        const key = name.toLowerCase();
        if (visited.has(key)) return false;
        visited.add(key);
        const section = ini.getSection(name);
        if (!section || !neutral(section)) return false;
        name = section.getString("ParentCountry").trim();
        if (!name || name.toLowerCase() === key) return true;
    }
    return false;
}

/** Hold special delivery/status effects. Ordinary wall permissions and
 * presentation anims do not alter this vehicle body's armor calculation. */
export function isYrOrdinaryAreaArmorProjectile(weapon: WeaponRules, projectile: ProjectileRules,
    warhead: WarheadRules): boolean {
    return Number.isSafeInteger(weapon.damage) && weapon.damage > 0 && !(weapon.isSonic ||
        weapon.useFireParticles || weapon.ambientDamage || weapon.isLaser || weapon.isMagBeam ||
        weapon.isRadBeam || weapon.isElectricBolt || weapon.aresWeaponVisuals?.waveIsLaser ||
        weapon.aresWeaponVisuals?.waveIsBigLaser || weapon.useSparkParticles || weapon.radLevel ||
        weapon.areaFire || weapon.limboLaunch || weapon.spawner || weapon.suicide || weapon.aresChronoPrison ||
        weapon.aresApplyDamage === false) && projectile.isAntiGround && !projectile.isAntiAir &&
        !(projectile.arcing || projectile.inaccurate || projectile.flakScatter || projectile.vertical ||
        projectile.proximity || projectile.ranged || projectile.airburst || projectile.airburstWeapon ||
        projectile.splits || projectile.shrapnelCount || projectile.shrapnelWeapon || projectile.attachedSystem) &&
        warhead.hasOnlyNonnegativeFiniteVerses() && !(warhead.allowZeroDamage || warhead.aresAttachEffect ||
        warhead.aresExtension || warhead.effectsRequireDamage || warhead.sonic || warhead.parasite ||
        warhead.ivanBomb || warhead.bombDisarm || warhead.mindControl || warhead.isLocomotor ||
        warhead.airstrike || warhead.psychedelic || warhead.temporal || warhead.makesDisguise ||
        warhead.electricAssault || warhead.nukeMaker || warhead.causesDelayKill || warhead.culling ||
        warhead.rocker || warhead.radiation || warhead.psychicDamage || warhead.emEffect ||
        warhead.empDuration || warhead.ironCurtainDuration || warhead.paralyzes || warhead.killDriver ||
        warhead.sonarDuration || warhead.disableWeaponsDuration || warhead.relativeDamage ||
        warhead.relativeDamageBuildings || warhead.relativeDamageAircraft || warhead.relativeDamageInfantry ||
        warhead.relativeDamageVehicles || warhead.relativeDamageTerrain || warhead.phobosShieldBreak ||
        warhead.phobosShieldPenetrate || warhead.phobosShieldBreakTypes?.length ||
        warhead.phobosShieldAffectTypes?.length || warhead.phobosShieldPenetrateTypes?.length ||
        warhead.phobosShieldHitLimits || warhead.phobosShieldAbsorbPercent !== undefined ||
        warhead.phobosShieldPassPercent !== undefined);
}
