import { describe, expect, test } from "bun:test";
import {
    ACTIVE_CONTENT_STORAGE_KEY,
    ContentRegistry,
    parseContentSelectionId,
    persistContentSelection,
} from "@/content/ContentRegistry";

describe("content registry selection", () => {
    test("accepts built-in and mod selection ids but rejects unsafe ids", () => {
        expect(parseContentSelectionId("builtin:ra2")).toBe("builtin:ra2");
        expect(parseContentSelectionId("builtin:mental-omega")).toBe("builtin:mental-omega");
        expect(parseContentSelectionId("mod:mental-omega_336")).toBe("mod:mental-omega_336");
        expect(parseContentSelectionId("mod:../other-mod")).toBeUndefined();
        expect(parseContentSelectionId("mental-omega")).toBeUndefined();
    });

    test("detects an imported full Mental Omega folder and makes it the first-play profile", async () => {
        const files = [
            "language.mix", "multi.mix", "ra2.mix",
            "langmd.mix", "multimd.mix", "ra2md.mix",
            "expandmo99.mix", "rulesmo.ini", "artmo.ini", "aimo.ini",
        ];
        const root = {
            kind: "directory",
            async *entries() {
                for (const name of files) yield [name, { kind: "file" }];
            },
            async getDirectoryHandle(name: string) {
                throw new Error(`NotFoundError: ${name}`);
            },
        };
        const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", {
            configurable: true,
            value: { storage: { getDirectory: async () => root } },
        });
        try {
            const registry = new ContentRegistry();
            const library = await registry.listLibrary();
            expect(library.find((item) => item.id === "builtin:mental-omega")).toMatchObject({
                profileId: "mental-omega",
                baseProfile: "yr",
                extensions: ["ares"],
                installed: true,
                status: "ready",
            });
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html" } as Location,
                storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
            })).resolves.toMatchObject({
                id: "builtin:mental-omega",
                kind: "builtin",
                profileId: "mental-omega",
            });
        }
        finally {
            if (previousNavigator) {
                Object.defineProperty(globalThis, "navigator", previousNavigator);
            }
            else {
                delete (globalThis as { navigator?: unknown }).navigator;
            }
        }
    });

    test("detects plain Yuri's Revenge without misclassifying it as Mental Omega", async () => {
        const files = ["language.mix", "multi.mix", "ra2.mix", "langmd.mix", "multimd.mix", "ra2md.mix"];
        const root = {
            kind: "directory",
            async *entries() {
                for (const name of files) yield [name, { kind: "file" }];
            },
            async getDirectoryHandle(name: string) {
                throw new Error(`NotFoundError: ${name}`);
            },
        };
        const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", {
            configurable: true,
            value: { storage: { getDirectory: async () => root } },
        });
        try {
            const registry = new ContentRegistry();
            expect((await registry.listLibrary()).some((item) => item.id === "builtin:mental-omega")).toBe(false);
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html" } as Location,
                storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
            })).resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });
        }
        finally {
            if (previousNavigator) {
                Object.defineProperty(globalThis, "navigator", previousNavigator);
            }
            else {
                delete (globalThis as { navigator?: unknown }).navigator;
            }
        }
    });

    test("resolves explicit Mod Menu routes", async () => {
        const registry = new ContentRegistry();
        await expect(registry.resolveSelection({
            location: { href: "https://example.test/index.html?content=builtin:yr" } as Location,
            fallbackProfile: "ra2",
        })).resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });

        const selection = await registry.resolveSelection({
            location: { href: "https://example.test/index.html?mod=mental-omega" } as Location,
            fallbackProfile: "yr",
        });
        expect(selection.id).toBe("mod:mental-omega");
        expect(selection.modId).toBe("mental-omega");
        expect(selection.profileId).toBe("yr");

        await expect(registry.resolveSelection({
            location: { href: "https://example.test/index.html" } as Location,
            fallbackProfile: "ra2",
        })).resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
    });

    test("selects the persisted Mental Omega campaign profile from metadata", async () => {
        const metadata = {
            schemaVersion: 1,
            id: "mental-omega-campaign",
            name: "Mental Omega Campaign",
            runtimeProfile: "mental-omega",
            baseProfile: "yr",
            extensions: ["ares"],
            importedAt: new Date().toISOString(),
        };
        const metadataFile = {
            kind: "file",
            async getFile() {
                return { text: async () => JSON.stringify(metadata) };
            },
        };
        const modDirectory = {
            kind: "directory",
            async *entries() {
                yield [".ra2-content.json", metadataFile];
            },
            async getFileHandle(name: string) {
                if (name === ".ra2-content.json") {
                    return metadataFile;
                }
                throw new Error("NotFoundError");
            },
        };
        const modsDirectory = {
            kind: "directory",
            async *entries() {
                yield ["mental-omega-campaign", modDirectory];
            },
            async getDirectoryHandle(name: string) {
                if (name === "mental-omega-campaign") {
                    return modDirectory;
                }
                throw new Error("NotFoundError");
            },
        };
        const root = {
            kind: "directory",
            async *entries() {
                for (const name of ["language.mix", "multi.mix", "ra2.mix", "langmd.mix", "multimd.mix", "ra2md.mix"]) {
                    yield [name, { kind: "file" }];
                }
                yield ["mods", modsDirectory];
            },
            async getDirectoryHandle(name: string) {
                if (name === "mods") {
                    return modsDirectory;
                }
                throw new Error("NotFoundError");
            },
        };
        const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", {
            configurable: true,
            value: { storage: { getDirectory: async () => root } },
        });
        try {
            const values = new Map<string, string>();
            const storage = {
                getItem: (key: string) => values.get(key) ?? null,
                setItem: (key: string, value: string) => values.set(key, value),
                removeItem: (key: string) => values.delete(key),
            };
            const registry = new ContentRegistry();
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html?content=mod:mental-omega-campaign" } as Location,
                storage,
            })).resolves.toMatchObject({
                id: "mod:mental-omega-campaign",
                profileId: "mental-omega",
            });
            expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("mod:mental-omega-campaign");
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html" } as Location,
                storage,
            })).resolves.toMatchObject({
                id: "mod:mental-omega-campaign",
                profileId: "mental-omega",
            });
            const library = await registry.listLibrary();
            expect(library.find((item) => item.modId === "mental-omega-campaign")).toMatchObject({
                profileId: "mental-omega",
                status: "ready",
            });
        }
        finally {
            if (previousNavigator) {
                Object.defineProperty(globalThis, "navigator", previousNavigator);
            }
            else {
                delete (globalThis as { navigator?: unknown }).navigator;
            }
        }
    });

    test("rejects a selected mod when its required base game is missing", async () => {
        const metadata = {
            schemaVersion: 1,
            id: "yr-expansion",
            name: "YR Expansion",
            runtimeProfile: "yr",
            baseProfile: "yr",
            importedAt: new Date().toISOString(),
        };
        const metadataFile = {
            kind: "file",
            async getFile() {
                return { text: async () => JSON.stringify(metadata) };
            },
        };
        const modDirectory = {
            kind: "directory",
            async *entries() {
                yield [".ra2-content.json", metadataFile];
            },
            async getFileHandle(name: string) {
                if (name === ".ra2-content.json") return metadataFile;
                throw new Error("NotFoundError");
            },
        };
        const modsDirectory = {
            kind: "directory",
            async *entries() {
                yield ["yr-expansion", modDirectory];
            },
            async getDirectoryHandle(name: string) {
                if (name === "yr-expansion") return modDirectory;
                throw new Error("NotFoundError");
            },
        };
        const root = {
            kind: "directory",
            async *entries() {
                yield ["mods", modsDirectory];
            },
            async getDirectoryHandle(name: string) {
                if (name === "mods") return modsDirectory;
                throw new Error("NotFoundError");
            },
        };
        const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", {
            configurable: true,
            value: { storage: { getDirectory: async () => root } },
        });
        try {
            const values = new Map<string, string>([[ACTIVE_CONTENT_STORAGE_KEY, "mod:yr-expansion"]]);
            const storage = {
                getItem: (key: string) => values.get(key) ?? null,
                setItem: (key: string, value: string) => values.set(key, value),
                removeItem: (key: string) => values.delete(key),
            };
            const registry = new ContentRegistry();
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html" } as Location,
                storage,
            })).resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            await expect(registry.resolveSelection({
                location: { href: "https://example.test/index.html?content=mod:yr-expansion" } as Location,
                storage,
            })).resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
            expect(values.has(ACTIVE_CONTENT_STORAGE_KEY)).toBe(false);
            expect((await registry.listLibrary()).find((item) => item.modId === "yr-expansion")?.status).toBe("needs-base");
        }
        finally {
            if (previousNavigator) {
                Object.defineProperty(globalThis, "navigator", previousNavigator);
            }
            else {
                delete (globalThis as { navigator?: unknown }).navigator;
            }
        }
    });

    test("persists the last Mods selection across a cold start", async () => {
        const values = new Map<string, string>();
        const storage = {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => values.set(key, value),
            removeItem: (key: string) => values.delete(key),
        };
        const registry = new ContentRegistry();

        await expect(registry.resolveSelection({
            location: { href: "https://example.test/index.html?content=builtin:yr" } as Location,
            storage,
        })).resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });
        expect(values.get(ACTIVE_CONTENT_STORAGE_KEY)).toBe("builtin:yr");

        await expect(registry.resolveSelection({
            location: { href: "https://example.test/index.html" } as Location,
            storage,
        })).resolves.toMatchObject({ id: "builtin:yr", profileId: "yr" });

        persistContentSelection(undefined, storage);
        await expect(registry.resolveSelection({
            location: { href: "https://example.test/index.html" } as Location,
            storage,
        })).resolves.toMatchObject({ id: "builtin:ra2", profileId: "ra2" });
    });
});
