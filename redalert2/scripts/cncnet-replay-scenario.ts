/** Synthetic fixtures, real Game.update, LAN turn manager, actions, native project replay codec and replay manager.
 * No socket, stock executable, stock event ABI, proprietary files or shared-network identity is used. */
import { createQualifiedWorld } from '../src/test/helpers/DeterministicRestoreHarness';
import { ActionType } from '../src/game/action/ActionType';
import { NoAction } from '../src/game/action/NoAction';
import { SelectUnitsAction } from '../src/game/action/SelectUnitsAction';
import { ToggleAllianceAction } from '../src/game/action/ToggleAllianceAction';
import { OrderActionContext } from '../src/game/action/OrderActionContext';
import { Serializer } from '../src/network/gameopt/Serializer';
import { LanLockstepTurnManager } from '../src/network/lan/LanLockstepTurnManager';
import { Replay } from '../src/network/gamestate/Replay';
import { ReplayRecorder } from '../src/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '../src/network/gamestate/ReplayTurnManager';
import {
    TRACE_FORMAT,
    type ReplayTrace,
    type TraceHeader,
    type TraceTick,
} from '../src/network/cncnet/CnCNetReplayTrace';

const SEED = 5489,
    names = ['Blue', 'Red', 'Green'],
    observations = ['Blue.selected', 'Red.selected', 'BlueRed.alliance', 'objects.alive'];
