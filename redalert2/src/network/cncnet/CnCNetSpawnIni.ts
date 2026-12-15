/**
 * Reading the session the C&C Net client writes.
 *
 * The client writes a `spawn.ini` beside the game and starts the game, and
 * the game reads that file to learn how to join the session. The file is
 * part of the installation the player already has, so it is read from the
 * mounted game files rather than fetched from anywhere.
 */

import { IniFile } from "@/data/IniFile";
import {
    parseCnCNetSession,
    type CnCNetMatchSession,
} from "@/network/cncnet/CnCNetSession";

/** The name of the file the C&C Net client writes. */
export const CNC_NET_SPAWN_INI = "spawn.ini";

/**
 * The session in a `spawn.ini`, or undefined when the file names no session.
 *
 * A file that cannot be read is not a failure: a player who does not use
 * the C&C Net client has no `spawn.ini` at all, and the game must start
 * normally.
 */
export function readCnCNetSession(ini: IniFile | undefined): CnCNetMatchSession | undefined {
    if (!ini) {
        return undefined;
    }
    const readSection = (name: string): Map<string, string> | undefined => {
        const section = ini.getSection(name);
        if (!section) {
            return undefined;
        }
        const entries = new Map<string, string>();
        for (const [key, value] of section.entries) {
            entries.set(key, Array.isArray(value) ? String(value[0] ?? "") : String(value));
        }
        return entries;
    };
    return parseCnCNetSession(readSection);
}

/**
 * The session in the `spawn.ini` of a mounted game installation.
 *
 * The file is looked up in the file system layer, so it is read from the
 * installation the player imported.
 */
export async function readCnCNetSessionFromVfs(
    vfs: { openFile?(name: string): any; fileExists?(name: string): boolean } | undefined,
): Promise<CnCNetMatchSession | undefined> {
    if (!vfs?.openFile) {
        return undefined;
    }
    try {
        const file = await vfs.openFile(CNC_NET_SPAWN_INI);
        if (!file) {
            return undefined;
        }
        const text = typeof file.getBytes === "function"
            ? new TextDecoder("utf-8").decode(file.getBytes())
            : await file.text();
        return readCnCNetSession(new IniFile(text));
    }
    catch {
        // A player without the C&C Net client has no `spawn.ini`, and one
        // that cannot be read is treated the same way.
        return undefined;
    }
}
