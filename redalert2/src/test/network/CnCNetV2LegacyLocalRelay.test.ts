import { expect, test } from "bun:test";
import { createSocket, type Socket } from "node:dgram";
import { once } from "node:events";
import { startLegacyV2LocalProxy } from "../../../scripts/cncnet-legacy-v2-local-relay";
import {
    admitLegacyV2LocalSession, requestLocalLegacyV2Allocation, CNC_NET_LEGACY_V2_MAX_QUEUED,
} from "../../network/cncnet/CnCNetV2LegacyBridge";
import { CnCNetV2LegacyTransport, isLegacyV2LocalProxyUrl } from "../../network/cncnet/CnCNetV2LegacyTransport";
import { legacyV2Fixture, v2Forward, v2Reverse } from "../helpers/CnCNetLegacyV2Fixture";

const origin = "http://127.0.0.1:4000";
const deadline = 2500;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const rawSocket = (url: string, from = origin) => new WebSocket(url, { headers: { Origin: from } } as any);
async function waitFor(condition: () => boolean, label: string) {
    const until = Date.now() + deadline;
    while (!condition()) {
        if (Date.now() >= until) throw new Error(label + " timed out");
        await sleep(5);
    }
}
async function bind(sockets: Socket[], port = 0) {
    const socket = createSocket("udp4");
    sockets.push(socket);
    const ready = once(socket, "listening", { signal: AbortSignal.timeout(deadline) });
    socket.bind(port, "127.0.0.1");
    await ready;
    return socket;
}
function send(socket: Socket, bytes: Uint8Array, port: number) {
    return new Promise<void>((resolve, reject) => socket.send(bytes, port, "127.0.0.1",
        error => error ? reject(error) : resolve()));
}
async function receive(socket: Socket) {
    const [bytes, endpoint] = await once(socket, "message", { signal: AbortSignal.timeout(deadline) });
    expect(endpoint.address).toBe("127.0.0.1");
    return { bytes: Uint8Array.from(bytes), port: endpoint.port as number };
}
async function expectRefused(url: string, from: string) {
    const ws = rawSocket(url, from);
    let opened = false, ended = false;
    ws.addEventListener("open", () => { opened = true; ws.close(); });
    ws.addEventListener("error", () => { ended = true; });
    ws.addEventListener("close", () => { ended = true; });
    try {
        await waitFor(() => ended, "refused websocket");
        expect(opened).toBe(false);
    } finally { if (ws.readyState < 2) ws.close(); }
}

/** Separate authored fake of the observed V2 allocation/first-data behavior,
 * not the official server (whose source denies loopback senders). One local
 * HTTP allocation and an actual UDP socket on the same numeric port. Native
 * fake peers exchange only literal opaque bytes. This oracle does not use
 * any production V2 packet parser, writer or admission function. */
async function fakeV2Tunnel(sockets: Socket[]) {
    let allocations = 0, observed = 0, dropped = 0, forwarded = 0;
    const bound = new Map<number, number>();
    const http = Bun.serve({
        hostname: "127.0.0.1", port: 0,
        fetch(request) {
            const url = new URL(request.url);
            if (request.method !== "GET" || url.pathname !== "/request" || url.search !== "?clients=2")
                return new Response("Bad request", { status: 400 });
            if (allocations) return new Response("One fixture allocation", { status: 503 });
            allocations++;
            return new Response("[-1,0]");
        },
    });
    try {
        const udp = await bind(sockets, http.port!);
        udp.on("message", (bytes, endpoint) => {
            observed++;
            if (!allocations || endpoint.address !== "127.0.0.1" || bytes.length < 5 || bytes.length > 1024) {
                dropped++; return;
            }
            // Independent signed BE fields; -1 and zero are legitimate
            // allocated seats. 0:0 is not game traffic.
            const source = bytes.readInt16BE(0), destination = bytes.readInt16BE(2);
            if (source === destination || ![-1, 0].includes(source) || ![-1, 0].includes(destination)) {
                dropped++; return;
            }
            const previous = bound.get(source);
            if (previous === undefined) bound.set(source, endpoint.port);
            else if (previous !== endpoint.port) { dropped++; return; }
            const receiver = bound.get(destination);
            if (receiver === undefined || receiver === endpoint.port) { dropped++; return; }
            forwarded++;
            // Native V2 relay preserves the original four-byte header too.
            udp.send(bytes, receiver, "127.0.0.1");
        });
        return {
            udp, port: udp.address().port, bound,
            stats: () => ({ allocations, observed, dropped, forwarded }),
            close: () => http.stop(true),
        };
    } catch (error) { http.stop(true); throw error; }
}

