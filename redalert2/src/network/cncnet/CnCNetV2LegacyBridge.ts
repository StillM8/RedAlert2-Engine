// Independently authored local reference for the explicit Legacy V2 path.
// XNA aaace622... CnCNetTunnel/GetPlayerPortInfo, CnCNetGameLobby/STARTV2;
// server 3c2a5e2... TunnelV2; spawner d442aed... NetHack/Spawner setup.
// See docs/CnCNetCrossplay.md. No native reliable game protocol or readiness.
import { parseLegacyV2AllocatedSlot } from "./CnCNetSession";
import {
    checkLocalOriginalMap, compareCnCNetLaunches, compareLocalGeneratedMaps,
    inspectCnCNetLaunch, readLaunchSections,
} from "./CnCNetLaunchCheck";

export const CNC_NET_LEGACY_V2_XNA_REFERENCE = "aaace622f55b63e31ab41af42ff16a265d513d84";
export const CNC_NET_LEGACY_V2_SPAWNER_REFERENCE = "d442aed24d688a38208b3ef3899c64cf0117f835";
export const CNC_NET_LEGACY_V2_SERVER_REFERENCE = "3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0";
export const CNC_NET_LEGACY_V2_PACKAGE_REFERENCE = "62c2efdb6e72e2c8932f6cb049094691bfeeea9c";

// NetHack has a 1024-byte game body, but the pinned V2 server receives into
// a 1024-byte *total datagram* buffer. This lab does not claim larger frames
// are reliably forwarded by the pinned server or shrink the V3 codec.
export const CNC_NET_LEGACY_V2_MAX_FRAME = 1024;
export const CNC_NET_LEGACY_V2_MAX_PAYLOAD = CNC_NET_LEGACY_V2_MAX_FRAME - 4;
export const CNC_NET_LEGACY_V2_MAX_QUEUED = 64;
export const CNC_NET_LEGACY_V2_MAX_BUFFER = CNC_NET_LEGACY_V2_MAX_FRAME * CNC_NET_LEGACY_V2_MAX_QUEUED;
const ALLOCATION_LIMIT = 256;

export interface LegacyV2Allocation {
    readonly tunnelPort: number;
    readonly slots: readonly number[];
}

function checkPort(port: number) {
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error("A fixed local V2 tunnel port is required.");
}

function checkCount(count: number) {
    if (!Number.isInteger(count) || count < 2 || count > 8)
        throw new Error("Legacy V2 allocation requires 2–8 seats.");
}

/** Bounded strict interpretation of the pinned V2 allocator's bracketed
 * signed decimal response. It proves syntax, not official slot ownership. */
export function parseLegacyV2AllocationResponse(response: string, count: number,
    tunnelPort: number): LegacyV2Allocation {
    checkCount(count);
    checkPort(tunnelPort);
    if (typeof response !== "string" || response.length > ALLOCATION_LIMIT ||
        !/^\[[^\[\]]+\]$/.test(response.trim()))
        throw new Error("Malformed Legacy V2 allocation response.");
    const slots = response.trim().slice(1, -1).split(",").map(raw => parseLegacyV2AllocatedSlot(raw.trim()));
    if (slots.length !== count || slots.some(slot => slot === undefined) || new Set(slots).size !== count)
        throw new Error("Legacy V2 allocation has invalid, duplicate or missing signed slots.");
    return Object.freeze({ tunnelPort, slots: Object.freeze(slots as number[]) });
}

/** Explicit operator-selected, literal-loopback HTTP allocation only.
 * Do not contact a public tunnel, follow redirects, derive an address from
 * STARTV2/INI, or treat an HTTP response as game-ready. One bounded GET. */
export async function requestLocalLegacyV2Allocation(tunnelPort: number, count: number,
    signal?: AbortSignal): Promise<LegacyV2Allocation> {
    checkPort(tunnelPort);
    checkCount(count);
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 5000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
        const response = await fetch("http://127.0.0.1:" + tunnelPort + "/request?clients=" + count, {
            method: "GET", redirect: "error", cache: "no-store",
            credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal,
        });
        if (response.status !== 200 || !response.body) {
            if (response.body) await response.body.cancel();
            throw new Error("Local V2 allocator did not return a successful response.");
        }
        const length = response.headers.get("content-length");
        if (length !== null && (!/^\d+$/.test(length) || Number(length) > ALLOCATION_LIMIT)) {
            await response.body.cancel();
            throw new Error("Local V2 allocation response too large.");
        }
        reader = response.body.getReader();
        const bytes = new Uint8Array(ALLOCATION_LIMIT);
        let at = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value || at + value.byteLength > bytes.byteLength)
                throw new Error("Local V2 allocation response too large.");
            bytes.set(value, at);
            at += value.byteLength;
        }
        return parseLegacyV2AllocationResponse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, at)),
            count, tunnelPort);
    } finally {
        controller.abort();
        if (reader) {
            try { await reader.cancel(); } catch { /* aborted or already read */ }
            reader.releaseLock();
        }
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
    }
}

