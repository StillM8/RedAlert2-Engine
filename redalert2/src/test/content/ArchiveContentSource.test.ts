import { describe, expect, test } from "bun:test";
import sevenZipFactory from "7z-wasm";
import { extractArchiveContentSource } from "@/content/ArchiveContentSource";
import type { ArchiveModuleFactoryOptions, ArchiveWasmModule } from "@/content/ArchiveContentSource";
import { detectContentProfile } from "@/engine/GameProfile";
import type { ContentImportSource } from "@/content/PlatformContentProvider";

import { zipBytes } from "./zipFixture";

const encoder = new TextEncoder();
const wasmBinaryPromise = Bun.file(new URL("../../../public/7zz.wasm", import.meta.url)).arrayBuffer();

interface ArchiveFixture {
    name: string;
    entries: Record<string, string | Uint8Array>;
}

interface MutableSource extends ContentImportSource {
    disposeCount: number;
}

function sourceFromFixtures(fixtures: readonly ArchiveFixture[]): MutableSource {
    const archives = fixtures.map((fixture) => ({
        name: fixture.name,
        bytes: zipBytes(fixture.entries),
    }));
    const byPath = new Map(archives.map((archive) => [archive.name, archive.bytes]));
    const source: MutableSource = {
        kind: "archives",
        name: archives.length === 1 ? archives[0].name : "imported-content",
        files: archives.map((archive) => ({ path: archive.name, size: archive.bytes.byteLength })),
        async readFile(path: string): Promise<ReadableStream<Uint8Array>> {
            const bytes = byPath.get(path);
            if (!bytes) {
                throw new Error(`Missing fixture archive: ${path}`);
            }
            return new ReadableStream<Uint8Array>({
                start(controller) {
                    controller.enqueue(bytes);
                    controller.close();
                },
            });
        },
        dispose(): void {
            source.disposeCount++;
        },
        disposeCount: 0,
    };
    return source;
}

function sourceFromBytes(name: string, bytes: Uint8Array): MutableSource {
    const source: MutableSource = {
        kind: "archives",
        name,
        files: [{ path: name, size: bytes.byteLength }],
        readFile: async () => new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(bytes);
                controller.close();
            },
        }),
        dispose(): void {
            source.disposeCount++;
        },
        disposeCount: 0,
    };
    return source;
}

async function createRealModule(options: ArchiveModuleFactoryOptions): Promise<ArchiveWasmModule> {
    const wasmBinary = await wasmBinaryPromise;
    return sevenZipFactory({
        ...options,
        wasmBinary,
    }) as unknown as Promise<ArchiveWasmModule>;
}

async function extract(
    fixtures: readonly ArchiveFixture[],
    onProgress?: (text: string) => void,
): Promise<{ source: MutableSource; result: ContentImportSource; moduleDisposeCount: () => number }> {
    const source = sourceFromFixtures(fixtures);
    let moduleDisposeCount = 0;
    const result = await extractArchiveContentSource(source, onProgress, {
        createModule: async (options) => {
            const module = await createRealModule(options);
            const originalDispose = module.dispose;
            module.dispose = () => {
                moduleDisposeCount++;
                originalDispose?.();
            };
            return module;
        },
    });
    return { source, result, moduleDisposeCount: () => moduleDisposeCount };
}

async function sourceText(source: ContentImportSource, path: string): Promise<string> {
    return new Response(await source.readFile(path)).text();
}

