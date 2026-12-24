import { describe, expect, test } from 'bun:test';
import { createSocket, type Socket } from 'node:dgram';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { inspectCnCNetLaunch } from '@/network/cncnet/CnCNetLaunchCheck';
import { localBridgePlan, writeBridgeGameData, readBridgeGameData } from '@/network/cncnet/CnCNetGameDatagram';
const fixture = readFileSync(new URL('fixtures/cncnet-host.ini', import.meta.url), 'utf8'),
    plan = localBridgePlan(inspectCnCNetLaunch(fixture))!;
describe('YR spawner game-facing wrapper (not game events)', () => {
    test('two big-endian 16-bit fields then unmodified opaque bytes', () => {
        expect([...writeBridgeGameData(plan, 'Gold', Uint8Array.of(0, 255, 7))]).toEqual([
            187, 138, 187, 139, 0, 255, 7,
        ]);
        const sub = Uint8Array.of(11, 187, 139, 187, 138, 0, 255, 7, 11).subarray(1, 8);
        const r = readBridgeGameData(plan, sub)!;
        expect(r.peer).toBe('Gold');
        expect([...r.payload]).toEqual([0, 255, 7]);
        sub.fill(0);
        expect([...r.payload]).toEqual([0, 255, 7]);
    });
    test('refuses unknown peers, wrong recipient, bounds and ambiguous IDs; no non-loopback endpoint', () => {
        expect(() => writeBridgeGameData(plan, 'other', Uint8Array.of(1))).toThrow();
        for (const n of [0, 1025]) expect(() => writeBridgeGameData(plan, 'Gold', new Uint8Array(n))).toThrow();
        expect(writeBridgeGameData(plan, 'Gold', new Uint8Array(1024))).toHaveLength(1028);
        for (const b of [
            new Uint8Array(4),
            new Uint8Array(1029),
            Uint8Array.of(1, 0, 187, 138, 1),
            Uint8Array.of(187, 139, 1, 0, 1),
        ])
            expect(readBridgeGameData(plan, b)).toBeUndefined();
        for (const s of [
            fixture.replace('127.0.0.1', '192.0.2.1'),
            fixture.replace('127.0.0.1', 'localhost'),
            fixture.replace('Port=48011', 'Port=48010'),
            fixture.replace('Port=48011', ''),
        ])
            expect(localBridgePlan(inspectCnCNetLaunch(s))).toBeUndefined();
    });
    test('actual loopback UDP with an independently encoded bridge fixture, no service or game binary', async () => {
        const sockets: Socket[] = [];
        const bind = async () => {
            const s = createSocket('udp4');
            sockets.push(s);
            const ready = once(s, 'listening');
            s.bind(0, '127.0.0.1');
            await ready;
            return s;
        };
        try {
            const bridge = await bind(),
                game = await bind();
            const local = localBridgePlan(
                inspectCnCNetLaunch(fixture.replace('Port=51520', 'Port=' + bridge.address().port)),
            )!;
            const signal = AbortSignal.timeout(2500),
                incoming = once(bridge, 'message', { signal }),
                back = once(game, 'message', { signal });
            game.send(
                writeBridgeGameData(local, 'Gold', Uint8Array.of(0, 32, 255)),
                local.bridgePort,
                '127.0.0.1',
            );
            const [bytes, peer] = await incoming;
            expect(peer.address).toBe('127.0.0.1');
            expect(bytes.readUInt16BE(0)).toBe(48010);
            expect(bytes.readUInt16BE(2)).toBe(48011);
            expect([...bytes.subarray(4)]).toEqual([0, 32, 255]);
            bridge.send(Buffer.from([187, 139, 187, 138, 202, 254]), peer.port, '127.0.0.1');
            const [reply, src] = await back;
            expect(src.port).toBe(local.bridgePort);
            const r = readBridgeGameData(local, reply)!;
            expect(r.peer).toBe('Gold');
            expect([...r.payload]).toEqual([202, 254]);
        } finally {
            for (const s of sockets) s.close();
        }
    });
});
