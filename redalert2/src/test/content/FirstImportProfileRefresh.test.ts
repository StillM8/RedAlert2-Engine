import { describe, expect, test } from "bun:test";
import { CONTENT_IMPORT_IN_PROGRESS_FILE } from "@/content/ContentIdentity";
import { ACTIVE_CONTENT_STORAGE_KEY, hasExplicitContentPreference } from "@/content/ContentRegistry";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES, type GameProfileId } from "@/engine/GameProfile";
import { GameRes } from "@/engine/gameRes/GameRes";
import { GameResConfig } from "@/engine/gameRes/GameResConfig";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { LazyResourceCollection } from "@/engine/LazyResourceCollection";
import { LazyAsyncResourceCollection } from "@/engine/LazyAsyncResourceCollection";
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
    completedImport?: boolean, source?: GameResSource, directories?: string[], nestedFiles?: string[],
} = {}) {
    // Authored tree handles exercise actual RealFileSystemDir traversal,
    // including the distinction between a directory and a file at the root.
    const directory = (name: string, rootFiles: string[], nestedFiles: string[], emptyDirectories: string[] = []): any => ({
        kind: "directory", name,
        async *entries(): AsyncGenerator<[string, any]> {
            if (options.failInventory) throw new Error("inventory unavailable");
            for (const file of rootFiles) yield [file, { kind: "file", name: file }];
            const children = new Map<string, string[]>();
            for (const child of emptyDirectories) children.set(child, []);
            for (const path of nestedFiles) {
                const slash = path.indexOf("/");
                if (slash < 0) {
                    yield [path, { kind: "file", name: path }];
                } else {
                    const child = path.slice(0, slash);
                    if (!children.has(child)) children.set(child, []);
                    children.get(child)!.push(path.slice(slash + 1));
                }
            }
            for (const [child, paths] of children) yield [child, directory(child, [], paths)];
        },
        async *values(): AsyncGenerator<any> {
            for await (const [, handle] of this.entries()) yield handle;
        },
    });
    const root = new RealFileSystemDir(directory("root", filenames, options.nestedFiles ?? [], options.directories) as unknown as FileSystemDirectoryHandle);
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

    test("root loose rules and declared nested maps qualify, but unrelated nested files cannot supply readiness", async () => {
        const loose = [...expansion, "rulesmo.ini", "artmo.ini"];
        await withEngine("ra2", async () => {
            const f = fixture("ra2", loose, { nestedFiles: ["MapsMO/Standard/Authored.map"] });
            await f.run();
            expect(f.mounts).toEqual([{ profile: "mental-omega", engine: EngineType.YurisRevenge }]);
            expect(f.g.profile).toBe("mental-omega");
        });
        for (const dir of ["Cache", "mods", "Unrelated", "Downloads"]) {
            await withEngine("ra2", async () => {
                const f = fixture("ra2", loose, { nestedFiles: [`${dir}/other/MapsMO/Standard/NotInstalled.map`, `${dir}/expandmo99.mix`] });
                await f.run();
                expect(f.mounts).toEqual([{ profile: "ra2", engine: EngineType.RedAlert2 }]);
                expect(f.g.profile).toBe("ra2");
            });
        }
        // Even underneath an actual declared scenario directory, a nested
        // archive or rules file does not substitute for a root archive/rules.
        for (const [files, nestedFiles] of [
            [loose, ["MapsMO/Standard/expandmo99.mix"]],
            [[...expansion, "rulesmo.ini"], ["MapsMO/Standard/artmo.ini", "MapsMO/Standard/Authored.map"]],
        ]) {
            await withEngine("ra2", async () => {
                const f = fixture("ra2", files, { nestedFiles });
                await f.run();
                expect(f.mounts).toEqual([{ profile: "ra2", engine: EngineType.RedAlert2 }]);
                expect(f.g.profile).toBe("ra2");
            });
        }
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

    test("a failure after actual VFS initialization does not return a selection; the next successful mount uses the prior profile", async () => {
        // Isolate the real static VFS initialization from tests sharing this
        // Bun process. The original resource collection instances are untouched.
        const e = Engine as any;
        const lazyKeys = ["iniFiles", "palettes", "images", "voxels", "voxelAnims", "tileData", "sounds"];
        const asyncKeys = ["themes", "taunts"];
        const keys = ["activeEngine", "activeProfile", "rfs", "vfs", "iniSourceLoader", "matchContentEpoch",
            "matchContentPromise", "preparedVfsGeneration", ...lazyKeys, ...asyncKeys];
        const old = Object.fromEntries(keys.map(key => [key, e[key]]));
        const logger = { info() {}, warn() {}, error() {} };
        try {
            for (const key of lazyKeys) e[key] = new LazyResourceCollection(() => { throw new Error("No real assets expected"); });
            for (const key of asyncKeys) e[key] = new LazyAsyncResourceCollection(() => { throw new Error("No real assets expected"); });
            e.rfs = undefined;
            Engine.setActiveEngine(EngineType.RedAlert2);
            const firstVfs = await Engine.initVfs(undefined, logger, GAME_PROFILES.ra2);
            const files = [...combined];
            const f = fixture("ra2", files);
            let failAfterVfs = true;
            const initializedVfs: unknown[] = [];
            f.g.loadResources = async () => {
                f.mounts.push({ profile: f.g.profile, engine: Engine.getActiveEngine() });
                initializedVfs.push(await Engine.initVfs(undefined, logger, GAME_PROFILES[f.g.profile as GameProfileId]));
                if (failAfterVfs) throw new Error("resource mount failed after VFS init");
            };
            await expect(f.run()).rejects.toThrow("resource mount failed after VFS init");
            expect(f.mounts).toEqual([{ profile: "mental-omega", engine: EngineType.YurisRevenge }]);
            expect(f.g.profile).toBe("ra2");
            expect(Engine.getActiveEngine()).toBe(EngineType.RedAlert2);
            // Resource-state rollback is not claimed: the failed VFS exists,
            // but the resource load did not resolve and nothing is published.
            expect(Engine.getActiveProfile().id).toBe("mental-omega");
            expect(Engine.vfs).toBe(initializedVfs[0]);
            expect(Engine.vfs).not.toBe(firstVfs);
            // A later valid stock install starts from the prior selection
            // and reconstructs matching VFS state rather than using the failed one.
            files.splice(0, files.length, ...base);
            failAfterVfs = false;
            await f.run();
            expect(f.mounts).toEqual([
                { profile: "mental-omega", engine: EngineType.YurisRevenge },
                { profile: "ra2", engine: EngineType.RedAlert2 },
            ]);
            expect(f.g.profile).toBe("ra2");
            expect(Engine.getActiveProfile().id).toBe("ra2");
            expect(Engine.vfs).toBe(initializedVfs[1]);
            expect(initializedVfs[1]).not.toBe(initializedVfs[0]);
        }
        finally { Object.assign(e, old); }
    });
});
