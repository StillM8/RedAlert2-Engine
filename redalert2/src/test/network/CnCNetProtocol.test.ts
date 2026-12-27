import { describe, expect, test } from "bun:test";
import {
    CnCNetCommand,
    CnCNetReader,
    CnCNetWriter,
    readCnCNetMessage,
    writeCnCNetMessage,
} from "@/network/cncnet/CnCNetProtocol";
import {
    CNC_NET_ANY_PEER,
    CNC_NET_BROADCAST_PEER,
    CNC_NET_TUNNEL_HEADER_SIZE,
    isCnCNetPacketForPeer,
    readCnCNetTunnelPacket,
    writeCnCNetTunnelPacket,
} from "@/network/cncnet/CnCNetTunnelPacket";

/**
 * The C&C Net wire format.
 *
 * The expected bytes are taken from what the C sources do:
 * `net_write_int16` and `net_write_int32` copy the host's representation into
 * the buffer, and the clients are little-endian, so the bytes on the wire are
 * little-endian for the tunnel's own payload. The tunnel's identifiers are
 * read with the platform's byte order, so they are little-endian too.
 */
describe("C&C Net protocol", () => {
    test("the integers are written in network byte order", () => {
        // A 16-bit value is written big-endian, so the most significant byte
        // comes first.
        expect([...new CnCNetWriter().writeInt16(0x1234).toBytes()]).toEqual([0x12, 0x34]);
        expect([...new CnCNetWriter().writeInt32(0x12345678).toBytes()])
            .toEqual([0x12, 0x34, 0x56, 0x78]);
    });

    test("a negative integer keeps its sign", () => {
        expect([...new CnCNetWriter().writeInt32(-1).toBytes()])
            .toEqual([0xff, 0xff, 0xff, 0xff]);
        expect([...new CnCNetWriter().writeInt16(-2).toBytes()])
            .toEqual([0xff, 0xfe]);
    });

    test("a string is written with its terminator", () => {
        // The C source copies strlen(str) + 1 bytes, so the terminator is
        // part of the value on the wire.
        expect([...new CnCNetWriter().writeString("ab").toBytes()])
            .toEqual([0x61, 0x62, 0x00]);
    });

    test("a number written as a string is the decimal form", () => {
        expect([...new CnCNetWriter().writeStringInt32(-42).toBytes()])
            .toEqual([0x2d, 0x34, 0x32, 0x00]);
    });

    test("data is written without a length prefix", () => {
        expect([...new CnCNetWriter().writeData(Uint8Array.of(1, 2, 3)).toBytes()])
            .toEqual([1, 2, 3]);
    });

    test("the reader reads back what the writer wrote", () => {
        const writer = new CnCNetWriter();
        writer.writeInt8(7);
        writer.writeInt16(-1000);
        writer.writeInt32(123456);
        writer.writeString("hello");
        writer.writeData(Uint8Array.of(9, 8));

        const reader = new CnCNetReader(writer.toBytes());
        expect(reader.readInt8()).toBe(7);
        expect(reader.readInt16()).toBe(-1000);
        expect(reader.readInt32()).toBe(123456);
        expect(reader.readString()).toBe("hello");
        expect([...reader.readData(2)]).toEqual([9, 8]);
        expect(reader.remaining).toBe(0);
    });

    test("the remaining size counts what is left, rather than reading a length", () => {
        // `net_read_size` returns the bytes left in the buffer, so it is not
        // a length prefix.
        const reader = new CnCNetReader(Uint8Array.of(1, 2, 3, 4));
        expect(reader.readSize()).toBe(4);
        reader.readInt16();
        expect(reader.readSize()).toBe(2);
    });

    test("a message that ends early is refused", () => {
        const reader = new CnCNetReader(Uint8Array.of(1, 2));
        reader.readInt8();
        expect(() => reader.readInt32()).toThrow(RangeError);
    });

    test("a string without its terminator is refused", () => {
        const reader = new CnCNetReader(Uint8Array.of(0x61, 0x62));
        expect(() => reader.readString()).toThrow(RangeError);
    });

    test("a data read longer than the buffer is refused", () => {
        const reader = new CnCNetReader(Uint8Array.of(1, 2));
        expect(() => reader.readData(8)).toThrow(RangeError);
    });

    test("a message carries its command in the first byte", () => {
        const bytes = writeCnCNetMessage(CnCNetCommand.Ping);
        expect(bytes.byteLength).toBe(1);
        expect(readCnCNetMessage(bytes).command).toBe(CnCNetCommand.Ping);
    });

    test("a message carries its payload after the command", () => {
        const payload = Uint8Array.of(0xde, 0xad);
        const bytes = writeCnCNetMessage(CnCNetCommand.Tunnel, payload);
        const message = readCnCNetMessage(bytes);
        expect(message.command).toBe(CnCNetCommand.Tunnel);
        expect([...message.payload]).toEqual([0xde, 0xad]);
    });

    test("a message without a command is refused", () => {
        expect(() => readCnCNetMessage(new Uint8Array(0))).toThrow(RangeError);
    });

    test("the command values are the ones the C source uses", () => {
        expect(CnCNetCommand.Tunnel).toBe(0);
        expect(CnCNetCommand.PeerToPeer).toBe(1);
        expect(CnCNetCommand.Disconnect).toBe(2);
        expect(CnCNetCommand.Ping).toBe(3);
        expect(CnCNetCommand.Query).toBe(4);
        expect(CnCNetCommand.TestPeerToPeer).toBe(5);
    });
});

