import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MixFile } from "../redalert2/src/data/MixFile";
import { VirtualFile } from "../redalert2/src/data/vfs/VirtualFile";
import { VirtualFileSystem } from "../redalert2/src/data/vfs/VirtualFileSystem";
import { EngineType } from "../redalert2/src/engine/EngineType";
import { getGameProfile } from "../redalert2/src/engine/GameProfile";

/**
 * Mount a user's own retail Red Alert 2 / Yuri's Revenge installation.
 *
 * The archive precedence matches the import path the engine uses at runtime:
 * the base game archives first, then the expansion archives, so a later mount
 * overrides an earlier one for the same file name.
 */
export async function createRetailVfs(installRoot: string): { vfs: VirtualFileSystem; archives: string[] } {
    const mixFiles = readdirSync(installRoot)
        .filter((name) => /\.mix$/i.test(name))
        .filter((name) => /^(?:ra2|ra2md|multi|multimd|language|langmd)\.mix$/i.test(name))
        .map((name) => join(installRoot, name));
    // Base archives first, expansion archives second, so the expansion layer
    // wins for any file the two share.
    const ordered = [...mixFiles].sort((left, right) => {
        const rank = (path: string) => {
            const name = path.split(/[\\/]/).pop()!.toLowerCase();
            if (name.startsWith("ra2.") || name.startsWith("multi.")) return 0;
            if (name.startsWith("language.")) return 1;
            return 2;
        };
        const a = rank(left);
        const b = rank(right);
        return a - b || left.localeCompare(right);
    });

    const vfs = new VirtualFileSystem(undefined as any, {
        info: () => undefined,
        warn: (message) => console.warn(message),
        error: (message) => console.error(message),
    });

    const archives: string[] = [];
    for (const filename of ordered) {
        const archiveName = filename.split(/[\\/]/).pop()!;
        const bytes = new Uint8Array(readFileSync(filename));
        const virtualFile = VirtualFile.fromBytes(bytes, filename);
        const originalLog = console.log;
        console.log = (...args: unknown[]) => {
            if (typeof args[0] === "string" && args[0].startsWith("[Our]")) return;
            originalLog(...args);
        };
        let archive: MixFile;
        try {
            archive = new MixFile(virtualFile.stream);
        }
        finally {
            console.log = originalLog;
        }
        vfs.addArchive(archive, archiveName, { id: archiveName });
        archives.push(archiveName);
    }

    // The retail rules live in local.mix / localmd.mix, which sit inside
    // ra2.mix / ra2md.mix. Mount the nested archives the same way the engine
    // does at runtime, so rules.ini and art.ini resolve.
    await vfs.loadImplicitMixFiles(EngineType.YurisRevenge, getGameProfile("yr"));

    return { vfs, archives };
}
