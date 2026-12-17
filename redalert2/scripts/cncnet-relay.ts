#!/usr/bin/env bun
/**
 * The C&C Net relay.
 *
 * The C&C Net tunnel is a UDP service, and a browser cannot open a raw UDP
 * socket. The relay is what stands between them: the browser holds a
 * WebSocket to the relay, the relay holds the UDP socket to the tunnel, and
 * the relay forwards packets in both directions.
 *
 * The relay's framing is the tunnel's own, so a packet that arrives on the
 * WebSocket is exactly the packet the tunnel would have sent, and a packet
 * that arrives on the UDP socket is exactly the packet the tunnel sent.
 * Nothing is rewritten on the way through.
 *
 * The relay is deliberately dumb: it does not parse the game traffic, it
 * does not decide anything, and it holds no state beyond the sockets. A
 * packet that arrives is forwarded to the other side.
 *
 *   bun scripts/cncnet-relay.ts --port 8080
 *
 * The browser connects to `ws://127.0.0.1:8080/tunnel?address=1.2.3.4&port=10010`
 * and names the tunnel it wants. The relay opens a UDP socket to that
 * tunnel and forwards until the socket closes.
 */

import { createSocket, type Socket } from "node:dgram";
import {
    CNC_NET_TUNNEL_HEADER_SIZE,
} from "../src/network/cncnet/CnCNetTunnelPacket";

/** How long the relay waits for a tunnel to answer, in milliseconds. */
const TUNNEL_TIMEOUT_MS = 5000;

/** The relay's command line. */
interface Options {
    /** The port the relay listens on. */
    port: number;
    /** The host the relay listens on. */
    host: string;
}

function parseOptions(argv: string[]): Options {
    const options: Options = { port: 8080, host: "127.0.0.1" };
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (argument === "--port" && argv[index + 1]) {
            options.port = Number(argv[++index]);
        }
        else if (argument === "--host" && argv[index + 1]) {
            options.host = argv[++index];
        }
    }
    return options;
}

/** The tunnel a browser asked for. */
interface RequestedTunnel {
    address: string;
    port: number;
}

/**
 * The tunnel a WebSocket asked for.
 *
 * The address and the port name the tunnel, the same way the master list
 * names them.
 */
function requestedTunnel(url: URL): RequestedTunnel | undefined {
    const address = url.searchParams.get("address");
    const port = Number(url.searchParams.get("port"));
    if (!address || !Number.isFinite(port) || port <= 0 || port > 65535) {
        return undefined;
    }
    return { address, port };
}

/**
 * The relay's server.
 *
 * Every WebSocket that names a tunnel gets a UDP socket to that tunnel, and
 * the two are bound together until one of them closes.
 */
export function createRelay(options: Options) {
    return Bun.serve({
        port: options.port,
        hostname: options.host,
        async fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname !== "/tunnel") {
                return new Response("The relay serves the tunnel at /tunnel", { status: 404 });
            }
            const tunnel = requestedTunnel(url);
            if (!tunnel) {
                return new Response(
                    "The relay needs the tunnel's address and port, as ?address=1.2.3.4&port=10010",
                    { status: 400 },
                );
            }
            if (server.upgrade(request, { data: { tunnel } })) {
                return undefined as unknown as Response;
            }
            return new Response("The relay could not open the connection", { status: 500 });
        },
        websocket: {
            open(socket) {
                const { tunnel } = socket.data as { tunnel: RequestedTunnel };
                socket.data.udp = openTunnelSocket(tunnel, socket);
            },
            message(socket, message) {
                const udp = socket.data.udp as Socket | undefined;
                const { tunnel } = socket.data as { tunnel: RequestedTunnel };
                if (!udp) {
                    return;
                }
                const bytes = toBytes(message);
                if (!bytes || bytes.byteLength < CNC_NET_TUNNEL_HEADER_SIZE) {
                    // A packet that is too short to hold the tunnel's header
                    // cannot be one of the tunnel's.
                    return;
                }
                udp.send(bytes, tunnel.port, tunnel.address);
            },
            close(socket) {
                const udp = socket.data.udp as Socket | undefined;
                udp?.close();
            },
        },
    });
}

/**
 * The UDP socket to a tunnel.
 *
 * The socket sends whatever the browser sends and hands back whatever the
 * tunnel answers. It is bound to an ephemeral port, so several browsers can
 * be relayed at once without colliding.
 */
function openTunnelSocket(tunnel: RequestedTunnel, socket: any) {
    const udp = createSocket("udp4");
    udp.on("message", (bytes: Uint8Array) => {
        socket.send(bytes);
    });
    udp.on("error", () => {
        // A tunnel that cannot be reached simply sends nothing.
    });
    udp.bind(0, "0.0.0.0");
    return udp;
}


/** The bytes of a WebSocket message. */
function toBytes(message: unknown): Uint8Array | undefined {
    if (message instanceof ArrayBuffer) {
        return new Uint8Array(message);
    }
    if (ArrayBuffer.isView(message)) {
        return new Uint8Array(message.buffer, message.byteOffset, message.byteLength);
    }
    if (typeof message === "string") {
        return new TextEncoder().encode(message);
    }
    return undefined;
}

/**
 * Run the relay from the command line.
 *
 * The relay is a service the operator runs, so it is started only when the
 * module is the entry point.
 */
if (import.meta.main) {
    const options = parseOptions(process.argv.slice(2));
    const server = createRelay(options);
    console.log(`The C&C Net relay is listening on ws://${options.host}:${options.port}/tunnel`);
    console.log(`A browser connects to ws://${options.host}:${options.port}/tunnel?address=1.2.3.4&port=10010`);
    void server;
}
