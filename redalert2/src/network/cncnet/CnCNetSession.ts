/**
 * The session a C&C Net match is played in.
 *
 * The C&C Net client is a launcher: it writes a `spawn.ini` beside the game
 * and starts the game, and the game reads that file to learn how to join
 * the session. Modern YR launcher builds may provide a local game bridge.
 *
 * The routing subset uses two sections. The tunnel:
 *
 * ```ini
 * [Tunnel]
 * Ip=1.2.3.4
 * Port=10010
 * ```
 *
 * And the session:
 *
 * ```ini
 * [Settings]
 * GameID=1234567
 * Host=1
 * Port=4711
 * Protocol=2
 * FrameSendRate=3
 * MaxAhead=40
 * ```
 *
 * Game events, content parity, lobby identity and retail synchronization are separate from launch routing.
 */

/** The address of a C&C Net tunnel server. */
export interface CnCNetTunnelAddress {
    /** The tunnel's address. */
    ip: string;
    /** The tunnel's port. */
    port: number;
}

/** A C&C Net match session. */
export interface CnCNetMatchSession {
    /** The tunnel the peers are reached through. */
    tunnel?: CnCNetTunnelAddress;
    /** The identifier every peer of the session carries. */
    gameId: number;
    /** Whether this peer is the host of the session. */
    isHost: boolean;
    /** Native launch Port. Normally a positive socket/game ID; only an
     * explicitly inspected Legacy V2 session may carry a signed slot ID. */
    port: number;
    /** Out-of-band reference interpretation, never inferred from an INI. */
    routingMode?: "legacy-v2";
    /** The game network protocol version. The client's default is 2. */
    protocol: number;
    /** How often a frame is sent, in frames. */
    frameSendRate?: number;
    /** How far ahead of the host a client may run, in frames. */
    maxAhead?: number;
}

/** The game network protocol version the C&C Net client uses by default. */
export const CNC_NET_DEFAULT_PROTOCOL = 2;

/**
 * The session as it is read from a `spawn.ini`.
 *
 * The file is read leniently: a missing section means there is no session,
 * and a missing optional setting is not converted to zero. An explicitly
 * malformed ordinary routing field (including a zero port) invalidates the
 * session. Explicit Legacy V2 interprets Settings Port as an allocated
 * signed slot, while Tunnel Port remains a positive socket port.
 */
export function parseCnCNetSession(
    readSection: (name: string) => Map<string, string> | undefined,
    routingMode?: "legacy-v2",
): CnCNetMatchSession | undefined {
    const settings = readSection('Settings');
    if (!settings) {
        return undefined;
    }
    const gameId = readInteger(settings, 'GameID', 0, 0x7fffffff);
    if (routingMode !== undefined && routingMode !== "legacy-v2") return undefined;
    const port = routingMode === "legacy-v2"
        ? parseLegacyV2AllocatedSlot(getValue(settings, 'Port'))
        : readInteger(settings, 'Port', 1, 65535);
    if (gameId === undefined || port === undefined) return undefined;
    const endpoint = readSection('Tunnel');
    const ip = endpoint && readString(endpoint, 'Ip');
    const tunnelPort = endpoint && readInteger(endpoint, 'Port', 1, 65535);
    if ((endpoint || routingMode === "legacy-v2") && (!ip || tunnelPort === undefined)) return undefined;
    const host = readBoolean(settings, 'Host');
    const protocol = readInteger(settings, 'Protocol', 0, 0x7fffffff);
    const frameSendRate = readInteger(settings, 'FrameSendRate', 1, 0x7fffffff);
    const maxAhead = readInteger(settings, 'MaxAhead', 0, 0x7fffffff);
    for (const [key, val] of [
        ['Host', host],
        ['Protocol', protocol],
        ['FrameSendRate', frameSendRate],
        ['MaxAhead', maxAhead],
    ] as const)
        if (getValue(settings, key) !== undefined && val === undefined) return undefined;
    return {
        ...(ip !== undefined && tunnelPort !== undefined ? { tunnel: { ip, port: tunnelPort } } : {}),
        gameId,
        port,
        ...(routingMode === "legacy-v2" ? { routingMode } : {}),
        isHost: host === true,
        protocol: protocol ?? CNC_NET_DEFAULT_PROTOCOL,
        ...(frameSendRate === undefined ? {} : { frameSendRate }),
        ...(maxAhead === undefined ? {} : { maxAhead }),
    };
}

/** The pinned .NET V2 allocator draws a signed 16-bit ID with an exclusive
 * upper bound of 32767. Zero and -1 are valid allocations; they are not
 * V3's special destination IDs. This strict decimal parser is used only
 * for explicitly selected Legacy V2 routing. */
export function parseLegacyV2AllocatedSlot(value: string | undefined): number | undefined {
    if (typeof value !== "string" || value !== value.trim() || !/^(0|-?[1-9]\d{0,4})$/.test(value)) return undefined;
    const slot = Number(value);
    return Number.isInteger(slot) && slot >= -32768 && slot <= 32766 ? slot : undefined;
}

function getValue(section: Map<string, string>, key: string): string | undefined {
    const folded = key.toLowerCase(),
        direct = section.get(key) ?? section.get(folded);
    if (direct !== undefined) return direct;
    for (const [name, value] of section) if (name.toLowerCase() === folded) return value;
}
function readString(section: Map<string, string>, key: string): string | undefined {
    const value = getValue(section, key);
    if (value === undefined) {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}

function readInteger(section: Map<string, string>, key: string, min: number, max: number): number | undefined {
    const value = readString(section, key);
    if (value === undefined) {
        return undefined;
    }
    const parsed = Number(value);
    return /^\d+$/.test(value) && Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
        ? parsed
        : undefined;
}

function readBoolean(section: Map<string, string>, key: string): boolean | undefined {
    const value = readString(section, key);
    if (value === undefined) {
        return undefined;
    }
    const lower = value.toLocaleLowerCase('en-US');
    if (lower === 'yes' || lower === 'true' || lower === '1') return true;
    if (lower === 'no' || lower === 'false' || lower === '0') return false;
    return undefined;
}
