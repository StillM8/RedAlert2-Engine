import { test, expect } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildE2eAssetManifest, resolveFixtureFile } from '../../../e2e/fixtureServer';

test('the opted-in local fixture rejects traversal, symlink aliases and nonregular files', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ra2-e2e-fixture-'));
    try {
        const root = path.join(directory, 'root');
        const outside = path.join(directory, 'private');
        fs.mkdirSync(root);
        fs.mkdirSync(outside);
        fs.mkdirSync(path.join(root, 'nested'));
        const file = path.join(root, 'nested', 'known text.txt');
        fs.writeFileSync(file, 'fixture-only');
        fs.writeFileSync(path.join(outside, 'not-to-serve.txt'), 'outside fixture');
        if (process.platform !== 'win32') {
            fs.symlinkSync(outside, path.join(root, 'link'));
            fs.symlinkSync(file, path.join(root, 'alias'));
        }
        expect(Object.keys(buildE2eAssetManifest(root))).toEqual(['nested']);
        expect(resolveFixtureFile(root, '/nested/known%20text.txt')).toBe(fs.realpathSync(file));
        for (const request of [
            '/nested', '/nested//known%20text.txt', '/%2e%2e/private/not-to-serve.txt',
            '/nested/../nested/known%20text.txt', '/link/not-to-serve.txt', '/alias',
            '/nested%5Cknown%20text.txt', '/bad%zz', '/does-not-exist', '/%00',
        ]) expect(resolveFixtureFile(root, request)).toBeUndefined();
    }
    finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
