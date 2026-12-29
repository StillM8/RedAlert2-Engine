import { describe, expect, test } from "bun:test";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { Replay } from "@/network/gamestate/Replay";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { createQualifiedWorld } from "@/test/helpers/DeterministicRestoreHarness";

// Original, asset-free map. Use the shipping map reader, event/action factories,
// Game.update and campaign Win action, not a hand-constructed condition or a
// counter copied manually into the restored game.
function mission(events: string) {
    const file = new MapFile().fromString(`[Map]
Size=0,0,2,2
LocalSize=0,0,2,2
Theater=SNOW
[IsoMapPack5]
[Tags]
TAG=0,Win once,OBJECTIVE
[Triggers]
OBJECTIVE=Lead,<none>,Mission objective,0,1,1,1,0
[Events]
OBJECTIVE=${events}
[Actions]
OBJECTIVE=1,1,0,Lead,0,0,0,0,0
`);
    const { game, players } = createQualifiedWorld({ seed: 114, objectCount: 0, playerNames: ["Lead"] });
    Object.assign(game.map, { getTriggers: () => file.triggers, getTags: () => file.tags });
    game.campaignMode = true;
    game.localPlayer = players[0];
    game.nextScenario = "FOLLOWUP.MAP";
    game.triggers.init(game);
    return game;
}

function save(game: ReturnType<typeof mission>) {
    const replay = new Replay();
    replay.gameOpts = game.gameOpts;
    replay.finish(game.currentTick);
    replay.extensionState = captureExtensionState(game);
    replay.worldState = captureWorldState(game);
    const decoded = new Replay();
    decoded.unserialize(replay.serialize());
    return decoded;
}

function load(game: ReturnType<typeof mission>, checkpoint: Replay) {
    restoreWorldState(game, checkpoint.worldState, { strict: true });
    restoreExtensionState(game, checkpoint.extensionState, { strict: true });
}

function destroyed(game: ReturnType<typeof mission>, building: boolean) {
    game.events.dispatch({ type: EventType.ObjectDestroy, target: {
        owner: game.localPlayer, isTechno: () => true, isBuilding: () => building,
        isUnit: () => !building, isVehicle: () => !building,
    } });
}

function feed(game: ReturnType<typeof mission>, ticks: number) {
    for (let i = 0; i < ticks && game.status !== GameStatus.Ended; i++) game.update();
}

function winAt(game: ReturnType<typeof mission>): number {
    feed(game, 100);
    expect(game.getCampaignResult()).toMatchObject({ outcome: "win", victory: true, nextScenario: "FOLLOWUP.MAP" });
    return game.currentTick;
}

