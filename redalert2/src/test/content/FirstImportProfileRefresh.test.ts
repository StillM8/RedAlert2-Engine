import { describe, expect, test } from "bun:test";
import { CONTENT_IMPORT_IN_PROGRESS_FILE } from "@/content/ContentIdentity";
import { ACTIVE_CONTENT_STORAGE_KEY, hasExplicitContentPreference } from "@/content/ContentRegistry";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES, type GameProfileId } from "@/engine/GameProfile";
import { GameRes } from "@/engine/gameRes/GameRes";
import { GameResConfig } from "@/engine/gameRes/GameResConfig";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";

const base = GAME_PROFILES.ra2.requiredFiles;
const expansion = GAME_PROFILES.yr.requiredFiles;
// Authored filenames only; no game artwork, archive bytes, or proprietary assets.
const combined = [...expansion, "expandmo99.mix"];

const location = (query = "") => ({ href: "https://example.test/" + query });
const storage = (value: string | null) => ({
    getItem: (key: string) => key === ACTIVE_CONTENT_STORAGE_KEY ? value : null,
    setItem: () => { throw new Error("refresh preference check must not persist"); },
    removeItem: () => { throw new Error("refresh preference check must not remove"); },
});

function fixture(initialProfile: GameProfileId, filenames: string[], options: {
    allow?: boolean, modName?: string, failMount?: boolean, failInventory?: boolean,
    completedImport?: boolean, source?: GameResSource, directories?: string[],
} = {}) {
    const root = new RealFileSystemDir({
        name: "root",
        async *values() {
            if (options.failInventory) throw new Error("inventory unavailable");
            for (const name of filenames) yield { kind: "file", name };
            for (const name of options.directories ?? []) yield { kind: "directory", name };
        },
    } as unknown as FileSystemDirectoryHandle);
    const rfs = { getRootDirectory: () => root };
    const mounts: { profile: GameProfileId, engine: EngineType }[] = [];
    const g = Object.create(GameRes.prototype) as any;
    Object.assign(g, {
        profile: initialProfile,
        allowImportedProfileRefresh: options.allow ?? true,
        modName: options.modName,
        async loadResources(actualRfs: unknown) {
            expect(actualRfs).toBe(rfs);
            mounts.push({ profile: g.profile, engine: Engine.getActiveEngine() });
            if (options.failMount) throw new Error("resource mount failed");
        },
    });
    const config = new GameResConfig("");
    config.source = options.source ?? GameResSource.Local;
    return { g, mounts, run: () => g.loadResourcesAfterImport(rfs, config, () => {}, options.completedImport ?? true) };
}

async function withEngine(profile: GameProfileId, fn: () => Promise<void>) {
    const original = Engine.getActiveEngine();
    try { Engine.setActiveEngine(GAME_PROFILES[profile].engine); await fn(); }
    finally { Engine.setActiveEngine(original); }
}

describe("automatic first-import profile refresh", () => {
    test("detects an explicit built-in route, legacy mod, or persisted stock without consuming the preference", () => {
        expect(hasExplicitContentPreference(location(), storage(null))).toBe(false);
        expect(hasExplicitContentPreference(location("?content=builtin:ra2"), storage(null))).toBe(true);
        expect(hasExplicitContentPreference(location("?mod=ordinary-mod"), storage(null))).toBe(true);
        expect(hasExplicitContentPreference(location(), storage("builtin:ra2"))).toBe(true);
        expect(hasExplicitContentPreference(location(), storage("mod:ordinary-mod"))).toBe(true);
        expect(hasExplicitContentPreference(location("?content=mod:../bad"), storage(null))).toBe(false);
    });

    test("complete expansion and combined installs use the detected engine/profile in their first mount", async () => {
        await withEngine("ra2", async () => {
            const f = fixture("ra2", expansion.map(x => x.toUpperCase()));
            await f.run();
            expect(f.mounts).toEqual([{ profile: "yr", engine: EngineType.YurisRevenge }]);
            expect(f.g.profile).toBe("yr");
        });
        await withEngine("ra2", async () => {
            const f = fixture("ra2", combined);
            await f.run();
            expect(f.mounts).toEqual([{ profile: "mental-omega", engine: EngineType.YurisRevenge }]);
            expect(f.g.profile).toBe("mental-omega");
        });
    });

    test("incomplete data, directory-shaped archive names and pending imports retain the startup profile", async () => {
        for (const [files, directories] of [
            [[...base, "langmd.mix"], []],
            [[...base, "multimd.mix", "ra2md.mix"], ["langmd.mix"]],
            [[...expansion, "rulesmo.ini"], []],
            [[...combined, CONTENT_IMPORT_IN_PROGRESS_FILE], []],
        ]) {
            await withEngine("ra2", async () => {
                const f = fixture("ra2", files, { directories });
                await f.run();
                expect(f.mounts).toEqual([{ profile: "ra2", engine: EngineType.RedAlert2 }]);
                expect(f.g.profile).toBe("ra2");
            });
        }
    });

    test("explicit stock and mod routes, unsuccessful imports and CDN never auto-switch", async () => {
        for (const options of [
            { allow: false },
            { modName: "ordinary-mod" },
            { completedImport: false },
            { source: GameResSource.Cdn },
            { failInventory: true },
        ]) {
            await withEngine("ra2", async () => {
                const f = fixture("ra2", combined, options);
                await f.run();
                expect(f.mounts).toEqual([{ profile: "ra2", engine: EngineType.RedAlert2 }]);
                expect(f.g.profile).toBe("ra2");
            });
        }
    });

    test("a failed new mount propagates the error and restores the previous startup profile and engine", async () => {
        await withEngine("ra2", async () => {
            const f = fixture("ra2", combined, { failMount: true });
            await expect(f.run()).rejects.toThrow("resource mount failed");
            expect(f.mounts).toEqual([{ profile: "mental-omega", engine: EngineType.YurisRevenge }]);
            expect(f.g.profile).toBe("ra2");
            expect(Engine.getActiveEngine()).toBe(EngineType.RedAlert2);
        });
    });
});