test("actual local HTTP allocation + WebSocket/UDP ↔ distinct fake native V2 game: signed slot datagrams and first-data binding", async () => {
    const sockets: Socket[] = [];
    let tunnel: Awaited<ReturnType<typeof fakeV2Tunnel>> | undefined;
    let proxy: Awaited<ReturnType<typeof startLegacyV2LocalProxy>> | undefined;
    let transport: CnCNetV2LegacyTransport | undefined;
    try {
        tunnel = await fakeV2Tunnel(sockets);
        const native = await bind(sockets), intruder = await bind(sockets);
        const allocation = await requestLocalLegacyV2Allocation(tunnel.port, 2);
        expect(allocation).toEqual({ tunnelPort: tunnel.port, slots: [-1, 0] });
        expect(tunnel.stats()).toEqual({ allocations: 1, observed: 0, dropped: 0, forwarded: 0 });
        const [bridge] = await admitLegacyV2LocalSession(legacyV2Fixture(tunnel.port, [-1, 0], allocation));
        await expect(startLegacyV2LocalProxy({ bridge, origin: "https://foreign.invalid" })).rejects.toThrow();
        proxy = await startLegacyV2LocalProxy({ bridge, origin });
        expect(isLegacyV2LocalProxyUrl(proxy.url)).toBe(true);
        await expectRefused(proxy.url, "http://localhost:4000");
        await expectRefused(proxy.url + "?address=127.0.0.1&port=1", origin);
        await expectRefused(proxy.url.replace(/[^/]+$/, "00000000000000000000000000000000"), origin);

        transport = new CnCNetV2LegacyTransport(bridge, proxy.url, url => rawSocket(url));
        expect(() => transport!.sendGameData("Gold", Uint8Array.of(1))).toThrow();
        transport.connect();
        await waitFor(() => transport!.getState() === "socket-open", "local V2 websocket open");
        await expectRefused(proxy.url, origin);
        expect(transport.hasSentGameData()).toBe(false);
        expect(transport.takeInbound()).toEqual([]);
        expect(tunnel.stats().observed).toBe(0); // no V3 registration or artificial ping
        expect(tunnel.bound.size).toBe(0);

        // Real native-shaped first data binds Indigo's endpoint, but Gold
        // has not sent data yet. The authored tunnel drops (doesn't queue
        // or invent an ack), just like the pinned V2 registration path.
        transport.sendGameData("Gold", Uint8Array.of(0, 255, 7));
        await waitFor(() => tunnel!.stats().observed === 1, "actual first V2 datagram");
        expect(transport.hasSentGameData()).toBe(true);
        expect(tunnel.stats()).toEqual({ allocations: 1, observed: 1, dropped: 1, forwarded: 0 });
        const browserUdp = tunnel.bound.get(-1)!;
        expect(browserUdp).toBeGreaterThan(0);
        expect(tunnel.bound.has(0)).toBe(false);
        expect(transport.takeInbound()).toEqual([]);

        // Distinct native UDP endpoint sends its own literal four-byte
        // packet. Its first data binds the zero slot, forwards to Indigo.
        await send(native, v2Reverse, tunnel.port);
        let incoming: ReturnType<CnCNetV2LegacyTransport["takeInbound"]> = [];
        await waitFor(() => { incoming = transport!.takeInbound(); return incoming.length > 0; }, "actual native V2 data over websocket");
        expect(incoming).toEqual([{ peer: "Gold", payload: Uint8Array.of(254, 42), datagram: v2Reverse }]);
        expect(tunnel.bound.get(0)).toBe(native.address().port);
        expect(tunnel.stats()).toEqual({ allocations: 1, observed: 2, dropped: 1, forwarded: 1 });

        // The next actual browser datagram reaches the fake native game,
        // retaining exactly the same signed slot header; no V3 bridge.
        const atNative = receive(native);
        transport.sendGameData("Gold", Uint8Array.of(0, 255, 7));
        expect(await atNative).toEqual({ bytes: v2Forward, port: tunnel.port });
        expect(tunnel.stats()).toEqual({ allocations: 1, observed: 3, dropped: 1, forwarded: 2 });

        // No endpoint rebinding, no spoof or unallocated sender forwarding.
        await send(intruder, v2Reverse, tunnel.port);
        await send(native, Uint8Array.of(0x7f, 0xfe, 0xff, 0xff, 1), tunnel.port);
        await waitFor(() => tunnel!.stats().observed === 5, "actual invalid tunnel sends");
        expect(tunnel.stats()).toEqual({ allocations: 1, observed: 5, dropped: 3, forwarded: 2 });
        expect(tunnel.bound.get(0)).toBe(native.address().port);
        await send(intruder, v2Reverse, browserUdp); // wrong UDP source, correct-looking bytes
        await send(tunnel.udp, v2Forward, browserUdp); // wrong recipient
        await send(tunnel.udp, new Uint8Array(50), browserUdp); // 0:0 ping, not a game frame
        await send(tunnel.udp, new Uint8Array(1025), browserUdp); // outside supported server bound
        await sleep(40);
        expect(transport.takeInbound()).toEqual([]);
        await send(native, v2Reverse, tunnel.port);
        await waitFor(() => { incoming = transport!.takeInbound(); return incoming.length > 0; }, "valid route after foreign/invalid frames");
        expect(incoming).toEqual([{ peer: "Gold", payload: Uint8Array.of(254, 42), datagram: v2Reverse }]);
        expect(transport.getFailure()).toBeUndefined();

        transport.close();
        await waitFor(() => proxy!.isClosed(), "local V2 proxy teardown");
        await proxy.ended;
        expect(transport.getState()).toBe("closed");
        expect(transport.hasSentGameData()).toBe(false);
        expect(() => transport!.connect()).toThrow();
        await send(tunnel.udp, v2Reverse, browserUdp);
        await sleep(20);
        expect(transport.takeInbound()).toEqual([]);
    } finally {
        transport?.close();
        proxy?.close();
        if (proxy) await proxy.ended;
        tunnel?.close();
        for (const socket of sockets) socket.close();
    }
});

