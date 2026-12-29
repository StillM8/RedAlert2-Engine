/**
 * The C&C Net master server client.
 *
 * The master server keeps the list of live tunnels. It is a plain text
 * service: every line names a tunnel, the fields are separated by semicolons
 * and the first line is the header that names the fields.
 *
 *     address;country;countrycode;name;password;clients;maxclients;official;
 *     latitude;longitude;version;distance
 *
 * The address carries the port with a colon, so `51.75.126.186:50001` is the
 * tunnel at that address on that port. A tunnel that needs a password is
 * skipped, because the client cannot join one it has no password for.
 *
 * The format is the one the C&C Net client itself reads, so the two agree
 * about which tunnels exist.
 */

import { normalizeAresId } from "@/extensions/ares/AresAiData";

/** A tunnel the master server knows about. */
export interface CnCNetTunnel {
    /** The tunnel's address, as the master server reports it. */
    address: string;
    /** The tunnel's port. */
    port: number;
    /** The tunnel's name. */
    name: string;
    /** How many players are on the tunnel. */
    clients: number;
    /** How many players the tunnel holds. */
    maxClients: number;
    /** The tunnel's protocol version. */
    version: number;
    /** The country the tunnel is in, when the server reports one. */
    country?: string;
    /** The country code the tunnel is in, when the server reports one. */
    countryCode?: string;
    /** Whether the tunnel is an official one. */
    official: boolean;
    /** Whether the tunnel is one the server recommends. */
    recommended: boolean;
    /** Whether the tunnel needs a password. */
    requiresPassword: boolean;
}

/** A player the master server knows about. */
export interface CnCNetPlayer {
    /** The player's name. */
    name: string;
    /** The tunnel the player is on. */
    tunnelAddress: string;
    /** The player's identifier on that tunnel. */
    peerId: number;
    /** The player's country, when the server reports one. */
    country?: string;
}

/** The address of the master server's tunnel list. */
export const CNC_NET_MASTER_URL = "https://cncnet.org";

/**
 * The client for the C&C Net master server.
 *
 * The client is a thin wrapper over the HTTP call, because the interesting
 * part is the parsing.
 */
export class CnCNetMasterClient {
    private readonly baseUrl: string;

    constructor(baseUrl: string = CNC_NET_MASTER_URL) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    }

    /**
     * The tunnels the master server knows about.
     *
     * A record that names no address is skipped, because there is nothing to
     * connect to, and so is one that needs a password or speaks a protocol
     * version the engine does not.
     */
    async listTunnels(supportedVersions?: readonly number[]): Promise<CnCNetTunnel[]> {
        // The base address is the list itself, so the request asks for it
        // by name rather than by an empty path.
        const response = await this.get("/master-list");
        const text = typeof response === "string" ? response : "";
        const tunnels = parseCnCNetMasterList(text);
        if (!supportedVersions || supportedVersions.length === 0) {
            return tunnels;
        }
        return tunnels.filter((tunnel) => supportedVersions.includes(tunnel.version));
    }

    /**
     * The players on a tunnel.
     *
     * The master server's tunnel list does not name the players on a tunnel,
     * so the players are read from the tunnel itself once the client has
     * joined it.
     */
    async listPlayers(tunnelAddress: string): Promise<CnCNetPlayer[]> {
        const response = await this.get(`/api/tunnel/${encodeURIComponent(tunnelAddress)}/players`);
        const records = Array.isArray(response) ? response : [];
        const players: CnCNetPlayer[] = [];
        for (const record of records) {
            const name = readString(record, ["name", "username"]);
            if (!name) {
                continue;
            }
            players.push({
                name,
                tunnelAddress,
                peerId: readNumber(record, ["peerId", "peerid", "id"]) ?? 0,
                ...(readString(record, ["country"]) ? { country: readString(record, ["country"]) } : {}),
            });
        }
        return players;
    }

    /**
     * Announce the peer, so that other players can find it.
     *
     * The peer is announced by the tunnel rather than by the client, so this
     * records the peer's intent rather than announcing it.
     */
    async announcePeer(name: string, tunnelAddress: string, peerId: number): Promise<void> {
        await this.get("/api/announce", {
            name,
            tunnel: tunnelAddress,
            peerId: String(peerId),
        });
    }

    private async get(path: string, query?: Record<string, string>): Promise<unknown> {
        const url = new URL(`${this.baseUrl}${path}`);
        for (const [key, value] of Object.entries(query ?? {})) {
            url.searchParams.set(key, value);
        }
        const response = await fetch(url.toString(), {
            headers: { Accept: "application/json, text/plain" },
        });
        if (!response.ok) {
            throw new Error(`The C&C Net master server answered ${response.status} for ${path}`);
        }
        const text = await response.text();
        if (!text) {
            return undefined;
        }
        try {
            return JSON.parse(text);
        }
        catch {
            // The tunnel list is plain text, not JSON.
            return text;
        }
    }
}

