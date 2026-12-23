import { expect, test } from 'bun:test';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startRetailSource } from '../../../scripts/playtest-retail-source';
const origin = 'http://127.0.0.1:4000';
test('retail smoke reads the allowed archives without modifying or publishing the installation', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ra2-fixture-'));
    try {
        await expect(startRetailSource(root, origin)).rejects.toThrow('Missing required');
        await expect(startRetailSource(root, 'https://example.com')).rejects.toThrow('loopback');
        for (const name of ['RA2.MIX', 'multi.mix', 'language.mix', 'unrelated.txt']) await writeFile(join(root, name), name);
        // A symlink to an unrelated file is not an optional archive.
        if (process.platform !== 'win32') await symlink(join(root, 'unrelated.txt'), join(root, 'theme.mix'));
        const before = (await readdir(root)).sort();
        const source = await startRetailSource(root, origin);
        try {
            const get = (name: string, from?: string) => fetch(source.url + '/' + name, { headers: from ? { Origin: from } : {} });
            const manifest = await (await get('manifest.json', origin)).json();
            expect(manifest.files.sort()).toEqual(['language.mix','multi.mix','ra2.mix']);
            const file = await get('ra2.mix', origin);
            expect(await file.text()).toBe('RA2.MIX');
            expect(file.headers.get('Access-Control-Allow-Origin')).toBe(origin);
            expect((await get('ra2.mix')).status).toBe(403);
            expect((await get('ra2.mix', 'http://127.0.0.1:8080')).status).toBe(403);
            expect((await get('unrelated.txt', origin)).status).toBe(404);
            expect((await get('theme.mix', origin)).status).toBe(404);
        } finally { await source.close(); }
        expect((await readdir(root)).sort()).toEqual(before);
        expect(await readFile(join(root,'RA2.MIX'),'utf8')).toBe('RA2.MIX');
    } finally { await rm(root, { recursive:true, force:true }); }
});

const base = ['language.mix', 'multi.mix', 'ra2.mix'];
const baseExtras = ['maps01.mix', 'maps02.mix', 'theme.mix'];
const expansion = ['langmd.mix', 'multimd.mix', 'ra2md.mix'];
const expansionExtras = ['mapsmd03.mix', 'thememd.mix'];

test('the explicit original YR source requires both base and expansion archives, never unrelated packages', async () => {
    const root = await mkdtemp(join(tmpdir(), 'yr-retail-fixture-'));
    try {
        const unrelated = ['gamemd.exe', 'ares.dll', 'rulesmo.ini', 'expandmo60.mix', 'expandmd99.mix', 'mapsmd99.mix', 'thumb.png'];
        const write = (name: string) => writeFile(join(root, name), 'synthetic: ' + name);
        // A folder that has only the expansion is not a complete YR install.
        await Promise.all([...expansion, ...expansionExtras, ...unrelated].map(write));
        await expect(startRetailSource(root, origin, 'yr')).rejects.toThrow('Missing required yr archive: language.mix');
        await Promise.all([...base, ...baseExtras].map(write));
        const headers = { Origin: origin };
        for (const profile of ['ra2', 'yr'] as const) {
            const source = await startRetailSource(root, origin, profile);
            try {
                const expected = [...base, ...baseExtras, ...(profile === 'yr' ? [...expansion, ...expansionExtras] : [])].sort();
                const opaque = (name: string) => fetch(source.url + '/' + name, { headers });
                expect((await (await opaque('manifest.json')).json()).files).toEqual(expected);
                for (const name of expected) {
                    const response = await opaque(name);
                    expect(response.status).toBe(200);
                    expect(await response.text()).toBe('synthetic: ' + name);
                }
                for (const other of [...unrelated, ...(profile === 'ra2' ? [...expansion, ...expansionExtras] : [])])
                    expect((await opaque(other)).status).toBe(404);
                expect((await fetch(source.url + '/manifest.json')).status).toBe(403);
                expect((await fetch(source.url + '/ra2md.mix', { headers, method: 'POST' })).status).toBe(403);
            } finally { await source.close(); }
        }
        // A vanilla-only installation cannot silently qualify for YR.
        for (const name of expansion) {
            await rm(join(root, name));
            await expect(startRetailSource(root, origin, 'yr')).rejects.toThrow('Missing required yr archive: ' + name);
            await write(name);
        }
        for (const profile of ['mental-omega', 'ra2,yr', '', 'YR', 'constructor', null])
            // JS consumers and environment strings are validated even if the TS annotation is bypassed.
            await expect(startRetailSource(root, origin, profile as 'yr')).rejects.toThrow('exactly ra2, yr or mo-3.3.6');
    } finally { await rm(root, { recursive: true, force: true }); }
});

