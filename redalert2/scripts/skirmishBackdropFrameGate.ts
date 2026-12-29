// Browser-side authored fixture for the actual VFS → SHP/palette → MainMenu
// sprite → MeshBatchManager → WebGL output path. No game assets or services.
import { THREE } from "../src/setupThreeGlobal";
import { VirtualFile } from "../src/data/vfs/VirtualFile";
import { MemArchive } from "../src/data/vfs/MemArchive";
import { Palette } from "../src/data/Palette";
import { ShpFile } from "../src/data/ShpFile";
import { Engine } from "../src/engine/Engine";
import { GAME_PROFILES, type GameProfileId } from "../src/engine/GameProfile";
import { HtmlContainer } from "../src/gui/HtmlContainer";
import { UiObject } from "../src/gui/UiObject";
import { UiScene } from "../src/gui/UiScene";
import { jsx } from "../src/gui/jsx/jsx";
import { JsxRenderer } from "../src/gui/jsx/JsxRenderer";
import { MainMenu } from "../src/gui/screen/mainMenu/component/MainMenu";
import { MainMenuController } from "../src/gui/screen/mainMenu/MainMenuController";
import { MainMenuScreenType } from "../src/gui/screen/ScreenType";
import { YR_SKIRMISH_BACKDROP, YR_SKIRMISH_PALETTE } from "../src/gui/screen/mainMenu/component/SkirmishBackdrop";
import { paletteForIndex, shpScreen } from "../src/test/helpers/AuthoredSkirmishBackdrop";

const WIDTH = 64, HEIGHT = 48;
const PLATE = { width: 24, height: 16 };
const red = [240, 16, 12], blue = [28, 72, 228], green = [4, 224, 28];
function match(pixel: Uint8Array, color: number[]): boolean {
    return color.every((value, index) => Math.abs(value - pixel[index]) <= 3);
}

export async function drawSkirmishBackdrops(profile: GameProfileId, mod?: string, brokenPair = false) {
    const vfs = await Engine.initVfs(undefined, console, GAME_PROFILES[profile]);
    Engine.setActiveMod(mod);
    const archive = new MemArchive();
    archive.addFile(VirtualFile.fromBytes(shpScreen(PLATE.width, PLATE.height, 2), YR_SKIRMISH_BACKDROP));
    archive.addFile(VirtualFile.fromBytes(brokenPair ? new Uint8Array(7) : paletteForIndex(2, [7, 18, 57]), YR_SKIRMISH_PALETTE));
    vfs.addArchive(archive, "authored-lobby-plate.mix");

    const viewport = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    const scene = UiScene.factory(viewport);
    const jsxRenderer = new JsxRenderer(new Map(), new Map(), scene.getCamera());
    const defaultBackdropImage = ShpFile.fromVirtualFile(VirtualFile.fromBytes(shpScreen(PLATE.width, PLATE.height, 2), "fixture-shell.shp"));
    const defaultPalette = Palette.fromVirtualFile(VirtualFile.fromBytes(paletteForIndex(2, [60, 4, 3]), "fixture-shell.pal"));
    const markerImage = ShpFile.fromVirtualFile(VirtualFile.fromBytes(shpScreen(5, 4, 3), "fixture-control.shp"));
    const markerPalette = Palette.fromVirtualFile(VirtualFile.fromBytes(paletteForIndex(3, [1, 56, 7]), "fixture-control.pal"));
    const [defaultBackdrop] = jsxRenderer.render(jsx("sprite", { image: defaultBackdropImage, palette: defaultPalette }));
    const [marker] = jsxRenderer.render(jsx("sprite", { image: markerImage, palette: markerPalette, x: 32, y: 3 }));
    const mainContainer = new UiObject(new THREE.Object3D(), new HtmlContainer());
    mainContainer.setPosition(7, 6);
    mainContainer.add(defaultBackdrop, marker);
    scene.add(mainContainer);
    scene.create3DObject();

    // Use the production MainMenu sprite-switching method with a minimal
    // authored mainContainer. The rest of the full menu needs owned assets;
    // a separate marker stands for the unchanged neighbouring controls.
    const menu = Object.create(MainMenu.prototype) as MainMenu;
    Object.assign(menu, { mainContainer, jsxRenderer, defaultBackdropImage, defaultBackdrop,
        skirmishBackdropChecked: false, setSidebarTitle: () => {} });
    const controller = new MainMenuController(menu);
    const screen = () => ({ onEnter() {}, onLeave() {} });
    controller.addScreen(MainMenuScreenType.Home, screen());
    controller.addScreen(MainMenuScreenType.Skirmish, screen());
    controller.addScreen(MainMenuScreenType.MapSelection, screen());
    const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.setClearColor(0, 1);
    document.body.appendChild(renderer.domElement);
    function readFrame() {
        scene.update(0);
        renderer.render(scene.getScene(), scene.getCamera());
        const gl = renderer.getContext();
        const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
        gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const box = () => ({ count: 0, left: WIDTH, top: HEIGHT, right: -1, bottom: -1 });
        const colors = { red: box(), blue: box(), green: box() };
        for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
            const start = (x + (HEIGHT - y - 1) * WIDTH) * 4;
            const pixel = pixels.subarray(start, start + 3);
            const b = match(pixel, red) ? colors.red : match(pixel, blue) ? colors.blue : match(pixel, green) ? colors.green : undefined;
            if (b) {
                b.count++;
                b.left = Math.min(b.left, x); b.top = Math.min(b.top, y);
                b.right = Math.max(b.right, x); b.bottom = Math.max(b.bottom, y);
            }
        }
        return { ...colors, error: gl.getError(), position: mainContainer.getPosition(), marker: marker.getPosition() };
    }
    try {
        await controller.pushScreen(MainMenuScreenType.Home);
        const home = readFrame();
        await controller.pushScreen(MainMenuScreenType.Skirmish);
        const skirmish = readFrame();
        await controller.pushScreen(MainMenuScreenType.MapSelection);
        const maps = readFrame();
        await controller.popScreen();
        const returned = readFrame();
        await controller.popScreen();
        const back = readFrame();
        return { home, skirmish, maps, returned, back, profile, mod, brokenPair };
    }
    finally {
        controller.destroy();
        scene.destroy();
        renderer.dispose();
        renderer.domElement.remove();
    }
}
