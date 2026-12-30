// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Independently expressed offline protocol reference for the community
 * ra2-decomp target: retail Yuri's Revenge CD 1.001, little-endian x86.
 * See docs/CnCNetYuri1001DatagramEnvelope.md for pinned source, evidence and
 * the reference's GPL-3.0-or-later / EA Section 7 provenance.
 *
 * Not a transport, packet writer, reliable connection, or event decoder.
 * Caller-provided profile and checksum are not authentication.
 */
export const YURI_1001_INBOUND_ENVELOPE = Object.freeze({
    format: 'yr-retail-1001-cd-inbound-private-udp-envelope-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    direction: 'inbound',
    transport: 'native-udp',
    channel: 'private',
} as const);

export type Yuri1001InboundEnvelopeProfile = typeof YURI_1001_INBOUND_ENVELOPE;

const CHECKSUM_BYTES = 4;
const HEADER_BYTES = 14;
const PAYLOAD_START = CHECKSUM_BYTES + HEADER_BYTES;
const PEER_MAGIC = 0xaa04;
/** Native receive buffer includes the four-byte checksum. Not the CRC
 * routine's separate bound on its input, which excludes that prefix. */
export const YURI_1001_MAX_INBOUND_DATAGRAM_BYTES = 640;
export const YURI_1001_MAX_INBOUND_OPAQUE_PAYLOAD_BYTES = YURI_1001_MAX_INBOUND_DATAGRAM_BYTES - PAYLOAD_START;

export interface Yuri1001InboundPeerEnvelope {
    readonly kind: 'offline-structural-envelope';
    readonly profile: Yuri1001InboundEnvelopeProfile;
    readonly transmittedChecksum: number;
    readonly magic: typeof PEER_MAGIC;
    readonly code: 0 | 1 | 2;
    readonly packetKind: 'data-ack-requested' | 'data-no-ack' | 'ack';
    readonly packetId: number;
    /** Only interpreted by the native connection/session in some modes. */
    readonly destinationByte: number;
    /** Four bytes in wire order: do not infer a routed IPv4 endpoint. */
    readonly forwardAddressBytes: readonly [number, number, number, number];
    /** Both raw bytes AND their x86 uint16 representation, for diagnostics only. */
    readonly forwardPortBytes: readonly [number, number];
    readonly forwardPortU16: number;
    /** Detached copy of bytes following the private header; no event interpretation. */
    readonly payload: Uint8Array;
}

/** Retail Winsock packet fold over the already-separated body.
 * This is not CRC-32. Read little-endian words, zero-pad any partial word,
 * rotate the accumulator by one bit and sum modulo 2^32.
 * The reference checksum input excludes its own 4-byte wire prefix. */
export function yuri1001PacketChecksumReference(body: Uint8Array): number {
    if (!(body instanceof Uint8Array) || body.byteLength >= 640)
        throw new Error('Invalid retail 1.001 checksum body length or type.');
    let sum = 0;
    for (let offset = 0; offset < body.length; offset += 4) {
        let word = 0;
        const count = Math.min(4, body.length - offset);
        for (let byte = 0; byte < count; byte++) {
            word += body[offset + byte] * (2 ** (8 * byte));
        }
        const rotated = ((sum << 1) | (sum >>> 31)) >>> 0;
        sum = (rotated + word) >>> 0;
    }
    return sum;
}

function requireProfile(profile: unknown): void {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile))
        throw new Error('Require the exact declared retail 1.001 CD inbound private UDP profile.');
    const input = profile as Record<string, unknown>;
    for (const [key, value] of Object.entries(YURI_1001_INBOUND_ENVELOPE)) {
        if (!Object.prototype.hasOwnProperty.call(input, key) || input[key] !== value)
            throw new Error('Require the exact declared retail 1.001 CD inbound private UDP profile.');
    }
}

/** Inspect one complete, already-extracted UDP datagram from its caller's
 * offline material. Reject unknown dialects/channels, lengths, codes and
 * incorrect checksum. Success establishes only the explicit structural
 * checks; it is not evidence of causality, session admission or crossplay. */
export function inspectYuri1001InboundPeerEnvelope(profile: unknown, datagram: unknown): Yuri1001InboundPeerEnvelope {
    requireProfile(profile);
    if (!(datagram instanceof Uint8Array) || datagram.byteLength < PAYLOAD_START ||
        datagram.byteLength > YURI_1001_MAX_INBOUND_DATAGRAM_BYTES)
        throw new Error('Invalid complete retail 1.001 inbound UDP envelope length or type.');

    // Own the bytes even when given a view at a nonzero offset (or a Node
    // Buffer, whose slice method would otherwise share backing storage).
    const bytes = new Uint8Array(datagram);
    const view = new DataView(bytes.buffer);
    const transmittedChecksum = view.getUint32(0, true);
    if (yuri1001PacketChecksumReference(bytes.subarray(CHECKSUM_BYTES)) !== transmittedChecksum)
        throw new Error('Retail 1.001 UDP envelope checksum mismatch.');

    if (view.getUint16(4, true) !== PEER_MAGIC)
        throw new Error('Unsupported retail 1.001 channel magic; only private peer envelopes are in scope.');
    const code = bytes[6];
    if (code !== 0 && code !== 1 && code !== 2)
        throw new Error('Unknown retail 1.001 private packet code.');
    if (code === 2 && bytes.length !== PAYLOAD_START)
        throw new Error('Retail 1.001 private acknowledgment must be header-only in this reference.');

    return {
        kind: 'offline-structural-envelope',
        profile: YURI_1001_INBOUND_ENVELOPE,
        transmittedChecksum,
        magic: PEER_MAGIC,
        code,
        packetKind: code === 0 ? 'data-ack-requested' : code === 1 ? 'data-no-ack' : 'ack',
        packetId: view.getUint32(8, true),
        destinationByte: bytes[7],
        forwardAddressBytes: [bytes[12], bytes[13], bytes[14], bytes[15]],
        forwardPortBytes: [bytes[16], bytes[17]],
        forwardPortU16: view.getUint16(16, true),
        payload: bytes.slice(PAYLOAD_START),
    };
}
