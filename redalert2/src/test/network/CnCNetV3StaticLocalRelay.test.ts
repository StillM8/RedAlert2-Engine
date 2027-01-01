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

// Pinned server 3c2a5e2 TunnelV3.cs:145,150,217: its total ReceiveFrom
// buffer is 1024 bytes. A platform can truncate or reject a larger UDP
// packet; an oversized packet is not a reliably forwardable datagram.
// The local authored fixture models just a truncating receiver, never the
// actual service or native reliable-game protocol.
test("static V3 rejects above the pinned server's total 1024-byte wire capacity before UDP", async () => {
    const sockets: Socket[] = [];
    const proxies: Awaited<ReturnType<typeof startStaticV3LocalProxy>>[] = [];
    const transports: CnCNetV3StaticTransport[] = [];
    try {
        const tunnel = await bind(sockets);
        const seats = await admitStaticV3LocalSession(staticV3Fixture(tunnel.address().port));
        const endpoints: number[] = [];
        for (const [i, seat] of seats.entries()) {
            const proxy = await startStaticV3LocalProxy({ bridge: seat, origin });
            proxies.push(proxy);
            const transport = new CnCNetV3StaticTransport(seat, proxy.url, url => rawSocket(url));
            transports.push(transport);
            const introduction = receive(tunnel);
            transport.connect();
            const announced = await introduction;
            expect(announced.bytes).toEqual(i === 0 ? indigoRegistration : goldRegistration);
            endpoints.push(announced.port);
            await waitFor(() => transport.getState() === "registration-sent", "registered local route");
        }
        const [a, b] = transports;
        // Distinct arbitrary inert octets, including a nonzero final byte.
        // Wire framing is authored from literal fixture header octets.
        const atLimit = Uint8Array.from({ length: 1012 }, (_, i) => (i * 31 + 17) % 251);
        const atLimitWire = Uint8Array.of(...indigoV3, ...goldV3, ...forwardInner.subarray(0, 4), ...atLimit);
        expect(atLimitWire.length).toBe(1024);
        let seen = receive(tunnel);
        a.sendGameData("Gold", atLimit);
        const accepted = await seen;
        expect(accepted.bytes).toEqual(atLimitWire);
        expect(accepted.port).toBe(endpoints[0]);
        await send(tunnel, accepted.bytes.subarray(0, 1024), endpoints[1]);
        let received: ReturnType<CnCNetV3StaticTransport["takeInbound"]> = [];
        await waitFor(() => { received = b.takeInbound(); return received.length > 0; }, "max byte-preserving route");
        expect(received[0].payload).toEqual(atLimit);

        const aboveLimit = Uint8Array.of(...atLimit, 0xfc);
        let leaked: Uint8Array | undefined;
        const onLeak = (bytes: Uint8Array) => { leaked = Uint8Array.from(bytes); };
        tunnel.on("message", onLeak);
        try {
            let rejected = false;
            try { a.sendGameData("Gold", aboveLimit); } catch { rejected = true; }
            if (!rejected) {
                // The old reference emits 1025 bytes; an independently
                // modeled fixed receive buffer silently loses the final byte.
                await waitFor(() => !!leaked, "oversized datagram at modeled relay");
                expect(leaked).toEqual(Uint8Array.of(...atLimitWire, 0xfc));
                await send(tunnel, leaked!.subarray(0, 1024), endpoints[1]);
                await waitFor(() => { received = b.takeInbound(); return received.length > 0; }, "truncating relay route");
                expect(received[0].payload).toEqual(atLimit);
                console.log("V3 pinned-buffer witness: sent", aboveLimit.length, "body bytes, received", received[0].payload.length);
            }
            await sleep(35);
            expect(rejected).toBe(true);
            expect(leaked).toBeUndefined();
            expect(a.getState()).toBe("registration-sent");
        } finally { tunnel.removeListener("message", onLeak); }
        // The raw UDP side must not forward a full oversized frame that has
        // a valid header. Neither malformed data nor second lane is trusted.
        await send(tunnel, Uint8Array.of(...atLimitWire, 0xfc), endpoints[1]);
        await sleep(40);
        expect(b.takeInbound()).toEqual([]);
        expect(b.getState()).toBe("registration-sent");
        seen = receive(tunnel);
        a.sendGameData("Gold", atLimit);
        expect((await seen).bytes).toEqual(atLimitWire);
    } finally {
        for (const transport of transports) transport.close();
        for (const proxy of proxies) { proxy.close(); await proxy.ended; }
        for (const socket of sockets) socket.close();
    }
});

