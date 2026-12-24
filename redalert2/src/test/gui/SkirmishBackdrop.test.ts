import { describe, expect, test } from "bun:test";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { PalDrawable } from "@/engine/gfx/drawable/PalDrawable";
import { MainMenuController } from "@/gui/screen/mainMenu/MainMenuController";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";
import {
    resolveSkirmishBackdrop, YR_SKIRMISH_BACKDROP, YR_SKIRMISH_PALETTE,
} from "@/gui/screen/mainMenu/component/SkirmishBackdrop";
import { paletteForIndex, shpScreen } from "../helpers/AuthoredSkirmishBackdrop";

const geometry = { width: 24, height: 16 };

function fixture(image = shpScreen(geometry.width, geometry.height, 2), palette = paletteForIndex(2, [53, 7, 44])) {
    const vfs = new VirtualFileSystem(undefined, { info: () => {}, warn: () => {}, error: () => {} });
    const archive = new MemArchive();
    if (image.length) archive.addFile(VirtualFile.fromBytes(image, YR_SKIRMISH_BACKDROP));
    if (palette.length) archive.addFile(VirtualFile.fromBytes(palette, YR_SKIRMISH_PALETTE));
    // A generic shell palette must never be accepted as the optional pair.
    archive.addFile(VirtualFile.fromBytes(paletteForIndex(2, [5, 62, 2]), "shell.pal"));
    vfs.addArchive(archive, "authored-test.mix");
    return vfs;
}

describe("stock Yuri skirmish backdrop", () => {
    test("loads the named image and corresponding palette via the VFS and real RGBA palette decoder", () => {
        const result = resolveSkirmishBackdrop("yr", undefined, geometry, fixture());
        expect(result).toBeDefined();
        expect(result!.image.filename).toBe(YR_SKIRMISH_BACKDROP);
        expect(result!.image.width).toBe(geometry.width);
        expect(result!.image.height).toBe(geometry.height);
        expect(result!.image.numImages).toBe(1);
        expect(result!.image.getImage(0).imageData.every(value => value === 2)).toBe(true);
        const pixels = new PalDrawable(result!.palette).draw().data;
        expect(Array.from(pixels.subarray(8, 12))).toEqual([212, 28, 176, 255]);
    });

    test("permits valid uncompressed static frames as well as the original row encoding", () => {
        const result = resolveSkirmishBackdrop("yr", undefined, geometry, fixture(shpScreen(24, 16, 2, false)));
        expect(result?.image.getImage(0).imageData.length).toBe(384);
    });

    test("does not consider the pair in RA2, MO, or a selected YR mod", () => {
        let probes = 0;
        const vfs = { fileExists() { probes++; return true; }, openFile() { throw new Error("must not open"); } };
        expect(resolveSkirmishBackdrop("ra2", undefined, geometry, vfs)).toBeUndefined();
        expect(resolveSkirmishBackdrop("mental-omega", undefined, geometry, vfs)).toBeUndefined();
        expect(resolveSkirmishBackdrop("yr", "authored-custom-mod", geometry, vfs)).toBeUndefined();
        expect(probes).toBe(0);
    });

    test("keeps the ordinary shell when either half of the pair is missing or cannot be opened", () => {
        expect(resolveSkirmishBackdrop("yr", undefined, geometry, fixture(new Uint8Array(0)))).toBeUndefined();
        expect(resolveSkirmishBackdrop("yr", undefined, geometry, fixture(undefined, new Uint8Array(0)))).toBeUndefined();
        const vfs = { fileExists: () => true, openFile() { throw new Error("missing archive handle"); } };
        expect(resolveSkirmishBackdrop("yr", undefined, geometry, vfs)).toBeUndefined();
    });

    test("rejects wrong dimensions, shifted/multiple frames, damaged rows, invalid palettes and all-transparent art", () => {
        const one = shpScreen(24, 16, 2);
        const wrong = shpScreen(25, 16, 2);
        const shifted = one.slice(); shifted[8] = 1;
        const many = one.slice(); many[6] = 255;
        const huge = one.slice(); huge[3] = 127;
        const broken = one.slice(); broken[32] = 255;
        const truncated = one.slice(0, -1);
        for (const image of [wrong, shifted, many, huge, broken, truncated, shpScreen(24, 16, 0)]) {
            expect(resolveSkirmishBackdrop("yr", undefined, geometry, fixture(image))).toBeUndefined();
        }
        const wrongPal = paletteForIndex(2, [255, 20, 9]);
        for (const palette of [new Uint8Array(768), wrongPal, paletteForIndex(2, [1, 2, 3]).slice(0, -1)]) {
            expect(resolveSkirmishBackdrop("yr", undefined, geometry, fixture(one, palette))).toBeUndefined();
        }
    });
});

test("MainMenuController follows the active route across stack, map selection, direct navigation and rerender", async () => {
    const routes: boolean[] = [];
    const transitions: string[] = [];
    const menu = { setSkirmishBackdrop: (show: boolean) => routes.push(show) };
    const controller = new MainMenuController(menu);
    const screen = (name: string) => ({
        onEnter: () => { transitions.push(name + ":enter"); },
        onLeave: () => { transitions.push(name + ":leave"); },
        onStack: () => { transitions.push(name + ":stack"); },
        onUnstack: () => { transitions.push(name + ":unstack"); },
    });
    controller.addScreen(MainMenuScreenType.Home, screen("home"));
    controller.addScreen(MainMenuScreenType.Skirmish, screen("skirmish"));
    controller.addScreen(MainMenuScreenType.MapSelection, screen("maps"));
    await controller.pushScreen(MainMenuScreenType.Home);
    await controller.pushScreen(MainMenuScreenType.Skirmish);
    await controller.pushScreen(MainMenuScreenType.MapSelection);
    await controller.popScreen();
    expect(routes).toEqual([false, true, false, true]);
    expect(transitions).toContain("skirmish:unstack");
    controller.rerenderCurrentScreen(true);
    // Resize rerenders the current form; the selected plate remains mounted.
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(routes).toEqual([false, true, false, true]);
    await controller.goToScreenBlocking(MainMenuScreenType.Home);
    expect(routes.at(-1)).toBe(false);
    await controller.pushScreen(MainMenuScreenType.Skirmish);
    expect(routes.at(-1)).toBe(true);
    await controller.popScreen();
    expect(routes.at(-1)).toBe(false);
    controller.destroy();
});
