import { CsfFile } from '../data/CsfFile';
import type { Strings, StringLayerId } from '../data/Strings';
import type { VirtualFileSystem } from '../data/vfs/VirtualFileSystem';
import { EngineType } from './EngineType';
import type { GameProfileDescriptor } from './GameProfile';

/**
 * Merge the retail and profile CSF layers that live inside the mounted game
 * archives. The VFS must already contain the profile's deferred content
 * archives: Mental Omega ships stringtable00.csf and stringtable01.csf in
 * expandmo97.mix, which is mounted by Engine.prepareMatchContent().
 */
export function mergeGameStringsFromVfs(
    vfs: VirtualFileSystem | undefined,
    strings: Strings | undefined,
    profile: GameProfileDescriptor,
    engineType: EngineType,
): boolean {
    if (!vfs || !strings) {
        return false;
    }
    const isYuri = engineType === EngineType.YurisRevenge;
    const candidates: Array<{ fileName: string; layer: StringLayerId }> = [
        { fileName: 'ra2.csf', layer: 'retail-base' },
        { fileName: 'general.csf', layer: 'retail-base' },
        ...(isYuri ? [
            { fileName: 'ra2md.csf', layer: 'retail-expansion' as StringLayerId },
            { fileName: 'generalmd.csf', layer: 'retail-expansion' as StringLayerId },
            { fileName: 'stringtable00.csf', layer: 'retail-expansion' as StringLayerId },
            { fileName: 'stringtable01.csf', layer: 'retail-expansion' as StringLayerId },
        ] : []),
        ...(profile.stringFileCandidates ?? []).map((fileName) => ({
            fileName,
            layer: 'profile' as StringLayerId,
        })),
    ];
    let loadedCsf = false;
    for (const { fileName, layer } of candidates) {
        if (!vfs.fileExists(fileName)) {
            continue;
        }
        try {
            const file = vfs.openFile(fileName);
            // Archives hand out a shared VirtualFile; re-parsing must start at 0.
            file.stream.seek(0);
            const csf = new CsfFile(file);
            const resolution = vfs.explain(fileName);
            const before = strings.getKeys().length;
            strings.fromCsf(csf, layer, {
                file: fileName,
                archive: resolution.winner?.archive,
            });
            const added = strings.getKeys().length - before;
            console.log(`[GameStrings] Merged ${Object.keys(csf.data).length} ${layer} strings from VFS CSF "${fileName}" (${added} new keys).`);
            loadedCsf = true;
        }
        catch (error) {
            console.warn(`[GameStrings] Failed to parse VFS CSF "${fileName}":`, error);
        }
    }
    // Keep the most visible native labels readable even when a custom
    // resource set omits its language archive.
    for (const [key, value] of Object.entries({
        'GUI:Options': 'Options',
        'GUI:Optionss': 'Options',
        'TXT_READY': 'Ready',
        'TXT_HOLD': 'Hold',
        'TXT_PRIMARY': 'Primary',
    })) {
        if (!strings.has(key)) {
            strings.setLayerValue(key, value, 'application-fallback', { file: 'built-in-fallbacks' });
        }
    }
    if (!loadedCsf) {
        console.warn('[GameStrings] No readable retail CSF found in the VFS; using built-in label fallbacks.');
    }
    return loadedCsf;
}
