import { CnCNetCommand } from "./CnCNetProtocol";
import {
    CNC_NET_ANY_PEER,
    CNC_NET_BROADCAST_PEER,
    isCnCNetPacketForPeer,
    readCnCNetTunnelPacket,
    writeCnCNetTunnelPacket,
} from "./CnCNetTunnelPacket";

/**
 * The transport that carries the game's packets through a C&C Net tunnel.
 *
 * The tunnel is a UDP relay. A peer sends a packet with its own identifier
 * and the identifier of the peer it is for; the tunnel forwards it. A peer
 * that cannot be reached directly is reached through the tunnel instead.
 *
 * The transport is deliberately narrow: it moves opaque packets and knows
 * nothing about what is inside them, so the game's own lockstep protocol
 * rides on it unchanged.
 */

/** A packet that arrived from the tunnel. */
export interface CnCNetInboundPacket {
    /** The identifier of the peer that sent it. */
    fromPeerId: number;
    /** The packet's bytes, without the tunnel header. */
    payload: Uint8Array;
}

/** What the tunnel client needs from the host. */
export interface CnCNetTunnelTransport {
    /**
     * Send a packet to a peer.
     *
     * The packet is delivered to the tunnel, which forwards it to the peer.
     */
    send(toPeerId: number, payload: Uint8Array): void;
}

/**
 * The state of one C&C Net tunnel client.
 *
 * The client owns the peer's identifier on the tunnel, the packets waiting
 * to be forwarded, and the packets that have arrived for the game.
 */
export class CnCNetTunnelClient {
    /** The peer's own identifier on this tunnel. */
    peerId = 0;
    /** Whether the tunnel has been reached and the peer is registered. */
    registered = false;

    private readonly transport: CnCNetTunnelTransport;
    private readonly inbound: CnCNetInboundPacket[] = [];
    private readonly outbound: Array<{ toPeerId: number; payload: Uint8Array }> = [];
    private readonly peers = new Set<number>();

    constructor(transport: CnCNetTunnelTransport) {
        this.transport = transport;
    }

    /**
     * Register the peer on the tunnel.
     *
     * The identifier comes from the master server, which assigns it when
     * the peer announces itself.
     */
    register(peerId: number): void {
        this.peerId = peerId >>> 0;
        this.registered = true;
    }

    /** Whether the peer is known to be on the tunnel. */
    hasPeer(peerId: number): boolean {
        return this.peers.has(peerId >>> 0);
    }

    /** The peers that are known to be on the tunnel. */
    knownPeers(): number[] {
        return [...this.peers].sort((left, right) => left - right);
    }

    /**
     * Send a packet to a peer through the tunnel.
     *
     * The packet is written with the tunnel's own header, so the tunnel can
     * forward it without knowing anything about the game's protocol.
     */
    send(toPeerId: number, payload: Uint8Array): void {
        if (!this.registered) {
            throw new Error("The C&C Net peer is not registered on the tunnel");
        }
        const bytes = writeCnCNetTunnelPacket({
            senderId: this.peerId,
            receiverId: toPeerId >>> 0,
            command: CnCNetCommand.PeerToPeer,
            payload,
        });
        this.transport.send(toPeerId >>> 0, bytes);
    }

    /**
     * Handle a packet that arrived from the tunnel.
     *
     * A packet that is not for this peer is ignored, and a packet whose
     * sender is unknown registers that sender, because the tunnel only
     * introduces a peer when it first hears from it.
     */
    receive(bytes: Uint8Array): void {
        const packet = readCnCNetTunnelPacket(bytes);
        if (!isCnCNetPacketForPeer(packet, this.peerId)) {
            return;
        }
        if (packet.command !== CnCNetCommand.PeerToPeer &&
            packet.command !== CnCNetCommand.Tunnel) {
            // A ping or a disconnect is the tunnel's own traffic, which the
            // game does not act on.
            return;
        }
        if (packet.senderId !== CNC_NET_ANY_PEER && packet.senderId !== CNC_NET_BROADCAST_PEER) {
            this.peers.add(packet.senderId);
        }
        this.inbound.push({
            fromPeerId: packet.senderId,
            payload: packet.payload,
        });
    }

    /**
     * Take the packets that have arrived for the game.
     *
     * The packets are taken in the order they arrived, because the game's
     * protocol is ordered.
     */
    takeInbound(): CnCNetInboundPacket[] {
        return this.inbound.splice(0, this.inbound.length);
    }

    /** The packets that are waiting to be sent. */
    takeOutbound(): Array<{ toPeerId: number; payload: Uint8Array }> {
        return this.outbound.splice(0, this.outbound.length);
    }

    /**
     * Leave the tunnel.
     *
     * The peers are told, so they do not wait for a peer that has gone.
     */
    leave(): void {
        if (this.registered) {
            this.transport.send(CNC_NET_BROADCAST_PEER, writeCnCNetTunnelPacket({
                senderId: this.peerId,
                receiverId: CNC_NET_BROADCAST_PEER,
                command: CnCNetCommand.Disconnect,
                payload: new Uint8Array(0),
            }));
        }
        this.peers.clear();
        this.inbound.length = 0;
        this.outbound.length = 0;
        this.registered = false;
    }
}
