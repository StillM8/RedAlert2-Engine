// The relay is deliberately limited to explicit IPv4 addresses on a trusted LAN.
export const LAN_RELAY_PROTOCOL = "RA2-LAN-1";
// The invitation code syntax is unchanged. Auth v2 binds this private relay
// route to one exact portable build (or a separately opted-in dev identity).
export const LAN_RELAY_AUTH_VERSION = 2;
export const LAN_RELAY_BUILD_MISMATCH = "Local relay build mismatch. Use the same updated prototype ZIP on every client and host.";
export const LAN_RELAY_NAME_CONFLICT = "This player name is already in use in the room. Choose a different Player Name and reconnect.";
export function isLanRelayBuildId(id: unknown): id is string {
    return typeof id === "string" && /^(?:portable|development):[0-9a-f]{40}$/.test(id);
}
export const LAN_RELAY_MAX_FRAME = 1024 * 1024;
export const LAN_RELAY_MAX_BUFFER = 16 * 1024 * 1024;
export const LAN_RELAY_MAX_MEMBERS = 9;
export type LanRelayRole = "host" | "guest";
export interface LanRelayCode { role: LanRelayRole; address: string; port: number; token: string; }

export function isPrivateLanAddress(address: string): boolean {
    if (!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(address)) return false;
    const [a,b,c,d] = address.split(".").map(Number);
    if ([a,b,c,d].some(n => n > 255) || d === 0 || d === 255) return false;
    return address === "127.0.0.1" || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function formatLanRelayCode(code: LanRelayCode): string {
    return [LAN_RELAY_PROTOCOL, code.role, code.address, code.port, code.token].join(":");
}

export function parseLanRelayCode(input: string): LanRelayCode {
    const [prefix, role, address, portText, token, ...extra] = input.trim().split(":");
    const port = Number(portText);
    if (prefix !== LAN_RELAY_PROTOCOL || extra.length || (role !== "host" && role !== "guest") ||
        !isPrivateLanAddress(address ?? "") || !/^[1-9]\d{0,4}$/.test(portText ?? "") || port > 65535 ||
        !/^[0-9a-f]{32}$/.test(token ?? "")) {
        throw new Error("Invalid local relay code. Copy the complete host or guest code printed by the LAN relay.");
    }
    return {role,address,port,token};
}

export type RelayIdentity = {id: string; name: string};
export type RelayClientMessage =
    | {type: "auth"; version: typeof LAN_RELAY_AUTH_VERSION; buildId: string; role: LanRelayRole; token: string; self: RelayIdentity}
    | {type: "name"; name: string}
    | {type: "app"; to?: string; except?: string; payload: unknown}
    | {type: "chat"; text: string};
export type RelayServerMessage =
    | {type: "welcome"; version: typeof LAN_RELAY_AUTH_VERSION; buildId: string; roomId: string; hostId: string; members: RelayIdentity[]}
    | {type: "members"; members: RelayIdentity[]}
    | {type: "app"; from: RelayIdentity; payload: unknown}
    | {type: "chat"; from: RelayIdentity; text: string; timestamp: number};

// Native WebViews and HTTPS pages intentionally do not opt into plaintext
// relays. The supported prototype runs each desktop's own localhost build.
export function isLocalRelayBrowserOrigin(origin: string): boolean {
    try {
        const u = new URL(origin);
        return u.origin === origin && u.protocol === "http:" &&
            (u.hostname === "localhost" || u.hostname === "127.0.0.1");
    } catch {return false;}
}
