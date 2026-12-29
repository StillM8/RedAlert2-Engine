// Opt-in artwork qualification. Only the ephemeral browser reads the owner's
// original bus model and constructs the fixture ZIP; no retail bytes leave it.
import type { Page } from "@playwright/test";
import { ObjectType } from "../src/engine/type/ObjectType";

const id = "retail-mcv-probe";
const name = "Retail MCV probe";
type Profile = "ra2" | "yr";
interface Model {
    image: string;
    voxels: number;
    sections: string[];
    vxl: { size: number; archive: string };
    hva: { size: number; archive: string };
}
export interface Baseline {
    profile: Profile; mode: number; override: string;
    strengths: Record<string, number>; authored: Record<string, number>;
    originals: Record<string, Model>; donor: Model & { vertices: number[] };
}

export async function installReferenceMod(page: Page, profile: Profile): Promise<Baseline> {
    const authored: Record<string, number> = { AMCV: 27001, SMCV: 27002 };
    if (profile === "yr") authored.PCV = 27003;
    const baseline = await page.evaluate(async ({ id, name, profile, authored }): Promise<Baseline> => {
        const enginePath = "/src/engine/Engine.ts", zipPath = "/src/test/content/zipFixture.ts";
        const builderPath = "/src/engine/renderable/builder/vxlGeometry/VxlGeometryMonotoneBuilder.ts";
        const [{ Engine }, { zipBytes }, { VxlGeometryMonotoneBuilder }] =
            await Promise.all([import(enginePath), import(zipPath), import(builderPath)]);
        const vfs = Engine.vfs;
        if (Engine.getActiveMod() || Engine.getActiveProfile().id !== profile || !vfs)
            throw new Error("The reference fixture requires the requested clean retail lobby.");
        const mode = (window as any).__ra2debug.skirmishLobby.gameOpts.gameMode;
        const override: string = Engine.getMpModes().getById(mode).rulesOverride;
        if (!/^[a-z\d_-]+\.ini$/i.test(override)) throw new Error("Missing retail game-mode rules: " + override);
        const modeIni = Engine.getIni(override), rules = Engine.getRules();
        const inspectFile = (file: string) => {
            const owner = vfs.explain(file).winner;
            if (owner?.source !== "game") throw new Error("Expected original game archive for " + file);
            const size = vfs.openFile(file).getSize();
            if (!size) throw new Error("Empty original " + file);
            return { size, archive: owner.archive as string };
        };
        const inspect = (image: string): Model => {
            const vxl = inspectFile(image + ".vxl"), hva = inspectFile(image + ".hva");
            const model = Engine.getVoxels().get(image + ".vxl");
            if (!model?.voxelCount || !model.sections.length || !Engine.getVoxelAnims().get(image + ".hva")?.sections.length)
                throw new Error("Original model or animation unavailable: " + image);
            return { image, vxl, hva, voxels: model.voxelCount, sections: model.sections.map((s: any) => s.name) };
        };
        const donorVxl: Uint8Array = vfs.openFile("bus.vxl").getBytes();
        const donorHva: Uint8Array = vfs.openFile("bus.hva").getBytes();
        const builder = new VxlGeometryMonotoneBuilder();
        const donor = { ...inspect("bus"), vertices: Engine.getVoxels().get("bus.vxl").sections.map((s: any) => {
            const geo = builder.build(s), count = geo.getAttribute("position").count;
            geo.dispose();
            if (!(count > 0)) throw new Error("Original bus section has no renderable geometry: " + s.name);
            return count as number;
        }) };
        const originals: Record<string, Model> = {}, strengths: Record<string, number> = {};
        const entries: Record<string, string | Uint8Array> = {
            "Release/MODCD.INI": `[General]\nID=${id}\nName=${name}\nVersion=1.0\n`,
            ["Release/" + override.toUpperCase()]: Object.entries(authored).map(([n, v]) => `[${n}]\nStrength=${v}\n`).join(""),
            "Release/INI/BattleClient01.ini": "; Ordinary client metadata, not a runtime-extension signature.\n[Battles]\n",
        };
        if (profile === "yr") entries["Release/MissionsMD/Readme.txt"] = "YR campaign-directory marker; no missions added.\n";
        for (const [n, value] of Object.entries(authored)) {
            const base = rules.getSection(n), selected = modeIni?.getSection(n);
            strengths[n] = selected?.getNumber("Strength", base?.getNumber("Strength", -1)) ?? base?.getNumber("Strength", -1);
            if (!(strengths[n] > 0) || strengths[n] === value) throw new Error("Missing or modified clean strength for " + n);
            const raw = selected?.getString("Image") || base?.getString("Image") || n;
            const image = (raw === "null" ? n : raw).toLowerCase();
            if (!/^[a-z\d_-]+$/.test(image) || image === "bus") throw new Error("Unexpected original MCV image: " + image);
            originals[n] = inspect(image);
            const original: Uint8Array = vfs.openFile(image + ".vxl").getBytes();
            if (original.length === donorVxl.length && original.every((v, i) => v === donorVxl[i]))
                throw new Error("Visual control already matches the donor: " + image);
            // Use native image basenames (e.g. AMCV normally references MCV), not rules IDs.
            entries["Release/" + image + ".vxl"] = donorVxl;
            entries["Release/" + image + ".hva"] = donorHva;
        }
        const zip = zipBytes(entries);
        const file = new File([zip], "mcv-reference-release.zip", { type: "application/zip" });
        // Substitute only the OS picker. Normal menu/import/storage code handles the ZIP.
        Object.defineProperty(window, "showOpenFilePicker", { configurable: true,
            value: async () => [{ getFile: async () => file }] });
        await (window as any).__ra2debug.mainMenuController.goToScreenBlocking(11);
        return { profile, mode, override, strengths, authored, originals, donor };
    }, { id, name, profile, authored });
    console.log("clean retail rules and models: " + JSON.stringify(baseline));
    await page.waitForFunction(() => {
        const controller = (window as any).__ra2debug.mainMenuController;
        const screen = controller.getCurrentScreen();
        return screen?.constructor?.name === "ModSelScreen" && controller.mainMenu.sidebarButtonsRawConfigs
            ?.some((b: any) => b.label === screen.strings.get("GUI:ImportMod") && !b.disabled);
    }, undefined, { timeout: 60000 });
    await page.evaluate(async () => {
        const controller = (window as any).__ra2debug.mainMenuController;
        const screen = controller.getCurrentScreen();
        const button = controller.mainMenu.sidebarButtonsRawConfigs
            .find((b: any) => b.label === screen.strings.get("GUI:ImportMod"));
        await button.onClick();
    });
    const item = await page.evaluate((id) => {
        const s = (window as any).__ra2debug.mainMenuController.getCurrentScreen();
        const m = s.availableMods.find((m: any) => m.id === id);
        return m ? { id: m.id, supported: m.supported, profile: m.meta.runtimeProfile, base: m.meta.baseProfile } : null;
    }, id);
    if (!item?.supported || item.profile !== profile || item.base !== profile) {
        throw new Error("Ordinary imported mod unavailable with the requested retail base: " + JSON.stringify(item));
    }
    console.log("installed mod: " + JSON.stringify(item));
    const row = page.locator(".mod-list .mod-name").filter({ hasText: name }).first();
    await Promise.all([
        page.waitForURL(url => url.searchParams.get("content") === `mod:${id}`, { timeout: 60000 }),
        row.dblclick({ timeout: 15000 }),
    ]);
    return baseline;
}

