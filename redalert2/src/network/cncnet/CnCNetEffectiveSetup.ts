/** Bounded offline projection of simple INI overrides for XNA 2.12.10.
 * Source: CnCNet/xna-cncnet-client 01c8f48, GameLobbyBase.WriteSpawnIni,
 * WriteMap, GameMode and Map. Does not generate a launchable native session.
 * Caller supplies every text; never resolve a path or execute an INI directive. */
const MAX_TEXT = 64 * 1024 * 1024;
type Ini = Map<string, Map<string, string>>;
// Consumers of launch settings use folded keys; map code needs the original
// spellings for the client's ordinal comparisons and for rule/trigger IDs.
function parseIni(text: string, exact: boolean): Ini {
    if (typeof text !== 'string' || text.length > MAX_TEXT || /\0/.test(text))
        throw new Error('Invalid or oversized INI.');
    const result: Ini = new Map();
    const sectionNames = new Set<string>();
    let entries: Map<string, string> | undefined, keyNames = new Set<string>();
    for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
        const line = raw.split(';', 1)[0].trim();
        if (!line) continue;
        if (line.startsWith('#')) throw new Error('Unsupported simple INI line.');
        const header = /^\[([^\]]+)\]$/.exec(line);
        if (header) {
            const spelling = header[1].trim(), folded = spelling.toLowerCase();
            if (exact && (spelling !== header[1] || !raw.startsWith('['))) throw new Error('Noncanonical map section header.');
            if (exact && XNA_OBJECT_GROUPS.some(g => g.toLowerCase() === folded && g !== spelling))
                throw new Error('Noncanonical map object section: ' + spelling + '.');
            const name = exact ? spelling : folded;
            if (!name || sectionNames.has(folded)) throw new Error('Ambiguous INI section: ' + name + '.');
            sectionNames.add(folded);
            entries = new Map(); keyNames = new Set();
            result.set(name, entries);
        } else {
            const at = line.indexOf('=');
            if (!entries || at < 1) throw new Error('Unsupported simple INI syntax.');
            const spelling = line.slice(0, at).trim(), folded = spelling.toLowerCase();
            const key = exact ? spelling : folded;
            if (!key || keyNames.has(folded)) throw new Error('Ambiguous INI key: ' + key + '.');
            const value = line.slice(at + 1).trim();
            if (value === '$$$TextBlockBegin$$$') throw new Error('Text blocks are not supported by simple projection.');
            keyNames.add(folded);
            entries.set(key, value);
        }
    }
    if ([...result].some(([section, entries]) => section.toLowerCase() === 'inisystem' &&
        [...entries].some(([k, v]) => k.toLowerCase() === 'basedon' && v)))
        throw new Error('Inherited INIs must be independently consolidated; no file path will be opened.');
    return result;
}
export const readSimpleEffectiveIni = (text: string): Ini => parseIni(text, false);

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

export const XNA_OBJECT_GROUPS = ['Aircraft', 'Infantry', 'Units', 'Structures', 'Terrain'] as const;

/** XNA 2.12.10 MapCodeHelper.ApplyMapCode(IniFile, IniFile). Explicit texts only;
 * never read a path in a file. This is the semantic map-code stage, NOT WriteMap. */
