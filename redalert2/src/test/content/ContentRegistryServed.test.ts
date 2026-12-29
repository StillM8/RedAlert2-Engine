import { HttpDirectory } from "@/data/vfs/HttpDirectory";
import { RealFileSystem } from "@/data/vfs/RealFileSystem";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { describe, expect, test } from "bun:test";
import {
    ACTIVE_CONTENT_STORAGE_KEY,
    ContentRegistry,
    type ContentSelectionStorage,
} from "@/content/ContentRegistry";

const baseUrl = "https://owned-content.test/retail";
const ra2 = ["ra2.mix", "language.mix", "multi.mix"];
const yr = [...ra2, "ra2md.mix", "langmd.mix", "multimd.mix"];
const omega = [...yr, "expandmo99.mix", "INI/MentalOmegaMaps.ini", "MapsMO/Standard/Fixture.map"];
const location = (query = "") => ({ href: `https://fixture.test/index.html${query}` }) as Location;

interface FixtureFile {
    kind: "file";
    getFile(): Promise<Blob>;
}
interface FixtureDirectory {
    kind: "directory";
    entries(): AsyncIterable<[string, FixtureHandle]>;
    getDirectoryHandle(name: string): Promise<FixtureDirectory>;
    getFileHandle(name: string): Promise<FixtureFile>;
}
type FixtureHandle = FixtureFile | FixtureDirectory;

function file(text: string): FixtureFile {
    return { kind: "file", getFile: async () => new Blob([text]) };
}

function directory(entries: Record<string, FixtureHandle>): FixtureDirectory {
    return {
        kind: "directory",
        async *entries() { yield* Object.entries(entries); },
        async getDirectoryHandle(name: string) {
            const entry = entries[name];
            if (entry?.kind !== "directory") throw new Error("NotFoundError");
            return entry;
        },
        async getFileHandle(name: string) {
            const entry = entries[name];
            if (entry?.kind !== "file") throw new Error("NotFoundError");
            return entry;
        },
    };
}

function importedMod(id: string, runtime?: string, base?: "ra2" | "yr", pending = false) {
    return directory({
        ".ra2-content.json": file(JSON.stringify({ schemaVersion: 1, name: id, id, runtimeProfile: runtime, baseProfile: base })),
        ...(pending ? { ".ra2-importing": file("") } : {}),
    });
}

function localRoot(files: readonly string[] = []) {
    return directory({
        ...Object.fromEntries(files.map(name => [name, file("")])),
        mods: directory({
            "ra2-fixture": importedMod("ra2-fixture", "ra2", "ra2"),
            "yr-fixture": importedMod("yr-fixture", "yr", "yr"),
            "mo-fixture": importedMod("mo-fixture", "mental-omega", "yr"),
            "wrong-base": importedMod("wrong-base", "yr", "ra2"),
            "base-only": importedMod("base-only", undefined, "yr"),
            "pending": importedMod("pending", "ra2", "ra2", true),
            "unknown-runtime": importedMod("unknown-runtime", "third-party-native-runtime", "ra2"),
            "missing-profile": importedMod("missing-profile"),
            "stale-schema": directory({ ".ra2-content.json": file(JSON.stringify({schemaVersion: 99, id:"stale-schema", name:"Future package", runtimeProfile:"yr"})) }),
            "wrong-id": directory({ ".ra2-content.json": file(JSON.stringify({schemaVersion: 1, id:"different-id", name:"Moved package", runtimeProfile:"yr"})) }),
            "legacy-alias": directory({ ".ra2-content.json": file(JSON.stringify({schemaVersion: 1, id:"legacy-alias", name:"Legacy alias", baseProfile:"YR", profile:"YR", extensions:["Phobos","ARES"]})) }),
            "conflicting-alias": directory({ ".ra2-content.json": file(JSON.stringify({schemaVersion: 1, id:"conflicting-alias", name:"Conflict", runtimeProfile:"yr", profileId:"ra2"})) }),
            "bad-extension": directory({ ".ra2-content.json": file(JSON.stringify({schemaVersion: 1, id:"bad-extension", name:"Invalid extension", runtimeProfile:"yr", extensions:"not-array"})) }),
            "malformed-json": directory({ ".ra2-content.json": file("{") }),
            "no-completion-record": directory({ "modcd.ini":file("[General]") }),
        }),
    });
}

