import { expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { inspectCnCNetLaunch } from "../../network/cncnet/CnCNetLaunchCheck";
import {
    admitStaticV3LocalSession, deriveStaticV3PlayerId, CNC_NET_STATIC_V3_MAX_FRAME, CNC_NET_STATIC_V3_MAX_PAYLOAD,
    type StaticV3LocalAdmission,
} from "../../network/cncnet/CnCNetV3StaticBridge";
import {
    staticV3Fixture, staticV3FixtureChannel, staticV3FixtureSeats,
    indigoRegistration, goldRegistration, forwardInner, reverseInner, forwardOuter, reverseOuter,
    indigoV3, goldV3, indigoGame, goldGame,
} from "../helpers/CnCNetStaticV3Fixture";

test("official pinned static V3 routing identity vectors and host order are independent of local perspective", async () => {
    for (const seat of staticV3FixtureSeats)
        expect(await deriveStaticV3PlayerId(seat.name, staticV3FixtureChannel)).toBe(seat.v3Id);
    expect(await deriveStaticV3PlayerId("Écho", staticV3FixtureChannel)).toBe(1576832208);
    expect(await deriveStaticV3PlayerId("indigo", staticV3FixtureChannel)).not.toBe(staticV3FixtureSeats[0].v3Id);
    const admitted = await admitStaticV3LocalSession(staticV3Fixture(52000, 3));
    expect(admitted.map(p => [p.local.name, p.local.gameId, p.local.v3Id])).toEqual([
        ["Indigo", 48000, 2102014769], ["Gold", 47999, 352975194], ["Violet", 47998, 2632494981],
    ]);
    expect(admitted[1].roster).toEqual(admitted[0].roster);
    expect(admitted[2].matchId).toBe(9701);
    expect(admitted[2].tunnelPort).toBe(52000);
    expect([...admitted[0].registrationPacket()]).toEqual([...indigoRegistration]);
    expect([...admitted[1].registrationPacket()]).toEqual([...goldRegistration]);
});

test("static V3 wraps the complete native game datagram, with independent literal byte vectors", async () => {
    const [a, b] = await admitStaticV3LocalSession(staticV3Fixture());
    expect(a.encodeGameData("Gold", Uint8Array.of(0x00, 0xff, 0x07))).toEqual(forwardOuter);
    expect(b.encodeGameData("Indigo", Uint8Array.of(0xfe, 0x2a))).toEqual(reverseOuter);
    expect(a.wrapGameDatagram(forwardInner)).toEqual(forwardOuter);
    expect(b.wrapGameDatagram(reverseInner)).toEqual(reverseOuter);
    expect(a.isOutgoingGameData(forwardOuter)).toBe(true);
    expect(b.isOutgoingGameData(reverseOuter)).toBe(true);
    const offset = Uint8Array.of(0x99, ...forwardOuter, 0x99);
    const result = b.readGameData(offset.subarray(1, -1));
    expect(result).toEqual({
        peer: "Indigo", payload: Uint8Array.of(0x00, 0xff, 0x07), gameDatagram: forwardInner,
    });
    offset.fill(0); // returned bytes must not alias the receive buffer
    expect(result?.gameDatagram).toEqual(forwardInner);
    expect(result?.payload).toEqual(Uint8Array.of(0x00, 0xff, 0x07));
    // Node/Bun UDP delivers Buffer, whose .slice() aliases unlike Uint8Array.
    const udpBytes = Buffer.from(forwardOuter);
    const udpResult = b.readGameData(udpBytes)!;
    udpBytes.fill(0);
    expect(udpResult.gameDatagram).toEqual(forwardInner);
    expect(udpResult.payload).toEqual(Uint8Array.of(0x00, 0xff, 0x07));
    expect(a.readGameData(reverseOuter)).toEqual({
        peer: "Gold", payload: Uint8Array.of(0xfe, 0x2a), gameDatagram: reverseInner,
    });
    expect(CNC_NET_STATIC_V3_MAX_FRAME).toBe(1024);
    expect(CNC_NET_STATIC_V3_MAX_PAYLOAD).toBe(1012);
    const max = a.encodeGameData("Gold", new Uint8Array(1012));
    expect(max.length).toBe(1024);
    expect(b.readGameData(max)?.payload.length).toBe(1012);
    const tooLong = Uint8Array.of(...max, 1);
    expect(a.isOutgoingGameData(tooLong)).toBe(false);
    expect(b.readGameData(tooLong)).toBeUndefined();
    expect(() => a.wrapGameDatagram(tooLong.subarray(8))).toThrow();
    for (const n of [0, 1013, 1024, 1025]) expect(() => a.encodeGameData("Gold", new Uint8Array(n))).toThrow();
    expect(() => a.encodeGameData("Violet", Uint8Array.of(1))).toThrow();
    expect(() => a.wrapGameDatagram(reverseInner)).toThrow();
});

test("reject spoofed, wrong-layer, malformed, broadcast, control and registration bytes", async () => {
    const [a, b] = await admitStaticV3LocalSession(staticV3Fixture());
    const invalid = [
        indigoRegistration, goldRegistration, new Uint8Array(12), new Uint8Array(1037),
        // Outer-only game payload and inner-only native wrapper are not V3.
        Uint8Array.of(...indigoV3, ...goldV3, 1, 2, 3), forwardInner,
        Uint8Array.of(...goldV3, ...goldV3, ...forwardInner), // self sender
        Uint8Array.of(...indigoV3, ...indigoV3, ...forwardInner), // wrong outer recipient
        Uint8Array.of(1, 2, 3, 4, ...goldV3, ...forwardInner), // unknown sender
        Uint8Array.of(...indigoV3, 0xff, 0xff, 0xff, 0xff, ...forwardInner), // broadcast
        Uint8Array.of(...indigoV3, ...goldV3, ...goldGame, ...goldGame, 8), // spoof inner sender
        Uint8Array.of(...indigoV3, ...goldV3, ...indigoGame, ...indigoGame, 8), // wrong inner recipient
        Uint8Array.of(...indigoV3, ...goldV3, 0x43, 0x4e, 0x43, 0x4e, 0x45, 0x54, 0x0d, 1),
    ];
    for (const bytes of invalid) {
        expect(b.readGameData(bytes)).toBeUndefined();
        expect(a.isOutgoingGameData(bytes)).toBe(false);
    }
    expect(a.readGameData(forwardOuter)).toBeUndefined();
    expect(b.isOutgoingGameData(forwardOuter)).toBe(false);
});

test("reject unsupported mode, pins, malformed or mismatched exact STARTV3 before transport", async () => {
    const good = staticV3Fixture();
    const cases: Partial<StaticV3LocalAdmission>[] = [
        { mode: "dynamic-v3" }, { mode: "legacy-v2" }, { mode: "" },
        { xnaReference: "e0a70632eb48ef3b21a1f2ad9853e6f9b5527761" }, { spawnerReference: "unknown" },
        { channelName: "#wrong-channel" },
        { tunnelPort: 0 }, { tunnelPort: 52001 }, { startPayload: good.startPayload + ";" },
        { startPayload: good.startPayload.replace("9701", "09701") },
        { startPayload: good.startPayload.replace("9701", "9702") },
        { startPayload: good.startPayload.replace("2102014769", "0") },
        { startPayload: good.startPayload.replace("2102014769", "4294967295") },
        { startPayload: good.startPayload.replace("2102014769", "4294967296") },
        { startPayload: good.startPayload.replace("2102014769", "352975194") },
        { startPayload: good.startPayload.replace("Indigo", "indigo") },
        { startPayload: good.startPayload.replace("Gold", "Indigo") },
        { startPayload: good.startPayload.replace("127.0.0.1", "192.0.2.1") },
        { startPayload: good.startPayload.replace("127.0.0.1", "localhost") },
        { startPayload: "9701;" + good.startPayload.split(";").slice(4).join(";") + ";" +
            good.startPayload.split(";").slice(1, 4).join(";") }, // swapped host order
    ];
    for (const changes of cases)
        await expect(admitStaticV3LocalSession({ ...good, ...changes })).rejects.toThrow();
});

test("local admission requires every distinct launch and exact original/generated map bytes", async () => {
    const good = staticV3Fixture();
    const [host, guest] = good.launchViews;
    for (const change of [
        { launchViews: [host] }, { launchViews: [host, host] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Host=False", "Host=True") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Port=47999", "Port=47998") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Seed=104", "Seed=105") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("GameClientVersion=authored-fixture", "GameClientVersion=other") }] },
        { launchViews: [host, guest].map(v => ({ ...v, launchText: v.launchText.replace("GameClientVersion=authored-fixture\n", "") })) },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("BroadcastedGameOptionValues=1;0;0\n", "") }] },
        { launchViews: [host, { ...guest, originalMap: new File(["different"], "authored.map") }] },
        { launchViews: [host, { ...guest, generatedMap: new Blob(["different"]) }] },
        { launchViews: [host, { ...guest, generatedMap: new Blob([]) }] },
    ])
        await expect(admitStaticV3LocalSession({ ...good, ...change })).rejects.toThrow();
    const abort = new AbortController();
    abort.abort();
    await expect(admitStaticV3LocalSession(good, abort.signal)).rejects.toThrow();
});

