import { describe, expect, spyOn, test } from "bun:test";
import * as THREE from "three";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { EngineType } from "@/engine/EngineType";
import { Art } from "@/game/art/Art";
import { Rules } from "@/game/rules/Rules";
import { GameModes } from "@/game/ini/GameModes";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

const logger = { info() {}, warn() {}, error() {}, debug() {} };
const graphics = () => new IniFile("[DEPOT]\nFoundation=1x1\n[MECHANIC]\n");
const config = () => rules.clone().mergeWith(new IniFile("[Clear]\nTrack=100%\nWheel=100%\n[VAN]\nTechLevel=1\nCost=40\nSight=4\nIsSelectableCombatant=yes\nMovementZone=Normal\nSpeedType=Track\nROT=10"));
function resourceVfs(names: string[]) {
    const vfs = new VirtualFileSystem(undefined, logger);
    const archive = new MemArchive();
    // Authored one-byte presence markers; they are never parsed as voxel data.
    for (const name of names) archive.addFile(VirtualFile.fromBytes(Uint8Array.of(1), name));
    vfs.addArchive(archive, "authored-art-presence");
    return vfs;
}
function buildArt(files: string[], artIni = graphics(), extraRules = "") {
    const cfg = config().mergeWith(new IniFile(extraRules));
    const vfs = resourceVfs(files);
    const art = new (Art as any)(new Rules(cfg), artIni, new IniFile(), logger, (name: string) => vfs.fileExists(name)) as Art;
    return { art, vfs };
}
function presentationVoxel(art: any): boolean {
    // Expected source contract: fallback cannot rewrite authored isVoxel.
    return !!(art.isVoxel || art.missingVehicleVoxelFallback);
}

describe("missing vehicle art, bounded presentation-only voxel evidence", () => {
    test("exact VXL and HVA without SHP registers the fallback, not authored voxel art", () => {
        const ini = graphics(), original = ini.toString();
        const { art } = buildArt(["VAN.VXL", "van.hva"], ini);
        const model = art.getObject("VAN", ObjectType.Vehicle);
        expect(art.hasObject("VAN", ObjectType.Vehicle)).toBe(true);
        expect(model.isVoxel).toBe(false);
        expect(presentationVoxel(model)).toBe(true);
        expect(model.imageName).toBe("VAN");
        expect(model.cameo).toBe("xxicon");
        expect(model.art.has("Voxel")).toBe(false);
        expect(ini.toString()).toBe(original);
        expect(art.getObject("VAN", ObjectType.Vehicle)).toBe(model);
        const alias = buildArt(["alias.vxl", "alias.hva"], graphics(), "[VAN]\nImage=ALIAS");
        expect(alias.art.hasObject("VAN", ObjectType.Vehicle)).toBe(true);
        expect(alias.art.getObject("VAN", ObjectType.Vehicle).imageName).toBe("ALIAS");
        expect(presentationVoxel(alias.art.getObject("VAN", ObjectType.Vehicle))).toBe(true);
    });
    test("no partial, ambiguous, or unsafe basename inference; nonvehicle controls remain unchanged", () => {
        for (const files of [["van.vxl"], ["van.hva"], ["van.vxl", "van.hva", "van.shp"], ["other.vxl", "other.hva"], []]) {
            const { art } = buildArt(files);
            expect(art.hasObject("VAN", ObjectType.Vehicle)).toBe(false);
            expect(presentationVoxel(art.getObject("VAN", ObjectType.Vehicle))).toBe(false);
        }
        for (const image of ["../VAN", "nested/VAN", "GAThing", "VAN.vxl"]) {
            const { art } = buildArt(["van.vxl", "van.hva", "gathing.vxl", "gathing.hva"], graphics(), `[VAN]\nImage=${image}`);
            expect(art.hasObject("VAN", ObjectType.Vehicle)).toBe(false);
            expect(presentationVoxel(art.getObject("VAN", ObjectType.Vehicle))).toBe(false);
        }
        const { art } = buildArt(["van.vxl", "van.hva", "mechanic.vxl", "mechanic.hva", "depot.vxl", "depot.hva", "glider.vxl", "glider.hva"], new IniFile(), `[VehicleTypes]\n1=OTHER\n[OTHER]\nStrength=25\n[AircraftTypes]\n0=GLIDER\n[GLIDER]\nStrength=50`);
        expect(art.hasObject("VAN", ObjectType.Vehicle)).toBe(true);
        for (const [name, type] of [["MECHANIC", ObjectType.Infantry], ["DEPOT", ObjectType.Building], ["GLIDER", ObjectType.Aircraft]] as const) {
            expect(art.hasObject(name, type)).toBe(false);
            expect(presentationVoxel(art.getObject(name, type))).toBe(false);
        }
    });
    test("every existing art section, including explicit Voxel=no and a named section distinct from Image, retains its authored interpretation", () => {
        for (const values of ["Voxel=no\nCameo=icon", "Cameo=icon", "Voxel=yes\nCameo=icon"]) {
            const ini = new IniFile(`[VAN]\n${values}`);
            const { art } = buildArt(["van.vxl", "van.hva"], ini);
            const obj = art.getObject("VAN", ObjectType.Vehicle);
            expect(art.hasObject("VAN", ObjectType.Vehicle)).toBe(true);
            expect(obj.cameo).toBe("icon");
            expect(presentationVoxel(obj)).toBe(values.startsWith("Voxel=yes"));
            expect(obj.isVoxel).toBe(values.startsWith("Voxel=yes"));
        }
        const named = buildArt(["alternate.vxl", "alternate.hva"], new IniFile("[VAN]\nVoxel=no"), "[VAN]\nImage=ALTERNATE");
        expect(named.art.hasObject("VAN", ObjectType.Vehicle)).toBe(false);
        expect(presentationVoxel(named.art.getObject("VAN", ObjectType.Vehicle))).toBe(false);
        const theater = buildArt(["van.vxl", "van.hva"], graphics(), "[VAN]\nAlternateTheaterArt=yes");
        expect(theater.art.hasObject("VAN", ObjectType.Vehicle)).toBe(false);
        expect(presentationVoxel(theater.art.getObject("VAN", ObjectType.Vehicle))).toBe(false);
    });
});

