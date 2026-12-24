import { expect, test } from 'bun:test';
import { IniFile } from '@/data/IniFile';
import { Engine } from '@/engine/Engine';
import { EngineType } from '@/engine/EngineType';
import { GAME_PROFILES } from '@/engine/GameProfile';
import { TheaterType } from '@/engine/TheaterType';

test('MO theater selects its packaged tile definitions, retaining YR fallback and an unmodified base profile', () => {
    const access = Engine as any;
    const old = {vfs: access.vfs, iniFiles: access.iniFiles, iniSourceLoader: access.iniSourceLoader, activeProfile: access.activeProfile};
    try {
        const vanilla = new IniFile('[TileSet0000]\nTilesInSet=10'), mod = new IniFile('[TileSet0000]\nTilesInSet=20');
        access.iniFiles = new Map([['urbannmd.ini',vanilla],['urbannmo.ini',mod]]);
        access.iniSourceLoader = undefined; access.vfs = undefined;
        for (const [profile, expected] of [[GAME_PROFILES.yr,vanilla],[GAME_PROFILES['mental-omega'],mod]] as const) {
            access.activeProfile = profile;
            expect(Engine.getTheaterIni(EngineType.YurisRevenge,TheaterType.NewUrban)).toBe(expected);
        }
        access.iniFiles.delete('urbannmo.ini');
        expect(Engine.getTheaterIni(EngineType.YurisRevenge,TheaterType.NewUrban)).toBe(vanilla);
    } finally { Object.assign(access,old); }
});
