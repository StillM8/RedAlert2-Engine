// Independently authored compatibility layer for the *static* V3 launcher
// path. References are protocol facts, not imported upstream implementation:
// XNA aaace622... V3TunnelNegotiationManager (ID/STARTV3),
// V3GameTunnelBridge and V3TunnelCommunicator (wire); YR spawner d442aed...
// NetHack.cpp (inner game wrapper); server 3c2a5e2... TunnelV3.cs
// (fixed receive buffer). See docs/CnCNetCrossplay.md.
// This is an opaque transport experiment. It cannot certify native simulation.
import {
    localBridgePlan, MAX_YR_GAME_PAYLOAD, writeBridgeGameData,
    readBridgeGameData, type LocalBridgePlan,
} from "./CnCNetGameDatagram";
import {
    checkLocalOriginalMap, compareCnCNetLaunches, compareLocalGeneratedMaps,
    inspectCnCNetLaunch, readLaunchSections, type LaunchCheck,
} from "./CnCNetLaunchCheck";
import {
    CnCNetCommand, CNC_NET_TUNNEL_HEADER_SIZE, readCnCNetTunnelPacket,
    writeCnCNetTunnelPacket,
} from "./CnCNetTunnelPacket";

export const CNC_NET_STATIC_V3_XNA_REFERENCE = "aaace622f55b63e31ab41af42ff16a265d513d84";
export const CNC_NET_STATIC_V3_SPAWNER_REFERENCE = "d442aed24d688a38208b3ef3899c64cf0117f835";
// Pinned V3 server ReceiveFrom has a 1024-byte total datagram buffer;
// unlike the raw NetHack 1024-byte body limit, both headers count here.
// Do not silently truncate an otherwise valid native datagram or assume
// that every deployment accepts the full inner payload.
export const CNC_NET_STATIC_V3_SERVER_REFERENCE = "3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0";
export const CNC_NET_STATIC_V3_MAX_FRAME = 1024;
export const CNC_NET_STATIC_V3_MAX_PAYLOAD = Math.min(MAX_YR_GAME_PAYLOAD,
    CNC_NET_STATIC_V3_MAX_FRAME - CNC_NET_TUNNEL_HEADER_SIZE - 4);
export const CNC_NET_STATIC_V3_MAX_QUEUED = 64;
export const CNC_NET_STATIC_V3_MAX_BUFFER = CNC_NET_STATIC_V3_MAX_FRAME * CNC_NET_STATIC_V3_MAX_QUEUED;

export interface StaticV3Player {
    readonly name: string;
    readonly v3Id: number;
    readonly gameId: number;
}

interface LocalLaunchView {
    readonly launchText: string;
    readonly originalMap: File;
    readonly generatedMap: Blob;
}

/** Local, out-of-band reference admission. These are source reference pins,
 * not assertions that a native binary is installed, trusted or running.
 * The chosen mode and loopback endpoint are explicit operator inputs. No
 * address from a launch file or STARTV3 is dereferenced or opened. */
export interface StaticV3LocalAdmission {
    readonly mode: string;
    readonly xnaReference: string;
    readonly spawnerReference: string;
    readonly channelName: string;
    readonly startPayload: string;
    readonly tunnelPort: number;
    readonly launchViews: readonly LocalLaunchView[];
}

export interface StaticV3InboundGameData {
    readonly peer: string;
    readonly payload: Uint8Array;
    /** The full inner YR game-facing wrapper (unchanged). */
    readonly gameDatagram: Uint8Array;
}

function exactText(value: string, label: string) {
    if (typeof value !== "string" || !value || value.length > 128 ||
        value !== value.trim() || /[\u0000-\u0020\u007f;:]/.test(value) ||
        new TextDecoder().decode(new TextEncoder().encode(value)) !== value)
        throw new Error("Invalid exact " + label + ".");
}

function decimal(text: string, min: number, max: number, name: string) {
    if (!/^(0|[1-9]\d*)$/.test(text)) throw new Error("Invalid " + name + ".");
    const value = Number(text);
    if (!Number.isSafeInteger(value) || value < min || value > max)
        throw new Error("Invalid " + name + ".");
    return value;
}

/** This is the historical deterministic *routing* ID derivation, not a
 * cryptographic identity or substitute for launcher authentication. */
export async function deriveStaticV3PlayerId(player: string, channel: string): Promise<number> {
    exactText(player, "player name");
    exactText(channel, "channel name");
    if (!globalThis.crypto?.subtle) throw new Error("Static V3 reference requires Web Crypto.");
    const utf8 = new TextEncoder().encode(player + ":" + channel);
    const digest = await crypto.subtle.digest("SHA-1", utf8);
    return new DataView(digest).getUint32(0, true);
}

