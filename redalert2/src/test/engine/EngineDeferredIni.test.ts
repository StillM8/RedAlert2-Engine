import { describe, expect, test } from "bun:test";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { MemArchive } from "@/data/vfs/MemArchive";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";

function archive(files: Record<string, string>): MemArchive {
    const result = new MemArchive();
    for (const [name, contents] of Object.entries(files)) {
        result.addFile(VirtualFile.fromBytes(new TextEncoder().encode(contents), name));
    }
    return result;
}

describe("deferred match INI refresh", () => {
    test("refreshes prepared rules when the mounted archive set changes", async () => {
        const previous = { vfs: Engine.vfs, pending: (Engine as any).matchContentPromise,
            generation: (Engine as any).preparedVfsGeneration, loadRules: Engine.loadRules };
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        let mounts = 0;
        let publications = 0;
        vfs.loadDeferredExtraMixFiles = async () => { mounts++; };
        try {
            Engine.vfs = vfs;
            (Engine as any).matchContentPromise = undefined;
            (Engine as any).preparedVfsGeneration = undefined;
            Engine.loadRules = () => { publications++; };
            await Engine.prepareMatchContent();
            await Engine.prepareMatchContent();
            expect(publications).toBe(1);
            vfs.addArchive(archive({ "rules.ini": "[X]\nValue=1" }), "patch.mix");
            await Promise.all([Engine.prepareMatchContent(), Engine.prepareMatchContent()]);
            expect(mounts).toBe(2);
            expect(publications).toBe(2);
            vfs.removeArchive("patch.mix");
            await Engine.prepareMatchContent();
            expect(publications).toBe(3);
        } finally {
            Engine.vfs = previous.vfs;
            (Engine as any).matchContentPromise = previous.pending;
            (Engine as any).preparedVfsGeneration = previous.generation;
            Engine.loadRules = previous.loadRules;
        }
    });

    test("rejects an in-flight preparation even if the mod changes away and back", async () => {
        const previous = { vfs: Engine.vfs, pending: (Engine as any).matchContentPromise,
            loadRules: Engine.loadRules, mod: Engine.getActiveMod() };
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        let finish!: () => void;
        vfs.loadDeferredExtraMixFiles = () => new Promise<void>(resolve => { finish = resolve; });
        let publications = 0;
        try {
            Engine.vfs = vfs;
            (Engine as any).matchContentPromise = undefined;
            Engine.loadRules = () => { publications++; };
            Engine.setActiveMod("original");
            const stale = Engine.prepareMatchContent();
            Engine.setActiveMod("different");
            Engine.setActiveMod("original");
            finish();
            await expect(stale).rejects.toThrow("Match content changed during preparation");
            expect(publications).toBe(0);
        } finally {
            Engine.vfs = previous.vfs;
            Engine.setActiveMod(previous.mod);
            (Engine as any).matchContentPromise = previous.pending;
            Engine.loadRules = previous.loadRules;
        }
    });

    test("changing the mod invalidates completed preparation and rejects old in-flight work", async () => {
        const previous = { vfs: Engine.vfs, pending: (Engine as any).matchContentPromise,
            loadRules: Engine.loadRules, mod: Engine.getActiveMod() };
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        let resolveMount!: () => void;
        let mounts = 0;
        vfs.loadDeferredExtraMixFiles = () => {
            mounts++;
            return mounts === 2 ? new Promise<void>(resolve => { resolveMount = resolve; }) : Promise.resolve();
        };
        let publications = 0;
        try {
            Engine.vfs = vfs;
            (Engine as any).matchContentPromise = undefined;
            Engine.loadRules = () => { publications++; };
            Engine.setActiveMod("first");
            await Engine.prepareMatchContent();
            Engine.setActiveMod("second");
            const stale = Engine.prepareMatchContent();
            Engine.setActiveMod("third");
            const current = Engine.prepareMatchContent();
            resolveMount();
            await expect(stale).rejects.toThrow("Match content changed during preparation");
            await current;
            await Engine.prepareMatchContent();
            expect(mounts).toBe(3);
            expect(publications).toBe(2);
        } finally {
            Engine.vfs = previous.vfs;
            Engine.setActiveMod(previous.mod);
            (Engine as any).matchContentPromise = previous.pending;
            Engine.loadRules = previous.loadRules;
        }
    });

    test("an old mount cannot publish or clear a newer VFS preparation", async () => {
        const previous = { vfs: Engine.vfs, pending: (Engine as any).matchContentPromise,
            loadRules: Engine.loadRules };
        let finishOld!: () => void;
        let finishNew!: () => void;
        const oldVfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        const newVfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        oldVfs.loadDeferredExtraMixFiles = () => new Promise<void>(resolve => { finishOld = resolve; });
        newVfs.loadDeferredExtraMixFiles = () => new Promise<void>(resolve => { finishNew = resolve; });
        let publications = 0;
        try {
            Engine.loadRules = () => { publications++; };
            Engine.vfs = oldVfs;
            (Engine as any).matchContentPromise = undefined;
            const oldWork = Engine.prepareMatchContent();
            Engine.vfs = newVfs;
            (Engine as any).matchContentPromise = undefined; // initVfs resets it
            const newWork = Engine.prepareMatchContent();
            finishOld();
            await expect(oldWork).rejects.toThrow("Match content changed during preparation");
            expect(publications).toBe(0);
            const concurrent = Engine.prepareMatchContent();
            finishNew();
            await Promise.all([newWork, concurrent]);
            expect(publications).toBe(1);
        } finally {
            Engine.vfs = previous.vfs;
            (Engine as any).matchContentPromise = previous.pending;
            Engine.loadRules = previous.loadRules;
        }
    });

    test("reloads effective profile rules and hash after a higher layer changes an include", async () => {
        const old = {
            engine: Engine.getActiveEngine(), profile: (Engine as any).activeProfile,
            vfs: Engine.vfs, loader: (Engine as any).iniSourceLoader,
            pending: (Engine as any).matchContentPromise,
            rules: (Engine as any).rules, art: (Engine as any).art,
            ai: (Engine as any).ai, hash: (Engine as any).modHash,
            theaters: Engine.theaterSettings.get(EngineType.YurisRevenge),
        };
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        const files: Record<string, string> = {};
        for (const name of ["rulesmd.ini", "artmd.ini", "aimd.ini", "artmo.ini", "aimo.ini",
            Engine.customRulesFileName, Engine.customArtFileName, Engine.customMpModesFileName,
            Engine.shroudFileName, ...Engine.mixinRulesFileNames.values()]) files[name] = "";
        files["rulesmo.ini"] = "[#include]\n0=units.ini\n";
        files["units.ini"] = "[Unit]\nStrength=100\n";
        vfs.addArchive(archive(files), "base.mix", { layer: ResourceLayer.ModCore });
        let mounts = 0;
        vfs.loadDeferredExtraMixFiles = async () => {
            mounts++;
            vfs.addArchive(archive({ "units.ini": "[Unit]\nStrength=200\n" }), "patch.mix", { layer: ResourceLayer.ModPatch });
            if (mounts === 1) throw new Error("simulated mount failure");
        };
        try {
            Engine.vfs = vfs;
            (Engine as any).activeProfile = GAME_PROFILES["mental-omega"];
            (Engine as any).iniSourceLoader = new IniSourceLoader(vfs);
            (Engine as any).matchContentPromise = undefined;
            Engine.theaterSettings.set(EngineType.YurisRevenge, []);
            Engine.setActiveEngine(EngineType.YurisRevenge);
            Engine.loadRules();
            const oldRules = Engine.getRules();
            const oldHash = Engine.computeModHash();
            expect(oldRules.getSection("Unit")?.getNumber("Strength")).toBe(100);

            const initialArt = Engine.getArt();
            const initialAi = Engine.getAi();
            await expect(Engine.prepareMatchContent()).rejects.toThrow("simulated mount failure");
            expect(Engine.getRules()).toBe(oldRules);
            expect(Engine.getArt()).toBe(initialArt);
            expect(Engine.getAi()).toBe(initialAi);
            expect(Engine.getModHash()).toBe(oldHash);
            await Promise.all([Engine.prepareMatchContent(), Engine.prepareMatchContent()]);
            expect(mounts).toBe(2);
            expect(Engine.getRules().getSection("Unit")?.getNumber("Strength")).toBe(200);
            expect(oldRules.getSection("Unit")?.getNumber("Strength")).toBe(100);
            expect(Engine.computeModHash()).not.toBe(oldHash);
            expect(Engine.computeModHash()).toBe(Engine.computeModHash());
            const profileHash = Engine.computeModHash();
            vfs.addArchive(archive({ "rulesmd.ini": "[BaseOnly]\nStrength=123\n" }), "retail-patch.mix", { layer: ResourceLayer.LooseOverride });
            Engine.loadRules();
            expect(Engine.getRules().getSection("BaseOnly")?.getNumber("Strength")).toBe(123);
            expect(Engine.computeModHash()).not.toBe(profileHash);
            const beforeFailure = { rules: Engine.getRules(), art: Engine.getArt(), ai: Engine.getAi(), hash: Engine.getModHash() };
            vfs.removeArchive("retail-patch.mix");
            // A missing required hash input fails after parsing the core files.
            const savedShroud = Engine.shroudFileName;
            try {
                Engine.shroudFileName = "missing-shroud.ini";
                expect(() => Engine.loadRules()).toThrow();
                expect(Engine.getRules()).toBe(beforeFailure.rules);
                expect(Engine.getArt()).toBe(beforeFailure.art);
                expect(Engine.getAi()).toBe(beforeFailure.ai);
                expect(Engine.getModHash()).toBe(beforeFailure.hash);
            } finally {
                Engine.shroudFileName = savedShroud;
            }
        } finally {
            Engine.vfs = old.vfs;
            (Engine as any).activeProfile = old.profile;
            (Engine as any).iniSourceLoader = old.loader;
            (Engine as any).matchContentPromise = old.pending;
            (Engine as any).rules = old.rules;
            (Engine as any).art = old.art;
            (Engine as any).ai = old.ai;
            (Engine as any).modHash = old.hash;
            if (old.theaters) Engine.theaterSettings.set(EngineType.YurisRevenge, old.theaters);
            else Engine.theaterSettings.delete(EngineType.YurisRevenge);
            Engine.setActiveEngine(old.engine);
        }
    });
});
