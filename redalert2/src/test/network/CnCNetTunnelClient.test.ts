import { describe, expect, test } from "bun:test";
import { CnCNetCommand } from "@/network/cncnet/CnCNetProtocol";
import {
    CNC_NET_BROADCAST_PEER,
    readCnCNetTunnelPacket,
    writeCnCNetTunnelPacket,
} from "@/network/cncnet/CnCNetTunnelPacket";
import { CnCNetTunnelClient } from "@/network/cncnet/CnCNetTunnelClient";

/**
 * The C&C Net tunnel client.
 *
 * The client owns the peer's identifier on the tunnel and moves opaque
 * packets to and from the other peers.
 */
describe("C&C Net tunnel client", () => {
    /** A transport that records what it was asked to send. */
    function recordingTransport(): {
        transport: { send(toPeerId: number, payload: Uint8Array): void };
        sent: Array<{ toPeerId: number; bytes: Uint8Array }>;
    } {
        const sent: Array<{ toPeerId: number; bytes: Uint8Array }> = [];
        return {
            sent,
            transport: {
                send(toPeerId: number, payload: Uint8Array) {
                    sent.push({ toPeerId, bytes: payload });
                },
            },
        };
    }

    test("a packet is sent with the peer's own identifier", () => {
        const { transport, sent } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.send(7, Uint8Array.of(1, 2, 3));

        expect(sent.length).toBe(1);
        const packet = readCnCNetTunnelPacket(sent[0].bytes);
        expect(packet.senderId).toBe(42);
        expect(packet.receiverId).toBe(7);
        expect(packet.command).toBe(CnCNetCommand.PeerToPeer);
        expect([...packet.payload]).toEqual([1, 2, 3]);
    });

    test("a peer that is not registered cannot send", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        expect(() => client.send(7, new Uint8Array(0))).toThrow(/not registered/);
    });

    test("a packet that arrives is handed to the game in order", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 42,
            command: CnCNetCommand.PeerToPeer,
            payload: Uint8Array.of(1),
        }));
        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 42,
            command: CnCNetCommand.PeerToPeer,
            payload: Uint8Array.of(2),
        }));

        const inbound = client.takeInbound();
        expect(inbound.length).toBe(2);
        expect([...inbound[0].payload]).toEqual([1]);
        expect([...inbound[1].payload]).toEqual([2]);
        expect(inbound[0].fromPeerId).toBe(7);

        // The packets are taken once.
        expect(client.takeInbound().length).toBe(0);
    });

    test("a packet for another peer is ignored", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 8,
            command: CnCNetCommand.PeerToPeer,
            payload: Uint8Array.of(1),
        }));

        expect(client.takeInbound().length).toBe(0);
    });

    test("a peer is learned when it first speaks", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        expect(client.hasPeer(7)).toBe(false);
        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 42,
            command: CnCNetCommand.PeerToPeer,
            payload: new Uint8Array(0),
        }));

        expect(client.hasPeer(7)).toBe(true);
        expect(client.knownPeers()).toEqual([7]);
    });

    test("a broadcast packet is handed to the game", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: CNC_NET_BROADCAST_PEER,
            command: CnCNetCommand.PeerToPeer,
            payload: Uint8Array.of(5),
        }));

        expect(client.takeInbound().length).toBe(1);
    });

    test("the tunnel's own traffic is not handed to the game", () => {
        const { transport } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.receive(writeCnCNetTunnelPacket({
            senderId: 7,
            receiverId: 42,
            command: CnCNetCommand.Ping,
            payload: new Uint8Array(0),
        }));

        expect(client.takeInbound().length).toBe(0);
    });

    test("leaving tells the other peers", () => {
        const { transport, sent } = recordingTransport();
        const client = new CnCNetTunnelClient(transport);
        client.register(42);

        client.leave();

        expect(sent.length).toBe(1);
        const packet = readCnCNetTunnelPacket(sent[0].bytes);
        expect(packet.command).toBe(CnCNetCommand.Disconnect);
        expect(packet.receiverId).toBe(CNC_NET_BROADCAST_PEER);
        expect(client.registered).toBe(false);
    });
});