test("asynchronous admission uses the original explicit descriptor, not a later mutated mode or endpoint", async () => {
    const mutable = { ...staticV3Fixture(), launchViews: [...staticV3Fixture().launchViews] };
    const admitted = admitStaticV3LocalSession(mutable);
    mutable.mode = "dynamic-v3";
    mutable.tunnelPort = 1;
    mutable.startPayload = "wrong";
    mutable.launchViews.splice(0);
    const plans = await admitted;
    expect(plans.map(p => p.local.name)).toEqual(["Indigo", "Gold"]);
    expect(plans[0].tunnelPort).toBe(52000);
});


// The pinned XNA writer uses a literal zero IP for each tunneled peer;
// generic spawn-file inspection is deliberately not a static V3 admission.
test("static V3 requires every native OtherN zero-IP placeholder in every launch perspective", async () => {
    const good = staticV3Fixture(52000, 3);
    const admitted = await admitStaticV3LocalSession(good);
    expect(admitted.length).toBe(3);
    for (let viewIndex = 0; viewIndex < good.launchViews.length; viewIndex++) {
        for (const slot of [1, 2]) {
            for (const alternative of ["", "Ip=192.0.2.25\n", "Ip=127.0.0.1\n", "Ip=0\n"]) {
                const views = good.launchViews.map((view, i) => i !== viewIndex ? view : ({
                    ...view,
                    launchText: view.launchText.replace(new RegExp("(\\[Other" + slot +
                        "\\]\\n[^\\[]*?)Ip=0\\.0\\.0\\.0\\n"),
                        (_, prefix: string) => prefix + alternative),
                }));
                expect(views[viewIndex].launchText).not.toBe(good.launchViews[viewIndex].launchText);
                // Keep the general-purpose launch inspector unchanged.
                // Explicit static V3 admission, unlike generic inspection,
                // must certify the native-facing endpoint descriptor.
                expect(inspectCnCNetLaunch(views[viewIndex].launchText).players.length).toBe(3);
                await expect(admitStaticV3LocalSession({ ...good, launchViews: views })).rejects.toThrow(
                    "Expected the native tunneled peer IP placeholder.");
            }
        }
    }
});
