/** Bounded offline projection of simple INI overrides for XNA 2.12.10.
 * Source: CnCNet/xna-cncnet-client 01c8f48, GameLobbyBase.WriteSpawnIni,
 * WriteMap, GameMode and Map. Does not generate a launchable native session.
 * Caller supplies every text; never resolve a path or execute an INI directive. */
const MAX_TEXT = 64 * 1024 * 1024;
type Ini = Map<string, Map<string, string>>;
export function readSimpleEffectiveIni(text: string): Ini {
    if (typeof text !== 'string' || text.length > MAX_TEXT || /\0/.test(text))
        throw new Error('Invalid or oversized INI.');
    const result: Ini = new Map();
    let entries: Map<string, string> | undefined;
    for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
        const line = raw.split(';', 1)[0].trim();
        if (!line) continue;
        if (line.startsWith('#')) throw new Error('Unsupported simple INI line.');
        const header = /^\[([^\]]+)\]$/.exec(line);
        if (header) {
            const name = header[1].trim().toLowerCase();
            if (!name || result.has(name)) throw new Error('Ambiguous INI section: ' + name + '.');
            entries = new Map();
            result.set(name, entries);
        } else {
            const at = line.indexOf('=');
            if (!entries || at < 1) throw new Error('Unsupported simple INI syntax.');
            const key = line.slice(0, at).trim().toLowerCase();
            if (!key || entries.has(key)) throw new Error('Ambiguous INI key: ' + key + '.');
            const value = line.slice(at + 1).trim();
            if (value === '$$$TextBlockBegin$$$') throw new Error('Text blocks are not supported by simple projection.');
            entries.set(key, value);
        }
    }
    if (result.get('inisystem')?.get('basedon'))
        throw new Error('Inherited INIs must be independently consolidated; no file path will be opened.');
    return result;
}
type Layer = 'ui' | 'global' | 'mode' | 'map' | 'map-number';
export interface EffectiveSetting { value: string; layer: Layer }
export function projectForcedSpawnSettings(input: {
    ui: string; gameOptions: string; catalog: string; mode: string; mapId: string;
}) {
    const initial = readSimpleEffectiveIni(input.ui).get('settings');
    const global = readSimpleEffectiveIni(input.gameOptions).get('forcedspawninioptions');
    const catalog = readSimpleEffectiveIni(input.catalog);
    const mode = catalog.get(input.mode.toLowerCase()), map = catalog.get(input.mapId.toLowerCase());
    if (!initial || !mode || !map) throw new Error('Missing UI Settings, selected mode or official map metadata.');
    if (!map.get('gamemodes')?.split(',').some(s => s.trim().toLowerCase() === input.mode.toLowerCase()))
        throw new Error('Mode is not listed for this official map.');
    const settings = new Map<string, EffectiveSetting>();
    const apply = (entries: Map<string, string> | undefined, layer: Layer) => {
        for (const [key, value] of entries ?? []) settings.set(key, { value, layer });
    };
    const section = (name: string, explicit: boolean) => {
        if (!name) return undefined;
        const result = catalog.get(name.trim().toLowerCase());
        if (!result && explicit) throw new Error('Referenced forced settings section is missing.');
        return result;
    };
    apply(initial, 'ui');
    apply(global, 'global');
    const modeRef = mode.get('forcedspawninioptions');
    apply(section(modeRef ?? input.mode + 'ForcedSpawnIniOptions', modeRef !== undefined), 'mode');
    const mapRefs = map.get('forcedspawninioptions');
    if (mapRefs) for (const ref of mapRefs.split(',')) apply(section(ref, true), 'map');
    // 2.12.10 Map.ApplySpawnIniCode applies these numeric metadata fields after forced sections.
    for (const name of ['credits', 'unitcount']) {
        const value = map.get(name);
        if (value === undefined || value === '-1') continue;
        if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
            throw new Error('Invalid map numeric override.');
        settings.set(name, { value: String(Number(value)), layer: 'map-number' });
    }
    // The exact client version reads MapCodeININame. A newer CustomIniPath entry
    // is not this version's setting; the default remains mode name plus ".ini".
    return { settings, modeCodeName: mode.get('mapcodeininame') ?? input.mode + '.ini' };
}

/** Narrow simple map-code consolidation only; refuse remaps, includes or
 * unsupported launcher-specific transforms rather than silently dropping them.
 * Results are semantic projections, NOT exact launcher serialization. */
export function projectSimpleMapCode(source: string, overlays: readonly string[]) {
    const original = readSimpleEffectiveIni(source);
    for (const text of overlays) {
        const code = readSimpleEffectiveIni(text);
        for (const [section, changes] of code) {
            if (/^(replacemap|gamemodeincludes|include|\$include|baseini)/i.test(section))
                throw new Error('Map-code transformation not supported by simple projection: ' + section + '.');
            let target = original.get(section);
            if (!target) original.set(section, target = new Map());
            for (const [key, value] of changes) target.set(key, value);
        }
    }
    return original;
}
/** Serialization is deterministic only for our authored projections. It
 * intentionally does not try to emulate the original .NET writer's bytes. */
export function serializeMapProjection(ini: Ini) {
    return [...ini].map(([name, entries]) =>
        '[' + name + ']\r\n' + [...entries].map(([k,v]) => k + '=' + v).join('\r\n') + '\r\n'
    ).join('\r\n');
}
/** Initial network timing, specifically installed yr-patches 326e828. This is
 * not the live lockstep protocol, and MaxAhead may later be recalculated. */
export function installedLegacyTiming(settings: ReadonlyMap<string, EffectiveSetting>) {
    const read = (key: string, fallback: number) => {
        const raw = settings.get(key)?.value;
        if (raw === undefined) return fallback;
        if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw new Error('Invalid timing setting: ' + key);
        return Number(raw);
    };
    const configuredProtocol = read('protocol', 0);
    if (configuredProtocol !== 0 && configuredProtocol !== 2) throw new Error('Unsupported protocol.');
    const frameSendRate = configuredProtocol === 0 ? 2 : read('framesendrate', 4);
    if (frameSendRate < 1) throw new Error('Invalid frame send rate.');
    return {
        configuredProtocol,
        internalProtocolVersion: 2,
        frameSendRate,
        initialMaxAhead: read('maxahead', configuredProtocol === 0 ? 12 : frameSendRate * 6),
        timingRecalculated: configuredProtocol === 0,
    };
}