async function readStartRoster(input: StaticV3LocalAdmission) {
    if (input.mode !== "static-v3")
        throw new Error("Only explicitly selected static V3 is supported in this local experiment.");
    if (input.xnaReference !== CNC_NET_STATIC_V3_XNA_REFERENCE ||
        input.spawnerReference !== CNC_NET_STATIC_V3_SPAWNER_REFERENCE)
        throw new Error("Unsupported launcher or spawner source reference.");
    const port = input.tunnelPort;
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error("A fixed local tunnel port is required.");
    exactText(input.channelName, "channel name");
    if (typeof input.startPayload !== "string" || input.startPayload.length > 4096)
        throw new Error("Invalid STARTV3 payload.");
    const fields = input.startPayload.split(";"), count = (fields.length - 1) / 3;
    if (!Number.isInteger(count) || count < 2 || count > 8)
        throw new Error("Invalid STARTV3 player count.");
    const matchId = decimal(fields[0], 0, 0x7fffffff, "STARTV3 match ID");
    const roster: StaticV3Player[] = [], names = new Set<string>(), ids = new Set<number>();
    for (let i = 0; i < count; i++) {
        const at = 1 + i * 3;
        // 0 / all-ones are the tunnel's special destination IDs, not seats.
        const v3Id = decimal(fields[at], 1, 0xfffffffe, "STARTV3 V3 ID");
        const name = fields[at + 1];
        exactText(name, "STARTV3 name");
        if (names.has(name.toLowerCase()) || ids.has(v3Id))
            throw new Error("Ambiguous STARTV3 roster.");
        if (fields[at + 2] !== "127.0.0.1:" + port)
            throw new Error("STARTV3 does not name the fixed local static tunnel.");
        if (v3Id !== await deriveStaticV3PlayerId(name, input.channelName))
            throw new Error("STARTV3 V3 ID disagrees with its exact player and channel.");
        names.add(name.toLowerCase());
        ids.add(v3Id);
        // Host's ordered STARTV3 entry position, never this view's [OtherN].
        roster.push(Object.freeze({ name, v3Id, gameId: 48000 - i }));
    }
    return { matchId, roster: Object.freeze(roster) };
}

function verifyLaunchBinding(launch: LaunchCheck, matchId: number, roster: readonly StaticV3Player[]) {
    const game = localBridgePlan(launch);
    if (!game || launch.session.gameId !== matchId || launch.players.length !== roster.length)
        throw new Error("Launch is not the matching local V3 bridge match.");
    const local = roster.find(p => p.name === launch.players[0].name);
    if (!local || local.gameId !== game.localGameId || game.remoteGameIds.size !== roster.length - 1 ||
        roster.some(p => p !== local && game.remoteGameIds.get(p.name) !== p.gameId))
        throw new Error("Launch game-facing identities disagree with ordered STARTV3.");
    return { game, local };
}

/** Validated out-of-band launch/map agreement for a local reference lab,
 * before opening any socket. All participants have distinct local launch
 * perspectives and game-facing identity mappings. This is not an official
 * lobby, binary compatibility check, native peer-ready handshake, replay
 * parity proof, or permission to send traffic to a CnCNet service. */
export async function admitStaticV3LocalSession(input: StaticV3LocalAdmission, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (!Array.isArray(input.launchViews) || input.launchViews.length < 2 || input.launchViews.length > 8)
        throw new Error("Invalid local launch perspectives.");
    // Snapshot the explicit descriptor; asynchronous hash work must not use
    // a later changed mode, tunnel endpoint, roster or launch text.
    const admittedInput = { ...input, launchViews: input.launchViews.map(view => ({ ...view })) };
    const { matchId, roster } = await readStartRoster(admittedInput);
    if (admittedInput.launchViews.length !== roster.length)
        throw new Error("Each STARTV3 player needs one independent local launch view.");
    const views = admittedInput.launchViews.map(view => {
        if (!(view.originalMap instanceof File) || !(view.generatedMap instanceof Blob))
            throw new Error("Explicit local original and generated map files are required.");
        const launch = inspectCnCNetLaunch(view.launchText);
        if (!launch.extraSettings.get("gameclientversion"))
            throw new Error("An explicit launch client-version label is required for the local lab.");
        // The pinned native Tunnel::RecvFrom replaces the sender address
        // with zero and the sender ID in the port field. NetHack then
        // matches *both* against each configured OtherN endpoint.
        // Require the explicit placeholder emitted by the pinned launcher
        // before admitting a native-facing local static V3 descriptor.
        const sections = readLaunchSections(view.launchText);
        for (let i = 1; i < launch.players.length; i++)
            if (sections.get("other" + i)?.get("ip") !== "0.0.0.0")
                throw new Error("Expected the native tunneled peer IP placeholder.");
        return { view, launch, ...verifyLaunchBinding(launch, matchId, roster) };
    });
    const locals = new Set(views.map(v => v.local.name));
    if (locals.size !== roster.length || views.filter(v => v.launch.session.isHost).length !== 1)
        throw new Error("Local launch perspectives are duplicated or lack one host.");
    const host = views.find(v => v.launch.session.isHost)!;
    for (const current of views) {
        signal?.throwIfAborted();
        if (current !== host) {
            const result = compareCnCNetLaunches(host.launch, current.launch);
            if (result.differences.length || result.unchecked.length)
                throw new Error("Local launch views do not completely agree.");
        }
        if (!await checkLocalOriginalMap(current.launch, current.view.originalMap))
            throw new Error("Local original map digest mismatch.");
        // The original native SHA-1 field is a content identifier, not an
        // authentication proof. The local lab can also require exact bytes.
        if (!await compareLocalGeneratedMaps(host.view.originalMap, current.view.originalMap, signal))
            throw new Error("Local original map bytes disagree.");
        if (!await compareLocalGeneratedMaps(host.view.generatedMap, current.view.generatedMap, signal))
            throw new Error("Local generated map bytes disagree.");
    }
    signal?.throwIfAborted();
    return Object.freeze(views.map(v => new CnCNetV3StaticBridge(
        matchId, admittedInput.tunnelPort, v.local, roster, v.game, admissionKey,
    )));
}

