import { expect, test } from "bun:test";
import { createSocket, type Socket } from "node:dgram";
import { once } from "node:events";
import { startStaticV3LocalProxy } from "../../../scripts/cncnet-static-local-relay";
import {
    admitStaticV3LocalSession, CNC_NET_STATIC_V3_MAX_QUEUED,
} from "../../network/cncnet/CnCNetV3StaticBridge";
import { CnCNetV3StaticTransport, isStaticV3LocalProxyUrl } from "../../network/cncnet/CnCNetV3StaticTransport";
import {
    staticV3Fixture, indigoRegistration, goldRegistration, forwardInner, reverseInner,
    forwardOuter, reverseOuter, goldV3, indigoV3,
} from "../helpers/CnCNetStaticV3Fixture";

const origin = "http://127.0.0.1:4000";
const deadline = 2500;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const rawSocket = (url: string, from = origin) =>
    // Bun's WebSocket client can supply the same Origin a localhost browser
    // supplies automatically. Actual sockets, no monkeypatch or IPC transport.
    new WebSocket(url, { headers: { Origin: from } } as any);
async function waitFor(condition: () => boolean, label: string) {
    const until = Date.now() + deadline;
    while (!condition()) {
        if (Date.now() >= until) throw new Error(label + " timed out");
        await sleep(5);
    }
}

async function bind(sockets: Socket[]) {
    const socket = createSocket("udp4");
    sockets.push(socket);
    const ready = once(socket, "listening", { signal: AbortSignal.timeout(deadline) });
    socket.bind(0, "127.0.0.1");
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
    } finally {
        if (ws.readyState < 2) ws.close();
    }
}

test("actual loopback websocket ↔ fixed UDP relay ↔ independent fake native launcher/game, both layered directions", async () => {
    const sockets: Socket[] = [];
    let proxy: Awaited<ReturnType<typeof startStaticV3LocalProxy>> | undefined;
    let transport: CnCNetV3StaticTransport | undefined;
    try {
        const tunnel = await bind(sockets), nativeLauncher = await bind(sockets),
            nativeGame = await bind(sockets), foreign = await bind(sockets);
        const [bridge] = await admitStaticV3LocalSession(staticV3Fixture(tunnel.address().port));
        await expect(startStaticV3LocalProxy({ bridge, origin: "https://foreign.invalid" })).rejects.toThrow();
        proxy = await startStaticV3LocalProxy({ bridge, origin });
        expect(isStaticV3LocalProxyUrl(proxy.url)).toBe(true);
        await expectRefused(proxy.url, "http://localhost:4000"); // not the exact permitted Origin
        await expectRefused(proxy.url + "?address=127.0.0.1&port=1", origin); // no destination query
        await expectRefused(proxy.url.replace(/[^/]+$/, "00000000000000000000000000000000"), origin);

        transport = new CnCNetV3StaticTransport(bridge, proxy.url, url => rawSocket(url));
        expect(transport.getState()).toBe("idle");
        expect(() => transport!.sendGameData("Gold", Uint8Array.of(1))).toThrow();
        const browserIntroduction = receive(tunnel);
        transport.connect();
        const announced = await browserIntroduction;
        expect(announced.bytes).toEqual(indigoRegistration);
        await waitFor(() => transport!.getState() === "registration-sent", "registration written");
        expect(transport.takeInbound()).toEqual([]); // no response, no peer/game-ready assertion
        expect(() => transport!.connect()).toThrow();
        await expectRefused(proxy.url, origin); // only one admitted seat per route

        // Fake native launcher independently introduces its other V3 ID. The
        // authored local tunnel acts as a byte-preserving relay: it knows
        // the two endpoints, never invents native session/frame traffic.
        const nativeIntroduction = receive(tunnel);
        await send(nativeLauncher, goldRegistration, tunnel.address().port);
        expect(await nativeIntroduction).toEqual({ bytes: goldRegistration, port: nativeLauncher.address().port });

        const fromBrowser = receive(tunnel);
        transport.sendGameData("Gold", Uint8Array.of(0, 255, 7));
        const forwarded = await fromBrowser;
        expect(forwarded).toEqual({ bytes: forwardOuter, port: announced.port });
        const atLauncher = receive(nativeLauncher);
        await send(tunnel, forwarded.bytes, nativeLauncher.address().port);
        const nativeFrame = await atLauncher;
        expect(nativeFrame).toEqual({ bytes: forwardOuter, port: tunnel.address().port });

        // Independently authored native launcher unwrap: first eight bytes
        // outer, entire remaining inner game wrapper. The fake game receives
        // literal bytes over actual UDP, not the production decoder.
        const atGame = receive(nativeGame);
        await send(nativeLauncher, nativeFrame.bytes.subarray(8), nativeGame.address().port);
        expect(await atGame).toEqual({ bytes: forwardInner, port: nativeLauncher.address().port });

        // Actual fake game -> fake launcher UDP, independently authored
        // outer framing -> fake tunnel UDP -> proxy -> actual websocket.
        const gameReply = receive(nativeLauncher);
        await send(nativeGame, reverseInner, nativeLauncher.address().port);
        const inner = await gameReply;
        expect(inner).toEqual({ bytes: reverseInner, port: nativeGame.address().port });
        const framed = Uint8Array.of(...goldV3, ...indigoV3, ...inner.bytes);
        expect(framed).toEqual(reverseOuter);
        const fromNative = receive(tunnel);
        await send(nativeLauncher, framed, tunnel.address().port);
        expect(await fromNative).toEqual({ bytes: reverseOuter, port: nativeLauncher.address().port });

        // A valid-looking datagram from ANY other UDP source must not gain
        // admission. Also send malformed frames from the correct tunnel.
        await send(foreign, reverseOuter, announced.port);
        await send(tunnel, forwardOuter, announced.port);
        await send(tunnel, goldRegistration, announced.port);
        const badInner = reverseOuter.slice(); badInner[8] ^= 1;
        await send(tunnel, badInner, announced.port);
        await send(tunnel, new Uint8Array(1037), announced.port);
        await sleep(40);
        expect(transport.takeInbound()).toEqual([]);

        await send(tunnel, framed, announced.port);
        let incoming: ReturnType<CnCNetV3StaticTransport["takeInbound"]> = [];
        await waitFor(() => { incoming = transport!.takeInbound(); return incoming.length > 0; }, "actual native reply over websocket");
        expect(incoming).toEqual([{ peer: "Gold", payload: Uint8Array.of(0xfe, 0x2a), gameDatagram: reverseInner }]);
        expect(transport.takeInbound()).toEqual([]);
        expect(transport.getFailure()).toBeUndefined();

        transport.close();
        await waitFor(() => proxy!.isClosed(), "one-shot proxy teardown");
        await proxy.ended;
        expect(transport.getState()).toBe("closed");
        expect(() => transport!.connect()).toThrow();
        expect(() => transport!.sendGameData("Gold", Uint8Array.of(1))).toThrow();
        await send(tunnel, framed, announced.port); // late stale UDP to closed route; no resurrection
        await sleep(20);
        expect(transport.takeInbound()).toEqual([]);
    } finally {
        transport?.close();
        proxy?.close();
        if (proxy) await proxy.ended;
        for (const socket of sockets) socket.close();
    }
});