interface Fixture {
    values: Map<string, string>;
    storage: ContentSelectionStorage;
    urls: string[];
    assertFreshManifestQueries(): void;
    setManifest(value: unknown): void;
    setFailure(mode?: "offline" | "http-error" | "invalid-json"): void;
}

async function withFixture(
    options: { local?: readonly string[]; served?: unknown; cold?: boolean; noOpfs?: boolean; unreadableInventory?: boolean; prestored?: string },
    run: (fixture: Fixture) => Promise<void>,
) {
    const globals = ["navigator", "window", "fetch"] as const;
    const previous = globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
    const urls: string[] = [];
    const cacheModes: (RequestCache | undefined)[] = [];
    let manifest = options.served;
    let failure: "offline" | "http-error" | "invalid-json" | undefined;
    const values = new Map<string, string>();
    if (options.prestored) values.set(ACTIVE_CONTENT_STORAGE_KEY, options.prestored);
    const storage = {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
    };
    const root = localRoot(options.local);
    if (options.unreadableInventory) {
        root.entries = async function* () { throw new Error("Permission denied"); };
    }
    Object.defineProperty(globalThis, "navigator", { configurable: true,
        value: options.noOpfs ? {} : { storage: { getDirectory: async () => root } },
    });
    Object.defineProperty(globalThis, "window", { configurable: true, value: {
        location: location(),
        __ra2debug: options.cold ? {} : { config: { gameResHttpBaseUrl: `${baseUrl}/` } },
    } });
    Object.defineProperty(globalThis, "fetch", { configurable: true, writable: true, value: async (url: string, init?: RequestInit) => {
        urls.push(url);
        cacheModes.push(init?.cache);
        if (url === "/config.ini") {
            return new Response(`[General]\ngameResHttpBaseUrl=${baseUrl}/\n`);
        }
        if (url !== `${baseUrl}/manifest.json`) throw new Error(`Unexpected fixture URL: ${url}`);
        if (failure === "offline") throw new TypeError("fetch failed");
        if (failure === "http-error") return new Response("not found", { status: 404 });
        if (failure === "invalid-json") return new Response("{", { status: 200 });
        return new Response(JSON.stringify(manifest));
    } });
    try {
        await run({ values, storage, urls,
            assertFreshManifestQueries: () => expect(cacheModes).toEqual(urls.map(() => "no-store")),
            setManifest: value => { manifest = value; },
            setFailure: mode => { failure = mode; },
        });
    }
    finally {
        globals.forEach((key, i) => {
            if (previous[i]) Object.defineProperty(globalThis, key, previous[i]!);
            else Reflect.deleteProperty(globalThis, key);
        });
    }
}

function lookup(library: Awaited<ReturnType<ContentRegistry["listLibrary"]>>, id: string) {
    return library.find(item => item.id === id);
}

