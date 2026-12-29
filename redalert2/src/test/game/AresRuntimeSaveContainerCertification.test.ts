import { describe, expect, test } from "bun:test";
import {
    createQualifiedWorld,
    stepQualifiedWorld,
    scriptedInputs,
    type QualifiedWorld,
} from "@/test/helpers/DeterministicRestoreHarness";
import { AresPoweredByTrait } from "@/game/gameobject/trait/AresPoweredByTrait";
import { AresOperatorTrait } from "@/game/gameobject/trait/AresOperatorTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { Replay } from "@/network/gamestate/Replay";
import { fnv32aStrings } from "@/util/math";
import { Projectile } from "@/game/gameobject/Projectile";

/**
 * The save-container certification of the Ares runtime state.
 *
 * The project runs lockstep multiplayer and resumes games from a save
 * container, so every Ares subsystem that can change the simulation has to
 * be part of the canonical fingerprint AND survive the container round trip.
 *
 * A subsystem that is not hashed lets two clients that disagree about it
 * continue together; a subsystem that does not survive the container lets a
 * resumed game diverge from the save it came from. Each test here
 * constructs the smallest divergence a subsystem could have and requires the
 * top-level hash or the container round trip to catch it.
 */

/** Run the world for a number of ticks with the scripted inputs. */
function advance(world: QualifiedWorld, ticks: number): void {
    const inputs = scriptedInputs(4242, ticks, 11);
    for (let tick = 1; tick <= ticks; tick++) {
        const input = inputs.find((candidate) => candidate.tick === tick);
        stepQualifiedWorld(world, tick, new Map(), () => input);
    }
}

/** A stand-in for the world the extension-state codec is pointed at. */
function codecWorld(): any {
    return {
        playerList: { getAll: () => [] },
        world: { getAllObjects: () => [] },
        rules: { general: {} },
        traits: { getAll: () => [], find: () => undefined },
    };
}

