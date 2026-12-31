import { localBridgePlan,type LocalBridgePlan } from './CnCNetGameDatagram';
/** Local XNA launcher checks. Never resolve a file-supplied URL, path or peer. */
import { parseCnCNetSession, parseLegacyV2AllocatedSlot, type CnCNetMatchSession } from './CnCNetSession';
export const MAX_SPAWN_BYTES = 256 * 1024,
    MAX_MAP_BYTES = 64 * 1024 * 1024;
export interface LaunchPlayer {
    name: string;
    side: number;
    color: number;
    spectator: boolean;
}
export interface LaunchCheck {
    session: CnCNetMatchSession;
    mapName: string;
    gameMode: string;
    scenario: string;
    seed: number;
    aiCount: number;
    players: LaunchPlayer[];
    otherGamePorts: (number | undefined)[];
    mapSha1?: string;
    mapId?: string;
    packedOptions?: string;
    extraSettings: Map<string, string>;
    houseSettings: Map<string, string>;
}
function isHouse(s: string) {
    return /^(spawnlocations|isspectator|househandicaps|housecountries|housecolors|multi[1-8]_alliances)$/.test(s);
}
export function readLaunchSections(text: string, withReplayManifest = false) {
    if (text.length > MAX_SPAWN_BYTES) throw new Error('Launch file is too large (256 KiB limit).');
    const sections = new Map<string, Map<string, string>>();
    let current: Map<string, string> | undefined;
    for (const raw of text.split(/\r\n|\n|\r/)) {
        const line = raw.trim();
        if (!line || /^[;#]/.test(line)) continue;
        if (line.startsWith('[')) {
            const header = /^\[([^\]]+)\]\s*(?:;.*)?$/.exec(line);
            if (!header) throw new Error('Invalid section header.');
            const name = header[1].trim().toLowerCase();
            current = undefined;
            if (/^other\d+$/.test(name) && !/^other[1-7]$/.test(name))
                throw new Error('Invalid remote player slot.');
            if (/^multi\d+_alliances$/.test(name) && !/^multi[1-8]_alliances$/.test(name))
                throw new Error('Invalid alliance house slot.');
            if (name !== 'settings' && name !== 'tunnel' && !/^other[1-7]$/.test(name) && !isHouse(name)
                && !(withReplayManifest && name === 'replayfilehashes')) continue;
            if (sections.has(name)) throw new Error('Duplicate launch section: ' + name);
            current = new Map();
            sections.set(name, current);
        } else if (current) {
            const at = line.indexOf('=');
            if (at < 1) throw new Error('Invalid launch setting.');
            const key = line.slice(0, at).trim().toLowerCase();
            if (current.has(key)) throw new Error('Duplicate launch setting: ' + key);
            current.set(key, line.slice(at + 1).trim());
        }
    }
    return sections;
}
function integer(s: string | undefined, name: string, min: number, max: number) {
    if (s === undefined || !/^-?\d+$/.test(s) || !Number.isSafeInteger(+s) || +s < min || +s > max)
        throw new Error('Invalid or missing ' + name + '.');
    return Number(s);
}
function required(f: Map<string, string>, name: string) {
    const s = f.get(name.toLowerCase());
    if (!s || s.length > 512 || /[\u0000-\u001f\u007f]/.test(s))
        throw new Error('Invalid or missing ' + name + '.');
    return s;
}
function flag(s: string | undefined, name: string) {
    if (/^(true|yes|1)$/i.test(s ?? '')) return true;
    if (/^(false|no|0)$/i.test(s ?? '')) return false;
    throw new Error('Invalid or missing ' + name + '.');
}
function player(f: Map<string, string>): LaunchPlayer {
    return {
        name: required(f, 'Name'),
        side: integer(f.get('side'), 'Side', -1, 0x7fffffff),
        color: integer(f.get('color'), 'Color', -1, 0x7fffffff),
        spectator: flag(f.get('isspectator'), 'IsSpectator'),
    };
}
const knownSettings = new Set(
    'name scenario uigamemode uimapname mapid playercount side isspectator color customloadscreen aiplayers seed port host gameid protocol framesendrate maxahead mapsha1 broadcastedgameoptionvalues enablereplayrecording replayfileout'.split(
        ' ',
    ),
);
/** Explicit mode is out-of-band evidence. Do not infer it from Protocol,
 * endpoint, sign of a Port, or any default setting in the launch file. */
export function inspectCnCNetLaunch(text: string, routingMode?: "legacy-v2"): LaunchCheck {
    const sections = readLaunchSections(text),
        f = sections.get('settings'),
        session = parseCnCNetSession((n) => sections.get(n.toLowerCase()), routingMode);
    if (!f || !session)
        throw new Error('No valid multiplayer launch session (check GameID, Port and network settings).');
    flag(f.get('host'), 'Host');
    if (!f.has('protocol') || (session.protocol !== 0 && session.protocol !== 2))
        throw new Error('Unsupported or missing game protocol (expected 0 or 2).');
    const count = integer(f.get('playercount'), 'PlayerCount', 2, 8),
        aiCount = integer(f.get('aiplayers'), 'AIPlayers', 0, 8 - count);
    const players = [player(f)],
        otherGamePorts: (number | undefined)[] = [];
    for (let i = 1; i < 8; i++) {
        const p = sections.get('other' + i);
        if (i < count !== !!p) throw new Error('PlayerCount disagrees with [Other' + i + '].');
        if (p) {
            players.push(player(p));
            const port = p.get('port');
            if (routingMode === "legacy-v2") {
                const slot = parseLegacyV2AllocatedSlot(port);
                if (slot === undefined) throw new Error('Invalid or missing Legacy V2 Other' + i + ' slot.');
                otherGamePorts.push(slot);
            } else {
                otherGamePorts.push(p.has('port') ? integer(port, 'Other' + i + '.Port', 1, 65535) : undefined);
            }
        }
    }
    if (new Set(players.map((p) => p.name.toLowerCase())).size !== players.length)
        throw new Error('Duplicate player names in launch roster.');
    if (routingMode === "legacy-v2" && new Set([session.port, ...otherGamePorts]).size !== players.length)
        throw new Error('Duplicate Legacy V2 allocated slots in launch roster.');
    const sha = f.get('mapsha1'),
        extraSettings = new Map([...f].filter(([k]) => !knownSettings.has(k))),
        houseSettings = new Map<string, string>();
    for (const [name, entries] of sections)
        if (isHouse(name)) for (const [k, v] of entries) houseSettings.set('[' + name + '].' + k, v);
    return {
        session,
        players,
        otherGamePorts,
        aiCount,
        extraSettings,
        houseSettings,
        mapName: required(f, 'UIMapName'),
        gameMode: required(f, 'UIGameMode'),
        scenario: required(f, 'Scenario'),
        seed: integer(f.get('seed'), 'Seed', -2147483648, 2147483647),
        mapId: f.has('mapid') ? required(f, 'MapID') : undefined,
        mapSha1: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha.toLowerCase() : undefined,
        packedOptions: f.get('broadcastedgameoptionvalues'),
    };
}
export function compareCnCNetLaunches(
    a: LaunchCheck, b: LaunchCheck, perspective: 'peers' | 'recordings' = 'peers',
) {
    const differences: string[] = [],
        unchecked: string[] = [];
    const eq = (label: string, x: unknown, y: unknown) => {
        if (x !== y) differences.push(label);
    };
    const sameLocal = a.players[0].name.toLowerCase() === b.players[0].name.toLowerCase();
    if (sameLocal && perspective === 'recordings') {
        eq('recorder host role', a.session.isHost, b.session.isHost);
    } else {
        if (sameLocal) differences.push('Both files describe the same local player');
        if (a.session.isHost && b.session.isHost) differences.push('Both players claim host');
        if (a.players.length === 2 && b.players.length === 2 && !a.session.isHost && !b.session.isHost)
            differences.push('Neither player is host in this two-player match');
    }
    eq('game ID', a.session.gameId, b.session.gameId);
    eq('game protocol', a.session.protocol, b.session.protocol);
    eq('seed', a.seed, b.seed);
    eq('game mode', a.gameMode, b.gameMode);
    eq('scenario', a.scenario, b.scenario);
    // Installed XNA 2.12.10 writes the official map ID, but only includes
    // the original map digest in lobby broadcast data, not this launch file.
    if (a.mapId && b.mapId) eq('official map ID', a.mapId, b.mapId);
    else if (a.mapId || b.mapId) unchecked.push('official map ID');
    eq('AI count', a.aiCount, b.aiCount);
    eq('frame send rate', a.session.frameSendRate, b.session.frameSendRate);
    eq('maximum lead', a.session.maxAhead, b.session.maxAhead);
    if (!a.mapSha1 || !b.mapSha1) unchecked.push('original map digest');
    else eq('original map digest', a.mapSha1, b.mapSha1);
    if (a.packedOptions === undefined || b.packedOptions === undefined) unchecked.push('broadcast game options');
    else eq('broadcast game options', a.packedOptions, b.packedOptions);
    const roster = (p: LaunchPlayer[]) =>
        JSON.stringify([...p].sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0)));
    eq('human roster (names, sides, colors, spectators)', roster(a.players), roster(b.players));
    // For the explicit modern local bridge profile, [Settings]Port and each
    // [OtherN]Port are game-facing identities, NOT the per-machine bridge
    // socket in [Tunnel]Port. Both peers must assign the same IDs to names.
    // Native recording setup comparison does not depend on live routing.
    if (perspective === 'peers') {
        const label = 'local bridge game-facing player IDs';
        const bridgeA=localBridgePlan(a),bridgeB=localBridgePlan(b);
        if (!bridgeA || !bridgeB) unchecked.push(label);
        else {
            const ids=(launch:LaunchCheck,bridge:LocalBridgePlan)=>
                new Map([...bridge.remoteGameIds,[launch.players[0].name,bridge.localGameId] as const]);
            const left=ids(a,bridgeA),right=ids(b,bridgeB);
            if (left.size!==right.size || [...left].some(([name,id])=>right.get(name)!==id))
                differences.push(label);
        }
    }
    const compare = (x: Map<string, string>, y: Map<string, string>, label: string) => {
        for (const k of [...new Set([...x.keys(), ...y.keys()])].sort()) eq(label + ': ' + k, x.get(k), y.get(k));
    };
    compare(a.extraSettings, b.extraSettings, 'launch option');
    compare(a.houseSettings, b.houseSettings, 'house setup');
    return { differences, unchecked };
}
export async function readLocalLaunchFile(file: File) {
    if (file.size > MAX_SPAWN_BYTES) throw new Error('Launch file is too large (256 KiB limit).');
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        text = new TextDecoder('windows-1252').decode(bytes);
    }
    return inspectCnCNetLaunch(text);
}
export async function checkLocalOriginalMap(launch: LaunchCheck, file: File) {
    if (!launch.mapSha1) throw new Error('This launch file has no usable original-map fingerprint.');
    if (/^spawnmap\.ini$/i.test(file.name))
        throw new Error('Choose the original map, not the generated spawnmap.ini.');
    if (file.size > MAX_MAP_BYTES) throw new Error('Original map is too large (64 MiB limit).');
    if (!globalThis.crypto?.subtle) throw new Error('Map verification requires HTTPS or localhost.');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', await file.arrayBuffer()));
    return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') === launch.mapSha1;
}

/** Generated maps are a different artifact from the source-map SHA1. Mode
 * overlays, forced map code and launcher transforms can change their bytes.
 * No attempt is made to locate the files using paths from spawn.ini. */
export function validateGeneratedMap(file: Blob) {
    if (!file.size || file.size > MAX_MAP_BYTES)
        throw new Error('Choose a nonempty generated map of at most 64 MiB.');
}
export async function compareLocalGeneratedMaps(a: Blob, b: Blob, signal?: AbortSignal) {
    validateGeneratedMap(a);
    validateGeneratedMap(b);
    signal?.throwIfAborted();
    if (a.size !== b.size) return false;
    // Bounded memory even for large maps; compare exact bytes, not INI serialization.
    for (let at = 0; at < a.size; at += 256 * 1024) {
        signal?.throwIfAborted();
        const [x, y] = await Promise.all([
            a.slice(at, at + 256 * 1024).arrayBuffer(),
            b.slice(at, at + 256 * 1024).arrayBuffer(),
        ]);
        signal?.throwIfAborted();
        const left = new Uint8Array(x), right = new Uint8Array(y);
        if (left.length !== right.length) return false;
        for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
    }
    return true;
}