describe("HTTP-backed bases and imported mod selection", () => {
    test("a complete served RA2 makes only the matching local mod ready and persists it", async () => {
        await withFixture({ served: { files: ra2.map(name => name.toUpperCase()) } }, async ({ storage, values, urls, assertFreshManifestQueries }) => {
            const registry = new ContentRegistry();
            const library = await registry.listLibrary();
            expect(lookup(library, "builtin:ra2")).toMatchObject({ installed: true, status: "ready" });
            expect(lookup(library, "builtin:yr")).toMatchObject({ installed: false, status: "needs-base" });
            expect(lookup(library, "builtin:mental-omega")).toBeUndefined();
            expect(lookup(library, "mod:ra2-fixture")).toMatchObject({ installed: true, status: "ready", profileId: "ra2" });
            for (const id of ["yr-fixture", "mo-fixture", "base-only"]) {
                expect(lookup(library, `mod:${id}`)).toMatchObject({ status: "needs-base", baseProfile: "yr" });
            }
            expect(lookup(library, "mod:wrong-base")).toMatchObject({ status: "unknown", metadataIssue: "base-mismatch" });
            expect(lookup(library, "mod:pending")).toBeUndefined();
            await expect(registry.resolveSelection({ location: location("?content=mod:ra2-fixture"), storage }))
                .resolves.toMatchObject({ id: "mod:ra2-fixture", kind: "mod", profileId: "ra2" });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:ra2-fixture");
            await expect(new ContentRegistry().resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "mod:ra2-fixture", profileId: "ra2" });
            // An unsupported explicit request must not overwrite a good
            // persisted selection or allow a mod to manufacture a YR base.
            await expect(registry.resolveSelection({ location: location("?content=mod:wrong-base"), storage }))
                .resolves.toMatchObject({ id: "mod:ra2-fixture", rejectedPackage: { modId: "wrong-base", issue: "base-mismatch" } });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:ra2-fixture");
            expect(urls).toEqual(Array(4).fill(`${baseUrl}/manifest.json`));
            assertFreshManifestQueries();
        });
    });

    test("a complete served YR registers both bases without promoting plain YR to MO", async () => {
        await withFixture({ served: { files: yr } }, async ({ storage, values }) => {
            const registry = new ContentRegistry();
            const library = await registry.listLibrary();
            expect(lookup(library, "builtin:ra2")?.status).toBe("ready");
            expect(lookup(library, "builtin:yr")?.status).toBe("ready");
            expect(lookup(library, "builtin:mental-omega")).toBeUndefined();
            expect(lookup(library, "mod:yr-fixture")).toMatchObject({ status: "ready", profileId: "yr" });
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });
            await expect(registry.resolveSelection({ location: location("?content=mod:base-only"), storage }))
                .resolves.toMatchObject({ id: "mod:base-only", profileId: "yr" });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:base-only");
            await expect(registry.resolveSelection({ location: location("?content=mod:mo-fixture"), storage }))
                .resolves.toMatchObject({ id: "mod:mo-fixture", profileId: "mental-omega" });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:mo-fixture");
        });
    });

    test("a complete served Mental Omega appears as a builtin and the automatic profile", async () => {
        await withFixture({ served: { files: omega } }, async ({ storage }) => {
            const registry = new ContentRegistry();
            expect(lookup(await registry.listLibrary(), "builtin:mental-omega"))
                .toMatchObject({ status: "ready", installed: true, baseProfile: "yr", extensions: ["ares"] });
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:mental-omega", kind: "builtin" });
            await expect(registry.resolveSelection({ location: location("?content=builtin:yr"), storage }))
                .resolves.toMatchObject({ id: "builtin:yr", kind: "builtin" });
        });
    });

    test("cold splash resolution reads the configuration before the debug config is loaded", async () => {
        await withFixture({ served: { files: ra2 }, cold: true, prestored: "mod:ra2-fixture" }, async ({ storage, values, urls }) => {
            await expect(new ContentRegistry().resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "mod:ra2-fixture", profileId: "ra2" });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:ra2-fixture");
            expect(urls).toEqual(["/config.ini", `${baseUrl}/manifest.json`]);
        });
    });

    test("a partial served expansion cannot combine with a separate local base or promote the runtime", async () => {
        await withFixture({ local: ra2, served: { files: ["ra2md.mix", "langmd.mix", "multimd.mix", "expandmo99.mix"] }, prestored: "mod:yr-fixture" }, async ({ storage, values, urls }) => {
            const registry = new ContentRegistry();
            await expect(registry.resolveSelection({ location: location("?content=mod:yr-fixture"), storage }))
                .resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            expect(urls).toEqual([`${baseUrl}/manifest.json`]);
            const library = await registry.listLibrary();
            expect(lookup(library, "builtin:ra2")?.status).toBe("ready");
            expect(lookup(library, "builtin:yr")?.status).toBe("needs-base");
            expect(lookup(library, "builtin:mental-omega")).toBeUndefined();
            expect(lookup(library, "mod:yr-fixture")?.status).toBe("needs-base");
        });
    });

    test("a mod-only served signature cannot replace a complete installed local YR", async () => {
        await withFixture({ local: yr, served: { files: ["expandmo99.mix"] } }, async ({ storage }) => {
            const registry = new ContentRegistry();
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });
            expect(lookup(await registry.listLibrary(), "builtin:mental-omega")).toBeUndefined();
        });
    });

    test("a readable mod directory still requires a proven base when root enumeration fails", async () => {
        await withFixture({ unreadableInventory: true, served: { files: [] }, prestored: "mod:ra2-fixture" }, async ({ storage, values, setManifest }) => {
            const registry = new ContentRegistry();
            expect(lookup(await registry.listLibrary(), "mod:ra2-fixture")?.status).toBe("needs-base");
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:ra2", kind: "builtin" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            setManifest({ files: ra2 });
            await expect(registry.resolveSelection({ location: location("?content=mod:ra2-fixture"), storage }))
                .resolves.toMatchObject({ id: "mod:ra2-fixture", kind: "mod" });
        });
    });

    test("nested archive names, corrupt manifest entries, empty data and signatures alone never establish a base", async () => {
        const insufficient: unknown[] = [
            { files: yr.map(name => `unrelated/${name}`) },
            { files: ["rulesmo.ini", "artmo.ini", "expandmo99.mix"] },
            { files: [...yr, null] }, { files: [...yr, "../escape"] },
            { files: [...yr, "C:/unsafe"] }, { files: [...yr, { name: "archive.mix" }] },
            { files: [] }, { files: "ra2.mix" }, {}, null,
        ];
        await withFixture({ }, async ({ storage, setManifest, values }) => {
            const registry = new ContentRegistry();
            for (const manifest of insufficient) {
                setManifest(manifest);
                const library = await registry.listLibrary();
                expect(lookup(library, "builtin:ra2")?.status).toBe("needs-base");
                expect(lookup(library, "builtin:yr")?.status).toBe("needs-base");
                expect(lookup(library, "builtin:mental-omega")).toBeUndefined();
                values.set(ACTIVE_CONTENT_STORAGE_KEY, "mod:yr-fixture");
                await expect(registry.resolveSelection({ location: location("?content=builtin:mental-omega"), storage }))
                    .resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
                expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            }
        });
    });

    test("local fallback is usable when a previously complete served source disappears", async () => {
        await withFixture({ local: ra2, served: { files: yr } }, async ({ storage, setFailure, values, setManifest }) => {
            const registry = new ContentRegistry();
            await expect(registry.resolveSelection({ location: location("?content=mod:yr-fixture"), storage }))
                .resolves.toMatchObject({ id: "mod:yr-fixture" });
            for (const failure of ["offline", "http-error", "invalid-json"] as const) {
                setFailure(failure);
                const library = await registry.listLibrary();
                expect(lookup(library, "mod:ra2-fixture")?.status).toBe("ready");
                expect(lookup(library, "mod:yr-fixture")?.status).toBe("needs-base");
            }
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:ra2" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            setFailure(undefined);
            setManifest({ files: yr });
            expect(lookup(await registry.listLibrary(), "mod:yr-fixture")?.status).toBe("ready");
        });
    });

    test("served files do not imply installed mods when the private directory is unavailable", async () => {
        await withFixture({ noOpfs: true, served: { files: ra2 }, prestored: "mod:ra2-fixture" }, async ({ storage, values }) => {
            const registry = new ContentRegistry();
            expect(lookup(await registry.listLibrary(), "builtin:ra2")?.status).toBe("ready");
            await expect(registry.resolveSelection({ location: location(), storage }))
                .resolves.toMatchObject({ id: "builtin:ra2", kind: "builtin" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
        });
    });
});