/**
 * The name a player is known by.
 *
 * The master server's names are compared without regard to case, because
 * two players whose names differ only in case are the same player as far as
 * the service is concerned.
 */
export function cnCNetPlayerKey(name: string): string {
    return normalizeAresId(name);
}

/**
 * The tunnels the master server's list names.
 *
 * The list is plain text: every line names a tunnel, the fields are
 * separated by semicolons, and the first line is the header.
 *
 * A line that cannot be read is skipped rather than reported, because the
 * list is a live service and one bad line should not lose the rest.
 */
export function parseCnCNetMasterList(text: string): CnCNetTunnel[] {
    const tunnels: CnCNetTunnel[] = [];
    const seen = new Set<string>();
    const lines = text.split(/\r\n|\n/).filter((line) => line.trim().length > 0);
    // The first line is the header that names the fields.
    for (const line of lines.slice(1)) {
        const tunnel = parseCnCNetMasterLine(line);
        if (!tunnel) {
            continue;
        }
        if (tunnel.requiresPassword) {
            // The client cannot join a tunnel it has no password for.
            continue;
        }
        const key = `${tunnel.address}:${tunnel.port}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        tunnels.push(tunnel);
    }
    return tunnels;
}

/**
 * The tunnel one line of the master list names.
 *
 * The address carries the port with a colon, and the status field says
 * whether the tunnel is an official one, a recommended one, or neither.
 */
export function parseCnCNetMasterLine(line: string): CnCNetTunnel | undefined {
    const parts = line.split(";");
    if (parts.length < 11) {
        return undefined;
    }
    const address = parts[0].trim();
    const separator = address.lastIndexOf(":");
    if (separator <= 0) {
        return undefined;
    }
    const host = address.slice(0, separator);
    const port = Number(address.slice(separator + 1));
    if (!host || !Number.isFinite(port) || port <= 0 || port > 65535) {
        return undefined;
    }
    const status = Number(parts[7]);
    const clients = Number(parts[5]);
    const maxClients = Number(parts[6]);
    const version = Number(parts[10]);
    if (!Number.isFinite(clients) || !Number.isFinite(maxClients) || !Number.isFinite(version)) {
        return undefined;
    }
    return {
        address: host,
        port,
        name: parts[3]?.trim() || host,
        clients,
        maxClients,
        version,
        ...(parts[1]?.trim() ? { country: parts[1].trim() } : {}),
        ...(parts[2]?.trim() ? { countryCode: parts[2].trim() } : {}),
        official: status === 2,
        recommended: status === 1,
        requiresPassword: parts[4]?.trim() !== "0",
    };
}

function readString(record: unknown, keys: string[]): string | undefined {
    if (!record || typeof record !== "object") {
        return undefined;
    }
    const source = record as Record<string, unknown>;
    for (const key of keys) {
        const value = source[key];
        if (typeof value === "string" && value.length > 0) {
            return value;
        }
    }
    return undefined;
}

function readNumber(record: unknown, keys: string[]): number | undefined {
    if (!record || typeof record !== "object") {
        return undefined;
    }
    const source = record as Record<string, unknown>;
    for (const key of keys) {
        const value = source[key];
        if (typeof value === "number" && Number.isFinite(value)) {
            return value;
        }
        if (typeof value === "string" && value.trim() !== "") {
            const parsed = Number(value);
            if (Number.isFinite(parsed)) {
                return parsed;
            }
        }
    }
    return undefined;
}