export interface LegacyV2Seat {
    readonly name: string;
    readonly slot: number;
}
interface LegacyV2LaunchView {
    readonly launchText: string;
    readonly originalMap: File;
    readonly generatedMap: Blob;
}
export interface LegacyV2LocalAdmission {
    readonly mode: string;
    readonly xnaReference: string;
    readonly spawnerReference: string;
    readonly serverReference: string;
    readonly packageReference: string;
    readonly allocation: LegacyV2Allocation;
    /** Host CTCP payload (without the STARTV2 command word). */
    readonly startPayload: string;
    readonly launchViews: readonly LegacyV2LaunchView[];
}

function readStartRoster(input: LegacyV2LocalAdmission) {
    if (input.mode !== "legacy-v2" ||
        input.xnaReference !== CNC_NET_LEGACY_V2_XNA_REFERENCE ||
        input.spawnerReference !== CNC_NET_LEGACY_V2_SPAWNER_REFERENCE ||
        input.serverReference !== CNC_NET_LEGACY_V2_SERVER_REFERENCE ||
        input.packageReference !== CNC_NET_LEGACY_V2_PACKAGE_REFERENCE)
        throw new Error("Only the explicitly pinned local Legacy V2 reference is supported.");
    const { tunnelPort, slots } = input.allocation;
    checkPort(tunnelPort);
    checkCount(slots.length);
    if (slots.some(slot => typeof slot !== "number" || parseLegacyV2AllocatedSlot(String(slot)) !== slot) ||
        new Set(slots).size !== slots.length)
        throw new Error("Invalid Legacy V2 allocation.");
    if (typeof input.startPayload !== "string" || input.startPayload.length > 4096)
        throw new Error("Malformed STARTV2 payload.");
    const fields = input.startPayload.split(";");
    if (fields.length !== 1 + slots.length * 2 || !/^(0|[1-9]\d*)$/.test(fields[0]))
        throw new Error("Malformed STARTV2 roster or match ID.");
    const matchId = Number(fields[0]);
    if (!Number.isSafeInteger(matchId) || matchId < 0 || matchId > 0x7fffffff)
        throw new Error("Invalid STARTV2 match ID.");
    const names = new Set<string>();
    const roster = slots.map((slot, i) => {
        const name = fields[1 + 2 * i], endpoint = fields[2 + 2 * i];
        if (!name || name.length > 128 || name !== name.trim() ||
            /[\u0000-\u0020\u007f;:]/.test(name) || names.has(name.toLowerCase()))
            throw new Error("Invalid or ambiguous STARTV2 name.");
        // This suffix is the allocated signed slot, NOT the tunnel socket
        // port. The actual UDP/TCP endpoint is independently configured.
        if (endpoint !== "127.0.0.1:" + slot)
            throw new Error("STARTV2 disagrees with the ordered local allocation.");
        names.add(name.toLowerCase());
        return Object.freeze({ name, slot });
    });
    return { matchId, roster: Object.freeze(roster), tunnelPort };
}

function checkLaunch(text: string, matchId: number, roster: readonly LegacyV2Seat[], tunnelPort: number) {
    const launch = inspectCnCNetLaunch(text, "legacy-v2");
    if (launch.session.gameId !== matchId || launch.session.tunnel?.ip !== "127.0.0.1" ||
        launch.session.tunnel.port !== tunnelPort || launch.players.length !== roster.length)
        throw new Error("Launch is not the explicitly allocated local V2 match.");
    if (!launch.extraSettings.get("gamepackageversion") && !launch.extraSettings.get("gameclientversion"))
        throw new Error("Explicit launch package/client version label required for local V2.");
    const local = roster.find(seat => seat.name === launch.players[0].name);
    if (!local || local.slot !== launch.session.port ||
        launch.players.slice(1).some((p, i) =>
            roster.find(seat => seat.name === p.name)?.slot !== launch.otherGamePorts[i]))
        throw new Error("Launch signed slot identities disagree with STARTV2 and allocation.");
    const sections = readLaunchSections(text);
    for (let i = 1; i < launch.players.length; i++)
        if (sections.get("other" + i)?.get("ip") !== "0.0.0.0")
            throw new Error("Expected the native tunneled peer IP placeholder.");
    return { launch, local };
}

/** Local out-of-band descriptor/map agreement. No actual native executable,
 * official allocation authority/authentication, game-ready handshake, or
 * deterministic compatibility conclusion follows from this admission. */
