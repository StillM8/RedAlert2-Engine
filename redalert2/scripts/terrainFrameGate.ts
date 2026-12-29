// Browser-side helper for qualify-mod-archive.ts. All package art is supplied
// in OPFS; no renderer default, retail data or Internet origin is used.
import { THREE } from "../src/setupThreeGlobal";
import { IniFile } from "../src/data/IniFile";
import { TmpFile } from "../src/data/TmpFile";
import { Palette } from "../src/data/Palette";
import { TileSets } from "../src/game/theater/TileSets";
import { Coords } from "../src/game/Coords";
import { MapTileLayer } from "../src/engine/renderable/entity/map/MapTileLayer";
import { LazyResourceCollection } from "../src/engine/LazyResourceCollection";
import { RealFileSystem } from "../src/data/vfs/RealFileSystem";
import { VirtualFileSystem } from "../src/data/vfs/VirtualFileSystem";
import { ContentRegistry } from "../src/content/ContentRegistry";

export async function drawTerrainFrame(selected: boolean) {
    const root = await navigator.storage.getDirectory();
    const rfs = new RealFileSystem();
    rfs.addRootDirectoryHandle(await root.getDirectoryHandle("terrain-base"));
    if (selected) {
        const entry = (await new ContentRegistry().listLibrary()).find(x => x.id === "mod:probe-fixture");
        if (!entry?.modId) throw new Error("Missing installed fixture");
        rfs.addDirectoryHandle(await (await root.getDirectoryHandle("mods")).getDirectoryHandle(entry.modId));
    }
    const vfs = new VirtualFileSystem(rfs, console);
    await vfs.loadStandaloneFiles();
    const tileSets = new TileSets(new IniFile(vfs.openFile("urbannmd.ini")));
    const tiles = new LazyResourceCollection(file => new TmpFile(file)); tiles.setVfs(vfs);
    tileSets.loadTileData(tiles, ".ubn");
    const isoPalette = Palette.fromVirtualFile(vfs.openFile("isoubn.pal"));
    // Same map cell in all three fresh pages. Slot 0 is deliberately empty.
    const emptyCell = { rx: 1, ry: 1, z: 0, tileNum: 0, subTile: 0 };
    const presentCell = { rx: 0, ry: 0, z: 0, tileNum: 0, subTile: 1 };
    const map = { tiles: { getAll: () => [emptyCell, presentCell] } };
    const scale = Coords.ISO_WORLD_SCALE, w = 208, h = 112;
    const camera = new THREE.OrthographicCamera(-52*scale, 52*scale, 8*scale, -48*scale, 0.1, 4000);
    camera.position.z = 1000;
    const scene = new THREE.Scene(), light = { compute: (_type: unknown, cell: typeof presentCell) => new THREE.Vector3().setScalar(cell === presentCell ? 1 : 0) };
    const layer = new MapTileLayer(map, { tileSets, isoPalette }, {}, {}, camera, false, undefined, undefined, light, false);
    layer.create3DObject(); layer.updateLighting(); scene.add(layer.get3DObject());
    const emptyLayer = new MapTileLayer({ tiles: { getAll: () => [emptyCell] } }, { tileSets, isoPalette },
        {}, {}, camera, false, undefined, undefined, light, false);
    emptyLayer.create3DObject(); emptyLayer.updateLighting(); emptyLayer.update(0);
    if (emptyLayer.get3DObject().children.length) throw new Error("Empty sub-tile rendered");
    emptyLayer.dispose();
    const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    renderer.setSize(w, h, false); renderer.setClearColor(0, 1);
    document.body.appendChild(renderer.domElement);
    renderer.render(scene, camera);
    const gl = renderer.getContext(), pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const box = () => ({ count: 0, left: w, top: h, right: -1, bottom: -1 });
    const red = box(), green = box(), blue = box();
    for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
        const i = (x + (h - 1 - y) * w) * 4;
        const [r, g, b] = pixels.subarray(i, i + 3);
        const color = r > 180 && g < 20 && b < 20 ? red : g > 180 && r < 20 && b < 20 ? green : b > 180 && r < 20 && g < 20 ? blue : undefined;
        if (color) { color.count++; color.left = Math.min(color.left, x); color.top = Math.min(color.top, y); color.right = Math.max(color.right, x); color.bottom = Math.max(color.bottom, y); }
    }
    const hole = tiles.get("probe01.ubn")?.getTile(0, 0) === undefined;
    const result = { hole, red, green, blue, draws: renderer.info.render.calls, error: gl.getError() };
    renderer.domElement.dataset.frame = renderer.domElement.toDataURL("image/png");
    layer.dispose(); renderer.dispose();
    return result;
}
