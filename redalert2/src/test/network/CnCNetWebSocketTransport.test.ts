import { describe, expect, test } from "bun:test";
import { CnCNetWebSocketTransport } from "@/network/cncnet/CnCNetWebSocketTransport";
import { CnCNetCommand } from "@/network/cncnet/CnCNetProtocol";
import { readCnCNetTunnelPacket } from "@/network/cncnet/CnCNetTunnelPacket";

/**
 * The tunnel transport over a WebSocket relay.
 *
 * The tunnel is a UDP service and a browser cannot open a raw UDP socket,
 * so the tunnel is reached through a relay that holds the socket. The
 * relay's framing is the tunnel's own, so a packet that arrives on the
 * WebSocket is exactly the packet the tunnel would have sent.
 */

/** A WebSocket that records what was sent to it. */
class FakeSocket {
    public static last: FakeSocket | undefined;
    public readonly sent: Uint8Array[] = [];
    public readyState = 1;
    public binaryType = "arraybuffer";
    private readonly listeners = new Map<string, Array<(event: any) => void>>();

    constructor(public readonly url: string) {
        FakeSocket.last = this;
    }
    addEventListener(name: string, handler: (event: any) => void): void {
        const handlers = this.listeners.get(name) ?? [];
        handlers.push(handler);
        this.listeners.set(name, handlers);
    }
    removeEventListener(name: string, handler: (event: any) => void): void {
        const handlers = this.listeners.get(name) ?? [];
        this.listeners.set(name, handlers.filter((h) => h !== handler));
    }
    send(data: Uint8Array): void {
        this.sent.push(data);
    }
    close(): void {
        this.readyState = 3;
    }
    /** Deliver a message to the transport. */
    deliver(bytes: Uint8Array): void {
        for (const handler of this.listeners.get("message") ?? []) {
            handler({ data: bytes.buffer });
        }
    }
    /** Fire the open event. */
    open(): void {
        for (const handler of this.listeners.get("open") ?? []) {
            handler({});
        }
    }
}

/** Install the fake socket and return the transport. */
function transportWith(peerId = 42): {
    transport: CnCNetWebSocketTransport;
    restore: () => void;
} {
    const original = globalThis.WebSocket;
    (globalThis as any).WebSocket = FakeSocket as any;
    const transport = new CnCNetWebSocketTransport({
        url: "wss://relay.example/tunnel?address=1.2.3.4&port=10010",
        peerId,
    });
    return {
        transport,
        restore: () => { (globalThis as any).WebSocket = original; },
    };
}

describe("the C&C Net relay transport", () => {
    test("the transport registers with the tunnel when it opens", () => {
        const { transport, restore } = transportWith(77);
        try {
            transport.connect();
            const socket = FakeSocket.last!;
            socket.open();

            expect(socket.sent.length).toBe(1);
            // The registration carries only the header: the two identifiers
            // and nothing else.
            expect(socket.sent[0].byteLength).toBe(8);
            const view = new DataView(socket.sent[0].buffer);
            expect(view.getUint32(0, true)).toBe(77);
            expect(view.getUint32(4, true)).toBe(0);
            // The tunnel does not answer a registration, so the transport
            // records that it was sent.
            expect(transport.isRegistered()).toBe(true);
        }
        finally {
            restore();
        }
    });

    test("the game's own traffic is sent to the peer", () => {
        const { transport, restore } = transportWith(42);
        try {
            transport.connect();
            const socket = FakeSocket.last!;
            socket.open();

            transport.send(9, Uint8Array.of(1, 2, 3));
            expect(socket.sent.length).toBe(2);
            const packet = readCnCNetTunnelPacket(socket.sent[1]);
            expect(packet.command).toBe(CnCNetCommand.GameData);
            expect(packet.receiverId).toBe(9);
            expect(packet.senderId).toBe(42);
            expect([...packet.payload]).toEqual([1, 2, 3]);
        }
        finally {
            restore();
        }
    });

    test("the traffic that arrives is handed to the game", () => {
        const { transport, restore } = transportWith(42);
        try {
            transport.connect();
            const socket = FakeSocket.last!;
            socket.open();

            const incoming = new Uint8Array(8 + 3);
            incoming.set(Uint8Array.of(9, 0, 0, 0), 0);
            incoming.set(Uint8Array.of(42, 0, 0, 0), 4);
            incoming.set(Uint8Array.of(7, 8, 9), 8);
            socket.deliver(incoming);

            const inbound = transport.takeInbound();
            expect(inbound.length).toBe(1);
            expect([...inbound[0].payload]).toEqual([7, 8, 9]);
            // The packets are taken out of the queue, so they are not seen twice.
            expect(transport.takeInbound().length).toBe(0);
        }
        finally {
            restore();
        }
    });

    test("an exact six-byte magic payload reaches the game, but a full control frame does not", () => {
        const { transport, restore } = transportWith(42);
        try {
            transport.connect();
            const socket = FakeSocket.last!;
            socket.open();
            const header = Uint8Array.of(9, 0, 0, 0, 42, 0, 0, 0);
            const magic = Uint8Array.of(0x43, 0x4e, 0x43, 0x4e, 0x45, 0x54);
            socket.deliver(Uint8Array.of(...header, ...magic));
            socket.deliver(Uint8Array.of(...header, ...magic, CnCNetCommand.Ping));
            expect(transport.takeInbound()).toEqual([{ senderId: 9, receiverId: 42,
                command: CnCNetCommand.GameData, payload: magic }]);
            expect(transport.takeInbound()).toEqual([]);
        }
        finally {
            restore();
        }
    });

    test("a closed transport cannot be reopened", () => {
        const { transport, restore } = transportWith(42);
        try {
            transport.connect();
            transport.close();
            expect(() => transport.connect()).toThrow();
        }
        finally {
            restore();
        }
    });

    test("sending before the relay is connected is refused", () => {
        const { transport, restore } = transportWith(42);
        try {
            transport.connect();
            // The fake socket starts open, so the failure is a closed one.
            FakeSocket.last!.readyState = 3;
            expect(() => transport.send(1, new Uint8Array(0))).toThrow();
        }
        finally {
            restore();
        }
    });
});