const theaterIni = new IniFile(`[General]
BridgeSet=999
WoodBridgeSet=998
CliffSet=997
WaterCliffs=996
DestroyableCliffs=995
[TileSet0000]
FileName=flat
SetName=Flat Ground
TilesInSet=1`);
function makeMap() {
    return new MapFile().fromString(`[Basic]
Name=Authored voxel presentation contract
NewINIFormat=4
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=27026
[Structures]
0=Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,23,0,Guard,None,0,0,0,0,0,0
1=Amber,VAN,256,26,23,0,Guard,None,0,0,0,0,0,0`);
}

test("shipping GameLoader uses mounted presence for preload and actual renderer branch without changing spawned traits or gameplay hashes", async () => {
    const globals = globalThis as any, previousWindow = globals.window, previousThree = globals.THREE;
    globals.THREE = THREE; globals.window = globalThis;
    const { Engine } = await import("@/engine/Engine");
    const { GameLoader } = await import("@/gui/screen/game/GameLoader");
    const { Vehicle: RenderVehicle } = await import("@/engine/renderable/entity/Vehicle");
    const beforeVfs = Engine.vfs;
    const cfg = config(); const games: any[] = [], preInitArt: boolean[] = [], turns: SoloPlayTurnManager[] = [];
    const stubs = [
        spyOn(Engine, "loadTheater").mockImplementation(async () => ({ settings: { newTheaterChar: "A", extension: ".sno" } } as any)),
        spyOn(Engine, "getActiveEngine").mockImplementation(() => EngineType.RedAlert2),
        spyOn(Engine, "getTheaterSettings").mockImplementation(() => ({ newTheaterChar: "A", extension: ".sno" } as any)),
        spyOn(Engine, "getTheaterIni").mockImplementation(() => theaterIni),
        spyOn(Engine, "getTileData").mockImplementation(() => ({ get: (name: string) => name === "flat01.sno" ? { images: [{ terrainType: TerrainType.Clear, rampType: 0, height: 0 }] } : undefined } as any)),
        spyOn(Engine, "getRules").mockImplementation(() => cfg.clone()),
        spyOn(Engine, "getArt").mockImplementation(() => graphics()),
        spyOn(Engine, "getAi").mockImplementation(() => new IniFile()),
        spyOn(Engine, "getIni").mockImplementation(() => new IniFile()),
        spyOn(Engine, "getMultiEngineerPolicy").mockImplementation(() => "legacy"),
        spyOn(Engine, "getNpatchEdition").mockImplementation(() => "none"),
        spyOn(Engine, "getPhobosEdition").mockImplementation(() => "none"),
    ];
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Fixture Battle,fixture-mode.ini,standard,yes"), () => new IniFile());
    const options = () => ({ gameSpeed: 5, gameMode: 0, credits: 1000, unitCount: 0, maxSlots: 2, shortGame: false, multiEngineer: false, cratesAppear: false, superWeapons: false,
        humanPlayers: ["Blue", "Amber"].map((name, i) => ({ name, countryId: i, colorId: i, teamId: i, startPos: i })), aiPlayers: [] });
    const getLoaded: string[] = [], getBody: string[] = [], getHva: string[] = [], builderCalls: any[][] = [];
    const model = { voxelCount: 1 }, animation = { sections: [] }, body = new THREE.Object3D();
    const pool = { loadFromStorage: async (_: any, name: string) => { getLoaded.push(name); return true; } };
    const loader = { gameModes: modes, speedCheat: new BoxedVar(false), debugBotIndex: new BoxedVar(-1), workerHostApi: { concurrency: 1 }, vxlGeometryPool: pool, iniLogger: logger };
    try {
        for (const files of [[], ["van.vxl", "van.hva"]]) {
            Engine.vfs = resourceVfs(files);
            const { game } = await (GameLoader.prototype as any).createGame.call(loader, "0", 1000, options(), makeMap(), false, {});
            preInitArt.push(game.art.hasObject("VAN", ObjectType.Vehicle));
            game.init(game.getPlayerByName("Blue")); game.start(); games.push(game);
        }
        const [before, after] = games;
        const actors = games.map(g => g.world.getAllObjects().find((o: any) => o.name === "VAN" && o.owner.name === "Blue"));
        expect(actors.every(Boolean)).toBe(true);
        expect(preInitArt).toEqual([false, true]);
        expect(after.art.hasObject("VAN", ObjectType.Vehicle)).toBe(true);
        expect(presentationVoxel(actors[0].art)).toBe(false);
        expect(presentationVoxel(actors[1].art)).toBe(true);
        expect(actors.map(o => o.art.isVoxel)).toEqual([false, false]);
        expect(actors.map(o => !!o.tilterTrait)).toEqual([false, false]);
        expect(actors[0].traits.getAll().map((t: any) => t.constructor.name)).toEqual(actors[1].traits.getAll().map((t: any) => t.constructor.name));
        const start = [actors[0].tile.rx, actors[0].tile.ry];
        for (let i = 0; i < games.length; i++) {
            const game = games[i], local = game.getPlayerByName("Blue"), queue = new ActionQueue(), factory = new ActionFactory();
            new ActionFactoryReg().register(factory, game, local.name);
            const turn = new SoloPlayTurnManager(game, local, queue); turn.init(); turns.push(turn);
            new ActionsApi(game, factory, queue, local).orderUnits([actors[i].id], OrderType.Move, start[0] + 1, start[1] + 1);
        }
        for (let i = 0; i < 40; i++) {
            expect(after.getHash()).toBe(before.getHash());
            expect(actors[1].getHash()).toBe(actors[0].getHash());
            for (let j = 0; j < turns.length; j++) turns[j].doGameTurn(games[j].currentTick * turns[j].getTurnMillis());
        }
        expect([actors[0].tile.rx, actors[0].tile.ry]).not.toEqual(start);
        expect([actors[1].tile.rx, actors[1].tile.ry]).toEqual([actors[0].tile.rx, actors[0].tile.ry]);
        expect(after.getHash()).toBe(before.getHash());
        await (GameLoader.prototype as any).prepareVxlGeometries.call(loader, after.rules, after.art, after.map, {
            get: (name: string) => name === "van.vxl" ? model : undefined, has: (name: string) => name === "van.vxl"
        });
        expect(getLoaded).toEqual(["van.vxl"]);
        const renderContext = {
            gameObject: actors[1], rules: after.rules, artCatalog: after.art, objectArt: actors[1].art, objectRules: actors[1].rules,
            voxels: { get: (name: string) => { getBody.push(name); return name === "van.vxl" ? model : undefined; } },
            voxelAnims: { get: (name: string) => { getHva.push(name); return name === "van.hva" ? animation : undefined; } },
            vxlBuilderFactory: { create: (...args: any[]) => { builderCalls.push(args); return { build: () => body }; } },
            paletteRemaps: [], palette: {}, vxlBuilders: [], imageFinder: { findByObjectArt: () => { throw Error("unexpected SHP branch"); } },
        };
        // Actual renderer branch, with synthetic model/geometry factory
        // stand-ins; no binary model data is read or rendered in this test.
        const root = (RenderVehicle.prototype as any).createMainObject.call(renderContext);
        expect(getBody).toEqual(["van.vxl"]);
        expect(getHva).toEqual(["van.hva"]);
        expect(builderCalls).toHaveLength(1);
        expect(builderCalls[0].slice(0, 2)).toEqual([model, animation]);
        expect(root.children).toContain(body);
    } finally {
        turns.forEach(t => t.dispose());
        games.forEach(g => g.dispose());
        for (const stub of stubs.reverse()) stub.mockRestore();
        Engine.vfs = beforeVfs;
        if (previousWindow === undefined) delete globals.window; else globals.window = previousWindow;
        if (previousThree === undefined) delete globals.THREE; else globals.THREE = previousThree;
    }
}, 60_000);
