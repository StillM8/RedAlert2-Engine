// Browser qualification using hand-authored one-pixel game-format images; never plays audio.
import { Gui } from "../../src/Gui";
import { Engine } from "../../src/engine/Engine";
import { VirtualFile } from "../../src/data/vfs/VirtualFile";
import { VirtualFileSystem } from "../../src/data/vfs/VirtualFileSystem";
import { MemArchive } from "../../src/data/vfs/MemArchive";
import { BoxedVar } from "../../src/util/BoxedVar";

function pack(index: number, rgb: number[]) {
    const a = new MemArchive(), bytes = new Uint8Array(33), h = new DataView(bytes.buffer);
    for (const pos of [2, 4, 6, 12, 14]) h.setUint16(pos, 1, true);
    h.setUint32(28, 32, true); bytes[32] = index;
    const pal = new Uint8Array(768); pal.set(rgb, 3 * index);
    a.addFile(VirtualFile.fromBytes(bytes, "mouse.shp"));
    a.addFile(VirtualFile.fromBytes(pal, "mousepal.pal"));
    return a;
}

// Exercise Gui.init, its real startup retry/route and its real Pointer/PointerSprite
// canvas. The graphics device, audio, settings storage, navigation and game
// identity are boundaries in this fixture. It is not an installed-game boot.
async function observe(failures: number) {
    const vfs = new VirtualFileSystem(undefined, { info(){}, warn(){}, error(){} });
    vfs.addArchive(pack(1, [1,2,3]), "base.mix");
    Engine.vfs = vfs;
    Engine.images.setVfs(vfs); Engine.palettes.setVfs(vfs);
    let attempts = 0, navigate = 0, errors = 0, css = 0;
    Engine.prepareMatchContent = async () => {
        await Promise.resolve();
        if (++attempts <= failures) throw new Error("Temporary fixture mount failure");
        vfs.addArchive(pack(2, [8,6,10]), "player.mix", { priority: 100 });
    };
    Engine.getContentIdentity = () => "authored";
    const root = document.createElement("div");
    document.body.appendChild(root);
    const canvas = document.createElement("canvas"); root.appendChild(canvas);
    const field = document.createElement("div");
    const ui = Object.create(Gui.prototype);
    let cursorPixel: number[] | null = null;
    Object.assign(ui, {
        rootEl: root, rootController: {}, jsxRenderer: {},
        renderer: { getCanvas: () => canvas, getScenes: () => [], addScene(){} },
        uiScene: { getHtmlContainer: () => ({ getElement: () => field }), add(sprite: any) {
            sprite.create3DObject();
            const cursorCanvas = sprite.getHtmlContainer().getElement().querySelector("canvas");
            cursorPixel = Array.from(cursorCanvas.getContext("2d").getImageData(0,0,1,1).data);
        }},
        messageBoxApi: { show(){ errors++; } },
        generalOptions: { mouseAcceleration: new BoxedVar(false) },
        initRenderer(){}, initUiScene(){}, initJsxRenderer(){}, initRootController(){}, startAnimationLoop(){},
        async initOptionsSystem(){}, async initAudioSystem(){},
        refreshShellCss: async () => { css++; }, navigateToMainMenu: async () => { navigate++; },
    });
    await ui.init(); ui.pointer?.dispose(); ui.canvasMetrics?.dispose(); root.remove();
    return { attempts, navigate, errors, css, cursorPixel };
}
Object.assign(window, { inspectCursorBoot: observe });

// A partially supplied PCX icon list must retain the original fixed CSS slots.
import { GameRes } from "../../src/engine/gameRes/GameRes";
function icon(rgb: number[]) {
    const bytes = new Uint8Array(128 + 2 + 769);
    bytes.set([10, 5, 1, 8]); bytes[8]=1; bytes[65]=1; bytes[66]=2;
    bytes[128]=bytes[129]=1; bytes[130]=12; bytes.set(rgb,134);
    return bytes;
}
async function inspectIconSlots() {
    const vfs = new VirtualFileSystem(undefined, {info(){},warn(){},error(){}});
    const a=new MemArchive(); a.addFile(VirtualFile.fromBytes(icon([51,87,93]),"dnarrowr.pcx"));
    vfs.addArchive(a,"shell.mix"); Engine.vfs=vfs;
    const root=document.createElement("div");document.body.append(root);
    const res=Object.assign(Object.create(GameRes.prototype),{rootEl:root});
    await res.refreshShellCss(); const val=getComputedStyle(root).getPropertyValue("--res-icons-24").trim();
    const bmp=await createImageBitmap(await (await fetch(val.slice(5,-2))).blob());
    const canvas=document.createElement("canvas"); canvas.width=bmp.width; canvas.height=bmp.height;
    const ctx=canvas.getContext("2d")!;ctx.drawImage(bmp,0,0);
    const width=bmp.width, height=bmp.height; bmp.close();
    const rgba=(index:number) => Array.from(ctx.getImageData(index*24,0,1,1).data);
    vfs.removeArchive("shell.mix"); await res.refreshShellCss();
    const cleared=!getComputedStyle(root).getPropertyValue("--res-icons-24").trim();
    root.remove();
    return {width,height,first:rgba(0),downArrow:rgba(4),last:rgba(11),cleared};
}
Object.assign(window,{inspectIconSlots});
