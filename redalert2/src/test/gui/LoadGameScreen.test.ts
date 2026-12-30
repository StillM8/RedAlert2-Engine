import { describe, expect, spyOn, test } from 'bun:test';
import { Engine, composeContentIdentity } from '@/engine/Engine';
import { ReplayManager } from '@/gui/ReplayManager';
import { ReplayStorageMemStorage } from '@/gui/replay/ReplayStorageMemStorage';
import { RootController } from '@/gui/screen/RootController';
import { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import { EventDispatcher } from '@/util/event';
import { LoadGameScreen } from '@/gui/screen/mainMenu/loadGame/LoadGameScreen';
import { MainMenuScreenType, ScreenType } from '@/gui/screen/ScreenType';
import { Replay } from '@/network/gamestate/Replay';
import { version as appVersion } from '@/version';
import { blockedExitIdentityBefore, blockedExitIdentityAfter } from '../helpers/BlockedInfantryExitIdentity';
import { powerWeaponIdentityAfter, powerWeaponIncompatibleIdentities } from '../helpers/PowerWeaponIdentity';
import { temporalWarpPowerIdentityAfter, temporalWarpPowerIncompatibleIdentities } from '../helpers/TemporalWarpPowerIdentity';
import { aresSimpleDeployDirIdentityAfter, aresSimpleDeployDirIncompatibleIdentities } from '../helpers/AresSimpleDeployDirIdentity';
import { b87BulkIdentityCases } from "../helpers/B87BulkCompatibilityIdentity";
import { b88BulkIdentityCases } from "../helpers/B88BulkCompatibilityIdentity";
import { b89BulkIdentityCases } from "../helpers/B89BulkCompatibilityIdentity";
import { b90BulkIdentityCases } from "../helpers/B90BulkCompatibilityIdentity";
import { aresCrewLeaveRubbleIdentityCases } from "../helpers/AresCrewLeaveRubbleIdentity";
import { b90MergedIdentityCases } from "../helpers/B90MergedCompatibilityIdentity";
import { b91BulkIdentityCases } from "../helpers/B91BulkCompatibilityIdentity";
import { ordinaryPaidUnderwaterIdentityCases } from "../helpers/OrdinaryPaidUnderwaterIdentity";
import { b91UnderwaterUnionIdentityCases } from "../helpers/B91UnderwaterUnionIdentity";
import { b91ShipPaidUnionIdentityCases } from "../helpers/B91ShipPaidUnionIdentity";
import { ordinaryAiConyardPackIdentityCases } from "../helpers/OrdinaryAiConyardPackIdentity";
import { stockTeamTransportIdentityCases } from "../helpers/StockTeamTransportIdentity";
import { stockTeamInfantryDeployIdentityCases } from "../helpers/StockTeamInfantryDeployIdentity";
import { stockTeamWaypointLoopIdentityCases } from "../helpers/StockTeamWaypointLoopIdentity";
import { stockTeamTimedGuardIdentityCases } from "../helpers/StockTeamTimedGuardIdentity";
import { b95CrateShipUnionIdentityCases } from "../helpers/B95CrateShipUnionIdentity";

const initialIdentity = composeContentIdentity('11223344', 'ra2', 'fixture', undefined);
const preparedIdentity = composeContentIdentity('aabbccdd', 'ra2', 'fixture', undefined);

function makeSave(engineVersion = appVersion, modHash = preparedIdentity): Replay {
    const replay = new Replay();
    replay.name = '[SAVE] synthetic skirmish';
    replay.gameId = 'match-1';
    replay.gameTimestamp = 42;
    replay.engineVersion = engineVersion;
    replay.modHash = modHash;
    replay.gameOpts = { mapName: 'test.map', mapDigest: 'abcd', humanPlayers: [{ name: 'Fixture' }] };
    replay.finish(120);
    replay.hashCheckpoints = [{ tick: 120, hash: 5 }];
    return replay;
}

interface Button {
    label: string;
    onClick(): void | Promise<void>;
}

async function mountSave(replay = makeSave()) {
    const storage = new ReplayStorageMemStorage();
    const manager = new ReplayManager(storage);
    await manager.saveReplay(replay, true);
    const saves = await manager.loadList();
    const routes: { screen: ScreenType; params: any }[] = [];
    const dialogs: string[][] = [];
    const errors: { error: Error; message: string }[] = [];
    let buttons: Button[] = [];
    let select: ((save: any, doubleClick?: boolean) => void) | undefined;
    const strings = { get: (key: string, ...args: string[]) => [key, ...args].join('|') };
    const screen = new LoadGameScreen(
        { goToScreen: (screen: ScreenType, params: any) => routes.push({ screen, params }) },
        strings,
        { render: (element: any) => { select = element.props.props.onSelectReplay; return [{}]; } },
        { handle: (error: Error, message: string) => { errors.push({ error, message }); } },
        { show: (...args: string[]) => dialogs.push(args) },
        manager,
    );
    screen.setController({
        toggleMainVideo: () => {},
        setMainComponent: () => {},
        setSidebarButtons: (newButtons: Button[]) => { buttons = newButtons; },
        showSidebarButtons: () => {},
        hideSidebarButtons: async () => {},
    });
    await screen.onEnter();
    return { screen, manager, storage, selected: saves[0], routes, dialogs, errors,
        select: (save: any) => select!(save),
        click: () => buttons.find(button => button.label === 'GUI:LoadGame')!.onClick(),
    };
}

async function withIdentity(
    run: (events: string[]) => Promise<void>,
    options: {
        identity?: string;
        prepare?: () => Promise<void>;
        get?: () => string;
    } = {},
) {
    const events: string[] = [];
    let prepared = false;
    const prepare = spyOn(Engine, 'prepareMatchContent').mockImplementation(async () => {
        events.push('prepare');
        if (options.prepare) await options.prepare();
        prepared = true;
    });
    const getIdentity = spyOn(Engine, 'getContentIdentity').mockImplementation(() => {
        events.push('identity');
        return options.get ? options.get() : prepared ? options.identity ?? preparedIdentity : initialIdentity;
    });
    try { await run(events); }
    finally { getIdentity.mockRestore(); prepare.mockRestore(); }
}

describe('Load Game verifies the serialized replay identity', () => {
    test('same prepared content resumes an actual serialized version-1 save through its Load button', async () => {
        await withIdentity(async events => {
            const fixture = await mountSave();
            const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
            expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: preparedIdentity });
            await fixture.click();
            expect(events).toEqual(['prepare', 'identity']);
            expect(fixture.dialogs).toEqual([]);
            expect(fixture.errors).toEqual([]);
            const route = fixture.routes[0];
            expect(route.screen).toBe(ScreenType.Game);
            expect(route.params).toMatchObject({
                gameId: 'match-1', timestamp: 42000, playerName: 'Fixture', singlePlayer: true,
                returnTo: { screenType: MainMenuScreenType.Home },
            });
            expect(route.params.resumeReplay).toBeInstanceOf(Replay);
            expect(route.params.resumeReplay.finishedTick).toBe(120);
            expect(route.params.resumeReplay.hashCheckpoints).toEqual([{ tick: 120, hash: 5 }]);
        });
    });

    test('snapshot-carrying current-format saves retain both state blocks on a matching load', async () => {
        await withIdentity(async () => {
            const replay = makeSave();
            replay.extensionState = { version: 1 };
            replay.worldState = { version: 1, marker: 'fixture' };
            const fixture = await mountSave(replay);
            await fixture.click();
            expect(fixture.errors).toEqual([]);
            expect(fixture.routes).toHaveLength(1);
            expect(fixture.routes[0].params.resumeReplay.extensionState).toEqual(replay.extensionState);
            expect(fixture.routes[0].params.resumeReplay.worldState).toEqual(replay.worldState);
        });
    });

    test('different full engine version rejects before content preparation with existing translated message', async () => {
        await withIdentity(async events => {
            for (const otherVersion of ['0.1', `${appVersion}-other`]) {
                const fixture = await mountSave(makeSave(otherVersion));
                await fixture.click();
                expect(fixture.dialogs).toEqual([[`GUI:ReplayVersionMismatch|${otherVersion}`, 'GUI:Ok']]);
                expect(fixture.routes).toEqual([]);
            }
            expect(events).toEqual([]);
        });
    });

    test('wrong effective content/profile/mod/runtime, stale pre-mount hash, and legacy bare CRC fail closed', async () => {
        const incompatibleIdentities = [
            composeContentIdentity('aabbccdd', 'yr', 'fixture', undefined),
            composeContentIdentity('aabbccdd', 'ra2', 'another-mod', undefined),
            composeContentIdentity('aabbccdd', 'ra2', 'fixture', 'ares'),
            initialIdentity,
            'aabbccdd',
        ];
        for (const identity of incompatibleIdentities) {
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.dialogs).toEqual([['GUI:ReplayModMismatch', 'GUI:Ok']]);
                expect(fixture.routes).toEqual([]);
                expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            });
        }
    });

    test('same-version saves from before ordinary blocked infantry retry are fenced by prepared identity', async () => {
        for (const matching of [false, true]) {
            const identity = matching ? blockedExitIdentityAfter : blockedExitIdentityBefore;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(blockedExitIdentityAfter);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: blockedExitIdentityAfter });
        }
    });

    test('same-version saves missing any power or weapon revision cannot enter the current prepared match', async () => {
        for (const identity of [...powerWeaponIncompatibleIdentities, powerWeaponIdentityAfter]) {
            const matching = identity === powerWeaponIdentityAfter;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(powerWeaponIdentityAfter);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: powerWeaponIdentityAfter });
        }
    });

    test('same-version saves missing any power, weapon or temporal warp revision cannot enter the current prepared match', async () => {
        for (const identity of [...temporalWarpPowerIncompatibleIdentities, temporalWarpPowerIdentityAfter]) {
            const matching = identity === temporalWarpPowerIdentityAfter;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(temporalWarpPowerIdentityAfter);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: temporalWarpPowerIdentityAfter });
        }
    });

    test('same-version saves missing Ares simple tracked deploy direction revision cannot enter the current prepared match', async () => {
        for (const identity of [...aresSimpleDeployDirIncompatibleIdentities, aresSimpleDeployDirIdentityAfter]) {
            const matching = identity === aresSimpleDeployDirIdentityAfter;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(aresSimpleDeployDirIdentityAfter);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: aresSimpleDeployDirIdentityAfter });
        }
    });

    test('same-version saves missing B87 behavior revisions cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b87BulkIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });

    test('same-version saves missing B88 behavior revisions cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b88BulkIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });

    test('same-version saves with the old or omitted Ares crew rubble scope cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of aresCrewLeaveRubbleIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });


    test('same-version saves with either pre-merge stream or omitted merged marker cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b90MergedIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });


    test('same-version saves missing B89 behavior revisions cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b89BulkIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });


    test('same-version saves missing B90 behavior revisions cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b90BulkIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });

    test('same-version saves with the older or omitted ordinary paid naval placement revision cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of ordinaryPaidUnderwaterIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else {
                    expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
                    expect(await fixture.manager.loadSerializedReplay(fixture.selected)).toBe(serialized);
                }
            }, { identity: current });
        }
    });


    test('same-version saves with either parent or an omitted combined compatibility marker cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of [...b91UnderwaterUnionIdentityCases, ...b91ShipPaidUnionIdentityCases, ...b95CrateShipUnionIdentityCases, ...ordinaryAiConyardPackIdentityCases, ...stockTeamTransportIdentityCases, ...stockTeamInfantryDeployIdentityCases, ...stockTeamWaypointLoopIdentityCases, ...stockTeamTimedGuardIdentityCases]) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else {
                    expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
                    expect(await fixture.manager.loadSerializedReplay(fixture.selected)).toBe(serialized);
                }
            }, { identity: current });
        }
    });


    test('same-version saves missing B91 behavior revisions cannot enter the current prepared match', async () => {
        for (const { current, incompatible } of b91BulkIdentityCases) for (const identity of [...incompatible, current]) {
            const matching = identity === current;
            await withIdentity(async events => {
                const fixture = await mountSave(makeSave(appVersion, identity));
                const serialized = await fixture.manager.loadSerializedReplay(fixture.selected);
                expect(await new Replay().parseHeader(serialized)).toMatchObject({ engineVersion: appVersion, modHash: identity });
                await fixture.click();
                expect(events).toEqual(['prepare', 'identity']);
                expect(fixture.errors).toEqual([]);
                expect(fixture.routes).toHaveLength(matching ? 1 : 0);
                expect(fixture.dialogs).toEqual(matching ? [] : [['GUI:ReplayModMismatch', 'GUI:Ok']]);
                if (matching) expect(fixture.routes[0].params.resumeReplay.modHash).toBe(current);
                else expect((await fixture.manager.loadList()).some(save => save.id === fixture.selected.id)).toBe(true);
            }, { identity: current });
        }
    });

    test('missing engine version, missing identity, and invalid binary data show the generic load error', async () => {
        await withIdentity(async events => {
            for (const replay of [makeSave(''), makeSave(appVersion, ''), makeSave(appVersion, ' ')]) {
                const fixture = await mountSave(replay);
                await fixture.click();
                expect(fixture.errors[0]).toMatchObject({ message: 'GUI:ReplayError' });
                expect(fixture.routes).toEqual([]);
            }
            const fixture = await mountSave();
            await fixture.storage.saveReplayData(fixture.selected, 'not a serialized replay');
            await fixture.click();
            expect(fixture.errors[0]).toMatchObject({ message: 'GUI:ReplayError' });
            expect(fixture.routes).toEqual([]);
            expect(events).toEqual([]);
        });
    });

    test('unavailable current identity or failed mounting reports a recoverable load error', async () => {
        const failures = [
            { prepare: async () => { throw new Error('Deferred archive failed'); } },
            { get: () => { throw new Error('Rules unavailable'); } },
            { identity: '' },
        ];
        for (const failure of failures) {
            await withIdentity(async () => {
                const fixture = await mountSave();
                await fixture.click();
                expect(fixture.errors[0]).toMatchObject({ message: 'GUI:ReplayError' });
                expect(fixture.routes).toEqual([]);
            }, failure);
        }
    });

    test('leaving the menu while preparing does not launch a selected save later', async () => {
        let finishPreparation!: () => void;
        const preparation = new Promise<void>(resolve => { finishPreparation = resolve; });
        await withIdentity(async events => {
            const fixture = await mountSave();
            const loading = fixture.click();
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(events).toEqual(['prepare']);
            await fixture.screen.onLeave();
            finishPreparation();
            await loading;
            expect(fixture.routes).toEqual([]);
            expect(fixture.dialogs).toEqual([]);
            expect(events).toEqual(['prepare']);
        }, { prepare: () => preparation });
    });
});

