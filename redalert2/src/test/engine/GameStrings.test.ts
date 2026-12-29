import { describe, expect, test } from 'bun:test';
import { Strings } from '@/data/Strings';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MemArchive } from '@/data/vfs/MemArchive';
import { VirtualFileSystem } from '@/data/vfs/VirtualFileSystem';
import { ResourceLayer } from '@/data/vfs/ResourceLayer';
import { GAME_PROFILES, type GameProfileDescriptor } from '@/engine/GameProfile';
import { EngineType } from '@/engine/EngineType';
import { mergeGameStringsFromVfs } from '@/engine/GameStrings';

function csfBytes(labels: Record<string, string>): Uint8Array {
    const chunks: Uint8Array[] = [];
    const pushInt = (value: number) => {
        const bytes = new Uint8Array(4);
        new DataView(bytes.buffer).setInt32(0, value, true);
        chunks.push(bytes);
    };
    const header = new Uint8Array(24);
    const headerView = new DataView(header.buffer);
    headerView.setInt32(0, 0x43534620, true);
    headerView.setInt32(4, 3, true);
    headerView.setInt32(8, Object.keys(labels).length, true);
    headerView.setInt32(20, 0, true);
    chunks.push(header);
    const encoder = new TextEncoder();
    for (const [name, value] of Object.entries(labels)) {
        pushInt(0x4c424c20);
        pushInt(1);
        const nameBytes = encoder.encode(name);
        pushInt(nameBytes.length);
        chunks.push(nameBytes);
        pushInt(0x53545257);
        const utf16 = new Uint8Array(value.length * 2);
        const valueView = new DataView(utf16.buffer);
        for (let index = 0; index < value.length; index++) {
            valueView.setUint16(index * 2, value.charCodeAt(index), true);
        }
        for (let index = 0; index < utf16.length; index++) {
            utf16[index] = ~utf16[index] & 0xff;
        }
        pushInt(value.length);
        chunks.push(utf16);
        pushInt(0);
    }
    const total = chunks.reduce((size, chunk) => size + chunk.length, 0);
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    return bytes;
}

function archiveWith(filename: string, bytes: Uint8Array): MemArchive {
    const archive = new MemArchive();
    archive.addFile(VirtualFile.fromBytes(bytes, filename));
    return archive;
}

function createVfs(): VirtualFileSystem {
    return new VirtualFileSystem(undefined as any, {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
    });
}

const profile: GameProfileDescriptor = GAME_PROFILES['mental-omega'];

describe('profile VFS string merging', () => {
    test('merges profile CSF archives over retail layers with provenance', () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith('generalmd.csf', csfBytes({
            'GUI:Options': 'Retail Options',
        })), 'language.mix', { layer: ResourceLayer.BaseGame, source: 'game' });
        vfs.addArchive(archiveWith('ra2mo.csf', csfBytes({
            'NAME:PacificFront': 'Pacific Front',
            'GUI:Options': 'Mental Omega Options',
        })), 'expandmo97.mix', {
            layer: ResourceLayer.ModCore,
            source: 'mod',
            profile: 'mental-omega',
        });

        const strings = new Strings();
        expect(mergeGameStringsFromVfs(vfs, strings, profile, EngineType.YurisRevenge)).toBe(true);

        expect(strings.get('NAME:PacificFront')).toBe('Pacific Front');
        expect(strings.get('GUI:Options')).toBe('Mental Omega Options');
        expect(strings.explain('NAME:PacificFront')).toMatchObject({
            found: true,
            winner: {
                value: 'Pacific Front',
                layer: 'profile',
                file: 'ra2mo.csf',
                archive: 'expandmo97.mix',
            },
        });
    });

    test('is idempotent and preserves user overrides', () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith('ra2mo.csf', csfBytes({
            'GUI:Options': 'Mental Omega Options',
        })), 'expandmo97.mix', { layer: ResourceLayer.ModCore, source: 'mod', profile: 'mental-omega' });
        const strings = new Strings();
        strings.fromJson({ 'GUI:Options': 'User override' }, 'user');

        mergeGameStringsFromVfs(vfs, strings, profile, EngineType.YurisRevenge);
        mergeGameStringsFromVfs(vfs, strings, profile, EngineType.YurisRevenge);

        expect(strings.get('GUI:Options')).toBe('User override');
        expect(strings.explain('GUI:Options').winner?.layer).toBe('user');
    });

    test('falls back to built-in labels when no CSF is readable', () => {
        const strings = new Strings();
        const merged = mergeGameStringsFromVfs(createVfs(), strings, profile, EngineType.YurisRevenge);

        expect(merged).toBe(false);
        expect(strings.get('TXT_READY')).toBe('Ready');
        expect(strings.get('GUI:Options')).toBe('Options');
    });
});
