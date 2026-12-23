import { expect, test } from 'bun:test';
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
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