describe("C&C Net tunnel packet", () => {
    test("the identifiers are written little-endian, as the tunnel reads them", () => {
        const bytes = writeCnCNetTunnelPacket({
            senderId: 0x11223344,
            receiverId: 0x55667788,
            command: CnCNetCommand.Ping,
            payload: new Uint8Array(0),
        });

        expect([...bytes.subarray(0, 4)]).toEqual([0x44, 0x33, 0x22, 0x11]);
        expect([...bytes.subarray(4, 8)]).toEqual([0x88, 0x77, 0x66, 0x55]);
        // Every command but the two bare ones is prefixed with "CNCNET".
        expect([...bytes.subarray(8, 14)]).toEqual([0x43, 0x4e, 0x43, 0x4e, 0x45, 0x54]);
        expect(bytes[CNC_NET_TUNNEL_HEADER_SIZE + 6]).toBe(CnCNetCommand.Ping);
    });

    test("the game's own traffic is relayed unchanged", () => {
        // The two bare commands carry the payload straight after the header,
        // with no prefix and no command byte.
        const payload = Uint8Array.of(9, 8, 7);
        const bytes = writeCnCNetTunnelPacket({
            senderId: 3,
            receiverId: 4,
            command: CnCNetCommand.GameData,
            payload,
        });
        expect(bytes.byteLength).toBe(CNC_NET_TUNNEL_HEADER_SIZE + payload.byteLength);
        expect([...bytes.subarray(CNC_NET_TUNNEL_HEADER_SIZE)]).toEqual([9, 8, 7]);

        const packet = readCnCNetTunnelPacket(bytes);
        expect(packet.command).toBe(CnCNetCommand.GameData);
        expect([...packet.payload]).toEqual([9, 8, 7]);
    });

    test("a command prefix without its command byte remains opaque game traffic", () => {
        // DXMainClient V3TunnelCommunicator.ParsePacket at e0a70632 requires
        // the complete six-byte magic AND a command byte for control framing.
        const magic = Uint8Array.of(0x43, 0x4e, 0x43, 0x4e, 0x45, 0x54);
        const header = Uint8Array.of(3, 0, 0, 0, 4, 0, 0, 0);
        for (let length = 0; length <= magic.byteLength; length++) {
            const body = magic.subarray(0, length);
            const packet = readCnCNetTunnelPacket(Uint8Array.of(...header, ...body));
            expect(packet).toEqual({ senderId: 3, receiverId: 4,
                command: CnCNetCommand.GameData, payload: body });
        }
        const control = readCnCNetTunnelPacket(Uint8Array.of(...header, ...magic, CnCNetCommand.Ping));
        expect(control).toEqual({ senderId: 3, receiverId: 4,
            command: CnCNetCommand.Ping, payload: new Uint8Array(0) });
        const mismatch = Uint8Array.of(...magic.subarray(0, 5), 0, CnCNetCommand.Ping);
        expect(readCnCNetTunnelPacket(Uint8Array.of(...header, ...mismatch)).payload).toEqual(mismatch);
    });

    test("the registration packet carries only the header", () => {
        const bytes = writeCnCNetTunnelPacket({
            senderId: 1,
            receiverId: 0,
            command: CnCNetCommand.Register,
            payload: new Uint8Array(0),
        });
        expect(bytes.byteLength).toBe(CNC_NET_TUNNEL_HEADER_SIZE);
    });

    test("a packet is read back with its identifiers and payload", () => {
        const payload = Uint8Array.of(1, 2, 3);
        const packet = readCnCNetTunnelPacket(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 9,
            command: CnCNetCommand.PeerToPeer,
            payload,
        }));

        expect(packet.senderId).toBe(7);
        expect(packet.receiverId).toBe(9);
        expect(packet.command).toBe(CnCNetCommand.PeerToPeer);
        expect([...packet.payload]).toEqual([1, 2, 3]);
    });

    test("a packet that is too short is refused", () => {
        expect(() => readCnCNetTunnelPacket(new Uint8Array(4))).toThrow(RangeError);
    });

    test("a packet addressed to the peer, to everybody or to nobody reaches it", () => {
        const addressed = { senderId: 1, receiverId: 5, command: CnCNetCommand.Ping, payload: new Uint8Array(0) };
        expect(isCnCNetPacketForPeer(addressed, 5)).toBe(true);
        expect(isCnCNetPacketForPeer(addressed, 6)).toBe(false);

        const broadcast = { ...addressed, receiverId: CNC_NET_BROADCAST_PEER };
        expect(isCnCNetPacketForPeer(broadcast, 6)).toBe(true);

        const toNobody = { ...addressed, receiverId: CNC_NET_ANY_PEER };
        expect(isCnCNetPacketForPeer(toNobody, 6)).toBe(true);
    });
});