function deferredLoadTransition() {
    let resolve!: () => void, reject!: (error: Error) => void;
    const promise = new Promise<void>((r, j) => { resolve = r; reject = j; });
    return { promise, resolve, reject };
}

// Real controller navigation and hide event/rejection path, with only
// authored widget endpoints and the unrelated game scene replaced.
async function actualLoadMenu(beforeRootLeave?: () => Promise<void>) {
    const storage = new ReplayStorageMemStorage(), manager = new ReplayManager(storage);
    const bReplay = makeSave(), aReplay = makeSave();
    bReplay.name = '[SAVE] B'; bReplay.gameId = 'match-B';
    aReplay.name = '[SAVE] A'; aReplay.gameId = 'match-A';
    const b = await manager.saveReplay(bReplay, true), a = await manager.saveReplay(aReplay, true);
    const errors: string[] = [], titles: string[] = [], contents: unknown[] = [], launches: any[] = [];
    const toggle = new EventDispatcher<object, boolean>();
    let buttons: any[] = [], form: any = {}, collapsed = false, failHide = false;
    const menu = {
        setSidebarTitle: (value: string) => titles.push(value),
        setContentComponent: (value: unknown) => contents.push(value),
        setButtons: (value: any[]) => { buttons = value; },
        isSidebarCollapsed: () => collapsed,
        onSidebarToggle: toggle,
        hideButtons() {
            if (failHide) { failHide = false; throw new Error('authored sidebar hide failure'); }
            collapsed = true; toggle.dispatch(menu, false);
        },
        showButtons() { collapsed = false; },
    };
    const controller = new MainMenuController(menu), root = new RootController();
    const screen = new LoadGameScreen(root, { get: (key: string) => key },
        { render: (node: any) => {
            const current = form = { ...node.props.props };
            node.props.innerRef({ applyOptions: (fn: (target: any) => void) => fn(current) });
            return [{}];
        } },
        { handle: (_error: Error, message: string) => errors.push(message) },
        { show() {}, confirm: async () => false }, manager);
    screen.setController(controller);
    controller.addScreen(MainMenuScreenType.LoadGame, screen);
    controller.addScreen(MainMenuScreenType.Home, {
        title: 'Home sentinel', onEnter: () => { controller.setMainComponent({ home: true }); }, onLeave() {},
    });
    root.addScreen(ScreenType.MainMenuRoot, {
        onEnter: () => controller.pushScreen(MainMenuScreenType.LoadGame),
        async onLeave() {
            if (beforeRootLeave) await beforeRootLeave();
            await controller.leaveCurrentScreen();
        },
    });
    root.addScreen(ScreenType.Game, { onEnter: (params: any) => { launches.push(params); }, onLeave() {} });
    await root.pushScreen(ScreenType.MainMenuRoot);
    return { root, controller, screen, manager, a, b, errors, titles, contents, launches,
        form: () => form, buttons: () => buttons, failNextHide: () => { failHide = true; },
        button: (label: string) => buttons.find(button => button.label === label),
        select: (id: string, doubleClick = false) => form.onSelectReplay(form.replays.find((row: any) => row.id === id), doubleClick),
        destroy() { controller.destroy(); root.destroy(); },
    };
}

