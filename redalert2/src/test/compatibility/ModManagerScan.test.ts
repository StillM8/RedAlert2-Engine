import { describe, expect, test } from 'bun:test';
import { ModManager } from '@/gui/screen/mainMenu/modSel/ModManager';

interface FakeDirectory {
    files: Map<string, string>;
    getEntries(): AsyncIterable<string>;
    getDirectory(name: string, create: boolean): Promise<FakeDirectory>;
    containsEntry(name: string): Promise<boolean>;
    getRawFile(name: string): Promise<{ text(): Promise<string> }>;
}

function fakeDir(files: Record<string, string>): FakeDirectory {
    const dir: FakeDirectory = {
        files: new Map(Object.entries(files)),
        async *getEntries() { yield* this.files.keys(); },
        async getDirectory(name: string, create: boolean) {
            if (this.files.has(name) || create) {
                return fakeDir({});
            }
            throw new Error(`Directory ${name} not found`);
        },
        async containsEntry(name: string) {
            return this.files.has(name);
        },
        async getRawFile(name: string) {
            const contents = this.files.get(name);
            if (contents === undefined) {
                throw new Error(`File ${name} not found`);
            }
            return { text: async () => contents };
        },
    };
    return dir;
}

const locationStub = { href: "https://example.test/" } as Location;
const loaderStub = { loadText: async () => "" };

describe('ModManager.scanModCompatibility', () => {
    test('scans loose INIs when the mod directory exposes them', async () => {
        const modsRoot = fakeDir({
            "mo-mod": "",
        });
        const modDir = fakeDir({
            "rulesmo.ini": [
                "[ArmorTypes]",
                "0=MOIron",
                "[SomeUnit]",
                "Foundation=Custom",
                "Foundation.0=0,0",
                "[SomeSW]",
                "Type=GenericWarhead",
                "SW.Damage=500",
                "SW.Warhead=MOBlast",
                "",
            ].join("\n"),
            "artmo.ini": "[SomeAnim]\nCustomPalette=some.pal\n",
        });
        // Override getDirectory so the mod folder resolves to the mod INIs.
        (modsRoot as any).getDirectory = async (name: string) => {
            if (name === "mo-mod") {
                return modDir;
            }
            throw new Error("missing");
        };
        const manager = new ModManager(locationStub, modsRoot as any, loaderStub as any);
        const scan = await manager.scanModCompatibility("mo-mod");

        expect(scan.sources.sort()).toEqual(["artmo.ini", "rulesmo.ini"]);
        expect(scan.available).toBe(true);
        expect(scan.recursive).toBe(false);
        expect(scan.unreadSources).toEqual([]);
        const ids = scan.featureUsage.map((usage) => usage.featureId);
        expect(ids).toContain("ares.additional-armor-types");
        expect(ids).toContain("ares.custom-foundations");
        expect(ids).toContain("ares.custom-superweapons");
        expect(ids).toContain("ares.custom-animation-palettes");
        expect(scan.featureUsage.length).toBeGreaterThan(0);
    });

    test('returns an empty report for a missing mod', async () => {
        const modsRoot = fakeDir({});
        const manager = new ModManager(locationStub, modsRoot as any, loaderStub as any);
        const scan = await manager.scanModCompatibility("missing-mod");
        expect(scan.sources).toEqual([]);
        expect(scan.featureUsage).toEqual([]);
        expect(scan.available).toBe(false);
        expect(scan.inventoryIncomplete).toBe(true);
    });
});

