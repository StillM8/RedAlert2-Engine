import { describe, expect, test } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IniFile, IniSection } from '@/data/IniFile';
import { Engine, EngineType } from '@/engine/Engine';
import { GAME_PROFILES } from '@/engine/GameProfile';
import { IniSourceLoader } from '@/engine/IniSourceLoader';
import { MemArchive } from '@/data/vfs/MemArchive';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { VirtualFileSystem } from '@/data/vfs/VirtualFileSystem';
import { ResourceLayer } from '@/data/vfs/ResourceLayer';
import { readMultiEngineerPolicy, readEngineerCaptureRules, resolveMultiEngineerMode, type MultiEngineerPolicy } from '@/game/rules/MultiEngineerPolicy';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyForm } from '@/gui/screen/mainMenu/lobby/component/LobbyForm';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';

function archive(files: Record<string,string>): MemArchive {
    const a = new MemArchive();
    for (const [name, value] of Object.entries(files)) a.addFile(VirtualFile.fromBytes(new TextEncoder().encode(value), name));
    return a;
}

describe('Ares 3.0 engineer rule selection', () => {
    test('generic YR requires explicit UI opt-in; only its effective meaning affects match identity', () => {
        const internals = Engine as any;
        const saved = {engine: Engine.getActiveEngine(), profile: internals.activeProfile, mod: internals.activeMod,
            vfs: Engine.vfs, loader: internals.iniSourceLoader, theaters: Engine.theaterSettings.get(EngineType.YurisRevenge)};
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        try {
            Engine.setActiveEngine(EngineType.YurisRevenge);
            internals.activeProfile = GAME_PROFILES.yr;
            internals.activeMod = 'unrelated-data-mod';
            Engine.theaterSettings.set(EngineType.YurisRevenge, []);
            Engine.vfs = vfs;
            internals.iniSourceLoader = new IniSourceLoader(vfs);
            const files: Record<string,string> = {};
            for (const name of ['artmd.ini','aimd.ini', Engine.customRulesFileName, Engine.customArtFileName,
                Engine.customMpModesFileName, Engine.shroudFileName, ...Engine.mixinRulesFileNames.values()]) files[name] = '';
            files['rulesmd.ini'] = '[General]\nEngineerDamage=40%\nEngineerAlwaysCaptureTech=no\nEngineerCaptureLevel=25%\n';
            vfs.addArchive(archive(files), 'base', {layer:ResourceLayer.Expansion});
            vfs.addArchive(archive({'splash.ini':'[Splash]\nLabel=Hello'}), 'unrelated', {layer:ResourceLayer.ModPatch});
            expect(Engine.getMultiEngineerPolicy()).toBe('legacy');
            const originalHash = Engine.computeModHash();
            const hashes = new Set<number>();
            for (const [label,contents,policy] of [
                ['cosmetic','[UISettings]\nColor.Border1=123','legacy'],
                ['hidden','[UISettings]\nAllowMultiEngineer=no','ares-authored'],
                ['visible','[UISettings]\nAllowMultiEngineer=yes','ares-skirmish-choice'],
            ] as const) {
                vfs.addArchive(archive({'uimd.ini':contents}), label, {layer:ResourceLayer.LooseOverride});
                expect(Engine.getMultiEngineerPolicy()).toBe(policy);
                const hash = Engine.computeModHash();
                hashes.add(hash);
                if (label === 'cosmetic') expect(hash).toBe(originalHash);
                else expect(hash).not.toBe(originalHash);
                vfs.removeArchive(label);
            }
            expect(hashes.size).toBe(3);
            internals.activeProfile = GAME_PROFILES['mental-omega'];
            expect(Engine.getMultiEngineerPolicy()).toBe('ares-authored');
            Engine.setActiveEngine(EngineType.RedAlert2);
            expect(Engine.getMultiEngineerPolicy()).toBe('legacy');
        } finally {
            Engine.setActiveEngine(saved.engine); internals.activeProfile=saved.profile; internals.activeMod=saved.mod;
            Engine.vfs=saved.vfs; internals.iniSourceLoader=saved.loader;
            if (saved.theaters) Engine.theaterSettings.set(EngineType.YurisRevenge,saved.theaters);
            else Engine.theaterSettings.delete(EngineType.YurisRevenge);
        }
    });

    test('read exact percentages and explicit zero only on Ares; legacy keeps its fixed-point defaults', () => {
        const general = new IniSection('General');
        expect(readEngineerCaptureRules(general, 'ares-authored')).toEqual({engineerCaptureLevel:1, engineerDamage:0, engineerAlwaysCaptureTech:true});
        expect(readEngineerCaptureRules(general, 'legacy')).toEqual({engineerCaptureLevel:0.25, engineerDamage:general.getFixed('EngineerDamage',0.437), engineerAlwaysCaptureTech:true});
        general.set('EngineerCaptureLevel','60%'); general.set('EngineerDamage','0'); general.set('EngineerAlwaysCaptureTech','no');
        expect(readEngineerCaptureRules(general,'ares-skirmish-choice')).toEqual({engineerCaptureLevel:0.6, engineerDamage:0, engineerAlwaysCaptureTech:false});
        general.set('EngineerDamage','12.5%');
        expect(readEngineerCaptureRules(general,'ares-authored').engineerDamage).toBe(0.125);
        const ui = new IniFile('[uisettings]\nallowmultiengineer=YeS').getSection('UISettings');
        expect(readMultiEngineerPolicy(false,'ares',ui)).toBe('legacy');
        expect(readMultiEngineerPolicy(true,undefined,ui)).toBe('ares-skirmish-choice');
    });

    test('campaign, skirmish and network use the documented effective flag, independent of human count', () => {
        for (const requested of [false,true]) {
            for (const policy of ['ares-authored','ares-skirmish-choice'] as const) {
                expect(resolveMultiEngineerMode(policy,'campaign',requested)).toBe(false);
                expect(resolveMultiEngineerMode(policy,'network',requested)).toBe(true);
            }
            expect(resolveMultiEngineerMode('ares-authored','skirmish',requested)).toBe(true);
            expect(resolveMultiEngineerMode('ares-skirmish-choice','skirmish',requested)).toBe(requested);
            for (const session of ['skirmish','network','campaign'] as const) expect(resolveMultiEngineerMode('legacy',session,requested)).toBe(requested);
        }
    });

    test('a real lobby renders the checkbox only where editable and ignores hidden/guest callbacks', () => {
        function form(policy: MultiEngineerPolicy, type: LobbyType) {
            const strings = { get:(key:string) => key };
            const model = new PregameController(strings, {multiEngineerPolicy:policy, mpDialogSettings:{},
                getMultiplayerCountries:()=>[], getMultiplayerColors:()=>new Map()},{} as any,{} as any,
                {getAll:()=>[],getById:()=>({id:1,label:'Battle',mpDialogSettings:{}})},
                {getItem:()=>undefined,setItem:()=>{},removeItem:()=>{}}, 'Player');
            model.hydrate({gameOpts:{gameMode:1, humanPlayers:[], aiPlayers:[], maxSlots:0, multiEngineer:false} as any, slotsInfo:[]});
            const props = model.createLobbyFormProps({lobbyType:type,activeSlotIndex:0});
            // Inspect only this control from the actual rendered component. Keep the unrelated
            // chat pane and other custom widgets outside the React DOM host test.
            const tree = new LobbyForm(props).render();
            function findInput(node:any): any {
                if (!node || typeof node !== 'object') return undefined;
                if (Array.isArray(node)) return node.map(findInput).find(Boolean);
                if (node.type === 'input' && node.props?.name === 'multiEngineer') return node;
                return findInput(node.props?.children);
            }
            const elem=findInput(tree);
            const html=elem ? renderToStaticMarkup(React.createElement('label',{},elem)) : '';
            return {html, props, model};
        }
        const hidden = form('ares-authored',LobbyType.Singleplayer);
        expect(hidden.html).toBe(''); expect(hidden.props.multiEngineer).toBe(true);
        hidden.props.onToggleMultiEngineer(true); expect(hidden.model.getGameOpts().multiEngineer).toBe(false);
        const skirmish = form('ares-skirmish-choice',LobbyType.Singleplayer);
        expect(skirmish.html).toContain('name="multiEngineer"'); expect(skirmish.props.multiEngineerCount).toBeUndefined();
        skirmish.props.onToggleMultiEngineer(true); expect(skirmish.model.getGameOpts().multiEngineer).toBe(true);
        for (const type of [LobbyType.MultiplayerHost,LobbyType.MultiplayerGuest]) {
            const network = form('ares-skirmish-choice',type);
            expect(network.html).toBe(''); expect(network.props.multiEngineer).toBe(true);
            network.props.onToggleMultiEngineer(true); expect(network.model.getGameOpts().multiEngineer).toBe(false);
        }
        expect(form('legacy',LobbyType.Singleplayer).html).toContain('name="multiEngineer"');
    });
});