type Intent = { seat: number; select: number[] } | { seat: number; with: number; offer: boolean };
const tape = new Map<number, Intent[]>([
    [0, [{ seat: 0, select: [1, 4] }]],
    [2, [{ seat: 1, select: [2] }]],
    [6, [{ seat: 0, select: [] }]],
    [
        8,
        [
            { seat: 0, select: [4] },
            { seat: 0, select: [1] },
        ],
    ],
    [13, [{ seat: 1, select: [] }]],
    [300, [{ seat: 0, with: 1, offer: true }]],
    [301, [{ seat: 1, with: 0, offer: true }]],
    [302, [{ seat: 0, with: 1, offer: false }]],
]);
function label(c: Intent) {
    return (
        'P' +
        c.seat +
        ('select' in c
            ? ' SELECT ' + (c.select.join(',') || 'none')
            : ' ALLY P' + c.with + ' ' + (c.offer ? 'on' : 'off'))
    );
}
function header(source: TraceHeader['source'], build: string): TraceHeader {
    return {
        format: TRACE_FORMAT,
        phase: 'after-turn',
        source,
        build,
        scenario: 'six-actors-three-houses/v1',
        mod: 'synthetic-vanilla/v1',
        settings: 'three-human-fixed-slots/v1',
        seed: SEED,
        commands: 'owner-slot/select+alliance/v1',
        observations: [...observations],
    };
}
function createWorld() {
    const w = createQualifiedWorld({ seed: SEED, objectCount: 6, playerNames: names }),
        context = new OrderActionContext(),
        applied: string[] = [];
    const g = w.game as any;
    // These synthetic houses are human combatants and their original test actors are selectable.
    g.rules.mpDialogSettings = { alliesAllowed: true, allyChangeAllowed: true };
    for (const p of w.players) (p as any).isObserver = false;
    for (const actor of w.actors) (actor as any).rules.selectable = true;
    const factory = {
        create(type: ActionType): any {
            const a =
                type === ActionType.NoAction
                    ? new NoAction()
                    : type === ActionType.SelectUnits
                      ? new SelectUnitsAction(g, context)
                      : type === ActionType.ToggleAlliance
                        ? new ToggleAllianceAction(g)
                        : undefined;
            if (!a) throw new Error('Unexpected fixture action type ' + type);
            const process = a.process.bind(a);
            a.process = () => {
                process();
                if (a instanceof NoAction) return;
                const seat = g.getPlayerNumber(a.player);
                if (a instanceof SelectUnitsAction) applied.push(label({ seat, select: a.unitIds }));
                else {
                    const d = a.serialize();
                    applied.push(label({ seat, with: d[0], offer: !!d[1] }));
                }
            };
            return a;
        },
    };
    function make(c: Intent) {
        if ('select' in c) {
            const a = new SelectUnitsAction(g, context);
            a.unitIds = c.select;
            return a;
        }
        const a = new ToggleAllianceAction(g);
        a.unserialize(new Uint8Array([c.with, c.offer ? 1 : 0]));
        return a;
    }
    function frame(): TraceTick {
        const selection = (i: number) =>
            context
                .getOrCreateSelection(w.players[i] as any)
                .getSelectedUnits()
                .map((o) => o.id)
                .join(',') || 'none';
        const a = g.alliances.findByPlayers(w.players[0], w.players[1]);
        return {
            tick: g.currentTick,
            applied: applied.splice(0),
            values: [
                selection(0),
                selection(1),
                a ? (a.status === 0 ? 'requested' : 'formed') : 'none',
                g.world.getAllObjects().length,
            ],
        };
    }
    return { g, w, factory, make, frame };
}
// Independent semantic oracle; does not call any game class, factory, codec or turn manager.
export function expectedTrace(turns = 304): ReplayTrace {
    verifyTurns(turns);
    const frames: TraceTick[] = [{ tick: 0, applied: [], values: ['none', 'none', 'none', 6] }],
        selections = ['none', 'none'];
    let alliance = 'none';
    for (let i = 0; i < turns; i++) {
        const intents = tape.get(i) ?? [];
        for (const c of intents) {
            if ('select' in c) selections[c.seat] = c.select.join(',') || 'none';
            else alliance = !c.offer ? 'none' : alliance === 'requested' ? 'formed' : 'requested';
        }
        frames.push({
            tick: i + 1,
            applied: intents.map(label),
            values: [selections[0], selections[1], alliance, 6],
        });
    }
    return { header: header('fixture-oracle', 'specified-ordered-outcomes/1'), frames };
}
function verifyTurns(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 304) throw new Error('Fixture supports 1–304 turns.');
}
export function recordFixture(turns = 304) {
    verifyTurns(turns);
    const env = createWorld(),
        projectReplay = new Replay(),
        recorder = new ReplayRecorder(env.g, projectReplay),
        serializer = new Serializer();
    projectReplay.engineVersion = 'fixture/1';
    projectReplay.modHash = 'synthetic-vanilla/v1';
    projectReplay.gameId = 'offline-parity-fixture';
    projectReplay.gameOpts = { seed: SEED };
    let local: Uint8Array | undefined;
    const fakeTransport = {
        // Deterministic local fixture in place of network I/O, not a simulated retail packet.
        submitLocalTurn(t: number, bytes: Uint8Array) {
            local = bytes;
            return String(t);
        },
        tryConsumeTurn(t: number) {
            if (!local) throw new Error('Missing local turn.');
            const units = local;
            local = undefined;
            return {
                tick: t,
                controlPeerId: 'Blue',
                dropPeerIds: [],
                batches: names.map((name, i) => ({
                    peerId: name,
                    actionData:
                        i === 0
                            ? units
                            : serializer.serializePlayerActions(
                                  (tape.get(t) ?? [])
                                      .filter((c) => c.seat === i)
                                      .map((c) => {
                                          const a = env.make(c);
                                          return { id: (a as any).actionType, params: a.serialize() };
                                      }),
                              ),
                })),
            };
        },
        getHumanAssignment(peer: string) {
            return names.includes(peer) ? { name: peer } : undefined;
        },
    };
    const live = new LanLockstepTurnManager(
        env.g,
        env.w.players[0],
        { dequeueAll: () => (tape.get(env.g.currentTick) ?? []).filter((c) => c.seat === 0).map(env.make) },
        env.factory,
        fakeTransport as any,
        undefined,
        undefined,
        recorder,
    );
    const frames = [env.frame()],
        hashes = [env.g.getHash()];
    for (let i = 0; i < turns; i++) {
        if (!live.doGameTurn(i)) throw new Error('Local turn unexpectedly stalled.');
        frames.push(env.frame());
        hashes.push(env.g.getHash());
    }
    projectReplay.finish(turns);
    return {
        trace: { header: header('engine-local', 'project LAN lockstep / original fixture'), frames },
        hashes,
        recording: projectReplay.serialize(),
        checkpoints: projectReplay.hashCheckpoints,
    };
}
export function playFixture(recording: string) {
    const replay = new Replay();
    replay.unserialize(recording);
    verifyTurns(replay.finishedTick);
    const env = createWorld(),
        player = new ReplayTurnManager(env.g, replay, env.factory),
        frames = [env.frame()],
        hashes = [env.g.getHash()];
    for (let i = 0; i < replay.finishedTick; i++) {
        if (!player.doGameTurn(i)) throw new Error('Playback stopped at tick ' + i + '.');
        frames.push(env.frame());
        hashes.push(env.g.getHash());
    }
    if (player.doGameTurn(replay.finishedTick) || !player.isFinished())
        throw new Error('Missing terminal replay verification.');
    return {
        trace: { header: header('engine-local', 'project native replay readback / original fixture'), frames },
        hashes,
    };
}