export function projectXnaMapCode(source: string, overlays: readonly string[]) {
    if (overlays.length > 32 || overlays.reduce((n, s) => n + s.length, source.length) > MAX_TEXT)
        throw new Error('Map code exceeds the total input limit.');
    const map = parseIni(source, true);
    const sectionSpellings = new Map([...map.keys()].map(s => [s.toLowerCase(), s]));
    const keySpellings = new Map<string, Map<string, string>>();
    let work = 0, replaced = 0, removed = 0;
    function spend(chars: number) {
        if ((work += chars) > MAX_TEXT * 2) throw new Error('Map remap exceeds its processing limit.');
    }
    for (const text of overlays) {
        const code = parseIni(text, true);
        for (const section of code.keys()) {
            if (/^(replacemap|gamemodeincludes|#include|include|\$include|baseini)/i.test(section)
                && !XNA_OBJECT_GROUPS.some(group => section === 'ReplaceMap' + group))
                throw new Error('Map-code transformation not supported by simple projection: ' + section + '.');
        }
        for (const group of XNA_OBJECT_GROUPS) {
            const directive = 'ReplaceMap' + group, remaps = code.get(directive);
            if (!remaps) continue;
            code.delete(directive); // consumed, not a gameplay rules section
            const rows = map.get(group);
            if (!rows || !remaps.size) continue;
            const idOf = (row: string) => {
                if (group === 'Terrain') return row;
                const a = row.indexOf(',');
                if (a < 0) return 'N/A'; // original client's sentinel for incomplete records
                const b = row.indexOf(',', a + 1);
                return row.slice(a + 1, b < 0 ? undefined : b);
            };
            const byId = new Map<string, string[]>();
            function index(key: string, row: string) {
                const id = idOf(row);
                if (!byId.has(id)) byId.set(id, []);
                byId.get(id)!.push(key);
            }
            for (const [key, row] of rows) { spend(row.length + 1); index(key, row); }
            // The native list is live between rules, but each individual rule
            // snapshots its matches. Thus A=B followed by B=C is a cascade.
            for (const [id, target] of remaps) {
                const keys = byId.get(id); if (!keys) continue;
                byId.delete(id);
                for (const key of keys) {
                    const old = rows.get(key)!;
                    spend(old.length + 1);
                    let value = '';
                    if (target) {
                        // Replace every *literal* occurrence in the original
                        // matching row, including tags/owner; JS $ substitutions
                        // must not reinterpret the authored replacement.
                        let n = 0, at = 0;
                        while ((at = old.indexOf(id, at)) >= 0) { n++; at += id.length; }
                        const size = old.length + n * (target.length - id.length);
                        if (size > 1024*1024) throw new Error('Expanded map object row is too large.');
                        spend(size);
                        value = old.split(id).join(target);
                        replaced++;
                    } else removed++;
                    rows.set(key, value); // original retains the numbered key with empty value
                    index(key, value);
                }
            }
        }
        // The pinned library's consolidation adds/replaces keys, not empty sections.
        for (const [section, changes] of code) {
            if (!changes.size) continue;
            let target = map.get(section);
            if (!target) {
                if (sectionSpellings.has(section.toLowerCase())) throw new Error('Conflicting map section spelling.');
                map.set(section, target = new Map()); sectionSpellings.set(section.toLowerCase(),section);
            }
            let spellings = keySpellings.get(section);
            if (!spellings) keySpellings.set(section,spellings = new Map([...target.keys()].map(k=>[k.toLowerCase(),k])));
            for (const [key, value] of changes) {
                if (!target.has(key) && spellings.has(key.toLowerCase())) throw new Error('Conflicting map key spelling.');
                target.set(key, value); spellings.set(key.toLowerCase(),key);
            }
        }
    }
    return { map, replaced, removed };
}

/** Preserve historical folded-lookup API for setup diagnostics only. The
 * exact-spelling projection above is required for actual map serialization. */
export function projectSimpleMapCode(source: string, overlays: readonly string[]): Ini {
    const { map } = projectXnaMapCode(source, overlays);
    return new Map([...map].map(([name, rows]) =>
        [name.toLowerCase(), new Map([...rows].map(([key,v]) => [key.toLowerCase(),v]))]));
}

/** Compare ordered pre-placed rows ONLY. Row order is material to creation
 * order. No labels/paths, endpoint data or arbitrary row text is emitted. */
export function compareXnaMapObjects(projected: Ini, generatedText: string) {
    const observed = parseIni(generatedText, true);
    let compared = 0;
    for (const group of XNA_OBJECT_GROUPS) {
        const a = [...(projected.get(group) ?? [])], b = [...(observed.get(group) ?? [])];
        for (let i=0; i < Math.max(a.length,b.length); i++) {
            if (!a[i] || !b[i] || a[i][0] !== b[i][0] || a[i][1] !== b[i][1])
                return { compared, firstDifference: { group, row: i } };
            compared++;
        }
    }
    if (!compared) throw new Error('Neither map has a pre-placed object row to compare.');
    return { compared, firstDifference: null };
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
