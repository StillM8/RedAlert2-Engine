/**
 * The C&C Net master server client.
 *
 * The master server keeps the list of live tunnels and the players on them.
 * A peer asks it for the tunnels, and for the players on a tunnel, and it
 * announces itself so that other players can find it.
 *
 * The master server is an HTTP service. The tunnel announces itself to it
 * with a `GET` carrying its version, name, port, current and maximum client
 * counts and its passwords, and the client asks it for the same information
 * about the tunnels and the players.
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

/** The address of the master server. */
export const CNC_NET_MASTER_URL = "https://master.cncnet.com";

/**
 * The client for the C&C Net master server.
 *
 * The client is a thin wrapper over the HTTP calls, because the master
 * server's answers are plain lists and the interesting part is the parsing.
 */
export class CnCNetMasterClient {
    private readonly baseUrl: string;

    constructor(baseUrl: string = CNC_NET_MASTER_URL) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    }

    /**
     * The tunnels the master server knows about.
     *
     * The server answers with a list of objects, each of which names a
     * tunnel. A record that does not name an address is skipped, because
     * there is nothing to connect to.
     */
    async listTunnels(): Promise<CnCNetTunnel[]> {
        const response = await this.get("/api/tunnels");
        const records = Array.isArray(response) ? response : [];
        const tunnels: CnCNetTunnel[] = [];
        for (const record of records) {
            const address = readString(record, ["address", "ip", "host"]);
            if (!address) {
                continue;
            }
            tunnels.push({
                address,
                port: readNumber(record, ["port"]) ?? 0,
                name: readString(record, ["name"]) ?? address,
                clients: readNumber(record, ["clients"]) ?? 0,
                maxClients: readNumber(record, ["maxClients", "maxclients"]) ?? 0,
                version: readNumber(record, ["version"]) ?? 0,
            });
        }
        return tunnels;
    }

    /**
     * The players on a tunnel.
     *
     * A record that names no player is skipped, because there is nobody to
     * talk to.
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
            headers: { Accept: "application/json" },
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
            throw new Error(`The C&C Net master server answered ${path} with something that is not JSON`);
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
