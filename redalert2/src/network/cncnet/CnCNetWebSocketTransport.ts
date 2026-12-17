import {
    CnCNetCommand,
    readCnCNetTunnelPacket,
    writeCnCNetTunnelPacket,
    type CnCNetTunnelPacket,
} from "./CnCNetTunnelPacket";

/**
 * The tunnel transport a browser uses.
 *
 * The C&C Net tunnel is a UDP service, and a browser cannot open a raw UDP
 * socket. The tunnel is therefore reached through a relay: the browser holds
 * a WebSocket to the relay, and the relay holds the UDP socket and forwards
 * the packets.
 *
 * The relay's framing is the tunnel's own framing, so a packet that arrives
 * on the WebSocket is exactly the packet the tunnel would have sent. The
 * engine's own game traffic is carried inside it unchanged, which is what
 * the tunnel expects.
 *
 * The desktop shell can hold the UDP socket itself and skip the relay, but
 * the browser and the mobile shells cannot.
 */

/** A transport that reaches the C&C Net tunnel. */
export interface CnCNetRelayTransport {
    /**
     * Send a packet to a peer.
     *
     * The packet is delivered to the tunnel, which forwards it to the peer.
     */
    send(toPeerId: number, payload: Uint8Array): void;
}

/** The relay's answers. */
export interface CnCNetRelayOptions {
    /**
     * The relay's WebSocket address.
     *
     * The address names the tunnel, so the relay knows which UDP tunnel to
     * forward to: `wss://relay.example/tunnel?address=1.2.3.4&port=10010`.
     */
    url: string;
    /** The identifier this peer has on the tunnel. */
    peerId: number;
    /**
     * What to do when the relay reports a failure.
     *
     * The transport does not stop itself, because the caller may want to
     * try another tunnel.
     */
    onError?(error: Error): void;
    /**
     * What to do when the relay's connection opens.
     */
    onOpen?(): void;
    /**
     * What to do when the relay's connection closes.
     */
    onClose?(code: number, reason: string): void;
}

/**
 * The tunnel transport over a WebSocket relay.
 *
 * The transport owns the socket, the peer's identifier on the tunnel, and
 * the packets that have arrived for the game.
 */
export class CnCNetWebSocketTransport implements CnCNetRelayTransport {
    private readonly options: CnCNetRelayOptions;
    private socket?: WebSocket;
    /** The packets that arrived for the game. */
    private readonly inbound: CnCNetTunnelPacket[] = [];
    private closed = false;
    /** Whether the peer has introduced itself to the tunnel. */
    private registered = false;

    constructor(options: CnCNetRelayOptions) {
        this.options = options;
    }

    /**
     * Open the connection to the relay.
     *
     * The transport registers with the tunnel as soon as the socket is open,
     * because the tunnel has to know the peer before it will forward
     * anything for it.
     */
    connect(): void {
        if (this.closed) {
            throw new Error("The C&C Net relay transport is closed and cannot be reopened");
        }
        if (typeof WebSocket === "undefined") {
            throw new Error("This environment has no WebSocket, so the C&C Net tunnel cannot be reached");
        }
        const socket = new WebSocket(this.options.url);
        socket.binaryType = "arraybuffer";
        this.socket = socket;
        socket.addEventListener("open", () => {
            this.register();
            this.options.onOpen?.();
        });
        socket.addEventListener("message", (event: MessageEvent) => {
            const bytes = toBytes(event.data);
            if (!bytes) {
                return;
            }
            let packet: CnCNetTunnelPacket;
            try {
                packet = readCnCNetTunnelPacket(bytes);
            }
            catch {
                // A packet that cannot be read is not one of ours.
                return;
            }
            if (packet.command === CnCNetCommand.GameData) {
                // The game's own traffic is handed to the game unchanged.
                this.inbound.push(packet);
            }
        });
        socket.addEventListener("error", () => {
            this.options.onError?.(new Error("The C&C Net relay reported an error"));
        });
        socket.addEventListener("close", (event: CloseEvent) => {
            this.options.onClose?.(event.code, event.reason);
        });
    }

    /**
     * Introduce this peer to the tunnel.
     *
     * The registration packet carries only the header, so the tunnel knows
     * the peer and begins forwarding for it. The tunnel does not answer a
     * registration, so the transport records that it was sent rather than
     * waiting for a reply.
     */
    private register(): void {
        this.writePacket({
            senderId: this.options.peerId,
            receiverId: 0,
            command: CnCNetCommand.Register,
            payload: new Uint8Array(0),
        });
        this.registered = true;
    }

    /**
     * Whether the peer has introduced itself to the tunnel.
     */
    isRegistered(): boolean {
        return this.registered;
    }

    /**
     * Send a packet to a peer.
     *
     * The packet is written in the tunnel's own framing, so the relay can
     * hand it to the tunnel unchanged.
     */
    send(toPeerId: number, payload: Uint8Array): void {
        this.writePacket({
            senderId: this.options.peerId,
            receiverId: toPeerId,
            command: CnCNetCommand.GameData,
            payload,
        });
    }

    /**
     * The packets that arrived for the game.
     *
     * The packets are taken out of the queue, so a caller that reads them
     * does not see them twice.
     */
    takeInbound(): CnCNetTunnelPacket[] {
        return this.inbound.splice(0, this.inbound.length);
    }

    /** Whether the relay's connection is open. */
    isOpen(): boolean {
        return this.socket?.readyState === 1;
    }

    /** Close the connection to the relay. */
    close(): void {
        this.closed = true;
        this.socket?.close();
        this.socket = undefined;
    }

    private writePacket(packet: CnCNetTunnelPacket): void {
        const socket = this.socket;
        if (!socket || socket.readyState !== 1) {
            throw new Error("The C&C Net relay is not connected");
        }
        socket.send(writeCnCNetTunnelPacket(packet));
    }
}

/**
 * The bytes of a WebSocket message.
 *
 * The message is either an array buffer or a view over one, depending on
 * the platform.
 */
function toBytes(data: unknown): Uint8Array | undefined {
    if (data instanceof ArrayBuffer) {
        return new Uint8Array(data);
    }
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    return undefined;
}
