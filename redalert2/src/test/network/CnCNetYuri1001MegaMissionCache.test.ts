import { Buffer } from 'node:buffer';
import { expect, test } from 'bun:test';
import {
    reduceYuri1001MegaMissionCacheReference,
    YURI1001_MEGA_CACHE_PIN, YURI1001_MEGA_CACHE_SLOTS,
    YURI1001_MEGA_ARRAY_CAPACITY, YURI1001_MEGA_REFERENCE_LIST_MAX,
    YURI1001_MEGA_PAYLOAD_MAX_BYTES, YURI1001_MEGA_OBSERVATION_MAX,
    YURI1001_MEGA_EXPANSION_BUDGET,
    type Yuri1001MegaCacheResult,
} from '../../network/cncnet/CnCNetYuri1001MegaMissionCache';

// Independently authored literal receive-payload vectors, not a sender
// encoder or actual native captures. No transport/session is invoked.
const hex = (s: string) => Uint8Array.from(s.trim().split(/\s+/), b => Number.parseInt(b, 16));
const join = (...p: readonly Uint8Array[]) => Uint8Array.from(p.flatMap(b => [...b]));
const changed = (b: Uint8Array, i: number, x: number) => { const copy = new Uint8Array(b); copy[i] = x; return copy; };
const P = { ...YURI1001_MEGA_CACHE_PIN, protocol: 2, senderHouseId: 3, basis: 'authored-vector' };
const HEADER = hex('1c a0 03 64 00 00 00 78 56 34 12 fe 00 08');
const INSTALL = hex(`
    04 03
    11 00 00 00 34
    02 02
    ff ff ff ff 00
    2a 4e 00 00 0b
    01 00 00 80 00
    00
    22 00 00 00 34
    11 00 00 00 34
`);
const REUSE_STOP = hex(`
    04 00
    de ad be ef 00
    0d 02
    11 00 00 00 00
    aa bb cc dd 00
    00 00 00 00 00
    00
`);
const REUSE_ATTACK = hex(`
    04 00
    77 00 00 00 34
    01 02
    05 00 00 00 34
    00 00 00 00 00
    00 00 00 00 00
    00
`);
const OVERWRITE = hex(`
    04 02
    33 00 00 00 34
    02 02
    00 00 00 00 00
    2a 4e 00 00 0b
    00 00 00 00 00
    00
    44 00 00 00 34
`);
const OTHER_SLOT = hex(`
    04 02
    55 00 00 00 34
    02 01
    00 00 00 00 00
    2a 4e 00 00 0b
    00 00 00 00 00
    00
    66 00 00 00 34
`);
const SINGLETON = hex(`
    04 01
    77 00 00 00 34
    0d ff
    00 00 00 00 00
    00 00 00 00 00
    00 00 00 00 00
    00
`);
const reset = (ordinal = 0, actualCurrentFrame = 0, sessionLoadGame = false) => ({
    ordinal, kind: 'observed-cache-reset', phase: 'queue-ai-multiplayer-cache-reset',
    actualCurrentFrame, sessionLoadGame,
});
const accepted = (ordinal: number, ...records: Uint8Array[]) => ({
    ordinal, kind: 'accepted-megamission-frameinfo', acceptedComplete: true,
    observedSenderHouseId: 3, payload: join(HEADER, ...records),
});
const observe = (...observations: unknown[]) => reduceYuri1001MegaMissionCacheReference(P, observations);
const IDs = (list: readonly { id: number }[] | null) => list?.map(h => h.id) ?? null;
const empty = () => Array(8).fill(null);
function effect(result: Yuri1001MegaCacheResult, step: number) {
    const found = result.steps[step].effect;
    if (found.kind !== 'offline-accepted-megamission-frameinfo') throw new Error('Expected authored extraction.');
    return found;
}

