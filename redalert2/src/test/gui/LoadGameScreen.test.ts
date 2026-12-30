import { describe, expect, spyOn, test } from 'bun:test';
import { Engine, composeContentIdentity } from '@/engine/Engine';
import { ReplayManager } from '@/gui/ReplayManager';
import { ReplayStorageMemStorage } from '@/gui/replay/ReplayStorageMemStorage';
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
        for (const { current, incompatible } of [...b91UnderwaterUnionIdentityCases, ...b91ShipPaidUnionIdentityCases, ...b95CrateShipUnionIdentityCases, ...ordinaryAiConyardPackIdentityCases]) for (const identity of [...incompatible, current]) {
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
