import { describe, test, expect } from 'bun:test';
import {
    readTrace,
    writeTrace,
    compareTraces,
    TRACE_MAX_BYTES,
    readTraceFile,
} from '@/network/cncnet/CnCNetReplayTrace';
import { expectedTrace, recordFixture, playFixture } from '../../../scripts/cncnet-replay-scenario';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { ActionType } from '@/game/action/ActionType';
import { GameStatus } from '@/game/Game';
const copy = <T>(x: T): T => structuredClone(x);
const ref = expectedTrace(10);
describe('normalized CnCNet parity evidence', () => {
    test('independent oracle, real LAN game turns and native replay agree throughout, including turn-300 alliance change', () => {
        const reference = expectedTrace(),
            live = recordFixture(),
            back = playFixture(live.recording),
            native = new Replay();
        native.unserialize(live.recording);
        expect(
            native.actionRecords.filter((r) => r.data.length === 0).map((r) => [r.tick, r.playerId, r.actionType]),
        ).toEqual([
            [6, 0, ActionType.SelectUnits],
            [13, 1, ActionType.SelectUnits],
        ]);
        expect(native.actionRecords.filter((r) => r.tick === 8).map((r) => Array.from(r.data))).toEqual([
            [4, 0, 0, 0],
            [1, 0, 0, 0],
        ]);
        expect(compareTraces(reference, live.trace)).toEqual({ comparedFrames: 305 });
        expect(compareTraces(reference, back.trace)).toEqual({ comparedFrames: 305 });
        expect(back.hashes).toEqual(live.hashes);
        expect(live.checkpoints).toEqual([{ tick: 300, hash: live.hashes[300] }]);
        expect(live.trace.frames[300].values[2]).toBe('none');
        expect(live.trace.frames[301].values[2]).toBe('requested');
        expect(live.trace.frames[302].values[2]).toBe('formed');
        expect(live.trace.frames[303].values[2]).toBe('none');
    });
    test('zero-operand quit, drop and observe are kept, explicit idle no-op is not', () => {
        const replay = new Replay(),
            rec = new ReplayRecorder({ getPlayerNumber: () => 0 }, replay);
        rec.recordActions(
            4,
            [ActionType.NoAction, ActionType.ObserveGame, ActionType.ResignGame, ActionType.DropPlayer].map(
                (actionType) => ({ player: {}, actionType, serialize: () => new Uint8Array() }),
            ),
        );
        expect(replay.actionRecords.map((r) => [r.actionType, r.data.length])).toEqual([
            [2, 0],
            [3, 0],
            [1, 0],
        ]);
    });
    test('an idle solo turn still gets a pre-action checkpoint and no fake game action', () => {
        const replay = new Replay();
        const g = {
            currentTick: 300,
            status: GameStatus.Started,
            getHash() {
                return this.currentTick + 11;
            },
            update() {
                this.currentTick++;
            },
        };
        const rec = new ReplayRecorder(g, replay),
            manager = new SoloPlayTurnManager(g, {}, { dequeueAll: () => [] }, undefined, rec);
        expect(manager.doGameTurn(0)).toBe(true);
        expect(replay.hashCheckpoints).toEqual([{ tick: 300, hash: 311 }]);
        expect(replay.actionRecords).toEqual([]);
    });
    test('solo menu actions without an assigned player are recorded with the owner used to execute them', () => {
        const replay = new Replay(),
            local = { name: 'Blue' },
            other = { name: 'Red' },
            applied: any[] = [];
        const g = {
            currentTick: 3,
            status: GameStatus.Started,
            getPlayerNumber: (p: any) => (p === local ? 0 : p === other ? 1 : undefined),
            update() {
                this.currentTick++;
            },
        };
        const act = (type: ActionType, player?: any) => ({
            actionType: type,
            player,
            serialize: () => new Uint8Array(),
            process() {
                applied.push(this.player);
            },
        });
        const rec = new ReplayRecorder(g, replay),
            manager = new SoloPlayTurnManager(
                g,
                local,
                { dequeueAll: () => [act(ActionType.ResignGame), act(ActionType.ObserveGame, other)] },
                undefined,
                rec,
            );
        expect(manager.doGameTurn(0)).toBe(true);
        expect(replay.actionRecords.map((r) => r.playerId)).toEqual([0, 0]);
        expect(applied).toEqual([local, local]);
    });
    test('different observable column order and build labels are okay, input order is not', () => {
        const a = copy(ref);
        a.header.observations.reverse();
        for (const f of a.frames) f.values.reverse();
        a.header.build = 'another build';
        a.header.source = 'engine-local';
        expect(compareTraces(ref, a)).toEqual({ comparedFrames: 11 });
        a.frames[9].applied.reverse();
        expect(compareTraces(ref, a).difference).toMatchObject({ tick: 9, kind: 'command', field: 'command[0]' });
    });
    test('first state divergence beats later missing tick; unequal length alone never matches', () => {
        const a = copy(ref);
        a.frames[2].values[1] = '2';
        a.frames.pop();
        expect(compareTraces(ref, a)).toMatchObject({
            comparedFrames: 2,
            difference: { tick: 2, kind: 'state', field: 'Red.selected', reference: 'none', candidate: '2' },
        });
        const b = copy(ref);
        b.frames.pop();
        expect(compareTraces(ref, b)).toMatchObject({
            comparedFrames: 10,
            difference: { tick: 10, kind: 'coverage' },
        });
    });
    test('cannot compare different scenarios, mod, seed, settings, vocabulary or unshared observations', () => {
        for (const key of ['scenario', 'mod', 'seed', 'settings', 'commands'] as const) {
            const a = copy(ref);
            (a.header as any)[key] = key === 'seed' ? 42 : 'unrelated';
            expect(compareTraces(ref, a).difference).toMatchObject({ kind: 'setup', field: key });
        }
        const b = copy(ref);
        b.header.observations[1] = 'feature.unobserved';
        expect(compareTraces(ref, b).difference?.kind).toBe('coverage');
    });
    test('requires contiguous ticks and all values; rejects different phase, malformed values, bad bounds, truncated headers', async () => {
        expect(readTrace(writeTrace(ref))).toEqual(ref);
        const lines = writeTrace(ref).trimEnd().split('\n');
        expect(() => readTrace(lines[0] + '\n' + lines[2] + '\n' + lines[3])).toThrow(/tick 0/);
        expect(() => readTrace(lines[0] + '\n' + lines[1] + '\n' + lines[1])).toThrow(/tick 1/);
        expect(() => readTrace(lines.slice(0, 2).join('\n'))).toThrow(/completed turns/);
        expect(() => readTrace(writeTrace(ref).replace('after-turn', 'before-turn'))).toThrow(/phase/);
        expect(() => readTrace('{invalid}\n{}\n{}')).toThrow(/line 1/);
        const a = copy(ref);
        a.frames[2].values = [];
        expect(() => writeTrace(a)).toThrow(/tick 2/);
        const b = copy(ref);
        b.header.observations[1] = b.header.observations[0];
        expect(() => writeTrace(b)).toThrow(/unique/);
        const c = copy(ref);
        c.frames[0].applied = ['P0 SELECT none'];
        expect(() => writeTrace(c)).toThrow(/tick 0/);
        await expect(readTraceFile({ size: TRACE_MAX_BYTES + 1 } as File)).rejects.toThrow(/12 MiB/);
        await expect(
            readTraceFile(new File([new Uint8Array([0xff, 0xfe])], 'invalid-encoding.jsonl')),
        ).rejects.toThrow();
        expect(() => readTrace('\n'.repeat(31000))).toThrow(/completed turns/);
    });
});