describe("browser archive content extraction", () => {
    test("rejects traversal entries before extraction and disposes the source", async () => {
        const source = sourceFromFixtures([{
            name: "unsafe.zip",
            entries: {
                "../outside.txt": "outside",
                "safe.txt": "safe",
            },
        }]);
        let moduleDisposeCount = 0;
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: async (options) => {
                const module = await createRealModule(options);
                module.dispose = () => {
                    moduleDisposeCount++;
                };
                return module;
            },
        })).rejects.toMatchObject({ name: "InvalidArchiveError" });
        expect(source.disposeCount).toBe(1);
        expect(moduleDisposeCount).toBe(1);
    });

    test("rejects absolute archive paths", async () => {
        const source = sourceFromFixtures([{
            name: "absolute.zip",
            entries: { "/outside.txt": "outside" },
        }]);
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: createRealModule,
        })).rejects.toMatchObject({ name: "InvalidArchiveError" });
        expect(source.disposeCount).toBe(1);
    });

    test("does not strip a root when archive entries are mixed", async () => {
        const { result, source } = await extract([{
            name: "mixed.zip",
            entries: {
                "root/file.txt": "file",
                "other.txt": "other",
            },
        }]);
        try {
            expect(result.files.map((file) => file.path)).toEqual(["other.txt", "root/file.txt"]);
        }
        finally {
            result.dispose();
            expect(source.disposeCount).toBe(1);
        }
    });

    test("strips one common root, preserves nested paths, and detects Mental Omega", async () => {
        const progress: string[] = [];
        const { result, source, moduleDisposeCount } = await extract([{
            name: "MentalOmega.zip",
            entries: {
                "MentalOmega/rulesmo.ini": "[Rules]\n",
                "MentalOmega/artmo.ini": "[Art]\n",
                "MentalOmega/nested/expandmo95.mix": "mix",
            },
        }], (text) => progress.push(text));
        try {
            expect(result.files.map((file) => file.path)).toEqual([
                "nested/expandmo95.mix",
                "rulesmo.ini",
                "artmo.ini",
            ].sort());
            expect(await sourceText(result, "nested/expandmo95.mix")).toBe("mix");
            expect(detectContentProfile(result.files.map((file) => file.path))).toBe("mental-omega");
            expect(progress.some((text) => text.includes("Extracting archive 1/1"))).toBe(true);
            expect(moduleDisposeCount()).toBe(1);
        }
        finally {
            result.dispose();
            expect(source.disposeCount).toBe(1);
        }
    });

    test("merges multiple archives without flattening nested files", async () => {
        const { result, source } = await extract([
            { name: "base.zip", entries: { "base/rulesmo.ini": "rules" } },
            { name: "extras.zip", entries: { "extras/mapsmo/example.map": "map" } },
        ]);
        try {
            expect(result.files.map((file) => file.path)).toEqual(["mapsmo/example.map", "rulesmo.ini"]);
            expect(await sourceText(result, "mapsmo/example.map")).toBe("map");
        }
        finally {
            result.dispose();
            expect(source.disposeCount).toBe(1);
        }
    });

    test("rejects deterministic case-insensitive collisions across archives", async () => {
        const source = sourceFromFixtures([
            { name: "a.zip", entries: { "rulesmo.ini": "first" } },
            { name: "b.zip", entries: { "RULESMO.INI": "second" } },
        ]);
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: createRealModule,
        })).rejects.toThrow(/collision/i);
        expect(source.disposeCount).toBe(1);
    });

    test("rejects duplicate game-relative files from differently wrapped ZIPs", async () => {
        const source = sourceFromFixtures([
            { name: "a.zip", entries: { "Release/INI/Rules.ini": "first" } },
            { name: "b.zip", entries: { "Update/ini/RULES.ini": "second" } },
        ]);
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: createRealModule,
        })).rejects.toThrow(/collision.*ini\/RULES.ini.*a\.zip.*b\.zip/i);
        expect(source.disposeCount).toBe(1);
    });

    test("rejects a file and directory at the same unwrapped game path", async () => {
        const source = sourceFromFixtures([
            { name: "a.zip", entries: { "Release/INI": "file" } },
            { name: "b.zip", entries: { "Update/ini/extra.ini": "nested" } },
        ]);
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: createRealModule,
        })).rejects.toThrow(/collision.*INI.*a\.zip.*directory.*b\.zip/i);
        expect(source.disposeCount).toBe(1);
    });

    test("does not confuse a stripped wrapper with a later authored directory", async () => {
        const { result } = await extract([
            { name: "a.zip", entries: { "Release/rules.ini": "at root" } },
            { name: "b.zip", entries: { "Release/rules.ini": "nested", "extra.ini": "at root too" } },
        ]);
        try {
            expect(result.files.map((f) => f.path)).toEqual(["extra.ini", "Release/rules.ini", "rules.ini"]);
            expect(await sourceText(result, "rules.ini")).toBe("at root");
            expect(await sourceText(result, "Release/rules.ini")).toBe("nested");
        } finally {
            result.dispose();
        }
    });

    test("rejects extraction failures and cleans temporary files", async () => {
        const bytes = zipBytes({ "bad.txt": "hello" });
        bytes[30 + "bad.txt".length] ^= 1;
        const source = sourceFromBytes("corrupt.zip", bytes);
        await expect(extractArchiveContentSource(source, undefined, {
            createModule: createRealModule,
        })).rejects.toMatchObject({ name: "ArchiveExtractionError" });
        expect(source.disposeCount).toBe(1);
    });

    test("rejects unsupported and invalid archives", async () => {
        const unsupported = sourceFromFixtures([{ name: "content.tar", entries: { "a.txt": "a" } }]);
        await expect(extractArchiveContentSource(unsupported, undefined, {
            createModule: createRealModule,
        })).rejects.toMatchObject({ name: "InvalidArchiveError" });
        expect(unsupported.disposeCount).toBe(1);

        let invalidDisposeCount = 0;
        const invalidSource: ContentImportSource = {
            kind: "archives",
            name: "content.zip",
            files: [{ path: "content.zip", size: 3 }],
            readFile: async () => new ReadableStream<Uint8Array>({
                start(controller) {
                    controller.enqueue(encoder.encode("bad"));
                    controller.close();
                },
            }),
            dispose: () => {
                invalidDisposeCount++;
            },
        };
        await expect(extractArchiveContentSource(invalidSource, undefined, {
            createModule: createRealModule,
        })).rejects.toMatchObject({ name: "InvalidArchiveError" });
        expect(invalidDisposeCount).toBe(1);
    });
});
