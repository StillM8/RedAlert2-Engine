import {
    CNC_NET_TUNNEL_HEADER_SIZE,
} from "./CnCNetTunnelPacket";

/**
 * The tunnel's liveness check.
 *
 * The tunnel answers a ping with the same tag, which is how a client checks
 * that a tunnel is alive and how far away it is. The ping is fifty bytes,
 * the tag sits at offset eight, and both identifiers stay zero, which is
 * what marks it as a ping.
 *
 * The format was read from the C&C Net client that ships with the service,
 * `DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelCommunicator.cs`, whose
 * `SendUdpPing` builds it.
 */

/** The size of the tunnel's ping packet, in bytes. */
export const CNC_NET_PING_SIZE = 50;

/** The offset the ping's tag sits at, in bytes. */
export const CNC_NET_PING_TAG_OFFSET = 8;

/**
 * The tunnel's ping.
 *
 * The tag is what the tunnel echoes, so the answer can be matched to the
 * question.
 */
export function writeCnCNetPing(tag: number): Uint8Array {
    const packet = new Uint8Array(CNC_NET_PING_SIZE);
    new DataView(packet.buffer).setUint32(CNC_NET_PING_TAG_OFFSET, tag >>> 0, true);
    return packet;
}

/**
 * The tag in a tunnel's answer to a ping.
 *
 * An answer that is too short to hold the tag is not an answer, so it is
 * reported as no tag at all.
 */
export function readCnCNetPingTag(bytes: Uint8Array): number | undefined {
    if (bytes.byteLength < CNC_NET_TUNNEL_HEADER_SIZE + 4) {
        return undefined;
    }
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        .getUint32(CNC_NET_PING_TAG_OFFSET, true);
}