test("actual local websocket rejects spoofed registration and post-registration wrong sender", async () => {
    const sockets: Socket[] = [];
    const proxies: Awaited<ReturnType<typeof startStaticV3LocalProxy>>[] = [];
    const connections: WebSocket[] = [];
    try {
        const tunnel = await bind(sockets);
        const [bridge] = await admitStaticV3LocalSession(staticV3Fixture(tunnel.address().port));
        for (const badRegistration of [true, false]) {
            const proxy = await startStaticV3LocalProxy({ bridge, origin });
            proxies.push(proxy);
            const ws = rawSocket(proxy.url);
            connections.push(ws);
            await waitFor(() => ws.readyState === 1, "raw local fixture opened");
            if (!badRegistration) {
                const packet = receive(tunnel);
                ws.send(indigoRegistration);
                expect((await packet).bytes).toEqual(indigoRegistration);
            }
            let extra = 0;
            const count = () => { extra++; };
            tunnel.on("message", count);
            try {
                ws.send(badRegistration ? goldRegistration : reverseOuter);
                await waitFor(() => proxy.isClosed(), "spoofed admitted seat/registration refused");
                await proxy.ended;
                await sleep(20);
                expect(extra).toBe(0);
            } finally { tunnel.removeListener("message", count); }
        }
    } finally {
        for (const ws of connections) if (ws.readyState < 2) ws.close();
        for (const proxy of proxies) { proxy.close(); await proxy.ended; }
        for (const socket of sockets) socket.close();
    }
});

test("actual local route closes instead of dropping accepted game bytes when the bounded browser queue overflows", async () => {
    const sockets: Socket[] = [];
    let proxy: Awaited<ReturnType<typeof startStaticV3LocalProxy>> | undefined;
    let transport: CnCNetV3StaticTransport | undefined;
    try {
        const tunnel = await bind(sockets);
        const [bridge] = await admitStaticV3LocalSession(staticV3Fixture(tunnel.address().port));
        proxy = await startStaticV3LocalProxy({ bridge, origin });
        transport = new CnCNetV3StaticTransport(bridge, proxy.url, url => rawSocket(url));
        const introduction = receive(tunnel);
        transport.connect();
        const peer = await introduction;
        expect(peer.bytes).toEqual(indigoRegistration);
        for (let i = 0; i <= CNC_NET_STATIC_V3_MAX_QUEUED; i++)
            await send(tunnel, reverseOuter, peer.port);
        await waitFor(() => transport!.getState() === "closed", "bounded receive overflow");
        expect(transport.getFailure()).toBe("Local static V3 inbound queue limit.");
        expect(transport.takeInbound()).toEqual([]);
        await waitFor(() => proxy!.isClosed(), "overflow proxy teardown");
        await proxy.ended;
    } finally {
        transport?.close();
        proxy?.close();
        if (proxy) await proxy.ended;
        for (const socket of sockets) socket.close();
    }
});

test("local transport rejects public, arbitrary or ambiguous routes before socket construction", async () => {
    const [bridge] = await admitStaticV3LocalSession(staticV3Fixture());
    const path = "/cncnet-static-v3-local/" + "ab".repeat(16);
    for (const url of [
        "ws://192.0.2.1:4000" + path, "wss://127.0.0.1:4000" + path,
        "ws://localhost:4000" + path, "ws://127.0.0.1:4000/tunnel",
        "ws://127.0.0.1:4000" + path + "?port=1", "ws://127.0.0.1:4000" + path + "#other",
        "ws://127.0.0.1:65536" + path, "ws://127.0.0.1" + path,
    ]) {
        expect(isStaticV3LocalProxyUrl(url)).toBe(false);
        expect(() => new CnCNetV3StaticTransport(bridge, url, () => { throw Error("not reached"); })).toThrow();
    }
});
