import { expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { inspectCnCNetLaunch } from "../../network/cncnet/CnCNetLaunchCheck";
import { localBridgePlan } from "../../network/cncnet/CnCNetGameDatagram";
import { parseLegacyV2AllocatedSlot } from "../../network/cncnet/CnCNetSession";
import {
    admitLegacyV2LocalSession, parseLegacyV2AllocationResponse,
    CNC_NET_LEGACY_V2_MAX_FRAME, type LegacyV2LocalAdmission,
} from "../../network/cncnet/CnCNetV2LegacyBridge";
import { legacyV2Fixture, v2Forward, v2Reverse } from "../helpers/CnCNetLegacyV2Fixture";

test("current signed V2 allocator range and exact response syntax; zero/-1 do not imply V3 controls", () => {
    for (const slot of [-32768, -1, 0, 1, 32766])
        expect(parseLegacyV2AllocatedSlot(String(slot))).toBe(slot);
    for (const raw of ["-32769", "32767", "65535", "+1", "-0", "01", "-01", "1e1", "1.0",
        " 1", "1\n", "", "null", undefined])
        expect(parseLegacyV2AllocatedSlot(raw)).toBeUndefined();
    expect(parseLegacyV2AllocationResponse("[-32768,-1,0,32766]", 4, 52000)).toEqual({
        tunnelPort: 52000, slots: [-32768, -1, 0, 32766],
    });
    for (const raw of ["[-1,-1]", "[-1]", "[-1,0,1]", "[-1,32767]", "[-1,-32769]", "[-1,65535]",
        "[-1,0.0]", "[-1,0e0]", "[-1,-0]", "[-1,+0]", "[-1,00]", "[-1,]", "[-1,0]trailing",
        "null", "{}", "[[-1],0]", "[" + " ".repeat(260) + "-1,0]"])
        expect(() => parseLegacyV2AllocationResponse(raw, 2, 52000)).toThrow();
    for (const count of [0, 1, 9, 2.5])
        expect(() => parseLegacyV2AllocationResponse("[-1,0]", count, 52000)).toThrow();
    for (const port of [0, -1, 65536])
        expect(() => parseLegacyV2AllocationResponse("[-1,0]", 2, port)).toThrow();
});

test("ordinary launch parser semantics unchanged; signed/zero only via explicit V2 routing", () => {
    const input = legacyV2Fixture();
    for (const view of input.launchViews) {
        expect(() => inspectCnCNetLaunch(view.launchText)).toThrow();
        const explicit = inspectCnCNetLaunch(view.launchText, "legacy-v2");
        expect(explicit.session.routingMode).toBe("legacy-v2");
        expect(localBridgePlan(explicit)).toBeUndefined();
    }
    const positive = legacyV2Fixture(52000, [1, 32766]).launchViews[0].launchText;
    expect(localBridgePlan(inspectCnCNetLaunch(positive))).toBeDefined();
    expect(localBridgePlan(inspectCnCNetLaunch(positive, "legacy-v2"))).toBeUndefined();
    expect(() => inspectCnCNetLaunch(input.launchViews[0].launchText.replace("Port=0", "Port=-1"), "legacy-v2")).toThrow();
    expect(() => inspectCnCNetLaunch(input.launchViews[0].launchText.replace("[Tunnel]\nIp=127.0.0.1\nPort=52000\n", ""), "legacy-v2")).toThrow();
});

test("explicit allocation/ordered STARTV2 and common native launch fields match by signed slot, not tunnel socket port", async () => {
    const input = legacyV2Fixture(52000, [-32768, -1, 0, 32766]);
    const bridges = await admitLegacyV2LocalSession(input);
    expect(bridges.map(b => [b.local.name, b.local.slot, b.tunnelPort])).toEqual([
        ["Indigo", -32768, 52000], ["Gold", -1, 52000], ["Violet", 0, 52000], ["Coral", 32766, 52000],
    ]);
    expect(bridges[2].roster).toEqual(bridges[0].roster);
    expect(bridges[0].matchId).toBe(9701);
    expect(bridges[0].encodeGameData("Coral", Uint8Array.of(1))).toEqual(Uint8Array.of(0x80, 0, 0x7f, 0xfe, 1));
    expect(bridges[3].readGameData(Uint8Array.of(0x80, 0, 0x7f, 0xfe, 1))?.peer).toBe("Indigo");
});

test("Legacy V2 direct four-byte signed BE native datagram; independent literal vectors and size", async () => {
    const [a, b] = await admitLegacyV2LocalSession(legacyV2Fixture());
    expect(a.encodeGameData("Gold", Uint8Array.of(0, 255, 7))).toEqual(v2Forward);
    expect(b.encodeGameData("Indigo", Uint8Array.of(254, 42))).toEqual(v2Reverse);
    expect(a.isOutgoingGameData(v2Forward)).toBe(true);
    expect(b.isOutgoingGameData(v2Reverse)).toBe(true);
    expect(a.readGameData(v2Reverse)).toEqual({ peer: "Gold", payload: Uint8Array.of(254, 42), datagram: v2Reverse });
    const raw = Buffer.from(Uint8Array.of(10, ...v2Forward, 11));
    const read = b.readGameData(raw.subarray(1, -1))!;
    raw.fill(0);
    expect(read).toEqual({ peer: "Indigo", payload: Uint8Array.of(0, 255, 7), datagram: v2Forward });
    const max = a.encodeGameData("Gold", new Uint8Array(1020));
    expect(max.length).toBe(CNC_NET_LEGACY_V2_MAX_FRAME);
    expect(b.readGameData(max)?.payload.length).toBe(1020);
    for (const n of [0, 1021, 1024]) expect(() => a.encodeGameData("Gold", new Uint8Array(n))).toThrow();
    expect(() => a.encodeGameData("Indigo", Uint8Array.of(1))).toThrow();
    expect(() => a.encodeGameData("Violet", Uint8Array.of(1))).toThrow();
});

test("self, ping, registration-sized/control-like, spoof, unknown, truncated and oversize bytes cannot be admitted as V2 data", async () => {
    const [a, b] = await admitLegacyV2LocalSession(legacyV2Fixture());
    const bad = [
        new Uint8Array(4), new Uint8Array(1025), new Uint8Array(50), new Uint8Array(12),
        Uint8Array.of(255, 255, 255, 255, 0, 0, 0, 0), // unrelated V3-style introduction / self
        Uint8Array.of(255, 255, 255, 255, 1), Uint8Array.of(0, 0, 0, 0, 1),
        Uint8Array.of(0x7f, 0xfe, 0, 0, 1), // unknown source
        Uint8Array.of(255, 255, 0x7f, 0xfe, 1), // unknown recipient
    ];
    for (const bytes of bad) {
        expect(a.isOutgoingGameData(bytes)).toBe(false);
        expect(b.readGameData(bytes)).toBeUndefined();
    }
    expect(a.readGameData(v2Forward)).toBeUndefined();
    expect(b.isOutgoingGameData(v2Forward)).toBe(false);
});

test("explicit V2 mode, pins, allocation, STARTV2, all launch and original/generated map admission fail closed", async () => {
    const good = legacyV2Fixture();
    const [host, guest] = good.launchViews;
    const cases: Partial<LegacyV2LocalAdmission>[] = [
        { mode: "static-v3" }, { mode: "dynamic-v3" }, { mode: "" },
        { serverReference: "unknown" }, { spawnerReference: "unknown" }, { xnaReference: "unknown" },
        { packageReference: "unknown" },
        { allocation: { ...good.allocation, slots: [0, -1] } },
        { allocation: { ...good.allocation, slots: [-1, -1] } },
        { allocation: { ...good.allocation, slots: [-1, 32767] } },
        { allocation: { ...good.allocation, tunnelPort: 52001 } },
        { startPayload: good.startPayload.replace("9701", "09701") },
        { startPayload: good.startPayload.replace("9701", "9702") },
        { startPayload: good.startPayload.replace("Indigo", "indigo") },
        { startPayload: good.startPayload.replace("Gold", "Indigo") },
        { startPayload: good.startPayload.replace(":-1", ":52000") }, // actual UDP port is NOT slot
        { startPayload: good.startPayload.replace(":0", ":-0") },
        { startPayload: good.startPayload.replace("127.0.0.1", "192.0.2.1") },
        { startPayload: good.startPayload + ";" },
        { launchViews: [host, host] }, { launchViews: [host] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Host=False", "Host=True") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Port=0", "Port=1") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Ip=0.0.0.0", "Ip=127.0.0.1") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Seed=104", "Seed=105") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("Ra2Mode=False", "Ra2Mode=True") }] },
        { launchViews: [host, { ...guest, launchText: guest.launchText.replace("GamePackageVersion=authored-fixture", "GamePackageVersion=other") }] },
        { launchViews: [host, { ...guest, originalMap: new File(["different"], "authored.map") }] },
        { launchViews: [host, { ...guest, generatedMap: new Blob(["different"]) }] },
    ];
    for (const change of cases)
        await expect(admitLegacyV2LocalSession({ ...good, ...change })).rejects.toThrow();
});
