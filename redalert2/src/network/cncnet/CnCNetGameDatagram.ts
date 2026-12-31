// Game-facing envelope from yrpp-spawner NetHack.cpp; not the tunnel's outer header or a retail event.
import type { LaunchCheck } from './CnCNetLaunchCheck';
export const MAX_YR_GAME_PAYLOAD = 1024;
export interface LocalBridgePlan {
    readonly bridgePort: number;
    readonly localGameId: number;
    readonly remoteGameIds: ReadonlyMap<string, number>;
}
const valid = (n: number | undefined): n is number =>
    n !== undefined && Number.isInteger(n) && n >= 1 && n <= 65535;
export function localBridgePlan(launch: LaunchCheck): LocalBridgePlan | undefined {
    const { tunnel, port } = launch.session;
    // A V2 tunnel may also be on loopback in a local reference lab, but
    // its Ports are allocated signed slot IDs, not V3 bridge identities.
    if (launch.session.routingMode === "legacy-v2") return undefined;
    if (!tunnel || tunnel.ip !== '127.0.0.1' || !valid(tunnel.port) || !valid(port)) return undefined;
    const seen = new Set([port]),
        remote = new Map<string, number>();
    for (let i = 1; i < launch.players.length; i++) {
        const id = launch.otherGamePorts[i - 1];
        if (!valid(id) || seen.has(id)) return undefined;
        seen.add(id);
        remote.set(launch.players[i].name, id);
    }
    return { bridgePort: tunnel.port, localGameId: port, remoteGameIds: remote };
}
export function writeBridgeGameData(p: LocalBridgePlan, to: string, payload: Uint8Array) {
    const dest = p.remoteGameIds.get(to);
    if (!valid(dest)) throw new Error('Unknown remote game slot.');
    if (!payload.byteLength || payload.byteLength > MAX_YR_GAME_PAYLOAD)
        throw new RangeError('Expected 1–1024 bytes of YR game data.');
    const out = new Uint8Array(4 + payload.byteLength),
        v = new DataView(out.buffer);
    v.setUint16(0, p.localGameId, false);
    v.setUint16(2, dest, false);
    out.set(payload, 4);
    return out;
}
export function readBridgeGameData(
    p: LocalBridgePlan,
    b: Uint8Array,
): { peer: string; payload: Uint8Array } | undefined {
    if (b.byteLength < 5 || b.byteLength > MAX_YR_GAME_PAYLOAD + 4) return undefined;
    const h = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (h.getUint16(2, false) !== p.localGameId) return undefined;
    const from = h.getUint16(0, false);
    for (const [peer, id] of p.remoteGameIds) if (id === from) return { peer, payload: b.slice(4) };
    return undefined;
}
