/**
 * The C&C Net tunnel packet.
 *
 * The tunnel server relays a peer's traffic to another peer. The packet it
 * receives and sends has a fixed header, which the tunnel server reads in
 * `CnCNet/Net/Tunnel/TunnelV3.cs`:
 *
 * - bytes 0 to 3: the sender's identifier, an unsigned 32-bit number.
 * - bytes 4 to 7: the receiver's identifier, an unsigned 32-bit number.
 * - byte 8 onwards: the command and its payload.
 *
 * The identifiers are read with `BitConverter.ToUInt32`, which is the
 * platform's byte order, so on the little-endian servers that run the
 * service they are little-endian. The tunnel's own payload is big-endian,
 * because the C client writes it that way.
 */

import { CnCNetCommand } from "./CnCNetProtocol";

/** The identifier a peer uses when it is not addressed to anyone. */
export const CNC_NET_ANY_PEER = 0;

/** The identifier a peer uses when it addresses every peer on the tunnel. */
export const CNC_NET_BROADCAST_PEER = 0xffffffff;

/** The size of the tunnel packet header, in bytes. */
export const CNC_NET_TUNNEL_HEADER_SIZE = 8;

/**
 * A tunnel packet.
 *
 * The header holds the two identifiers and the payload, which is the
 * command and whatever the command carries.
 */
export interface CnCNetTunnelPacket {
    /** The identifier of the peer that sent the packet. */
    senderId: number;
    /** The identifier of the peer the packet is for. */
    receiverId: number;
    /** The command the payload carries. */
    command: CnCNetCommand;
    /** The command's payload. */
    payload: Uint8Array;
}

/**
 * Write a tunnel packet.
 *
 * The identifiers are little-endian, because the tunnel server reads them
 * with the platform's byte order.
 */
export function writeCnCNetTunnelPacket(packet: CnCNetTunnelPacket): Uint8Array {
    // The command is always written, because the tunnel reads it from
    // byte 8 of every packet it receives.
    const bytes = new Uint8Array(CNC_NET_TUNNEL_HEADER_SIZE + 1 + packet.payload.byteLength);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, packet.senderId >>> 0, true);
    view.setUint32(4, packet.receiverId >>> 0, true);
    bytes[CNC_NET_TUNNEL_HEADER_SIZE] = packet.command;
    bytes.set(packet.payload, CNC_NET_TUNNEL_HEADER_SIZE + 1);
    return bytes;
}

/**
 * Read a tunnel packet.
 *
 * A packet that is too short to hold the header is refused, and so is one
 * whose command byte is missing, because there is no sensible way to act on
 * either.
 */
export function readCnCNetTunnelPacket(bytes: Uint8Array): CnCNetTunnelPacket {
    if (bytes.byteLength < CNC_NET_TUNNEL_HEADER_SIZE + 1) {
        throw new RangeError("The C&C Net tunnel packet is too short to hold a header and a command");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const senderId = view.getUint32(0, true);
    const receiverId = view.getUint32(4, true);
    const command = bytes[CNC_NET_TUNNEL_HEADER_SIZE];
    const payload = bytes.subarray(CNC_NET_TUNNEL_HEADER_SIZE + 1);
    return { senderId, receiverId, command: command as CnCNetCommand, payload };
}

/**
 * Whether a packet is addressed to this peer.
 *
 * A packet addressed to nobody is a ping, and one addressed to everybody is
 * a broadcast. Both are meant for the peer that sent it, so both count.
 */
export function isCnCNetPacketForPeer(packet: CnCNetTunnelPacket, peerId: number): boolean {
    return packet.receiverId === peerId ||
        packet.receiverId === CNC_NET_BROADCAST_PEER ||
        packet.receiverId === CNC_NET_ANY_PEER;
}
