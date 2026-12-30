// Explicit local-only V2 experiment. No V3 registration, game manager, UI,
// online identity or actual native ready state is supplied by this transport.
import {
    CnCNetV2LegacyBridge, CNC_NET_LEGACY_V2_MAX_BUFFER, CNC_NET_LEGACY_V2_MAX_QUEUED,
    type LegacyV2InboundGameData,
} from "./CnCNetV2LegacyBridge";

export function isLegacyV2LocalProxyUrl(raw: string): boolean {
    const match = typeof raw === "string" &&
        /^ws:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/cncnet-legacy-v2-local\/[a-f0-9]{32}$/.exec(raw);
    return !!match && raw.trim() === raw && Number(match[1]) <= 65535;
}

export type LegacyV2RouteState = "idle" | "connecting" | "socket-open" | "closed";
type SocketFactory = (url: string) => WebSocket;

export class CnCNetV2LegacyTransport {
    private socket?: WebSocket;
    private state: LegacyV2RouteState = "idle";
    private sent = false;
    private failure?: string;
    private connectTimer?: ReturnType<typeof setTimeout>;
    private readonly inbound: LegacyV2InboundGameData[] = [];

    constructor(private readonly bridge: CnCNetV2LegacyBridge, private readonly url: string,
        private readonly makeSocket: SocketFactory = url => new WebSocket(url)) {
        if (!(bridge instanceof CnCNetV2LegacyBridge) || !isLegacyV2LocalProxyUrl(url))
            throw new Error("A validated local Legacy V2 proxy route is required.");
    }

    getState(): LegacyV2RouteState { return this.state; }
    getFailure(): string | undefined { return this.failure; }
    /** This only reports the local writing of real opaque game data. A V2
     * tunnel's first datagram binds its source; there is no register ACK. */
    hasSentGameData(): boolean { return this.state === "socket-open" && this.sent; }

    connect() {
        if (this.state !== "idle") throw new Error("Local V2 routes are one-shot.");
        this.state = "connecting";
        try {
            const socket = this.makeSocket(this.url);
            this.socket = socket;
            socket.binaryType = "arraybuffer";
            this.connectTimer = setTimeout(() => {
                if (this.socket === socket && this.state === "connecting")
                    this.fail("Local V2 socket timed out.");
            }, 5000);
            socket.addEventListener("open", () => {
                if (this.socket !== socket || this.state !== "connecting") return;
                clearTimeout(this.connectTimer);
                // Do NOT emit a V3 registration or synthetic ping. Actual
                // game data, when explicitly sent, is the first UDP datagram.
                this.state = "socket-open";
            });
            socket.addEventListener("message", event => {
                if (this.socket !== socket || this.state !== "socket-open") return;
                const raw = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) :
                    ArrayBuffer.isView(event.data) ?
                        new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength) : undefined;
                const packet = raw && this.bridge.readGameData(raw);
                if (!packet || !this.sent) {
                    this.fail("Unexpected local V2 game frame.");
                    return;
                }
                if (this.inbound.length >= CNC_NET_LEGACY_V2_MAX_QUEUED) {
                    this.fail("Local V2 inbound queue limit.");
                    return;
                }
                this.inbound.push(packet);
            });
            socket.addEventListener("error", () => {
                if (this.socket === socket) this.fail("Local V2 socket error.");
            });
            socket.addEventListener("close", () => {
                if (this.socket === socket) this.close();
            });
        } catch {
            this.fail("Local V2 socket unavailable.");
            throw new Error(this.failure);
        }
    }

    sendGameData(peer: string, payload: Uint8Array) {
        const socket = this.socket;
        if (this.state !== "socket-open" || !socket || socket.readyState !== 1)
            throw new Error("Local V2 socket is not open.");
        const bytes = this.bridge.encodeGameData(peer, payload);
        if (socket.bufferedAmount + bytes.byteLength > CNC_NET_LEGACY_V2_MAX_BUFFER) {
            this.fail("Local V2 outbound backpressure limit.");
            throw new Error(this.failure);
        }
        try {
            socket.send(bytes);
            this.sent = true;
        } catch {
            this.fail("Local V2 send failed.");
            throw new Error(this.failure);
        }
    }

    takeInbound(): LegacyV2InboundGameData[] { return this.inbound.splice(0); }

    close() {
        const socket = this.socket;
        this.socket = undefined;
        this.state = "closed";
        this.sent = false;
        clearTimeout(this.connectTimer);
        this.connectTimer = undefined;
        this.inbound.length = 0;
        if (socket && socket.readyState < 2) socket.close();
    }

    private fail(message: string) {
        this.failure ??= message;
        this.close();
    }
}