export async function verifyRestoredReference(page: Page, baseline: Baseline): Promise<void> {
    const active = await page.evaluate(async () => {
        const path = "/src/engine/Engine.ts";
        const { Engine } = await import(path);
        return { mod: Engine.getActiveMod(), profile: Engine.getActiveProfile().id };
    });
    if (active.mod !== id || active.profile !== baseline.profile) throw new Error("Cold start lost the installed mod: " + JSON.stringify(active));
    console.log("cold restore: " + JSON.stringify(active));
}

export async function verifyReferenceInMatch(page: Page, baseline: Baseline): Promise<void> {
    // The real renderer and local player are registered after the world's first actors.
    await page.waitForFunction(names => {
        const d = (window as any).__ra2debug;
        return d.game?.currentTick > 1 && d.localPlayer && !d.localPlayer.isAi &&
            d.localPlayer.getOwnedObjects().some((o: any) => o.isSpawned && names.includes(o.name) &&
                d.renderableManager?.getRenderableByGameObject(o)?.mainObj);
    }, Object.keys(baseline.authored), { timeout: 90000 });
    const evidence = await page.evaluate(async ({ baseline, type, id }) => {
        const path = "/src/engine/Engine.ts";
        const { Engine } = await import(path);
        const d = (window as any).__ra2debug, g = d.game, vfs = Engine.vfs, donor = baseline.donor;
        if (d.matchContent?.mod !== id || d.matchContent.profile !== baseline.profile)
            throw new Error("Wrong live match content: " + JSON.stringify(d.matchContent));
        const donorHva = Engine.getVoxelAnims().get(donor.image + ".hva");
        if (!donorHva?.sections.length) throw new Error("The original donor animation disappeared in match.");
        const checked: Record<string, unknown> = {};
        for (const [n, expected] of Object.entries(baseline.authored)) {
            if (g.rules.getObject(n, type)?.strength !== expected) throw new Error("Wrong live strength for " + n);
            const before = baseline.originals[n], image = g.art.getObject(n, type).imageName.toLowerCase();
            if (image !== before.image) throw new Error("MCV image selection changed for " + n + ": " + image);
            const files: Record<string, unknown> = {};
            for (const ext of ["vxl", "hva"] as const) {
                const filename = image + "." + ext, source = donor.image + "." + ext;
                const chosen = vfs.explain(filename), donorOwner = vfs.explain(source).winner;
                const actual: Uint8Array = vfs.openFile(filename).getBytes();
                const original: Uint8Array = vfs.openFile(source).getBytes();
                if (donorOwner?.source !== "game" || donorOwner.archive !== donor[ext].archive ||
                    original.length !== donor[ext].size || chosen.winner?.source !== "mod" ||
                    chosen.winner.archive !== "mem.archive" ||
                    !chosen.shadowed.some((s: any) => s.source === "game" && s.archive === before[ext].archive) ||
                    actual.length !== original.length || !actual.every((v, i) => v === original[i])) {
                    throw new Error("Loose replacement did not win byte-for-byte over the clean model: " + filename);
                }
                files[ext] = { bytes: actual.length, winner: chosen.winner.archive, shadowed: before[ext].archive };
            }
            checked[n] = { image, ...files };
        }
        const spawned = d.localPlayer.getOwnedObjects().filter((o: any) => o.isSpawned && o.owner === d.localPlayer &&
            Object.prototype.hasOwnProperty.call(baseline.authored, o.name)).map((o: any) => {
            const r = d.renderableManager.getRenderableByGameObject(o), body = r?.bodyVxlBuilder;
            const image = baseline.originals[o.name].image;
            if (o.rules.strength !== baseline.authored[o.name] || !r?.objectArt?.isVoxel ||
                r.objectArt.imageName.toLowerCase() !== image || body?.vxlFile?.voxelCount !== donor.voxels ||
                body.vxlFile.sections.length !== donor.sections.length || !r.mainVxl ||
                r.mainVxl !== body.object || r.mainVxl.parent !== r.mainObj)
                throw new Error("The spawned " + o.name + " has no attached donor VXL body.");
            const anim = body.hvaFile?.sections;
            if (anim?.length !== donorHva.sections.length || !anim.every((s: any, i: number) => {
                const ref = donorHva.sections[i];
                return s.name === ref.name && s.matrices.length === ref.matrices.length &&
                    s.matrices.every((m: any, frame: number) => m.equals(ref.matrices[frame]));
            })) throw new Error("The spawned " + o.name + " is not using the donor animation.");
            const sections = donor.sections.map((section: string, i: number) => {
                const mesh = body.getSection(section);
                const vertices = mesh?.geometry?.getAttribute("position")?.count;
                if (!mesh?.isMesh || mesh.parent?.parent !== r.mainVxl || vertices !== donor.vertices[i])
                    throw new Error("Spawned " + o.name + " has wrong body geometry for " + section + ": " + vertices);
                return { section, vertices };
            });
            return { name: o.name, image, strength: o.rules.strength, voxels: body.vxlFile.voxelCount, sections };
        });
        if (!spawned.length) throw new Error("No live human MCV to inspect.");
        return { checked, spawned, tick: g.currentTick };
    }, { baseline, type: ObjectType.Vehicle, id });
    console.log("PASS: loose original artwork, animation and authored rules on the live human MCV: " + JSON.stringify(evidence));
}
