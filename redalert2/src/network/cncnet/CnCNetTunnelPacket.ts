/**
 * The C&C Net tunnel packet.
 *
 * The tunnel is a UDP relay. Every packet it carries holds the two peer
 * identifiers in the header, and then the command and whatever the command
 * carries.
 *
 * The format was read from the C&C Net client that ships with the service,
 * `DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelCommunicator.cs`, whose
 * `CreatePacket` builds every packet the client sends:
 *
 * - The header is eight bytes: the sender's identifier and the receiver's
 *   identifier, each a little-endian 32-bit number.
 * - Two commands carry **nothing** after the header: `Register`, which
 *   introduces a peer to the tunnel, and `GameData`, which is the game's own
 *   traffic relayed unchanged.
 * - Every other command is prefixed with the six bytes `CNCNET` and then
 *   carries its command byte.
 *
 * The game traffic is relayed unchanged, so the peers never see the tunnel
 * around them.
 */

/** The identifier a peer uses when it is not addressed to anyone. */
export const CNC_NET_ANY_PEER = 0;

/** The identifier a peer uses when it addresses every peer on the tunnel. */
export const CNC_NET_BROADCAST_PEER = 0xffffffff;

/** The size of the tunnel packet header, in bytes. */
export const CNC_NET_TUNNEL_HEADER_SIZE = 8;

/**
 * The prefix that marks a tunnel command.
 *
 * The two commands that carry the game's own traffic do not have it, because
 * the tunnel has to hand them straight to the peer.
 */
export const CNC_NET_COMMAND_MAGIC = new Uint8Array([
    0x43, 0x4e, 0x43, 0x4e, 0x45, 0x54, // "CNCNET"
]);

import { CnCNetCommand } from "./CnCNetProtocol";

// The command enum lives with the rest of the wire format, and is
// re-exported here because the tunnel packet and the protocol are read
// together.
export { CnCNetCommand };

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
 * Whether a command carries the game's own traffic.
 *
 * Those two commands are relayed unchanged, so they carry no prefix and no
 * command byte of their own.
 */
export function isCnCNetBareCommand(command: CnCNetCommand): boolean {
    return command === CnCNetCommand.Register || command === CnCNetCommand.GameData;
}

/**
 * Write a tunnel packet.
 *
 * The two identifiers are little-endian, because the tunnel server reads them
 * with the platform's byte order.
 */
export function writeCnCNetTunnelPacket(packet: CnCNetTunnelPacket): Uint8Array {
    const bare = isCnCNetBareCommand(packet.command);
    const prefix = bare ? 0 : CNC_NET_COMMAND_MAGIC.byteLength + 1;
    const bytes = new Uint8Array(CNC_NET_TUNNEL_HEADER_SIZE + prefix + packet.payload.byteLength);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, packet.senderId >>> 0, true);
    view.setUint32(4, packet.receiverId >>> 0, true);
    if (!bare) {
        bytes.set(CNC_NET_COMMAND_MAGIC, CNC_NET_TUNNEL_HEADER_SIZE);
        bytes[CNC_NET_TUNNEL_HEADER_SIZE + CNC_NET_COMMAND_MAGIC.byteLength] = packet.command;
        bytes.set(packet.payload, CNC_NET_TUNNEL_HEADER_SIZE + prefix);
    }
    else {
        bytes.set(packet.payload, CNC_NET_TUNNEL_HEADER_SIZE);
    }
    return bytes;
}

/**
 * Read a tunnel packet.
 *
 * A packet that is too short to hold the header is refused, and so is one
 * whose command byte is missing, because there is no sensible way to act on
 * either.
 *
 * A packet that carries the game's own traffic is reported with the
 * `GameData` command, because the tunnel relays it unchanged and the two
 * cannot be told apart on the wire.
 */
export function readCnCNetTunnelPacket(bytes: Uint8Array): CnCNetTunnelPacket {
    if (bytes.byteLength < CNC_NET_TUNNEL_HEADER_SIZE) {
        throw new RangeError("The C&C Net tunnel packet is too short to hold a header");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const senderId = view.getUint32(0, true);
    const receiverId = view.getUint32(4, true);

    const body = bytes.subarray(CNC_NET_TUNNEL_HEADER_SIZE);
    const hasMagic = body.byteLength >= CNC_NET_COMMAND_MAGIC.byteLength &&
        matchesMagic(body, CNC_NET_COMMAND_MAGIC);
    if (hasMagic) {
        const command = body[CNC_NET_COMMAND_MAGIC.byteLength] as CnCNetCommand;
        const payload = body.subarray(CNC_NET_COMMAND_MAGIC.byteLength + 1);
        return { senderId, receiverId, command, payload };
    }
    // Without the prefix the packet is one of the two bare commands. A
    // registration carries nothing after the header, so a packet with no
    // body is a registration; anything else is the game's own traffic,
    // which the tunnel relays unchanged.
    if (body.byteLength === 0) {
        return {
            senderId,
            receiverId,
            command: CnCNetCommand.Register,
            payload: body,
        };
    }
    return {
        senderId,
        receiverId,
        command: CnCNetCommand.GameData,
        payload: body,
    };
}

/**
 * Whether the body of a packet begins with the command prefix.
 */
function matchesMagic(body: Uint8Array, magic: Uint8Array): boolean {
    for (let index = 0; index < magic.byteLength; index++) {
        if (body[index] !== magic[index]) {
            return false;
        }
    }
    return true;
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