test('required case variants resolve canonically; differently-cased duplicates are rejected on case-sensitive volumes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'yr-case-fixture-'));
    try {
        for (const name of [...base, ...expansion]) await writeFile(join(root, name.toUpperCase()), 'synthetic');
        const canonical = await startRetailSource(root, origin, 'yr');
        try {
            const response = await fetch(canonical.url + '/ra2md.mix', { headers: { Origin: origin } });
            expect(await response.text()).toBe('synthetic');
        } finally { await canonical.close(); }
        await writeFile(join(root, 'ra2md.mix'), 'second spelling');
        // Windows/macOS volumes may natively fold case and have no duplicate.
        if ((await readdir(root)).filter(n => n.toLowerCase() === 'ra2md.mix').length === 2)
            await expect(startRetailSource(root, origin, 'yr')).rejects.toThrow('Ambiguous casing for ra2md.mix');
    } finally { await rm(root, { recursive: true, force: true }); }
});

test('a file changed after startup is not served as the originally qualified archive', async () => {
    const root = await mkdtemp(join(tmpdir(), 'yr-change-fixture-'));
    try {
        for (const name of [...base, ...expansion]) await writeFile(join(root, name), 'initial synthetic bytes');
        const source = await startRetailSource(root, origin, 'yr');
        try {
            await writeFile(join(root, 'ra2md.mix'), 'changed synthetic archive, different length');
            const response = await fetch(source.url + '/ra2md.mix', { headers: { Origin: origin } });
            expect(response.status).toBe(404);
            expect(await response.text()).toBe('');
        } finally { await source.close(); }
    } finally { await rm(root, { recursive: true, force: true }); }
});

test('Mental Omega 3.3.6 is opt-in, version-checked and serves only its campaign data, never native code', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mo-campaign-fixture-'));
    try {
        const archives = ['expandmo94.mix', 'expandmo95.mix', 'expandmo96.mix', 'expandmo97.mix', 'expandmo99.mix'];
        for (const name of [...base, ...expansion, ...archives, 'ares.dll', 'gamemd.exe', 'thememo.mix'])
            await writeFile(join(root, name), 'synthetic');
        await mkdir(join(root, 'INI'));
        await writeFile(join(root, 'INI', 'BattleClient.ini'), 'synthetic catalog');
        await writeFile(join(root, 'version'), '[DTA]\r\nVersion=3.3.5\r\n[Other]\r\nVersion=3.3.6\r\n');
        await expect(startRetailSource(root, origin, 'mo-3.3.6')).rejects.toThrow('does not identify');
        await writeFile(join(root, 'version'), '[DTA]\r\nVersion=3.3.6\r\n[Other]\r\nVersion=other\r\n');
        const source = await startRetailSource(root, origin, 'mo-3.3.6');
        try {
            const get = (path: string) => fetch(source.url + '/' + path, { headers: {Origin: origin} });
            expect((await (await get('manifest.json')).json()).files).toEqual([...base, ...expansion, ...archives, 'ini/battleclient.ini'].sort());
            expect(await (await get('ini/battleclient.ini')).text()).toBe('synthetic catalog');
            for (const path of ['version', 'ares.dll', 'gamemd.exe', 'thememo.mix', 'ini/another.ini'])
                expect((await get(path)).status).toBe(404);
        } finally { await source.close(); }
        await rm(join(root, archives[0]));
        await expect(startRetailSource(root, origin, 'mo-3.3.6')).rejects.toThrow('Missing required');
    } finally { await rm(root, { recursive: true, force: true }); }
});