test("raw local static V3 websocket cannot bypass the pinned tunnel wire cap", async () => {
    const sockets: Socket[] = [];
    let proxy: Awaited<ReturnType<typeof startStaticV3LocalProxy>> | undefined;
    let ws: WebSocket | undefined;
    try {
        const tunnel = await bind(sockets);
        const [seat] = await admitStaticV3LocalSession(staticV3Fixture(tunnel.address().port));
        proxy = await startStaticV3LocalProxy({ bridge: seat, origin });
        ws = rawSocket(proxy.url);
        await waitFor(() => ws!.readyState === 1, "raw websocket");
        const reg = receive(tunnel);
        ws.send(indigoRegistration);
        expect((await reg).bytes).toEqual(indigoRegistration);
        let extra = 0;
        const count = () => { extra++; };
        tunnel.on("message", count);
        try {
            // Complete and correctly addressed but one byte above the
            // pinned tunnel capacity; should never reach the UDP socket.
            const oversized = Uint8Array.of(...indigoV3, ...goldV3, ...forwardInner.subarray(0, 4),
                ...new Uint8Array(1013));
            expect(oversized.length).toBe(1025);
            ws.send(oversized);
            await waitFor(() => proxy!.isClosed(), "oversize websocket rejected");
            await proxy.ended;
            await sleep(20);
            expect(extra).toBe(0);
        } finally { tunnel.removeListener("message", count); }
    } finally {
        if (ws && ws.readyState < 2) ws.close();
        proxy?.close();
        if (proxy) await proxy.ended;
        for (const socket of sockets) socket.close();
    }
});

// Native tunneled receive identifies a peer by zero IPv4 + sender game ID, not
// just by game ID. Pinned NetHack.cpp:74-89,161-162, Spawner.cpp:285-292,415-417.
// Independent test projection of that lookup over the authored native
// descriptor. Do not use the project launch parser to validate itself.
function authoredNativeSourceSlot(text: string, inner: Uint8Array): number | undefined {
    const sourceGameId = inner[0] * 256 + inner[1];
    const entries = text.split(/\n\[Other([1-7])\]\n/);
    for (let i = 1; i < entries.length; i += 2) {
        const remote = entries[i + 1];
        const ip = /^Ip=(.*)$/m.exec(remote)?.[1];
        const slot = /^Port=(\d+)$/m.exec(remote)?.[1];
        if (ip === "0.0.0.0" && Number(slot) === sourceGameId) return +entries[i];
    }
    return undefined;
}

test("static V3 launch admission proves the native tunneled source address as well as the game ID", async () => {
    const sockets: Socket[] = [];
    const proxies: Awaited<ReturnType<typeof startStaticV3LocalProxy>>[] = [];
    const transports: CnCNetV3StaticTransport[] = [];
    try {
        const tunnel = await bind(sockets), fakeLauncher = await bind(sockets), fakeGame = await bind(sockets);
        // The third seat makes Indigo Other2 rather than the first peer
        // in Gold's perspective; the fixture's local section order is reversed.
        const good = staticV3Fixture(tunnel.address().port, 3);
        const guest = good.launchViews[1];
        expect(guest.launchText).toContain("[Other2]\nName=Indigo");
        const badText = guest.launchText.replace(
            /(\[Other2\]\n[\s\S]*?\nIp=)0\.0\.0\.0/, (_, prefix: string) => prefix + "192.0.2.10");
        expect(badText).not.toBe(guest.launchText);
        expect(badText).toContain("\nIp=192.0.2.10");
        const bad = { ...good, launchViews: good.launchViews.map((view, i) =>
            i === 1 ? { ...view, launchText: badText } : view) };
        // Never dial the altered descriptor IP. The admitted inert
        // localhost route, if any, can reveal the mismatch independently.
        let rejected = false;
        let admitted;
        try { admitted = await admitStaticV3LocalSession(bad); } catch { rejected = true; }
        const cases = [
            ...(admitted ? [{ seats: admitted, text: badText, expectedSlot: undefined }] : []),
            { seats: await admitStaticV3LocalSession(good), text: guest.launchText, expectedSlot: 2 },
        ];
        for (const { seats, text, expectedSlot } of cases) {
            const proxy = await startStaticV3LocalProxy({ bridge: seats[0], origin });
            proxies.push(proxy);
            const transport = new CnCNetV3StaticTransport(seats[0], proxy.url, url => rawSocket(url));
            transports.push(transport);
            const registration = receive(tunnel);
            transport.connect();
            expect((await registration).bytes).toEqual(indigoRegistration);
            await waitFor(() => transport.getState() === "registration-sent", "admitted local route");
            const browserData = receive(tunnel);
            transport.sendGameData("Gold", Uint8Array.of(0x00, 0xff, 0x07));
            const frame = await browserData;
            expect(frame.bytes).toEqual(forwardOuter);
            // The independent fake launcher unwraps only the literal outer
            // IDs and passes all four inner header bytes to the fake game.
            const launcherData = receive(fakeLauncher);
            await send(tunnel, frame.bytes, fakeLauncher.address().port);
            const nativeDatagram = await launcherData;
            const gameData = receive(fakeGame);
            await send(fakeLauncher, nativeDatagram.bytes.subarray(8), fakeGame.address().port);
            const gameFrame = await gameData;
            expect(gameFrame.bytes).toEqual(forwardInner);
            expect(authoredNativeSourceSlot(text, gameFrame.bytes)).toBe(expectedSlot);
            if (expectedSlot === undefined) {
                console.log("Static V3 roster witness: accepted full game ID", gameFrame.bytes[0] * 256 +
                    gameFrame.bytes[1], "but native zero-IP/port lookup found no peer slot.");
            }
            transport.close();
            await proxy.ended;
        }
        expect(rejected).toBe(true);
    } finally {
        for (const t of transports) t.close();
        for (const proxy of proxies) { proxy.close(); await proxy.ended; }
        for (const socket of sockets) socket.close();
    }
});
