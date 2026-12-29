import { describe, expect, test } from 'bun:test';
import {
    canPickGameDirectoryFromShell,
    computeSeedFingerprint,
    nativeResourceRoot,
    pickGameDirectoryFromShell,
    seedCanReuseExistingFile,
    seedSentinelMatches,
    seedGameResFromShell,
    selectNativeMenuVideoSource,
    staleSeedPaths,
    type SeedManifest,
} from '@/shell/iosSeed';

const manifest: SeedManifest = {
    files: [
        { path: 'ra2.mix', size: 281888480 },
        { path: 'expandmo95.mix', size: 326735460 },
    ],
};

describe('native shell game-resource seeding', () => {
    test('skips an HTML app fallback and seeds from the bundled manifest', async () => {
        const previousWindow = (globalThis as any).window;
        const previousFetch = globalThis.fetch;
        const previousLocalStorage = (globalThis as any).localStorage;
        const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
        const requestedUrls: string[] = [];
        const root: any = {
            async getFileHandle(_name: string, options?: { create?: boolean }) {
                if (!options?.create) throw new Error('file not found');
                return {
                    async createWritable() {
                        return { async write() {}, async close() {} };
                    },
                };
            },
        };
        (globalThis as any).window = {
            __RA2_SHELL__: { platform: 'ios' },
            location: { href: 'http://localhost:4000/?shell=1', search: '?shell=1' },
        };
        (globalThis as any).localStorage = { removeItem() {} };
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            value: { storage: { async getDirectory() { return root; } } },
        });
        globalThis.fetch = async (input: RequestInfo | URL) => {
            const url = String(input);
            requestedUrls.push(url);
            if (url === '/gameres/manifest.json') {
                return new Response('<!doctype html><html></html>', {
                    status: 200,
                    headers: { 'Content-Type': 'text/html' },
                });
            }
            return new Response(JSON.stringify({ files: [] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        try {
            await seedGameResFromShell();
            expect(requestedUrls).toEqual([
                '/gameres/manifest.json',
                '/gameres-bundle/manifest.json',
                '/gameres-bundle/manifest.json',
            ]);
        }
        finally {
            globalThis.fetch = previousFetch;
            (globalThis as any).localStorage = previousLocalStorage;
            if (previousNavigator) {
                Object.defineProperty(globalThis, 'navigator', previousNavigator);
            }
            else {
                delete (globalThis as any).navigator;
            }
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            }
            else {
                (globalThis as any).window = previousWindow;
            }
        }
    });

    test('uses the iOS document picker bridge for game-folder selection', async () => {
        const previousWindow = (globalThis as any).window;
        const postedMessages: unknown[] = [];
        const progressEvents: unknown[] = [];
        const iosWindow: any = {
            location: {
                protocol: 'ra2app:',
                search: '?shell=1&platform=ios',
            },
            webkit: {
                messageHandlers: {
                    ra2Native: {
                        postMessage(message: unknown) {
                            postedMessages.push(message);
                            iosWindow.__RA2_NATIVE_GAME_RES_PROGRESS__?.({
                                phase: 'copying',
                                copiedBytes: 1024,
                                totalBytes: 2048,
                                copiedFiles: 1,
                                totalFiles: 2,
                            });
                            iosWindow.__RA2_NATIVE_GAME_RES_CALLBACK__?.({ success: true });
                        },
                    },
                },
            },
        };
        (globalThis as any).window = iosWindow;
        try {
            expect(canPickGameDirectoryFromShell()).toBe(true);
            await expect(pickGameDirectoryFromShell((progress) => progressEvents.push(progress))).resolves.toBe(true);
            expect(postedMessages).toEqual([{ action: 'pickGameDirectory' }]);
            expect(progressEvents).toEqual([{
                phase: 'copying',
                copiedBytes: 1024,
                totalBytes: 2048,
                copiedFiles: 1,
                totalFiles: 2,
            }]);
            expect(iosWindow.__RA2_NATIVE_GAME_RES_PROGRESS__).toBeUndefined();
        }
        finally {
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            }
            else {
                (globalThis as any).window = previousWindow;
            }
        }
    });

    test('preserves the desktop Rust importer rejection as a displayable Error', async () => {
        const previousWindow = (globalThis as any).window;
        const missing = "This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: language.mix, multi.mix, ra2.mix";
        const commands: string[] = [];
        (globalThis as any).window = { location: {protocol: 'tauri:', search: ''}, __TAURI_INTERNALS__: {
            invoke: async (cmd: string) => {
                commands.push(cmd);
                if (cmd === 'plugin:dialog|open') return '/authored/empty-folder';
                if (cmd === 'import_game_directory') throw missing; // Rust Result<_, String>.
                throw new Error('Unexpected call');
            }
        }};
        try {
            const error = await pickGameDirectoryFromShell().then(() => null, (reason: unknown) => reason);
            expect(commands).toEqual(['plugin:dialog|open', 'import_game_directory']);
            expect(error).toBeInstanceOf(Error); // First-run UI presents error.message.
            expect((error as Error).message).toBe(missing);
        } finally {
            if (previousWindow === undefined) delete (globalThis as any).window;
            else (globalThis as any).window = previousWindow;
        }
    });

    test('uses localhost custom protocols for scheme-based desktop shells', () => {
        const previousWindow = (globalThis as any).window;
        (globalThis as any).window = { location: { protocol: 'tauri:' } };
        try {
            expect(nativeResourceRoot('gameres')).toBe('gameres://localhost');
            expect(nativeResourceRoot('modres')).toBe('modres://localhost');
        }
        finally {
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            }
            else {
                (globalThis as any).window = previousWindow;
            }
        }
    });

    test('uses localhost HTTP mounts for Wry HTTP-based shells', () => {
        const previousWindow = (globalThis as any).window;
        (globalThis as any).window = { location: { protocol: 'http:' } };
        try {
            expect(nativeResourceRoot('gameres')).toBe('http://gameres.localhost');
            expect(nativeResourceRoot('modres')).toBe('http://modres.localhost');
        }
        finally {
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            }
            else {
                (globalThis as any).window = previousWindow;
            }
        }
    });

    test('computes the same fingerprint regardless of manifest order', async () => {
        const reordered = { files: [...manifest.files].reverse() };

        await expect(computeSeedFingerprint(manifest)).resolves.toBe(await computeSeedFingerprint(reordered));
    });

    test('changes the fingerprint when a bundled path or size changes', async () => {
        const fingerprint = await computeSeedFingerprint(manifest);
        const changed = await computeSeedFingerprint({
            files: [
                { path: 'ra2.mix', size: 281888481 },
                { path: 'expandmo95.mix', size: 326735460 },
            ],
        });

        expect(changed).not.toBe(fingerprint);
    });

    test('changes the fingerprint when a same-size native import is committed again', async () => {
        const first = await computeSeedFingerprint({ ...manifest, generation: 'import-a' });
        const reimported = await computeSeedFingerprint({ ...manifest, generation: 'import-b' });

        expect(reimported).not.toBe(first);
        expect(seedCanReuseExistingFile(281888480, 281888480, false)).toBe(false);
        expect(seedCanReuseExistingFile(281888480, 281888480, true)).toBe(true);
    });

    test('lists only paths owned by the previous seed that were removed from the next one', () => {
        expect(staleSeedPaths(
            [
                { path: 'expandmo95.mix', size: 100 },
                { path: 'ini/oldmaps.ini', size: 20 },
                { path: 'Maps/Custom.map', size: 10 },
            ],
            [
                { path: 'expandmo95.mix', size: 100 },
                { path: 'maps/Custom.map', size: 10 },
            ],
        )).toEqual(['ini/oldmaps.ini', 'Maps/Custom.map']);
    });

    test('reseeds when the sentinel is missing or stale, but skips when it matches', () => {
        expect(seedSentinelMatches(undefined, 'current')).toBe(false);
        expect(seedSentinelMatches('old', 'current')).toBe(false);
        expect(seedSentinelMatches('current', 'current')).toBe(true);
    });

    test('selects the iOS-owned menu video endpoint before trying the next candidate', async () => {
        const previousWindow = (globalThis as any).window;
        const previousFetch = globalThis.fetch;
        const probes: string[] = [];
        (globalThis as any).window = {
            location: {
                href: 'ra2app://app/index.html?shell=1&platform=ios',
                search: '?shell=1&platform=ios',
            },
        };
        (globalThis as any).fetch = async (input: RequestInfo | URL) => {
            probes.push(String(input));
            return { ok: probes.length === 2 } as Response;
        };
        try {
            await expect(selectNativeMenuVideoSource(['ra2ts_l_yr.bik', 'ra2ts_l.bik'])).resolves.toBe(
                'ra2app://app/native-media/ios/menu-video/ra2ts_l.bik',
            );
            expect(probes).toEqual([
                'ra2app://app/native-media/ios/menu-video/ra2ts_l_yr.bik?probe=1',
                'ra2app://app/native-media/ios/menu-video/ra2ts_l.bik?probe=1',
            ]);
        }
        finally {
            (globalThis as any).fetch = previousFetch;
            if (previousWindow === undefined) {
                delete (globalThis as any).window;
            }
            else {
                (globalThis as any).window = previousWindow;
            }
        }
    });
});