test("unknown or missing declared runtime never mounts as ordinary RA2", async () => {
    await withFixture({ served: { files: yr } }, async ({ storage, values }) => {
        const registry = new ContentRegistry();
        const library = await registry.listLibrary();
        for (const mod of ["unknown-runtime", "missing-profile"]) {
            expect(lookup(library, `mod:${mod}`)).toMatchObject({ status: "unknown", metadataIssue: mod === "unknown-runtime" ? "invalid-runtime" : "missing-profile" });
            expect(lookup(library, `mod:${mod}`)?.profileId).toBeUndefined();
            values.set(ACTIVE_CONTENT_STORAGE_KEY, `mod:${mod}`);
            await expect(registry.resolveSelection({ location: location(`?content=mod:${mod}`), storage }))
                .resolves.toMatchObject({ id: "builtin:yr", kind: "builtin", rejectedPackage: { modId: mod } });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
        }
    });
});

test("schema, identity and aliases are validated before restoring an installed package; previews do not consume rejection", async () => {
    await withFixture({ served: { files: yr } }, async ({ storage, values }) => {
        const registry = new ContentRegistry();
        const library = await registry.listLibrary();
        expect(lookup(library, "mod:legacy-alias")).toMatchObject({status:"ready", profileId:"yr", baseProfile:"yr", extensions:["phobos","ares"]});
        for (const [mod, issue] of [
            ["stale-schema", "unsupported-schema"], ["wrong-id", "id-mismatch"],
            ["conflicting-alias", "conflicting-runtime"], ["bad-extension", "invalid-extensions"],
            ["malformed-json", "invalid-record"],
        ]) {
            expect(lookup(library, `mod:${mod}`)).toMatchObject({status:"unknown", metadataIssue:issue});
            values.set(ACTIVE_CONTENT_STORAGE_KEY, `mod:${mod}`);
            await expect(registry.resolveSelection({location:location(), storage, persist:false}))
                .resolves.toMatchObject({kind:"builtin", rejectedPackage:{modId:mod, issue}});
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe(`mod:${mod}`);
            await expect(registry.resolveSelection({location:location(), storage}))
                .resolves.toMatchObject({kind:"builtin", rejectedPackage:{modId:mod, issue}});
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
        }
        await expect(registry.resolveSelection({location:location("?content=mod:legacy-alias"), storage}))
            .resolves.toMatchObject({id:"mod:legacy-alias", profileId:"yr",
                packageProfile:{baseProfile:"yr",runtimeProfile:"yr",extensions:["phobos","ares"]}});
    });
});

