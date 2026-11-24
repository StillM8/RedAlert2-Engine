import { describe, expect, test } from "bun:test";
import { copyProfileLooseMapFiles, copyProfileLooseResourceFiles } from "@/engine/gameRes/GameResImporter";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";

type TestEntry = TestDirectory | TestFile;

class TestFile {
    readonly kind = "file";
    readonly name: string;
    bytes: Uint8Array;

    constructor(name: string, contents: string | Uint8Array) {
        this.name = name;
        this.bytes = typeof contents === "string" ? new TextEncoder().encode(contents) : contents;
    }

    async getFile(): Promise<File> {
        return new File([this.bytes], this.name);
    }

    async createWritable() {
        let pending = new Uint8Array();
        return {
            write: async (data: string | Uint8Array) => {
                pending = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
            },
            close: async () => { this.bytes = pending; },
            abort: async () => { pending = new Uint8Array(); },
        };
    }
}

class TestDirectory {
    readonly kind = "directory";
    readonly name: string;
    readonly children = new Map<string, TestEntry>();

    constructor(name: string) {
        this.name = name;
    }

    addDirectory(name: string): TestDirectory {
        const child = new TestDirectory(name);
        this.children.set(name, child);
        return child;
    }

    addFile(name: string, contents: string): TestFile {
        const child = new TestFile(name, contents);
        this.children.set(name, child);
        return child;
    }

    async *entries(): AsyncIterableIterator<[string, FileSystemHandle]> {
        for (const [name, child] of this.children) {
            yield [name, child as unknown as FileSystemHandle];
        }
    }

    async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<TestDirectory> {
        const found = this.children.get(name);
        if (found instanceof TestDirectory) return found;
        if (found || !options?.create) throw Object.assign(new Error(`Missing directory: ${name}`), { name: "NotFoundError" });
        return this.addDirectory(name);
    }

    async getFileHandle(name: string, options?: { create?: boolean }): Promise<TestFile> {
        const found = this.children.get(name);
        if (found instanceof TestFile) return found;
        if (found || !options?.create) throw Object.assign(new Error(`Missing file: ${name}`), { name: "NotFoundError" });
        return this.addFile(name, "");
    }

    async removeEntry(name: string): Promise<void> {
        this.children.delete(name);
    }
}

async function readText(root: RealFileSystemDir, path: string): Promise<string> {
    return (await root.openFile(path)).readAsString();
}

describe("Game resource import profile loose files", () => {
    test("copies known MO catalogs with case-insensitive paths and skips absent optional files", async () => {
        const source = new TestDirectory("source");
        const ini = source.addDirectory("ini");
        ini.addFile("mentalomegamaps.ini", "[Maps]\n1=MO_Map");
        const target = new TestDirectory("target");
        const progress: string[] = [];

        const copied = await copyProfileLooseResourceFiles(
            "mental-omega",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
            (text) => { if (text) progress.push(text); },
        );

        expect(copied).toEqual(["ini/mentalomegamaps.ini"]);
        expect(await readText(new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle), copied[0]!))
            .toBe("[Maps]\n1=MO_Map");
        expect(progress).toEqual(["Importing INI/MentalOmegaMaps.ini..."]);
    });

    test("does not copy MO-only support files for vanilla profiles", async () => {
        const source = new TestDirectory("source");
        const ini = source.addDirectory("INI");
        ini.addFile("MentalOmegaMaps.ini", "[Maps]");
        const target = new TestDirectory("target");

        await expect(copyProfileLooseResourceFiles(
            "yr",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
        )).resolves.toEqual([]);
        expect(target.children.size).toBe(0);
    });

    test("copies loose MO scenarios into normalized paths but skips preview images", async () => {
        const source = new TestDirectory("source");
        const maps = source.addDirectory("MapsMO");
        const standard = maps.addDirectory("Standard");
        standard.addFile("ActionReaction.MAP", "scenario bytes");
        standard.addFile("ActionReaction.PNG", "preview bytes");
        const target = new TestDirectory("target");
        const progress: string[] = [];

        const copied = await copyProfileLooseMapFiles(
            "mental-omega",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
            (text) => { if (text) progress.push(text); },
        );

        expect(copied).toEqual(["mapsmo/standard/actionreaction.map"]);
        expect(await readText(new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle), copied[0]!))
            .toBe("scenario bytes");
        expect(progress).toEqual(["Importing mapsmo/standard/actionreaction.map..."]);
        expect(await new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle).containsEntry("mapsmo/standard/actionreaction.png"))
            .toBe(false);
    });

    test("does not copy profile-specific maps for vanilla game installs", async () => {
        const source = new TestDirectory("source");
        source.addDirectory("MapsMO").addDirectory("Standard").addFile("ActionReaction.map", "scenario bytes");
        const target = new TestDirectory("target");

        await expect(copyProfileLooseMapFiles(
            "yr",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
        )).resolves.toEqual([]);
        expect(target.children.size).toBe(0);
    });
});