// A caller receives plans only after local admission. No public-network
// discovery, arbitrary endpoint, socket or engine readiness in this codec.
const admissionKey = Symbol("local static V3 admission");

export class CnCNetV3StaticBridge {
    readonly #game: LocalBridgePlan;
    readonly local: StaticV3Player;
    readonly roster: readonly StaticV3Player[];
    readonly matchId: number;
    readonly tunnelPort: number;

    constructor(matchId: number, tunnelPort: number, local: StaticV3Player,
        roster: readonly StaticV3Player[], game: LocalBridgePlan, key: symbol) {
        if (key !== admissionKey) throw new Error("Use local static V3 admission.");
        this.matchId = matchId;
        this.tunnelPort = tunnelPort;
        this.local = local;
        this.roster = roster;
        this.#game = { ...game, remoteGameIds: new Map(game.remoteGameIds) };
        Object.freeze(this);
    }

    /** Bare eight-byte introduction. There is no registration response; the
     * caller must not equate writing it with a reachable or ready game. */
    registrationPacket(): Uint8Array {
        return writeCnCNetTunnelPacket({
            senderId: this.local.v3Id, receiverId: 0,
            command: CnCNetCommand.Register, payload: new Uint8Array(0),
        });
    }

    encodeGameData(peer: string, payload: Uint8Array): Uint8Array {
        if (!(payload instanceof Uint8Array)) throw new Error("Expected opaque YR game bytes.");
        return this.wrapGameDatagram(writeBridgeGameData(this.#game, peer, payload));
    }

    /** Accept the native game's full inner wrapper unchanged, after checking
     * its sender and destination. Static V3 adds only the 8-byte outer header. */
    wrapGameDatagram(datagram: Uint8Array): Uint8Array {
        if (!(datagram instanceof Uint8Array) || datagram.length < 5 ||
            datagram.length > 4 + CNC_NET_STATIC_V3_MAX_PAYLOAD)
            throw new Error("YR game datagram exceeds the local static V3 tunnel capacity or is empty.");
        const header = new DataView(datagram.buffer, datagram.byteOffset, datagram.byteLength);
        const destination = this.roster.find(p => p !== this.local && p.gameId === header.getUint16(2, false));
        if (header.getUint16(0, false) !== this.local.gameId || !destination)
            throw new Error("YR game datagram has an unrecognized sender or recipient.");
        return writeCnCNetTunnelPacket({
            senderId: this.local.v3Id, receiverId: destination.v3Id,
            command: CnCNetCommand.GameData, payload: datagram,
        });
    }

    /** Provides the local proxy's independent outbound check. Exact sender,
     * receiver and inner wrapper must match one admitted pair. Registration
     * and control frames are never accepted as game data. */
    isOutgoingGameData(bytes: Uint8Array): boolean {
        const frame = this.readFrame(bytes);
        if (!frame || frame.senderId !== this.local.v3Id) return false;
        const remote = this.roster.find(p => p !== this.local && p.v3Id === frame.receiverId);
        if (!remote) return false;
        const h = new DataView(frame.payload.buffer, frame.payload.byteOffset, frame.payload.byteLength);
        return h.getUint16(0, false) === this.local.gameId && h.getUint16(2, false) === remote.gameId;
    }

    readGameData(bytes: Uint8Array): StaticV3InboundGameData | undefined {
        const frame = this.readFrame(bytes);
        if (!frame || frame.receiverId !== this.local.v3Id) return undefined;
        const remote = this.roster.find(p => p !== this.local && p.v3Id === frame.senderId);
        if (!remote) return undefined;
        const inner = readBridgeGameData(this.#game, frame.payload);
        if (!inner || inner.peer !== remote.name) return undefined;
        return { peer: remote.name, payload: Uint8Array.from(inner.payload),
            gameDatagram: Uint8Array.from(frame.payload) };
    }

    private readFrame(bytes: Uint8Array) {
        if (!(bytes instanceof Uint8Array) || bytes.length < CNC_NET_TUNNEL_HEADER_SIZE + 5 ||
            bytes.length > CNC_NET_STATIC_V3_MAX_FRAME) return undefined;
        const frame = readCnCNetTunnelPacket(bytes);
        if (frame.command !== CnCNetCommand.GameData || frame.payload.length < 5 ||
            frame.payload.length > 4 + CNC_NET_STATIC_V3_MAX_PAYLOAD) return undefined;
        return frame;
    }
}