test("an existing incomplete package cannot be selected using its SDK display manifest", async () => {
    await withFixture({served:{files:yr}}, async ({storage}) => {
        const registry=new ContentRegistry();
        const library=await registry.listLibrary();
        for (const mod of ["pending","no-completion-record"]) {
            expect(lookup(library,`mod:${mod}`)).toBeUndefined();
            await expect(registry.resolveSelection({location:location(`?content=mod:${mod}`),storage}))
                .resolves.toMatchObject({kind:"builtin",rejectedPackage:{modId:mod,issue:"invalid-record"}});
        }
    });
});
// Independent review of the actual registry and HTTP VFS path, no network.
// Windows-equivalent duplicate root archive names are valid syntax but
// ambiguous in the runtime's existing exact-key resolver.
const duplicated = [...ra2,"RA2.MIX"];
test("ambiguous served required root must not claim served-only base ready",async()=>{
    await withFixture({served:{files:duplicated}},async ({urls})=>{
        const registry=new ContentRegistry(),library=await registry.listLibrary();
        const served=new HttpDirectory(baseUrl,duplicated);
        const rfs=new RealFileSystem();rfs.addHttpDirectory(served);
        expect(served.has("ra2.mix")).toBe(false);
        await expect(rfs.openFile("ra2.mix")).rejects.toThrow();
        const item=lookup(library,"builtin:ra2");
        expect(urls).toEqual([baseUrl+"/manifest.json"]);
        expect(item).toMatchObject({installed:false,status:"needs-base"});
    });
});
test("complete local base still wins over an ambiguous served entry",async()=>{
    await withFixture({local:ra2,served:{files:duplicated}},async ({urls})=>{
        const registry=new ContentRegistry(),library=await registry.listLibrary();
        expect(lookup(library,"mod:ra2-fixture")).toMatchObject({status:"ready",profileId:"ra2"});
        const served=new HttpDirectory(baseUrl,duplicated);
        const rfs=new RealFileSystem();rfs.addHttpDirectory(served);
        // Small in-memory marker only; exercise actual RFS precedence.
        rfs.addDirectory({getEntries:()=>["ra2.mix"],openFile:async()=>VirtualFile.fromBytes(Uint8Array.of(77),"ra2.mix")} as any);
        const opened=await rfs.openFile("ra2.mix");
        expect([...opened.getBytes()]).toEqual([77]);
        const layers=await rfs.openFilesFromLayers("ra2.mix");
        expect(layers).toHaveLength(1);expect([...layers[0].file.getBytes()]).toEqual([77]);
        expect(urls).toEqual([baseUrl+"/manifest.json"]);
    });
});