describe('Load Game actual controller transition ownership', () => {
    test('actual root leave rejection restores live Load Game title, fresh rows and exact selected save for retry', async () => {
        await withIdentity(async () => {
            const f = await actualLoadMenu();
            try {
                f.select(f.b);
                const old = f.form(), oldRow = old.selectedReplay;
                const oldLoad = f.button('GUI:LoadGame'), oldBack = f.button('GUI:Back');
                const bytes = await f.manager.loadSerializedReplay(oldRow);
                f.failNextHide();
                await oldLoad.onClick();
                expect(f.root.getCurrentScreenType()).toBe(ScreenType.MainMenuRoot);
                expect(f.controller.getCurrentScreen()).toBe(f.screen);
                expect(f.titles.at(-1)).toBe('GUI:LoadGame');
                expect(f.contents.at(-1)).toBeDefined();
                expect(f.form().selectedReplay.id).toBe(f.b);
                expect(f.form().selectedReplay).not.toBe(oldRow);
                expect(f.form()).not.toBe(old);
                expect(f.errors).toEqual(['GUI:ReplayError']);
                expect(f.launches).toEqual([]);
                await oldLoad.onClick(); await oldBack.onClick();
                old.onSelectReplay(oldRow, true);
                expect(f.launches).toEqual([]);
                expect(f.form().selectedReplay.id).toBe(f.b);
                await f.button('GUI:LoadGame').onClick();
                expect(f.root.getCurrentScreenType()).toBe(ScreenType.Game);
                expect(f.launches).toHaveLength(1);
                expect(f.launches[0]).toMatchObject({ gameId: 'match-B', timestamp: 42000,
                    playerName: 'Fixture', singlePlayer: true, returnTo: { screenType: MainMenuScreenType.Home } });
                expect(f.launches[0].resumeReplay).toBeInstanceOf(Replay);
                expect(f.launches[0].resumeReplay.finishedTick).toBe(120);
                expect(f.launches[0].resumeReplay.hashCheckpoints).toEqual([{ tick: 120, hash: 5 }]);
                expect(await f.manager.loadSerializedReplay(oldRow)).toBe(bytes);
            } finally { f.destroy(); }
        });
    });

    test('pending actual root departure owns one save admission and blocks duplicate row, Load, Delete and Back callbacks', async () => {
        await withIdentity(async () => {
            const gate = deferredLoadTransition(), entered = deferredLoadTransition();
            const f = await actualLoadMenu(() => { entered.resolve(); return gate.promise; });
            try {
                const load = f.button('GUI:LoadGame'), back = f.button('GUI:Back'), del = f.button('GUI:DeleteReplay');
                const pending = load.onClick();
                await entered.promise;
                await load.onClick(); await back.onClick(); await del.onClick();
                f.select(f.b, true);
                expect(f.form().selectedReplay.id).toBe(f.a);
                expect(f.launches).toEqual([]);
                gate.resolve(); await pending;
                expect(f.root.getCurrentScreenType()).toBe(ScreenType.Game);
                expect(f.launches).toHaveLength(1);
                expect(f.launches[0].gameId).toBe('match-A');
                expect(f.errors).toEqual([]);
            } finally { f.destroy(); }
        });
    });

    test('old actual root transition rejection after a new Load Game view cannot overwrite or report into it', async () => {
        await withIdentity(async () => {
            const gate = deferredLoadTransition(), entered = deferredLoadTransition();
            const f = await actualLoadMenu(() => { entered.resolve(); return gate.promise; });
            try {
                const pending = f.button('GUI:LoadGame').onClick();
                await entered.promise;
                await f.controller.goToScreenBlocking(MainMenuScreenType.LoadGame);
                f.select(f.b);
                const current = f.form(), currentButtons = f.buttons(), titles = [...f.titles], contents = [...f.contents];
                gate.reject(new Error('authored stale root transition failure')); await pending;
                expect(f.controller.getCurrentScreen()).toBe(f.screen);
                expect(f.form()).toBe(current);
                expect(f.buttons()).toBe(currentButtons);
                expect(f.form().selectedReplay.id).toBe(f.b);
                expect(f.titles).toEqual(titles);
                expect(f.contents).toEqual(contents);
                expect(f.errors).toEqual([]);
                expect(f.launches).toEqual([]);
            } finally { f.destroy(); }
        });
    });

    test('actual Back hide refusal restores Load Game and fresh Back can still return Home', async () => {
        const f = await actualLoadMenu();
        try {
            const oldBack = f.button('GUI:Back');
            f.failNextHide();
            await oldBack.onClick();
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            expect(f.titles.at(-1)).toBe('GUI:LoadGame');
            expect(f.contents.at(-1)).toBeDefined();
            expect(f.errors).toEqual(['GUI:ReplayError']);
            expect(f.button('GUI:Back')).not.toBe(oldBack);
            await oldBack.onClick();
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            await f.button('GUI:Back').onClick();
            expect(f.controller.getCurrentScreenType()).toBe(MainMenuScreenType.Home);
            expect(f.titles.at(-1)).toBe('Home sentinel');
        } finally { f.destroy(); }
    });
});
