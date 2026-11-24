/**
 * Shared Ares ParticleSystem/Particle definitions.
 *
 * Particle systems are rule objects, not animations.  Keeping their parsed
 * relationship here lets damage effects, weapon bolts, and later terrain or
 * superweapon effects consume the same authored data without teaching each
 * renderer about INI sections.
 */

export interface AresParticleTypeRules {
    id: string;
    image?: string;
    /** Ares ParticleType Palette= override for shape particles. */
    palette?: string;
    behavesLike?: string;
    maxEC?: number;
    maxDC?: number;
    damage?: number;
    /** Ares gas-particle damage radius in map cells; simulation use remains pending. */
    damageRange?: number;
    warhead?: string;
    velocity?: number;
    deacc?: number;
    windEffect?: number;
    translucency?: number;
    translucent?: boolean;
    deleteOnStateLimit?: boolean;
    endStateAI?: number;
    startStateAI?: number;
    nextParticle?: string;
    stateAIAdvance?: number;
    xVelocity?: number;
    yVelocity?: number;
    minZVelocity?: number;
    zVelocityRange?: number;
    colorList?: number[][];
    startColor1?: [number, number, number];
    startColor2?: [number, number, number];
    colorSpeed?: number;
}

export interface AresParticleSystemRules {
    id: string;
    holdsWhat?: string;
    behavesLike?: string;
    particle?: AresParticleTypeRules;
    particleCap?: number;
    spawnFrames?: number;
    spawnRadius?: number;
    slowdown?: number;
    spawnCutoff?: number;
    spawnTranslucencyCutoff?: number;
    spawnSparkPercentage?: number;
    sparkSpawnFrames?: number;
    /** ParticleSystem Spark velocity bias, in X/Y/Z particle units. */
    spawnDirection?: [number, number, number];
    /** ParticleSystem lifetime in simulation frames; -1 means externally ended. */
    lifetime?: number;
    lightSize?: number;
    oneFrameLight?: boolean;
}

interface IniSection {
    entries: Map<string, unknown>;
    has(key: string): boolean;
    getString(key: string, defaultValue?: string): string | undefined;
    getBool(key: string, defaultValue?: boolean): boolean;
    getNumber(key: string, defaultValue?: number): number;
}

interface IniFile {
    /** Keep this boundary structural so Rules' lightweight INI interface can pass through. */
    getSection(name: string): any;
}

function normalizeId(id: string): string {
    return id.trim().toLocaleLowerCase("en-US");
}

function optionalString(section: IniSection, key: string): string | undefined {
    const value = section.getString(key)?.trim();
    return value && value.toLocaleLowerCase("en-US") !== "none" ? value : undefined;
}

function optionalNumber(section: IniSection, key: string): number | undefined {
    if (!section.has(key)) return undefined;
    return section.getNumber(key);
}

function parseVector3(value: string | undefined): [number, number, number] | undefined {
    if (!value) return undefined;
    const parts = value.split(/[, ]+/).map(component => Number(component.trim()));
    return parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)
        ? [parts[0], parts[1], parts[2]]
        : undefined;
}

function parseColor(value: string | undefined): [number, number, number] | undefined {
    if (!value) return undefined;
    const parts = value.split(/[, ]+/).map(component => Number(component.trim()));
    return parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)
        ? [parts[0], parts[1], parts[2]]
        : undefined;
}

function parseColorList(value: string | undefined): number[][] | undefined {
    if (!value) return undefined;
    const colors = [...value.matchAll(/\(([^)]+)\)/g)]
        .map(match => match[1].split(",").map(component => Number(component.trim())))
        .filter(color => color.length >= 3 && color.every(component => Number.isFinite(component)))
        .map(color => color.slice(0, 3));
    return colors.length ? colors : undefined;
}

function readList(ini: IniFile, sectionName: string): string[] {
    const section = ini.getSection(sectionName);
    if (!section) return [];
    return [...section.entries.values()]
        .filter((value): value is string => typeof value === "string")
        .map(value => value.trim())
        .filter(Boolean);
}