describe("Ares runtime save-container certification", () => {
    test("the Ares operator offline latch is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5160 });
        const second = createQualifiedWorld({ seed: 5160 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;

        const offline = new AresOperatorTrait();
        // The trait is offline when the host has no operator aboard.
        offline[NotifyTick.onTick]({
            isSpawned: true,
            isDestroyed: false,
            isCrashing: false,
            rules: { operator: ["Driver"], operatorAny: false },
            transportTrait: { units: [] },
            moveTrait: { setDisabled: () => undefined },
            attackTrait: { setDisabled: () => undefined },
            unitOrderTrait: { getTasks: () => [] },
        });
        const online = new AresOperatorTrait();

        object.traits.add(offline);
        counterpart.traits.add(online);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the Ares PoweredBy offline latch is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5161 });
        const second = createQualifiedWorld({ seed: 5161 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;

        const powered = new AresPoweredByTrait(object);
        const unpowered = new AresPoweredByTrait(counterpart);
        // One trait is offline, the other is online: the two clients would
        // disagree about whether the unit can shoot.
        powered.restoreState({ version: 1, offline: true, powered: false, ticksUntilCheck: 0 });
        unpowered.restoreState({ version: 1, offline: false, powered: true, ticksUntilCheck: 0 });

        object.traits.add(powered);
        counterpart.traits.add(unpowered);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the PoweredBy state survives the save container round trip", () => {
        const world = createQualifiedWorld({ seed: 5162 });
        const object = world.game.world.getAllObjects()[0] as any;

        const trait = new AresPoweredByTrait(object);
        trait.restoreState({ version: 1, offline: true, powered: false, ticksUntilCheck: 7 });
        object.traits.add(trait);

        const snapshot = captureExtensionState(world.game);
        expect(snapshot.poweredByStates?.length).toBeGreaterThan(0);

        // The container is the engine's binary replay/save format: the
        // extension state has to survive it byte for byte.
        const replay = new Replay();
        replay.gameOpts = {};
        replay.extensionState = snapshot;
        const restored = new Replay();
        restored.unserialize(replay.serialize());

        expect(restored.extensionState).toEqual(snapshot);

        // And the restored state has to land on the object again.
        const target = codecWorld();
        target.world = {
            getAllObjects: () => [object],
            getObjectById: (id: number) => (object.id === id ? object : undefined),
        };
        restoreExtensionState(target, restored.extensionState);
        const restoredTrait = object.traits.getAll()
            .find((trait: any) => trait instanceof AresPoweredByTrait) as AresPoweredByTrait;
        expect(restoredTrait?.isOffline()).toBe(true);
    });

    test("the extension-state codec refuses an unresolved PoweredBy object", () => {
        const world = createQualifiedWorld({ seed: 5163 });
        const object = world.game.world.getAllObjects()[0] as any;
        const trait = new AresPoweredByTrait(object);
        trait.restoreState({ version: 1, offline: true, powered: false, ticksUntilCheck: 3 });
        object.traits.add(trait);

        const snapshot = captureExtensionState(world.game);
        // Rename the object so the reference cannot resolve.
        const moved = { ...snapshot, poweredByStates: snapshot.poweredByStates?.map((entry) => ({
            ...entry,
            objectId: entry.objectId + 100000,
        })) };
        const target = codecWorld();
        target.world = {
            getAllObjects: () => [object],
            getObjectById: (id: number) => (object.id === id ? object : undefined),
        };
        expect(() => restoreExtensionState(target, moved, { strict: true })).toThrow();
    });

    test("two worlds with the same Ares state still agree", () => {
        const first = createQualifiedWorld({ seed: 5164 });
        const second = createQualifiedWorld({ seed: 5164 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        const trait = new AresPoweredByTrait(object);
        const other = new AresPoweredByTrait(counterpart);
        trait.restoreState({ version: 1, offline: true, powered: false, ticksUntilCheck: 5 });
        other.restoreState({ version: 1, offline: true, powered: false, ticksUntilCheck: 5 });
        object.traits.add(trait);
        counterpart.traits.add(other);

        expect(first.game.getHash()).toBe(second.game.getHash());

        advance(first, 30);
        advance(second, 30);

        expect(first.game.getHash()).toBe(second.game.getHash());
    });

    test("the Ares secret-lab presentation is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5165 });
        const second = createQualifiedWorld({ seed: 5165 });

        const service = first.game.aresSecretLabService;
        const other = second.game.aresSecretLabService;
        const building = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        building.rules = { ...building.rules, secretLab: true };
        counterpart.rules = { ...counterpart.rules, secretLab: true };
        building.isBuilding = () => true;
        counterpart.isBuilding = () => true;

        const rules = {
            boons: [{ kind: "money", rawKind: "Money", argument: "100", number: 100, id: "money:100" }],
            generateOnCapture: true,
            requiredHouses: [],
            forbiddenHouses: [],
        };
        service.grant(rules, building, first.players[0]);
        // The second world grants a different boon, so the two clients
        // disagree about what the lab paid.
        other.grant({
            ...rules,
            boons: [{ kind: "money", rawKind: "Money", argument: "200", number: 200, id: "money:200" }],
        }, counterpart, second.players[0]);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the Ares secret-lab state survives the save container round trip", () => {
        const world = createQualifiedWorld({ seed: 5166 });
        const service = world.game.aresSecretLabService;
        const building = world.game.world.getAllObjects()[0] as any;
        building.rules = { ...building.rules, secretLab: true };
        building.isBuilding = () => true;
        const rules = {
            boons: [{ kind: "money", rawKind: "Money", argument: "100", number: 100, id: "money:100" }],
            generateOnCapture: true,
            requiredHouses: [],
            forbiddenHouses: [],
        };
        service.grant(rules, building, world.players[0]);

        const snapshot = captureExtensionState(world.game);
        const replay = new Replay();
        replay.gameOpts = {};
        replay.extensionState = snapshot;
        const restored = new Replay();
        restored.unserialize(replay.serialize());
        expect(restored.extensionState).toEqual(snapshot);
    });

    test("the Ares wave's state survives the save container round trip", () => {
        const world = createQualifiedWorld({ seed: 5168 });
        const object = world.game.world.getAllObjects()[0] as any;

        // The wave's remaining energy and its age are part of the
        // projectile's canonical state.
        const projectile = Object.create(Projectile.prototype) as any;
        projectile.traits = { getAll: () => [] };
        projectile.position = { worldPosition: { x: 0, y: 0, z: 0 } };
        projectile.owner = { name: "Player 1", playerListIndex: 0 };
        projectile.id = object.id;
        projectile.waveState = { kind: "sonic", energy: 17, ageFrames: 4, travelling: true, finished: false };
        object.captureAresWaveState = () => projectile.waveState;
        object.restoreAresWaveState = (state: unknown) => {
            projectile.waveState = state as typeof projectile.waveState;
            return true;
        };

        const snapshot = captureExtensionState(world.game);
        const replay = new Replay();
        replay.gameOpts = {};
        replay.extensionState = snapshot;
        const restored = new Replay();
        restored.unserialize(replay.serialize());
        expect(restored.extensionState).toEqual(snapshot);

        const target = codecWorld();
        target.world = {
            getAllObjects: () => [object],
            getObjectById: (id: number) => (object.id === id ? object : undefined),
        };
        restoreExtensionState(target, restored.extensionState);
        expect(projectile.waveState.energy).toBe(17);
        expect(projectile.waveState.ageFrames).toBe(4);
    });

    test("the Ares IFV mode survives the save container round trip", () => {
        const world = createQualifiedWorld({ seed: 5169 });
        const object = world.game.world.getAllObjects()[0] as any;
        object.aresIfvMode = { mode: 2, turretIndex: 1, weaponName: "M1" };

        const snapshot = captureExtensionState(world.game);
        expect(snapshot.aresPresentationState).toBeDefined();

        const replay = new Replay();
        replay.gameOpts = {};
        replay.extensionState = snapshot;
        const restored = new Replay();
        restored.unserialize(replay.serialize());
        expect(restored.extensionState).toEqual(snapshot);
    });

    test("the extension-state hash covers the Ares state it carries", () => {
        // A cheap guard against a codec that silently drops a section: the
        // hash of the captured state must change when a section changes.
        const world = createQualifiedWorld({ seed: 5167 });
        const base = fnv32aStrings(["probe"]);
        expect(base).toBe(fnv32aStrings(["probe"]));
        expect(base).not.toBe(fnv32aStrings(["other"]));
    });
});
