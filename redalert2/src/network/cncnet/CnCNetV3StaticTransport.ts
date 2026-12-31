// Explicit local-only transport for the reference bridge experiment. Not used
// by the ordinary CnCNet inspector, LAN, game loader or replay manager.
import {
    CnCNetV3StaticBridge, CNC_NET_STATIC_V3_MAX_BUFFER, CNC_NET_STATIC_V3_MAX_QUEUED,
    type StaticV3InboundGameData,
} from "./CnCNetV3StaticBridge";

/** Only the programmatically created local lab proxy route is allowed.
 * Its random path is a local capability, NOT a CnCNet account credential. */
export function isStaticV3LocalProxyUrl(raw: string): boolean {
    const match = typeof raw === "string" &&
        /^ws:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/cncnet-static-v3-local\/[a-f0-9]{32}$/.exec(raw);
    return !!match && Number(match[1]) <= 65535;
}

export type StaticV3RouteState = "idle" | "connecting" | "registration-sent" | "closed";

type SocketFactory = (url: string) => WebSocket;

export class CnCNetV3StaticTransport {
    private socket?: WebSocket;
    private state: StaticV3RouteState = "idle";
    private failure?: string;
    private connectTimer?: ReturnType<typeof setTimeout>;
    private readonly inbound: StaticV3InboundGameData[] = [];

    constructor(private readonly bridge: CnCNetV3StaticBridge, private readonly url: string,
        private readonly makeSocket: SocketFactory = url => new WebSocket(url)) {
        if (!(bridge instanceof CnCNetV3StaticBridge) || !isStaticV3LocalProxyUrl(url))
            throw new Error("A validated local static V3 proxy route is required.");
    }

    getState(): StaticV3RouteState { return this.state; }
    getFailure(): string | undefined { return this.failure; }

    /** One connection and one registration. Socket open only means the local
     * websocket opened; registration-sent only means the bytes were written.
     * Neither establishes native peer reachability, compatibility or ready. */
    connect(): void {
        if (this.state !== "idle") throw new Error("Local static V3 routes are one-shot.");
        this.state = "connecting";
        try {
            const socket = this.makeSocket(this.url);
            this.socket = socket;
            socket.binaryType = "arraybuffer";
            this.connectTimer = setTimeout(() => {
                if (this.state === "connecting" && this.socket === socket)
                    this.fail("Local static V3 connection timed out.");
            }, 5000);
            socket.addEventListener("open", () => {
                if (this.socket !== socket || this.state !== "connecting") return;
                clearTimeout(this.connectTimer);
                try {
                    this.write(this.bridge.registrationPacket());
                    this.state = "registration-sent";
                } catch {
                    this.fail("Local static V3 registration failed.");
                }
            });
            socket.addEventListener("message", event => {
                if (this.socket !== socket || this.state !== "registration-sent") return;
                const raw = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) :
                    ArrayBuffer.isView(event.data) ?
                        new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength) : undefined;
                const packet = raw && this.bridge.readGameData(raw);
                if (!packet) {
                    this.fail("Unexpected local static V3 game frame.");
                    return;
                }
                if (this.inbound.length >= CNC_NET_STATIC_V3_MAX_QUEUED) {
                    this.fail("Local static V3 inbound queue limit.");
                    return;
                }
                this.inbound.push(packet);
            });
            socket.addEventListener("error", () => {
                if (this.socket === socket) this.fail("Local static V3 socket error.");
            });
            socket.addEventListener("close", () => {
                if (this.socket === socket) this.close();
            });
        } catch {
            this.fail("Local static V3 socket unavailable.");
            throw new Error(this.failure);
        }
    }

    sendGameData(peer: string, payload: Uint8Array) {
        if (this.state !== "registration-sent")
            throw new Error("Local static V3 registration has not been sent.");
        this.write(this.bridge.encodeGameData(peer, payload));
    }

    takeInbound(): StaticV3InboundGameData[] {
        return this.inbound.splice(0);
    }

    close(): void {
        const socket = this.socket;
        this.socket = undefined;
        this.state = "closed";
        clearTimeout(this.connectTimer);
        this.connectTimer = undefined;
        this.inbound.length = 0;
        if (socket && socket.readyState < 2) socket.close();
    }

    private fail(message: string) {
        this.failure ??= message;
        this.close();
    }

    private write(bytes: Uint8Array) {
        const socket = this.socket;
        if (!socket || socket.readyState !== 1) throw new Error("Local static V3 route unavailable.");
        if (socket.bufferedAmount + bytes.byteLength > CNC_NET_STATIC_V3_MAX_BUFFER) {
            this.fail("Local static V3 outbound backpressure limit.");
            throw new Error(this.failure);
        }
        try {
            socket.send(bytes);
        } catch {
            this.fail("Local static V3 send failed.");
            throw new Error(this.failure);
        }
    }
}