test('literal group installs ordered duplicated generic handles; reuse replaces even first raw Whom and uses current STOP/ATTACK metadata', () => {
    expect(HEADER.length).toBe(14);
    expect(INSTALL.length).toBe(35);
    expect(REUSE_STOP.length).toBe(25);
    expect(REUSE_ATTACK.length).toBe(25);
    const result = observe(reset(), accepted(1, INSTALL), accepted(2, REUSE_STOP), accepted(3, REUSE_ATTACK));
    expect(result.initial).toEqual({ resetGeneration: 0, slots: empty() });
    expect(result.steps[0].state).toEqual({ resetGeneration: 1, slots: empty() });
    const install = effect(result, 1);
    expect(install.raw.length).toBe(49);
    expect(install.header).toEqual({
        rawFlagByte: 0xa0, houseId: 3, scheduledFrame: 100, gameCrcBits: 0x12345678,
        advertisedCumulativeCommandCount: 254, delayByte: 8,
    });
    expect(install.expandedRecordCount).toBe(3);
    expect(install.records[0]).toEqual({
        kind: 'offline-received-megamission-reference', wireOffset: 14, raw: INSTALL,
        rawCountByte: 3, rawSlotByte: 2, operation: 'install-list',
        rawFirstWhom: { id: 0x11, rttiByte: 52 },
        shared: {
            missionCode: 2, shape: 'cell-destination-move', planningByte: 0,
            target: { id: -1, rttiByte: 0 }, destination: { id: 20010, rttiByte: 11 },
            follow: { id: -2147483647, rttiByte: 0 }, destinationCell: { x: 10, y: 20 },
        },
        expandedWhom: [{ id: 0x11, rttiByte: 52 }, { id: 0x22, rttiByte: 52 }, { id: 0x11, rttiByte: 52 }],
    });
    expect(IDs(result.steps[1].state.slots[2])).toEqual([0x11, 0x22, 0x11]);
    expect(result.steps[1].state.slots.filter(s => s !== null).length).toBe(1);
    const stop = effect(result, 2);
    expect(stop.raw.length).toBe(39);
    expect(stop.records[0]).toEqual({
        kind: 'offline-received-megamission-reference', wireOffset: 14, raw: REUSE_STOP,
        rawCountByte: 0, rawSlotByte: 2, operation: 'reuse-list',
        rawFirstWhom: { id: -272716322, rttiByte: 0 },
        shared: {
            missionCode: 13, shape: 'stop', planningByte: 0, target: { id: 0x11, rttiByte: 0 },
            destination: { id: -573785174, rttiByte: 0 }, follow: { id: 0, rttiByte: 0 },
        },
        expandedWhom: [{ id: 0x11, rttiByte: 52 }, { id: 0x22, rttiByte: 52 }, { id: 0x11, rttiByte: 52 }],
    });
    const attack = effect(result, 3).records[0];
    expect(attack.rawFirstWhom).toEqual({ id: 0x77, rttiByte: 52 });
    expect(attack.shared).toEqual({
        missionCode: 1, shape: 'object-target-attack', planningByte: 0,
        target: { id: 5, rttiByte: 52 }, destination: { id: 0, rttiByte: 0 },
        follow: { id: 0, rttiByte: 0 },
    });
    expect(IDs(attack.expandedWhom)).toEqual([0x11, 0x22, 0x11]);
    expect(result.steps[2].state).toEqual(result.steps[1].state);
    expect(result.steps[3].state).toEqual(result.steps[1].state);
    expect(result.expandedRecordCount).toBe(9);
});
test('literal same-slot install overwrites and other slot is independent; singleton raw slot never changes cache', () => {
    const result = observe(reset(), accepted(1, INSTALL), accepted(2, OTHER_SLOT),
        accepted(3, OVERWRITE), accepted(4, SINGLETON), accepted(5, REUSE_STOP),
        accepted(6, changed(REUSE_ATTACK, 8, 1)));
    expect(IDs(result.steps[1].state.slots[2])).toEqual([0x11, 0x22, 0x11]);
    expect(IDs(result.steps[2].state.slots[1])).toEqual([0x55, 0x66]);
    expect(IDs(result.steps[3].state.slots[2])).toEqual([0x33, 0x44]);
    expect(IDs(result.steps[3].state.slots[1])).toEqual([0x55, 0x66]);
    expect(effect(result, 3).records[0].raw.length).toBe(30);
    const single = effect(result, 4).records[0];
    expect(single.operation).toBe('singleton');
    expect(single.rawCountByte).toBe(1);
    expect(single.rawSlotByte).toBe(255);
    expect(IDs(single.expandedWhom)).toEqual([0x77]);
    expect(result.steps[4].state).toEqual(result.steps[3].state);
    expect(IDs(effect(result, 5).records[0].expandedWhom)).toEqual([0x33, 0x44]);
    expect(IDs(effect(result, 6).records[0].expandedWhom)).toEqual([0x55, 0x66]);
    expect(result.final).toEqual(result.steps[3].state);
    const onlySingle = observe(reset(), accepted(1, changed(SINGLETON, 8, 2)));
    expect(onlySingle.final.slots).toEqual(empty());
    expect(() => observe(reset(), accepted(1, changed(SINGLETON, 8, 2)), accepted(2, REUSE_STOP))).toThrow(/initialized/);
});
test('same accepted packet parses exact first and subsequent compact lengths and immediately uses prior record installation', () => {
    const packet = accepted(1, INSTALL, REUSE_STOP, SINGLETON, REUSE_ATTACK);
    const result = observe(reset(), packet);
    const decoded = effect(result, 1);
    expect(decoded.raw.length).toBe(124);
    expect(decoded.records.map(r => [r.wireOffset, r.raw.length, r.operation, IDs(r.expandedWhom)])).toEqual([
        [14, 35, 'install-list', [0x11, 0x22, 0x11]],
        [49, 25, 'reuse-list', [0x11, 0x22, 0x11]],
        [74, 25, 'singleton', [0x77]],
        [99, 25, 'reuse-list', [0x11, 0x22, 0x11]],
    ]);
    expect(decoded.expandedRecordCount).toBe(10);
    expect(result.final.slots[2]?.length).toBe(3);
});
test('distinct declared invocations with repeated identical payload are processed again; scheduled Frame0 alone does not reset', () => {
    const packet = accepted(2, REUSE_STOP);
    const repeated = { ...packet, ordinal: 3 };
    const scheduledZero = { ...accepted(4, REUSE_ATTACK), payload: join(changed(HEADER, 3, 0), REUSE_ATTACK) };
    const result = observe(reset(), accepted(1, INSTALL), packet, repeated, scheduledZero);
    expect(effect(result, 2).records).toEqual(effect(result, 3).records);
    expect(effect(result, 4).header.scheduledFrame).toBe(0);
    expect(IDs(effect(result, 4).records[0].expandedWhom)).toEqual([0x11, 0x22, 0x11]);
    expect(result.final.resetGeneration).toBe(1);
    expect(result.expandedRecordCount).toBe(12);
    expect(() => observe(reset(), accepted(1, INSTALL), packet, packet)).toThrow(/ordinal/);
});
test('explicit observed Queue_AI_Multiplayer cache reset requires actual Frame0 or load and invalidates all slots', () => {
    const loaded = reset(3, 500, true);
    const result = observe(reset(), accepted(1, INSTALL), accepted(2, OTHER_SLOT), loaded, accepted(4, OVERWRITE));
    expect(result.steps[2].state.slots.filter(s => s !== null).length).toBe(2);
    expect(result.steps[3].effect).toEqual({ kind: 'observed-cache-reset', actualCurrentFrame: 500, sessionLoadGame: true });
    expect(result.steps[3].state).toEqual({ resetGeneration: 2, slots: empty() });
    expect(result.final.resetGeneration).toBe(2);
    expect(IDs(result.final.slots[2])).toEqual([0x33, 0x44]);
    expect(result.final.slots[1]).toBe(null);
    expect(() => observe(reset(), accepted(1, INSTALL), reset(2, 500, true), accepted(3, REUSE_STOP))).toThrow(/initialized/);
    expect(() => observe(reset(), accepted(1, INSTALL), reset(2), accepted(3, REUSE_STOP))).toThrow(/initialized/);
    expect(() => observe(reset(0, 500, false))).toThrow(/Frame0/);
    expect(() => observe({ ...reset(), phase: 'scheduled-frame-header' })).toThrow(/phase/);
    expect(() => observe(reset(0, -1, true))).toThrow(/reset frame/);
    expect(() => observe(accepted(0, INSTALL))).toThrow(/fresh observed/);
    expect(() => observe(reset(), accepted(1, REUSE_STOP))).toThrow(/initialized/);
});
test('explicit supported pin/protocol/basis/house and complete accepted extraction witness; no imported cache or mixed houses', () => {
    const alternate = reduceYuri1001MegaMissionCacheReference({ ...P, protocol: 1, basis: 'caller-supplied-native-observation' }, [
        reset(), accepted(1, INSTALL),
    ]);
    expect(alternate.profile.protocol).toBe(1);
    expect(alternate.profile.basis).toBe('caller-supplied-native-observation');
    for (const invalid of [
        undefined, {}, [], { ...P, protocol: 0 }, { ...P, protocol: 3 }, { ...P, protocol: '2' },
        { ...P, senderHouseId: -1 }, { ...P, senderHouseId: 8 }, { ...P, senderHouseId: 2.5 },
        { ...P, basis: 'guessed-native' }, { ...P, sourceCommit: 'different' },
        { ...P, observationBoundary: 'udp-packet' }, { ...P, freshSingleObservedSender: false },
        { ...P, slots: empty() }, Object.create(P),
    ]) expect(() => reduceYuri1001MegaMissionCacheReference(invalid, [reset()])).toThrow();
    expect(() => observe(reset(), { ...accepted(1, INSTALL), acceptedComplete: false })).toThrow(/complete successful/);
    expect(() => observe(reset(), { ...accepted(1, INSTALL), observedSenderHouseId: 4 })).toThrow(/sender/);
    expect(() => observe(reset(), { ...accepted(1, INSTALL), payload: join(changed(HEADER, 2, 4), INSTALL) })).toThrow(/sender/);
    expect(() => observe(reset(), { ...accepted(1, INSTALL), observedSenderHouseId: 8 })).toThrow(/sender house/);
    expect(() => observe(reset(), accepted(2, INSTALL))).toThrow(/ordinal/);
    expect(() => observe(reset(), { ...accepted(1, INSTALL), alreadyDispatched: true })).toThrow(/fields/);
});
test('strict unsupported/truncated and malformed slot, direct shape, count, actor and embedded headers fail closed', () => {
    for (const bad of [
        changed(INSTALL, 8, 8), changed(INSTALL, 8, 255),
        changed(REUSE_STOP, 8, 8), changed(REUSE_STOP, 8, 255),
    ]) expect(() => observe(reset(), accepted(1, bad))).toThrow(/slot/);
    for (const bad of [changed(INSTALL, 1, 129), changed(INSTALL, 1, 255)])
        expect(() => observe(reset(), accepted(1, bad))).toThrow(/array capacity/);
    expect(() => observe(reset(), accepted(1, changed(INSTALL, 1, 105)))).toThrow(/payload scope/);
    for (const bad of [
        changed(INSTALL, 6, 1), changed(INSTALL, 29, 1),
        changed(INSTALL, 17, 128), changed(INSTALL, 24, 1),
        changed(INSTALL, 23, 52), changed(INSTALL, 7, 29),
    ]) expect(() => observe(reset(), accepted(1, bad))).toThrow(/shape/);
    for (const bad of [changed(REUSE_STOP, 24, 2), changed(REUSE_ATTACK, 13, 11)])
        expect(() => observe(reset(), accepted(1, INSTALL), accepted(2, bad))).toThrow(/shape/);
    expect(() => observe(reset(), accepted(1, INSTALL, Uint8Array.of(0x0e)))).toThrow(/Unsupported record/);
    expect(() => observe(reset(), accepted(1, INSTALL, HEADER, REUSE_STOP))).toThrow(/Unsupported record/);
    for (let n = 1; n < INSTALL.length; n++)
        expect(() => observe(reset(), accepted(1, SINGLETON, INSTALL.slice(0, n)))).toThrow(/Truncated/);
    for (const invalid of [new Uint8Array(14), new Uint8Array(559), Array.from(HEADER), 'packet'])
        expect(() => observe(reset(), { ...accepted(1, INSTALL), payload: invalid })).toThrow(/size/);
    expect(() => observe(reset(), { ...accepted(1, INSTALL), payload: join(changed(HEADER, 0, 0x19), INSTALL) })).toThrow(/FRAMEINFO/);
});
test('array and payload bounds are separate; effective maximal default-list install104, reuse and total reference expansion budget', () => {
    expect(YURI1001_MEGA_CACHE_SLOTS).toBe(8);
    expect(YURI1001_MEGA_ARRAY_CAPACITY).toBe(128);
    expect(YURI1001_MEGA_REFERENCE_LIST_MAX).toBe(104);
    expect(YURI1001_MEGA_PAYLOAD_MAX_BYTES).toBe(558);
    expect(YURI1001_MEGA_OBSERVATION_MAX).toBe(128);
    expect(YURI1001_MEGA_EXPANSION_BUDGET).toBe(4096);
    const fixed = hex(`
        04 68
        11 00 00 00 34
        02 06
        00 00 00 00 00
        2a 4e 00 00 0b
        00 00 00 00 00
        00
    `);
    const next = hex('22 00 00 00 34');
    const list = join(fixed, ...Array.from({ length: 103 }, () => next));
    expect(list.length).toBe(540);
    const reused = changed(REUSE_STOP, 8, 6);
    const positive = observe(reset(), accepted(1, list), accepted(2, reused));
    expect(effect(positive, 1).raw.length).toBe(554);
    expect(effect(positive, 2).records[0].expandedWhom.length).toBe(104);
    expect(positive.final.slots[6]?.length).toBe(104);
    expect(positive.expandedRecordCount).toBe(208);
    const tooBig = join(changed(fixed, 1, 105), ...Array.from({ length: 104 }, () => next));
    expect(tooBig.length + 14).toBe(559);
    expect(() => observe(reset(), accepted(1, tooBig))).toThrow(/size/);
    const repeated = Array.from({ length: 39 }, (_, i) => accepted(i + 2, reused));
    expect(() => observe(reset(), accepted(1, list), ...repeated)).toThrow(/expanded-record budget/);
    expect(() => observe(...Array.from({ length: 129 }, (_, i) => reset(i)))).toThrow(/observation count/);
});
test('private slot snapshots, immutable handles, detached Buffer views and transactional failure preserve earlier accepted results', () => {
    const original = join(HEADER, INSTALL);
    const buffer = Buffer.from(join(Uint8Array.of(1, 2), original, Uint8Array.of(3)));
    const view = buffer.subarray(2, buffer.length - 1);
    const input = { ...accepted(1, INSTALL), payload: view };
    const profile = { ...P };
    const result = reduceYuri1001MegaMissionCacheReference(profile, [reset(), input, accepted(2, OVERWRITE)]);
    view.fill(0);
    profile.senderHouseId = 5;
    expect(result.profile.senderHouseId).toBe(3);
    expect(effect(result, 1).raw).toEqual(original);
    expect(effect(result, 1).records[0].raw).toEqual(INSTALL);
    effect(result, 1).raw.fill(0);
    expect(effect(result, 1).records[0].raw).toEqual(INSTALL);
    expect(Object.isFrozen(result.steps[1].state.slots)).toBe(true);
    expect(Object.isFrozen(result.steps[1].state.slots[2])).toBe(true);
    expect(Object.isFrozen(result.steps[1].state.slots[2]?.[0])).toBe(true);
    expect(IDs(result.steps[1].state.slots[2])).toEqual([0x11, 0x22, 0x11]);
    expect(IDs(result.final.slots[2])).toEqual([0x33, 0x44]);
    const stable = observe(reset(), accepted(1, INSTALL));
    expect(() => observe(reset(), accepted(1, INSTALL), accepted(2, OVERWRITE, REUSE_STOP.slice(0, 7)))).toThrow(/Truncated/);
    expect(IDs(stable.final.slots[2])).toEqual([0x11, 0x22, 0x11]);
    expect(observe(reset(), accepted(1, INSTALL))).toEqual(stable);
});
