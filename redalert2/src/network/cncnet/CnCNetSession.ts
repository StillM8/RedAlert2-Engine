/**
 * The session a C&C Net match is played in.
 *
 * The C&C Net client is a launcher: it writes a `spawn.ini` beside the game
 * and starts the game, and the game reads that file to learn how to join
 * the session. The retail `dplayx.dll` does the same for the tunnel.
 *
 * The file has two sections. The tunnel:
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
 * The engine's multiplayer is lockstep, and the C&C Net session is a
 * configuration of that lockstep rather than a different mechanism, so the
 * session is read into the same shape the rest of the engine uses.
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
    /** The port the peers of the session talk to each other on. */
    port: number;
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
 * and a value that is not a number means the value is absent rather than
 * zero, because a zero port or a zero game identifier would be a session
 * to the wrong place.
 */
export function parseCnCNetSession(
    readSection: (name: string) => Map<string, string> | undefined,
): CnCNetMatchSession | undefined {
    const settings = readSection("Settings");
    if (!settings) {
        return undefined;
    }
    const gameId = readNumber(settings, "GameID");
    const port = readNumber(settings, "Port");
    if (gameId === undefined || port === undefined) {
        // Without the session's identifier and port there is no session to
        // join, however the file is otherwise filled in.
        return undefined;
    }
    const tunnelSection = readSection("Tunnel");
    const tunnelIp = tunnelSection ? readString(tunnelSection, "Ip") : undefined;
    const tunnelPort = tunnelSection ? readNumber(tunnelSection, "Port") : undefined;

    return {
        ...(tunnelIp !== undefined && tunnelPort !== undefined
            ? { tunnel: { ip: tunnelIp, port: tunnelPort } }
            : {}),
        gameId,
        isHost: readBoolean(settings, "Host") === true,
        port,
        protocol: readNumber(settings, "Protocol") ?? CNC_NET_DEFAULT_PROTOCOL,
        ...(readNumber(settings, "FrameSendRate") === undefined
            ? {}
            : { frameSendRate: readNumber(settings, "FrameSendRate") }),
        ...(readNumber(settings, "MaxAhead") === undefined
            ? {}
            : { maxAhead: readNumber(settings, "MaxAhead") }),
    };
}

function readString(section: Map<string, string>, key: string): string | undefined {
    const value = section.get(key);
    if (value === undefined) {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}

function readNumber(section: Map<string, string>, key: string): number | undefined {
    const value = readString(section, key);
    if (value === undefined) {
        return undefined;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function readBoolean(section: Map<string, string>, key: string): boolean | undefined {
    const value = readString(section, key);
    if (value === undefined) {
        return undefined;
    }
    const lower = value.toLocaleLowerCase("en-US");
    if (lower === "yes" || lower === "true" || lower === "1") return true;
    if (lower === "no" || lower === "false" || lower === "0") return false;
    return undefined;
}