export async function admitLegacyV2LocalSession(input: LegacyV2LocalAdmission, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (!Array.isArray(input.allocation?.slots) || !Array.isArray(input.launchViews))
        throw new Error("Explicit local allocation and launch views required.");
    checkCount(input.allocation.slots.length);
    checkCount(input.launchViews.length);
    // Snapshot all explicit strings/descriptor fields before async hashes.
    const snapshot = { ...input, allocation: { ...input.allocation, slots: [...input.allocation.slots] },
        launchViews: input.launchViews.map(view => ({ ...view })) };
    const { matchId, roster, tunnelPort } = readStartRoster(snapshot);
    if (snapshot.launchViews.length !== roster.length)
        throw new Error("Each V2 seat requires one independent launch view.");
    const views = snapshot.launchViews.map(view => {
        if (!(view.originalMap instanceof File) || !(view.generatedMap instanceof Blob))
            throw new Error("Explicit local original and generated map files required.");
        return { view, ...checkLaunch(view.launchText, matchId, roster, tunnelPort) };
    });
    if (new Set(views.map(v => v.local.name)).size !== roster.length ||
        views.filter(v => v.launch.session.isHost).length !== 1)
        throw new Error("Expected distinct V2 launch perspectives and one host.");
    const host = views.find(v => v.launch.session.isHost)!;
    for (const current of views) {
        signal?.throwIfAborted();
        if (current !== host) {
            // Only common launch metadata: V2 routing was checked separately
            // against every ordered allocated slot and same actual endpoint.
            // Do not apply the old inferred V3 local bridge comparator.
            const result = compareCnCNetLaunches(host.launch, current.launch, "recordings");
            if (result.differences.length || result.unchecked.length)
                throw new Error("Local V2 launch descriptors do not completely agree.");
        }
        if (!await checkLocalOriginalMap(current.launch, current.view.originalMap) ||
            !await compareLocalGeneratedMaps(host.view.originalMap, current.view.originalMap, signal))
            throw new Error("Local V2 original map evidence disagrees.");
        if (!await compareLocalGeneratedMaps(host.view.generatedMap, current.view.generatedMap, signal))
            throw new Error("Local V2 generated map bytes disagree.");
    }
    signal?.throwIfAborted();
    return Object.freeze(views.map(view => new CnCNetV2LegacyBridge(matchId, tunnelPort,
        view.local, roster, admissionKey)));
}

const admissionKey = Symbol("local V2 admission");

export interface LegacyV2InboundGameData {
    readonly peer: string;
    readonly payload: Uint8Array;
    readonly datagram: Uint8Array;
}

function readFrame(bytes: Uint8Array) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 5 ||
        bytes.length > CNC_NET_LEGACY_V2_MAX_FRAME) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sender = view.getInt16(0, false), receiver = view.getInt16(2, false);
    // Native V2 first data uses this same header. 0:0 is server ping
    // (50-byte request/12-byte response), not any game message or ack.
    if (sender === receiver) return undefined;
    return { sender, receiver, payload: bytes.subarray(4) };
}

export class CnCNetV2LegacyBridge {
    constructor(readonly matchId: number, readonly tunnelPort: number,
        readonly local: LegacyV2Seat, readonly roster: readonly LegacyV2Seat[], key: symbol) {
        if (key !== admissionKey) throw new Error("Use explicit local Legacy V2 admission.");
        Object.freeze(this);
    }

    /** V2 has only this native four-byte header. No V3 registration, inner
     * versus outer ID pair, magic/control framing or sequence trailer. */
    encodeGameData(peer: string, payload: Uint8Array): Uint8Array {
        const remote = this.roster.find(seat => seat !== this.local && seat.name === peer);
        if (!remote || !(payload instanceof Uint8Array) || !payload.length ||
            payload.length > CNC_NET_LEGACY_V2_MAX_PAYLOAD)
            throw new Error("Invalid local V2 recipient or opaque game payload.");
        const bytes = new Uint8Array(4 + payload.length), view = new DataView(bytes.buffer);
        view.setInt16(0, this.local.slot, false);
        view.setInt16(2, remote.slot, false);
        bytes.set(payload, 4);
        return bytes;
    }

    isOutgoingGameData(bytes: Uint8Array): boolean {
        const frame = readFrame(bytes);
        return !!frame && frame.sender === this.local.slot &&
            this.roster.some(seat => seat !== this.local && seat.slot === frame.receiver);
    }

    readGameData(bytes: Uint8Array): LegacyV2InboundGameData | undefined {
        const frame = readFrame(bytes);
        if (!frame || frame.receiver !== this.local.slot) return undefined;
        const remote = this.roster.find(seat => seat !== this.local && seat.slot === frame.sender);
        if (!remote) return undefined;
        return { peer: remote.name, payload: Uint8Array.from(frame.payload), datagram: Uint8Array.from(bytes) };
    }
}