describe("capability inventory for arbitrary mod packages", () => {
    test("finds nested and custom-named sources, reports evidence and native-file limitations", async () => {
        const reads: string[] = [];
        const files = {
            "Data/Units/custom.ini": "[InfantryTypes]\n0=Fixture\n[Fixture]\nGivesBounty=yes\nUnrecognized.Custom=not_for_diagnostics_4153\n",
            "RULESMD.INI": "[#include]\n1=Data/Units/custom.ini\n",
            "Empty.ini": "; No settings\n",
            "Engine/Addons/Unknown.DLL": "must never be read",
            "expandmd91.mix": "must never be read",
        };
        const dir = {
            async *getEntriesRecursive() { yield* Object.keys(files); },
            async *getEntries() { yield* Object.keys(files); },
            async containsEntry(name: string) { return name in files; },
            async getRawFile(name: keyof typeof files) {
                reads.push(name);
                const data = files[name];
                if (data === undefined) throw new Error("missing");
                return { size: data.length, text: async () => data };
            },
        };
        const mgr = new ModManager(locationStub, { getDirectory: async () => dir } as any, loaderStub);
        const result = await mgr.scanModCompatibility("arbitrary");
        expect(result.sources).toContain("Data/Units/custom.ini");
        expect(result.sources).toContain("Empty.ini");
        expect(result.sources).toContain("RULESMD.INI");
        expect(result.featureUsage.find(item => item.featureId === "ares.bounty")).toMatchObject({
            references: [{ source: "Data/Units/custom.ini", section: "Fixture", key: "GivesBounty", line: 4 }],
        });
        expect(result.recursive).toBe(true);
        expect(result.nativeFiles).toEqual(["Engine/Addons/Unknown.DLL"]);
        expect(result.archiveFiles).toEqual(["expandmd91.mix"]);
        expect(result.unclassifiedExamples).toContainEqual({source: "Data/Units/custom.ini", section: "Fixture", key: "Unrecognized.Custom", line: 5, occurrences: 1});
        expect(JSON.stringify(result)).not.toContain("not_for_diagnostics_4153");
        expect(result.featureUsage.find(item => item.featureId === "ares.bounty")?.references[0]).not.toHaveProperty("value");
        expect(reads.sort()).toEqual(["Data/Units/custom.ini", "Empty.ini", "RULESMD.INI"]);
    });
});

test("preserves failures, case collisions and split-file limits without opening archive/native data", async () => {
    const reads: string[] = [];
    const paths = [
        "Rules/Upper.ini", "Rules/UPPER.INI", "Denied.ini", "Oversize.ini", "Mega.ini.part000",
        "expansion.mix.part000", "expansion.mix.part001", "native.dll", "Rules/Good.ini",
    ];
    const dir = {
        async *getEntriesRecursive() { yield* paths; throw new Error("unavailable subtree"); },
        async *getEntries() { yield* paths; },
        async getRawFile(name: string) {
            reads.push(name);
            if (name === "Denied.ini") throw new Error("permission denied");
            if (name === "Oversize.ini") return { size: 8*1024*1024, text: async () => { throw new Error("must not read"); } };
            return { size: 0, text: async () => "; empty" };
        }
    };
    const mgr = new ModManager(locationStub, { getDirectory: async () => dir } as any, loaderStub);
    const scan = await mgr.scanModCompatibility("arbitrary");
    expect(scan.available).toBe(true);
    expect(scan.inventoryIncomplete).toBe(true);
    expect(scan.sources).toEqual(["Rules/Good.ini"]);
    expect(scan.nativeFiles).toEqual(["native.dll"]);
    expect(scan.archiveFiles).toEqual(["expansion.mix"]);
    expect(scan.unreadSources).toEqual([
        {path:"Denied.ini", reason:"unreadable"}, {path:"Mega.ini",reason:"limit"},
        {path:"Oversize.ini",reason:"limit"}, {path:"Rules/Upper.ini",reason:"ambiguous"}, {path:"Rules/UPPER.INI",reason:"ambiguous"},
    ]);
    expect(reads.sort()).toEqual(["Denied.ini", "Oversize.ini", "Rules/Good.ini"]);
});

test("obsolete scans stop before reading another file", async () => {
    const cancel = new AbortController();
    const reads: string[] = [];
    const dir = {
        async *getEntries() { yield* ["A.ini", "B.ini"]; },
        async getRawFile(name: string) {
            reads.push(name);
            return { text: async () => { cancel.abort(); return "[Fixture]\nGivesBounty=yes\n"; } };
        },
    };
    const mgr = new ModManager(locationStub, { getDirectory: async () => dir } as any, loaderStub);
    const scan = await mgr.scanModCompatibility("arbitrary", cancel.signal);
    expect(scan.available).toBe(false);
    expect(reads).toEqual(["A.ini"]);
    expect(scan.featureUsage).toEqual([]);
});

test("line-count budget limits even small INIs with pathological entry counts", async () => {
    const text = "a=\n".repeat(120_001);
    const mgr = new ModManager(locationStub, {
        getDirectory: async () => ({
            async *getEntries() { yield "SmallButDense.ini"; },
            async getRawFile() { return {size: text.length, text: async () => text}; },
        })
    } as any, loaderStub);
    const scan = await mgr.scanModCompatibility("arbitrary");
    expect(scan.sources).toEqual([]);
    expect(scan.unreadSources).toEqual([{ path: "SmallButDense.ini", reason: "limit" }]);
});