test("actual HTTP allocation refuses redirect, oversized/malformed body, bad status and invalid count", async () => {
    for (const variant of ["redirect", "oversize", "malformed", "status"] as const) {
        let requests = 0;
        const server = Bun.serve({
            hostname: "127.0.0.1", port: 0,
            fetch(req, srv) {
                requests++;
                expect(new URL(req.url).pathname).toBe("/request");
                if (variant === "redirect")
                    return new Response("", { status: 302, headers: { Location: "http://127.0.0.1:" + srv.port + "/forbidden" } });
                if (variant === "oversize") return new Response("[" + " ".repeat(257) + "-1,0]");
                if (variant === "malformed") return new Response("[-1,-1]");
                return new Response("unavailable", { status: 503 });
            },
        });
        try {
            await expect(requestLocalLegacyV2Allocation(server.port!, 9)).rejects.toThrow();
            expect(requests).toBe(0);
            await expect(requestLocalLegacyV2Allocation(server.port!, 2)).rejects.toThrow();
            expect(requests).toBe(1); // never followed the redirect
        } finally { server.stop(true); }
    }
});

test("actual V2 proxy rejects spoofed sender/empty-introduction before any UDP forwarding and bounds receive queue", async () => {
    const sockets: Socket[] = [];
    let tunnel: Awaited<ReturnType<typeof fakeV2Tunnel>> | undefined;
    const proxies: Awaited<ReturnType<typeof startLegacyV2LocalProxy>>[] = [];
    let transport: CnCNetV2LegacyTransport | undefined;
    try {
        tunnel = await fakeV2Tunnel(sockets);
        const native = await bind(sockets);
        const allocation = await requestLocalLegacyV2Allocation(tunnel.port, 2);
        const [bridge] = await admitLegacyV2LocalSession(legacyV2Fixture(tunnel.port, [-1, 0], allocation));
        for (const invalid of [v2Reverse, Uint8Array.of(255, 255, 0, 0)]) {
            const proxy = await startLegacyV2LocalProxy({ bridge, origin });
            proxies.push(proxy);
            const ws = rawSocket(proxy.url);
            try {
                await waitFor(() => ws.readyState === 1, "raw V2 fixture socket");
                ws.send(invalid); // wrong source or no game body (not a registration)
                await waitFor(() => proxy.isClosed(), "spoofed first V2 frame refused");
                await proxy.ended;
                expect(tunnel.stats().observed).toBe(0);
            } finally { if (ws.readyState < 2) ws.close(); }
        }
        const proxy = await startLegacyV2LocalProxy({ bridge, origin });
        proxies.push(proxy);
        transport = new CnCNetV2LegacyTransport(bridge, proxy.url, url => rawSocket(url));
        transport.connect();
        await waitFor(() => transport!.getState() === "socket-open", "actual V2 queue fixture");
        transport.sendGameData("Gold", Uint8Array.of(0, 255, 7));
        await waitFor(() => tunnel!.stats().observed === 1, "browser endpoint bound");
        for (let i = 0; i <= CNC_NET_LEGACY_V2_MAX_QUEUED; i++)
            await send(native, v2Reverse, tunnel.port);
        await waitFor(() => transport!.getState() === "closed", "bounded actual V2 inbound overflow");
        expect(transport.getFailure()).toBe("Local V2 inbound queue limit.");
        expect(transport.takeInbound()).toEqual([]);
        await waitFor(() => proxy.isClosed(), "overflow proxy teardown");
        await proxy.ended;
    } finally {
        transport?.close();
        for (const proxy of proxies) { proxy.close(); await proxy.ended; }
        tunnel?.close();
        for (const socket of sockets) socket.close();
    }
});

test("local V2 transport refuses arbitrary public, static V3, query or ambiguous websocket routes", async () => {
    const [bridge] = await admitLegacyV2LocalSession(legacyV2Fixture());
    const path = "/cncnet-legacy-v2-local/" + "ab".repeat(16);
    for (const url of [
        "ws://192.0.2.1:4000" + path, "wss://127.0.0.1:4000" + path,
        "ws://localhost:4000" + path, "ws://127.0.0.1:4000/tunnel",
        "ws://127.0.0.1:4000" + path + "?port=1", "ws://127.0.0.1:4000" + path + "#other",
        "ws://127.0.0.1:4000" + path + "\n", "ws://127.0.0.1:65536" + path,
        "ws://127.0.0.1:4000/cncnet-static-v3-local/" + "ab".repeat(16),
    ]) {
        expect(isLegacyV2LocalProxyUrl(url)).toBe(false);
        expect(() => new CnCNetV2LegacyTransport(bridge, url, () => { throw Error("not reached"); })).toThrow();
    }
});
