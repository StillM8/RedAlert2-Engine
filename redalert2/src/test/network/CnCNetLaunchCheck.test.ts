import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
    inspectCnCNetLaunch,
    compareCnCNetLaunches,
    readLocalLaunchFile,
    checkLocalOriginalMap,
    MAX_MAP_BYTES,
    MAX_SPAWN_BYTES,
} from '@/network/cncnet/CnCNetLaunchCheck';
const fixture = (n: string) => readFileSync(new URL('fixtures/' + n, import.meta.url));
const text = fixture('cncnet-host.ini').toString(),
    guest = fixture('cncnet-guest.ini').toString(),
    a = inspectCnCNetLaunch(text);
const compare = (change: (s: string) => string) => compareCnCNetLaunches(a, inspectCnCNetLaunch(change(guest)));
describe('local XNA multiplayer launch check', () => {
    test('player perspectives and different local ports/order agree', () => {
        expect(a.mapName).toBe('West Relay Fixture');
        expect(a.players[0]).toEqual({ name: 'Indigo', side: 1, color: 1, spectator: false });
        expect(a.session.tunnel?.port).toBe(51520);
        expect(compare((s) => s)).toEqual({ differences: [], unchecked: [] });
        expect(inspectCnCNetLaunch(text.replace('Protocol=2', 'Protocol=0')).session.protocol).toBe(0);
    });
    test('CR endings, BOM, key and section casing, data delimiters', () => {
        const b = inspectCnCNetLaunch(
            '\ufeff' + text.replace(/\n/g, '\r').replace('GameID', 'gAmEiD').replace('[Settings]', '[SETTINGS]'),
        );
        expect(b.session.gameId).toBe(9701);
        expect(b.packedOptions).toBe('1;0;0');
    });
    test('seed, modified map, roster, house, and mod differences', () => {
        const c = compare((s) =>
            s
                .replace('Seed=104', 'Seed=105')
                .replace('Multi2=1', 'Multi2=2')
                .replace('CustomModSetting=No', 'CustomModSetting=Yes')
                .replace('1;0;0', '1;0;1')
                .replace(/MapSHA1=\w+/, 'MapSHA1=' + 'a'.repeat(40))
                .replace('Color=4', 'Color=2'),
        );
        expect(c.differences).toEqual(
            expect.arrayContaining([
                'seed',
                'original map digest',
                'human roster (names, sides, colors, spectators)',
                'broadcast game options',
                'launch option: custommodsetting',
                'house setup: [spawnlocations].multi2',
            ]),
        );
    });
    test('one host for a pair of viewpoints in a two-player match', () => {
        expect(compare((s) => s.replace('Host=False', 'Host=True')).differences).toContain(
            'Both players claim host',
        );
        expect(
            compareCnCNetLaunches(
                inspectCnCNetLaunch(text.replace('Host=True', 'Host=False')),
                inspectCnCNetLaunch(guest),
            ).differences,
        ).toContain('Neither player is host in this two-player match');
        expect(compareCnCNetLaunches(a, a).differences).toContain('Both files describe the same local player');
    });
    test('missing identity/options remain unchecked', () => {
        expect(
            compare((s) =>
                s.replace(/MapSHA1=\w+/, 'MapSHA1=placeholder').replace(/BroadcastedGameOptionValues=.*\n/, ''),
            ).unchecked,
        ).toEqual(['original map digest', 'broadcast game options']);
    });
    test('malformed, ambiguous and unsupported manifests do not quietly pass', () => {
        for (const [from, to] of [
            ['PlayerCount=2', 'PlayerCount=3'],
            ['PlayerCount=2', 'PlayerCount=9'],
            ['[Other1]', '[Other8]'],
            ['Name=Gold', 'Name=indigo'],
            ['Port=48010', 'Port=0'],
            ['Port=48010', 'Port=2e3'],
            ['Port=51520', 'Port=65536'],
            ['GameID=9701', 'GameID=-1'],
            ['Seed=104', 'Seed=6.7'],
            ['Protocol=2', 'Protocol=3'],
            ['Host=True', 'Host=maybe'],
            ['Seed=104', 'Seed=104\nseed=104'],
            ['[Other1]', '[Other1]\n[OTHER1]'],
            ['AIPlayers=0', 'AIPlayers=7'],
        ])
            expect(() => inspectCnCNetLaunch(text.replace(from, to))).toThrow();
        expect(() => inspectCnCNetLaunch('[Settings]\nCampaignID=1\nScenario=A.map')).toThrow();
    });
    test('exact original map bytes; generated spawn map is not interchangeable', async () => {
        const data = fixture('cncnet-west.map').toString();
        expect(await checkLocalOriginalMap(a, new File([data], 'west.map'))).toBe(true);
        expect(await checkLocalOriginalMap(a, new File([data.replace(/\n/g, '\r\n')], 'west.map'))).toBe(false);
        await expect(checkLocalOriginalMap(a, new File([data], 'spawnmap.ini'))).rejects.toThrow(
            'not the generated',
        );
    });
    test('file limits enforced before I/O', async () => {
        const noRead = (size: number) =>
            ({
                size,
                name: 'fixture',
                arrayBuffer: () => {
                    throw new Error('read');
                },
            }) as unknown as File;
        await expect(readLocalLaunchFile(noRead(MAX_SPAWN_BYTES + 1))).rejects.toThrow('too large');
        await expect(checkLocalOriginalMap(a, noRead(MAX_MAP_BYTES + 1))).rejects.toThrow('too large');
        expect((await readLocalLaunchFile(new File([text], 'spawn.ini'))).mapName).toBe(a.mapName);
    });
});
