import { expect, test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { nativeTargetBytes, nativeDeployBytes } from '../../../scripts/fixtures/yr-events';
import { yrRecording, generatedMap } from '../../../scripts/fixtures/yr-recording';
import { createQualifiedWorld } from '../helpers/DeterministicRestoreHarness';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import {
    bindNativeTargets,
    encodeBoundTarget,
    encodeBoundTargetActions,
    type TargetBindings,
} from '../../network/cncnet/CnCNetNativeTargetPlan';
import { ActionType } from '../../game/action/ActionType';
import { SellObjectActionFactory } from '../../game/action/factories/SellObjectActionFactory';
import { ToggleRepairActionFactory } from '../../game/action/factories/ToggleRepairActionFactory';
import { SellTrait } from '../../game/trait/SellTrait';
import { AutoRepairTrait } from '../../game/gameobject/trait/AutoRepairTrait';
import { BuildStatus } from '../../game/gameobject/Building';
import { DeployerTrait } from '../../game/gameobject/trait/DeployerTrait';
import { UnitOrderTrait } from '../../game/gameobject/trait/UnitOrderTrait';
import { StanceType } from '../../game/gameobject/infantry/StanceType';
import { OrderActionContext } from '../../game/action/OrderActionContext';
import { SelectUnitsActionFactory } from '../../game/action/factories/SelectUnitsActionFactory';
import { OrderUnitsActionFactory } from '../../game/action/factories/OrderUnitsActionFactory';
import { OrderType } from '../../game/order/OrderType';
import { EventType } from '../../game/event/EventType';
const bindings: TargetBindings = {
    format: 'ra2-native-targets-1',
    map: 'Fixture Twin Yard',
    package: 'Fixture 1.0',
    seed: 77,
    houses: [{ stock: 3, engine: 1 }],
    objects: [{ stock: 66051, engine: 2 }],
};
const tape = (bytes = nativeTargetBytes, frames = bytes === nativeDeployBytes ? 12 : 15) =>
    yrRecording(
        '[Settings]\nGamePackageVersion=Fixture 1.0\nUIMapName=Fixture Twin Yard\nSeed=77',
        generatedMap,
        { frames, tail: deflateRawSync(bytes) },
    );
async function decoded(bytes = nativeTargetBytes) {
    const file = new Blob([Uint8Array.from(tape(bytes))]);
    const [s, t] = await Promise.all([
        readNativeRecording(file),
        readNativeEvents(file, undefined, 'target-orders'),
    ]);
    if (s.kind !== 'setup' || t.kind !== 'timeline') throw new Error('Unexpected fixture version');
    return { s, t };
}
test('C++ writer repair/sell tape reaches existing project action factories in order with remapped house and object', async () => {
    const { s, t } = await decoded();
    const plan = bindNativeTargets(s, t, bindings);
    expect(plan.otherEvents).toBe(0);
    expect(plan.orders.map((o) => o.scheduledFrame)).toEqual([10, 15]);
    // Actual Game, World, Player, factories, repair/sale traits and object registry, with an authored
    // building and a synchronous stand-in for the construction animation. No retail game simulated here.
    const { game, actors, players } = createQualifiedWorld({
        seed: 77,
        playerNames: ['First', 'Second'],
        objectCount: 2,
    });
    const target = actors[1] as any;
    target.isBuilding = () => true;
    target.isTechno = () => true;
    target.rules = { cost: 400, repairable: true, clickRepairable: true };
    target.purchaseValue = 400;
    target.buildStatus = BuildStatus.Ready;
    target.warpedOutTrait = { isActive: () => false };
    target.healthTrait = { health: 70 };
    const repair = new AutoRepairTrait();
    target.traits.add(repair);
    game.sellTrait = new SellTrait(game, { refundPercent: 0.5 });
    game.getConstructionWorker = () =>
        ({
            unplace(obj: any, done: () => void) {
                game.getWorld().removeObject(obj);
                obj.owner.removeOwnedObject(obj);
                done();
            },
        }) as any;
    const before = players[1].credits;
    expect(repair.isDisabled()).toBe(true);
    const reports: number[] = [];
    for (const o of plan.orders) {
        // These two upstream fixture records both execute on their own captured frame. Do not
        // generalize this schedule to all stock events or feed it into a live session.
        expect(o.capturedFrame).toBe(o.scheduledFrame);
        while (game.currentTick < o.scheduledFrame) game.update();
        expect(game.currentTick).toBe(o.scheduledFrame);
        const cmd = encodeBoundTarget(o);
        expect(cmd.player).toBe(1);
        expect(Array.from(cmd.bytes)).toEqual([2, 0, 0, 0]);
        const action =
            cmd.type === ActionType.ToggleRepair
                ? new ToggleRepairActionFactory(game).create()
                : new SellObjectActionFactory(game).create();
        action.unserialize(cmd.bytes);
        action.player = game.getPlayer(0);
        action.process();
        expect(game.getWorld().hasObjectId(2)).toBe(true);
        action.player = game.getPlayer(cmd.player);
        action.process();
        reports.push(game.currentTick);
        if (o.kind === 'repair') expect(repair.isDisabled()).toBe(false);
    }
    expect(reports).toEqual([10, 15]);
    expect(target.isDisposed).toBe(true);
    expect(game.getWorld().hasObjectId(2)).toBe(false);
    expect(game.getWorld().hasObjectId(1)).toBe(true);
    expect(players[1].credits - before).toBe(200);
});
test('refuses missing, duplicate or out-of-range bindings, unclean and unsupported target types, or truncated target views', async () => {
    const { s, t } = await decoded();
    for (const b of [
        { ...bindings, seed: 0 },
        { ...bindings, map: 'other' },
        { ...bindings, objects: [] },
        { ...bindings, houses: [] },
        { ...bindings, objects: [...bindings.objects, { stock: 19, engine: 2 }] },
        { ...bindings, houses: [{ stock: 3, engine: 50 }] },
    ])
        expect(() => bindNativeTargets(s, t, b)).toThrow();
    expect(() => bindNativeTargets(s, { ...t, clean: false }, bindings)).toThrow('cleanly finished');
    expect(() => bindNativeTargets(s, { ...t, preview: t.preview.slice(1) }, bindings)).toThrow(
        'Incomplete target',
    );
    const bytes = Buffer.from(nativeTargetBytes);
    bytes[bytes.indexOf(Buffer.from([3, 2, 1, 0, 52])) + 4] = 11;
    const x = await decoded(bytes);
    expect(() => bindNativeTargets(x.s, x.t, bindings)).toThrow('target kind');
});
test('actual target-plan CLI verifies generated map and emits only a local plan; refuses mismatched map', async () => {
    const temp = await mkdtemp(join(tmpdir(), 'yr-bind-'));
    try {
        const paths = ['native.yrrp', 'ids.json', 'spawnmap.ini'].map((p) => join(temp, p));
        await Promise.all([
            writeFile(paths[0], tape()),
            writeFile(paths[1], JSON.stringify(bindings)),
            writeFile(paths[2], generatedMap),
        ]);
        const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts', import.meta.url));
        async function run() {
            const p = Bun.spawn([process.execPath, cli, 'native-target-plan', ...paths], {
                stdout: 'pipe',
                stderr: 'pipe',
            });
            return Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
        }
        const [code, out] = await run();
        expect(code).toBe(0);
        const plan = JSON.parse(out);
        expect(plan.orders.map((o: any) => [o.kind, o.nativeObject, o.engineObject])).toEqual([
            ['repair', 66051, 2],
            ['sell', 66051, 2],
        ]);
        await writeFile(paths[2], 'changed');
        const [bad, partial, error] = await run();
        expect(bad).toBe(2);
        expect(partial).toBe('');
        expect(error).toContain('Generated map differs');
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test('target projection collects mid-match repair/sell even when ordinary preview is full', async () => {
    const pre = Buffer.from(Array.from({ length: 80 }, () => [2, 1, 0, 3, 0, 0, 2, 0, 0, 0]).flat());
    const bytes = Buffer.concat([pre, nativeTargetBytes]);
    const { s, t } = await decoded(bytes);
    expect(t.preview.map((o) => o.name)).toEqual(['Repair', 'Sell']);
    const plan = bindNativeTargets(s, t, bindings);
    expect(plan.otherEvents).toBe(80);
    expect(plan.orders).toHaveLength(2);
});

test('native deploy uses explicit singleton selection and real task processing across all ticks', async () => {
    // Written by the pinned upstream FrameWriter, with an unauthorized order in the middle.
    const { s, t } = await decoded(nativeDeployBytes);
    const plan = bindNativeTargets(s, t, {
        ...bindings,
        houses: [{ stock: 3, engine: 1 }, { stock: 2, engine: 0 }],
        objects: [{ stock: 66051, engine: 2, simpleDeployer: true }],
    });
    expect(plan.orders.map((o) => [o.kind, o.capturedFrame, o.scheduledFrame, o.enginePlayer, o.engineObject]))
        .toEqual([['deploy', 4, 4, 1, 2], ['deploy', 8, 8, 0, 2], ['deploy', 12, 12, 1, 2]]);
    expect(plan.otherEvents).toBe(0);

    // Real Game/World and order + deploy traits. The authored actors are simple infantry
    // deployers; shroud is always visible and guard reset is irrelevant to this fixture.
    const { game, actors, players } = createQualifiedWorld({
        seed: 77,
        playerNames: ['First', 'Second'],
        objectCount: 4,
    });
    for (const unit of actors) {
        unit.isInfantry = () => true;
        unit.rules = { selectable: true };
        unit.stance = StanceType.None;
        unit.warpedOutTrait = { isActive: () => false };
        unit.resetGuardModeToIdle = () => {};
        unit.deployerTrait = new DeployerTrait(unit as any);
        unit.unitOrderTrait = new UnitOrderTrait(unit as any);
        unit.addTrait(unit.unitOrderTrait);
        unit.addTrait(unit.deployerTrait);
        game.updatableObjects.add(unit);
    }
    game.mapShroudTrait = { getPlayerShroud: () => ({ isShrouded: () => false }) };
    const context = new OrderActionContext();
    // Deliberately preselect an unrelated actor for both owners, then require the
    // projection to replace only the relevant player's selection.
    context.getOrCreateSelection(players[0] as any).update([actors[0]]);
    context.getOrCreateSelection(players[1] as any).update([actors[3]]);
    const select = new SelectUnitsActionFactory(game, context);
    const order = new OrderUnitsActionFactory(game, game.map, context);
    const observations: [number, boolean, number, boolean, boolean, boolean][] = [];
    const transitions: unknown[][] = [];
    game.events.subscribe(EventType.UnitDeployUndeploy, (event) => {
        transitions.push([game.currentTick, event.unit.id, event.deployType]);
    });
    for (let tick = 1; tick <= 15; tick++) {
        expect(game.currentTick).toBe(tick - 1);
        for (const entry of plan.orders.filter((o) => o.scheduledFrame === game.currentTick)) {
            const pair = encodeBoundTargetActions(entry);
            expect(pair.map((a) => [a.type, a.player, [...a.bytes]])).toEqual([
                [ActionType.SelectUnits, entry.enginePlayer, [2,0,0,0]],
                [ActionType.OrderUnits, entry.enginePlayer, [OrderType.DeploySelected,0]],
            ]);
            for (const cmd of pair) {
                const action = cmd.type === ActionType.SelectUnits ? select.create() : order.create();
                action.player = game.getPlayer(cmd.player);
                action.unserialize(cmd.bytes);
                action.process();
            }
        }
        game.update();
        // No derived hash or engine-generated oracle: the authored expectation is
        // undeployed through tick 4, deployed at 5..12, undeployed from 13.
        observations.push([
            game.currentTick, actors[1].deployerTrait.isDeployed(), actors[1].stance,
            actors[0].deployerTrait.isDeployed(), actors[2].deployerTrait.isDeployed(),
            actors[3].deployerTrait.isDeployed(),
        ]);
    }
    expect(observations).toEqual(Array.from({ length: 15 }, (_, i) => {
        const deployed = i >= 4 && i < 12;
        return [i + 1, deployed, deployed ? StanceType.Deployed : StanceType.None, false, false, false];
    }));
    expect(transitions).toEqual([[4, 2, 'deploy'], [12, 2, 'undeploy']]);
    expect(context.getOrCreateSelection(players[0] as any).getSelectedUnits()).toEqual([]);
    expect(context.getOrCreateSelection(players[1] as any).getSelectedUnits()).toEqual([actors[1]]);
});
test('deploy projection refuses unverified role and incomplete target records', async () => {
    const { s, t } = await decoded(nativeDeployBytes);
    const b: TargetBindings = {
        ...bindings,
        houses: [{ stock: 3, engine: 1 }, { stock: 2, engine: 0 }],
        objects: [{ stock: 66051, engine: 2, simpleDeployer: true }],
    };
    expect(() => bindNativeTargets(s,t,{...b, objects: bindings.objects})).toThrow('simple-deployer');
    expect(() => bindNativeTargets(s,{...t,preview:t.preview.slice(1)},b)).toThrow('Incomplete target');
    expect(() => encodeBoundTarget(bindNativeTargets(s,t,b).orders[0])).toThrow('action pair');
});

test('target-plan CLI serializes complete deploy pairs and rejects a claimed mapping without a verified simple role', async () => {
    const temp = await mkdtemp(join(tmpdir(), 'yr-deploy-'));
    try {
        const paths = ['native.yrrp', 'ids.json', 'spawnmap.ini'].map((p) => join(temp, p));
        const full: TargetBindings = {
            ...bindings,
            houses: [{ stock: 3, engine: 1 }, { stock: 2, engine: 0 }],
            objects: [{ stock: 66051, engine: 2, simpleDeployer: true }],
        };
        await Promise.all([
            writeFile(paths[0], tape(nativeDeployBytes)),
            writeFile(paths[1], JSON.stringify(full)),
            writeFile(paths[2], generatedMap),
        ]);
        const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts', import.meta.url));
        async function run() {
            const p = Bun.spawn([process.execPath, cli, 'native-target-plan', ...paths], {
                stdout: 'pipe',
                stderr: 'pipe',
            });
            return Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
        }
        const [code, out] = await run();
        expect(code).toBe(0);
        const plan = JSON.parse(out);
        expect(plan.scope).toContain('not playback');
        expect(plan.orders[0].engineActions).toEqual([
            { engineAction: ActionType.SelectUnits, enginePlayer: 1, engineBytes: [2,0,0,0] },
            { engineAction: ActionType.OrderUnits, enginePlayer: 1, engineBytes: [OrderType.DeploySelected,0] },
        ]);
        await writeFile(paths[1], JSON.stringify({...full, objects: bindings.objects}));
        const [bad, partial, error] = await run();
        expect(bad).toBe(2);
        expect(partial).toBe('');
        expect(error).toContain('independently identified simple-deployer');
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});