export function parseAresParticleTypeRules(
    ini: IniFile,
): ReadonlyMap<string, AresParticleTypeRules> {
    const result = new Map<string, AresParticleTypeRules>();
    // Ares registers a NextParticle name even when it is omitted from the
    // [Particles] index. Walk the successor graph as well as the explicit
    // list so MO chains are not silently reduced to a missing successor.
    const pending = [...readList(ini, "Particles")];
    const queued = new Set(pending.map(normalizeId));
    while (pending.length) {
        const id = pending.shift()!;
        const section = ini.getSection(id);
        if (!section || result.has(normalizeId(id))) continue;
        const nextParticle = optionalString(section, "NextParticle");
        result.set(normalizeId(id), {
            id,
            image: optionalString(section, "Image"),
            palette: optionalString(section, "Palette"),
            behavesLike: optionalString(section, "BehavesLike"),
            maxEC: optionalNumber(section, "MaxEC"),
            maxDC: optionalNumber(section, "MaxDC"),
            damage: optionalNumber(section, "Damage"),
            damageRange: optionalNumber(section, "DamageRange"),
            warhead: optionalString(section, "Warhead"),
            velocity: optionalNumber(section, "Velocity"),
            deacc: optionalNumber(section, "Deacc"),
            windEffect: optionalNumber(section, "WindEffect"),
            translucency: optionalNumber(section, "Translucency"),
            translucent: section.has("Translucent") ? section.getBool("Translucent") : undefined,
            deleteOnStateLimit: section.has("DeleteOnStateLimit") ? section.getBool("DeleteOnStateLimit") : undefined,
            endStateAI: optionalNumber(section, "EndStateAI"),
            startStateAI: optionalNumber(section, "StartStateAI"),
            nextParticle,
            stateAIAdvance: optionalNumber(section, "StateAIAdvance"),
            xVelocity: optionalNumber(section, "XVelocity"),
            yVelocity: optionalNumber(section, "YVelocity"),
            minZVelocity: optionalNumber(section, "MinZVelocity"),
            zVelocityRange: optionalNumber(section, "ZVelocityRange"),
            colorList: parseColorList(section.getString("ColorList")),
            startColor1: parseColor(section.getString("StartColor1")),
            startColor2: parseColor(section.getString("StartColor2")),
            colorSpeed: optionalNumber(section, "ColorSpeed"),
        });
        if (nextParticle && !queued.has(normalizeId(nextParticle))) {
            queued.add(normalizeId(nextParticle));
            pending.push(nextParticle);
        }
    }
    return result;
}

export function parseAresParticleSystemRules(
    ini: IniFile,
    particleTypes: ReadonlyMap<string, AresParticleTypeRules>,
): ReadonlyMap<string, AresParticleSystemRules> {
    const result = new Map<string, AresParticleSystemRules>();
    for (const id of readList(ini, "ParticleSystems")) {
        const section = ini.getSection(id);
        if (!section) continue;
        const holdsWhat = optionalString(section, "HoldsWhat");
        result.set(normalizeId(id), {
            id,
            holdsWhat,
            behavesLike: optionalString(section, "BehavesLike"),
            particle: holdsWhat
                ? particleTypes.get(normalizeId(holdsWhat))
                : undefined,
            particleCap: optionalNumber(section, "ParticleCap"),
            spawnFrames: optionalNumber(section, "SpawnFrames"),
            spawnRadius: optionalNumber(section, "SpawnRadius"),
            slowdown: optionalNumber(section, "Slowdown"),
            spawnCutoff: optionalNumber(section, "SpawnCutoff"),
            spawnTranslucencyCutoff: optionalNumber(section, "SpawnTranslucencyCutoff"),
            spawnSparkPercentage: optionalNumber(section, "SpawnSparkPercentage"),
            sparkSpawnFrames: optionalNumber(section, "SparkSpawnFrames"),
            spawnDirection: parseVector3(section.getString("SpawnDirection")),
            lifetime: optionalNumber(section, "Lifetime"),
            lightSize: optionalNumber(section, "LightSize"),
            oneFrameLight: section.has("OneFrameLight")
                ? section.getBool("OneFrameLight")
                : undefined,
        });
    }
    return result;
}

export function resolveAresParticleSystems(
    ids: readonly string[] | undefined,
    definitions: ReadonlyMap<string, AresParticleSystemRules> | undefined,
): AresParticleSystemRules[] {
    return (ids ?? [])
        .map(id => id.trim())
        .filter(Boolean)
        .map(id => definitions?.get(normalizeId(id)) ?? { id });
}
