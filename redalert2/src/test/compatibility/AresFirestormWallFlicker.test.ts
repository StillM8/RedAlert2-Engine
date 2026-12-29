import { describe, expect, test } from 'bun:test';
import { AresFirestormWallTrait } from '@/game/gameobject/trait/AresFirestormWallTrait';
import { NotifyTick } from '@/game/gameobject/trait/interface/NotifyTick';
import { EventType } from '@/game/event/EventType';
import { setAresFirestormActive } from '@/extensions/ares/AresFirestorm';

function makeWall(owner: any) {
    return {
        owner,
        rules: { firestormWall: true },
        isDestroyed: false,
        isBuilding: () => true,
        isTechno: () => true,
        tile: { rx: 3, ry: 4, z: 0 },
    };
}

function makeGame() {
    const events: any[] = [];
    let rngCalls = 0;
    return {
        map: {
            tiles: { getByMapCoords: () => undefined },
            getObjectsOnTile: () => [],
            getTileZone: () => 0,
            tileOccupation: { calculateTilesForGameObject: () => [] },
        },
        rules: {
            audioVisual: {
                firestormActiveAnim: "GAFSDF_A",
                firestormIdleAnim: "FSIDLE",
            },
            combatDamage: { firestormWarhead: undefined, c4Warhead: "C4" },
            getWarhead: () => undefined,
        },
        events: { dispatch: (event: any) => events.push(event) },
        generateRandom: () => { rngCalls++; return 0; },
        rngCalls: () => rngCalls,
        _events: events,
    };
}

describe('AresFirestormWallTrait presentation state', () => {
    test('dispatches activation transitions without making cosmetic RNG decisions', () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);

        const stateEvents = game._events.filter((e: any) => e.type === EventType.AresFirestormWallStateChange);
        expect(stateEvents).toHaveLength(1);
        expect(stateEvents[0].active).toBe(true);
        // The authored animation slots are scheduled from the deterministic
        // frame counter, never from the game's random source.
        expect(game.rngCalls()).toBe(0);
    });

    test('does not dispatch a repeated activation event while state is unchanged', () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);
        trait[NotifyTick.onTick](wall, game);

        expect(game._events.filter((e: any) => e.type === EventType.AresFirestormWallStateChange)).toHaveLength(1);
        expect(game.rngCalls()).toBe(0);
    });

    test('dispatches deactivation and leaves wall animation scheduling deferred', () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);
        setAresFirestormActive(owner, false);
        trait[NotifyTick.onTick](wall, game);

        const stateEvents = game._events.filter((e: any) => e.type === EventType.AresFirestormWallStateChange);
        expect(stateEvents.map((event: any) => event.active)).toEqual([true, false]);
        expect(game.rngCalls()).toBe(0);
    });
});
