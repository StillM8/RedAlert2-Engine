// Programmatic, one-shot LOCAL reference lab proxy. There is deliberately no
// CLI, discovery, public-network route, native process launch or destination
// query. The existing legacy relay is not used by this path.
import { createSocket } from "node:dgram";
import { randomBytes } from "node:crypto";
import {
    CnCNetV3StaticBridge, CNC_NET_STATIC_V3_MAX_BUFFER,
    CNC_NET_STATIC_V3_MAX_FRAME, CNC_NET_STATIC_V3_MAX_QUEUED,
} from "../src/network/cncnet/CnCNetV3StaticBridge";
import { isLocalRelayBrowserOrigin } from "./lan-relay-protocol";

const REGISTRATION_TIMEOUT_MS = 5000;
const UNUSED_ROUTE_TIMEOUT_MS = 30000;
const WINDOW_MS = 1000;
const MAX_WINDOW_FRAMES = 256;

function equalBytes(a: Uint8Array, b: Uint8Array) {
    return a.byteLength === b.byteLength && a.every((value, i) => value === b[i]);
}

export async function startStaticV3LocalProxy({
    bridge, origin,
}: { bridge: CnCNetV3StaticBridge; origin: string }) {
    if (!(bridge instanceof CnCNetV3StaticBridge) || !isLocalRelayBrowserOrigin(origin))
        throw new Error("The static V3 lab requires an admitted seat and exact localhost Origin.");

    // The destination comes from explicit, validated local admission, never
    // an HTTP query, message, DNS name or arbitrary launch-file address.
    const udp = createSocket("udp4");
    let closed = false, used = false, registered = false, pending = 0;
    let current: any, server: ReturnType<typeof Bun.serve> | undefined;
    let windowAt = Date.now(), frames = 0;
    let registrationTimer: ReturnType<typeof setTimeout> | undefined;
    let unusedTimer: ReturnType<typeof setTimeout> | undefined;
    const ended = new Promise<void>(resolve => udp.once("close", resolve));
    const registration = bridge.registrationPacket();
    function close(code = 1000, reason = "Local static V3 proxy closed") {
        if (closed) return;
        closed = true;
        clearTimeout(registrationTimer);
        clearTimeout(unusedTimer);
        registered = false;
        const socket = current;
        current = undefined;
        // Closing a websocket can synchronously trigger its close callback.
        // Always release UDP/server even if a concurrent socket already ended.
        try { socket?.close(code, reason); }
        finally {
            try { server?.stop(true); }
            finally { udp.close(); }
        }
    }

    // Bind/connect once before upgrading any websocket. A connected UDP
    // socket will not deliver datagrams from other network endpoints.
    try {
        await new Promise<void>((resolve, reject) => {
            let settled = false;
            const finish = (error?: Error) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                udp.removeListener("error", finish);
                if (error) reject(error); else resolve();
            };
            const timer = setTimeout(() => finish(new Error("Local UDP bind/connect timed out.")), 3000);
            udp.once("error", finish);
            try {
                udp.bind(0, "127.0.0.1", () => {
                    if (settled) return;
                    try { udp.connect(bridge.tunnelPort, "127.0.0.1", () => finish()); }
                    catch (error) { finish(error as Error); }
                });
            } catch (error) {
                finish(error as Error);
            }
        });
    } catch (error) {
        try { udp.close(); } catch { /* socket failed before bind */ }
        throw error;
    }
    udp.on("error", () => close(1011, "Local UDP failure"));
    udp.on("message", (packet, source) => {
        // Verify the connected endpoint again and check BOTH envelopes before
        // allowing opaque game bytes to reach the local browser. Foreign
        // or malformed UDP packets are dropped, never reinterpreted.
        if (closed || !registered || !current ||
            source.address !== "127.0.0.1" || source.port !== bridge.tunnelPort) return;
        if (!consumeFrame() || !bridge.readGameData(packet)) return;
        if (current.send(packet) === 0) close(1013, "Local static V3 backpressure");
    });

    function consumeFrame(): boolean {
        const now = Date.now();
        if (now - windowAt >= WINDOW_MS) { windowAt = now; frames = 0; }
        if (++frames <= MAX_WINDOW_FRAMES) return true;
        close(1008, "Local static V3 rate limit");
        return false;
    }

    function sendUdp(bytes: Uint8Array) {
        if (pending >= CNC_NET_STATIC_V3_MAX_QUEUED) {
            close(1013, "Local static V3 UDP queue limit");
            return;
        }
        pending++;
        try {
            udp.send(Uint8Array.from(bytes), error => {
                pending--;
                if (error) close(1011, "Local UDP send failed");
            });
        } catch {
            pending--;
            close(1011, "Local UDP send failed");
        }
    }

    const path = "/cncnet-static-v3-local/" + randomBytes(16).toString("hex");
    try {
        server = Bun.serve({
            hostname: "127.0.0.1", port: 0,
            fetch(request, srv) {
                const url = new URL(request.url);
                if (url.hostname !== "127.0.0.1" || url.port !== String(srv.port) ||
                    url.pathname !== path || url.search || request.headers.get("upgrade")?.toLowerCase() !== "websocket")
                    return new Response("Not found", { status: 404 });
                if (request.headers.get("origin") !== origin || closed)
                    return new Response("Forbidden", { status: 403 });
                if (used) return new Response("One-shot route in use", { status: 409 });
                used = true;
                if (srv.upgrade(request, { data: {} })) return undefined;
                used = false;
                return new Response("Upgrade failed", { status: 400 });
            },
            websocket: {
                maxPayloadLength: CNC_NET_STATIC_V3_MAX_FRAME,
                backpressureLimit: CNC_NET_STATIC_V3_MAX_BUFFER,
                closeOnBackpressureLimit: true,
                idleTimeout: 60,
                sendPings: false,
                open(socket) {
                    if (closed || current) {
                        socket.close(1008, "Local static V3 route unavailable");
                        return;
                    }
                    current = socket;
                    clearTimeout(unusedTimer);
                    registrationTimer = setTimeout(() => close(1008, "Local registration timed out"), REGISTRATION_TIMEOUT_MS);
                },
                message(socket, message) {
                    if (closed || socket !== current) return;
                    if (typeof message === "string" || !consumeFrame()) {
                        close(1008, "Invalid local static V3 frame");
                        return;
                    }
                    if (!registered) {
                        if (!equalBytes(message, registration)) {
                            close(1008, "Expected exact local registration");
                            return;
                        }
                        registered = true;
                        clearTimeout(registrationTimer);
                        sendUdp(message);
                        return;
                    }
                    if (!bridge.isOutgoingGameData(message)) {
                        close(1008, "Invalid local static V3 game frame");
                        return;
                    }
                    sendUdp(message);
                },
                close(socket) {
                    if (socket === current) close();
                },
            },
        });
    } catch (error) {
        close();
        throw error;
    }
    unusedTimer = setTimeout(() => close(1008, "Unused local route expired"), UNUSED_ROUTE_TIMEOUT_MS);
    return Object.freeze({
        url: "ws://127.0.0.1:" + server.port + path,
        /** No readiness bit; this merely describes local lifecycle. */
        isClosed: () => closed,
        close: () => close(),
        ended,
    });
}