describe("authored objective progress at a save boundary", () => {
    for (const event of [13, 51]) {
        test(`partly elapsed event ${event} wins on the same tick without a second random draw`, () => {
            const source = mission(`1,${event},0,4`);
            feed(source, 12);
            const checkpoint = save(source);
            const target = mission(`1,${event},0,4`);
            restoreWorldState(target, checkpoint.worldState, { strict: true });
            const prngAtCheckpoint = target.prng.captureState();
            restoreExtensionState(target, checkpoint.extensionState, { strict: true });
            expect(target.prng.captureState()).toEqual(prngAtCheckpoint);
            expect(winAt(target)).toBe(winAt(source));
            expect(target.prng.captureState()).toEqual(source.prng.captureState());
            expect(target.getHash()).toBe(source.getHash());
        });
    }

    test("legacy v1 save without per-condition progress keeps action catch-up clocks", () => {
        const events = "2,13,0,3,51,0,4";
        const source = mission(events);
        feed(source, 12);
        const checkpoint = save(source);
        for (const item of (checkpoint.extensionState as any).triggerState.instances) delete item.conditionProgress;
        const target = mission(events);
        const turns = new SoloPlayTurnManager(target, target.localPlayer, { dequeueAll: () => [] }, undefined,
            undefined, { records: [], untilTick: checkpoint.finishedTick, actionFactory: {},
                extensionState: checkpoint.extensionState, worldState: checkpoint.worldState,
                restoreExtensionState: state => restoreExtensionState(target, state, { strict: true }),
                restoreWorldState: state => restoreWorldState(target, state, { strict: true }),
            });
        while (turns.isResuming()) turns.doGameTurn(0);
        expect(target.currentTick).toBe(source.currentTick);
        expect(target.getHash()).toBe(source.getHash());
        expect(winAt(target)).toBe(winAt(source));
    });

    test("authored index and event type identify every clock, not reverse evaluation / payload order", () => {
        const game = mission("3,51,0,4,47,0,12,51,0,4");
        feed(game, 5);
        const baseline = game.triggers.captureState();
        const progress = baseline.instances[0].conditionProgress!;
        expect(progress.map(entry => [entry.eventIndex, entry.eventType])).toEqual([[0, 51], [2, 51]]);
        expect(progress[0].state.sampledPercent).not.toBe(progress[1].state.sampledPercent);
        const hash = game.getHash();
        const reversed = structuredClone(baseline);
        reversed.instances[0].conditionProgress!.reverse();
        game.triggers.restoreState(reversed, { strict: true });
        expect(game.triggers.captureState()).toEqual(baseline);
        expect(game.getHash()).toBe(hash);

        // Neither the PRNG nor any object/tick/variable changed: altering only
        // the counter or the sampled delay must change the lockstep hash.
        for (const edit of [(state: any) => { state.elapsedTicks += 1; },
            (state: any) => { state.sampledPercent = state.sampledPercent === 150 ? 50 : 150; }]) {
            const changed = structuredClone(baseline);
            edit(changed.instances[0].conditionProgress![1].state);
            game.triggers.restoreState(changed, { strict: true });
            expect(game.getHash()).not.toBe(hash);
        }
    });

    test("restoring a pristine random timer over a sampled one defers its one draw to the next check", () => {
        const game = mission("1,51,0,2");
        let draws = 0;
        game.generateRandomInt = () => (++draws, 100);
        const pristine = game.triggers.captureState();
        game.triggers.update(game);
        expect(draws).toBe(1);
        game.triggers.restoreState(pristine, { strict: true });
        expect(game.triggers.captureState()).toEqual(pristine);
        expect(draws).toBe(1);
        game.triggers.update(game);
        game.triggers.update(game);
        expect(draws).toBe(2);
    });

    test("invalid progress is rejected before even the first clock, flag or variable is applied", () => {
        const events = "2,13,0,8,51,0,8";
        const source = mission(events);
        feed(source, 7);
        const snapshot = source.triggers.captureState();
        snapshot.instances[0].disabled = true;
        const target = mission(events);
        target.triggers.toggleLocalVariable("sentinel", true);
        const unchanged = target.triggers.captureState();
        const mutations: ((entry: any) => void)[] = [
            entry => { entry.conditionProgress = null; },
            entry => { entry.conditionProgress.pop(); },
            entry => { entry.conditionProgress[1].eventIndex = 0; },
            entry => { entry.conditionProgress[1].eventIndex = 10; },
            entry => { entry.conditionProgress[1].eventType = 13; },
            entry => { entry.conditionProgress[1].state = []; },
            entry => { delete entry.conditionProgress[1].state.sampledPercent; },
            entry => { entry.conditionProgress[1].state.extra = 1; },
            entry => { entry.conditionProgress[1].state.elapsedTicks = -1; },
            entry => { entry.conditionProgress[1].state.elapsedTicks = 0.5; },
            entry => { entry.conditionProgress[1].state.elapsedTicks = 2 ** 53; },
            entry => { entry.conditionProgress[1].state.sampledPercent = 49; },
            entry => { entry.conditionProgress[1].state.sampledPercent = 151; },
            entry => { entry.conditionProgress[1].state.sampledPercent = null; },
            entry => { entry.conditionProgress[1].state.elapsedTicks = 0; },
        ];
        for (const mutate of mutations) {
            const broken = structuredClone(snapshot);
            mutate(broken.instances[0]);
            for (const strict of [true, false]) {
                expect(() => target.triggers.validateState(broken, { strict })).toThrow(/condition progress/i);
                expect(() => target.triggers.restoreState(broken, { strict })).toThrow(/condition progress/i);
                expect(target.triggers.captureState()).toEqual(unchanged);
            }
        }
    });

    test("unit/building counters continue across saves without replaying the first death", () => {
        for (const event of [15, 16]) {
            const events = `1,${event},0,2`;
            const source = mission(events);
            destroyed(source, event === 15);
            feed(source, 1);
            expect(source.getCampaignResult()).toBeUndefined();
            const target = mission(events);
            load(target, save(source));
            for (const game of [source, target]) {
                destroyed(game, event === 15);
                expect(winAt(game)).toBe(2);
            }
        }
    });

    test("destruction latches carry a one-time notification to a later timed objective", () => {
        for (const event of [9, 10, 11, 55, 56]) {
            const events = `2,${event},0,Lead,13,0,1`;
            const source = mission(events);
            destroyed(source, event === 10);
            feed(source, 1);
            const target = mission(events);
            load(target, save(source));
            expect(winAt(target)).toBe(16);
            expect(winAt(source)).toBe(16);
        }
    });

    test("an ambient threshold crossed on the first tick after load is not missed", () => {
        for (const event of [45, 46]) {
            const events = `1,${event},0,50`;
            const source = mission(events), target = mission(events);
            let ambient = event === 45 ? 0.8 : 0.2;
            for (const game of [source, target])
                Object.assign(game, { mapLightingTrait: { getAmbient: () => ({ ambient }) } });
            feed(source, 1);
            load(target, save(source));
            ambient = 1 - ambient;
            expect(winAt(target)).toBe(2);
            expect(winAt(source)).toBe(2);
        }
    });
});
