import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { PointerType } from "@/engine/type/PointerType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SelectUnitsAction } from "@/game/action/SelectUnitsAction";
import { OrderUnitsAction } from "@/game/action/OrderUnitsAction";
import { Building } from "@/game/gameobject/Building";
import { Infantry } from "@/game/gameobject/Infantry";
import { GameModes } from "@/game/ini/GameModes";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { readMultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import { ActionsApi } from "@/game/api/ActionsApi";
import { EventType } from "@/game/event/EventType";
import { ActionFilter, DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { uint8ArrayToBase64String } from "@/util/string";
import { OrderType } from "@/game/order/OrderType";
import { mpAllowedColors } from "@/game/rules/mpAllowedColors";
import { BoxedVar } from "@/util/BoxedVar";

// All content is authored for this test. The one terrain-image descriptor is flat
// snow; the real map, occupancy, pathfinding, orders and simulation own every move.
// Rules always look up the bridge placeholder at overlay index 100.
const overlayTypes = Array.from({ length: 101 }, (_, i) => `${i}=TileOverlay${i}`).join("\n");
const emptyRuleSections = [
    "AudioVisual", "Radiation", "AI", "CrateRules", "ElevationModel", "AircraftTypes",
    "TerrainTypes", "SmudgeTypes", "Animations", "VoxelAnims", "Tiberiums", "SuperWeaponTypes", "Powerups",
].map(name => `[${name}]`).join("\n");
const rules = new IniFile(`[General]
EngineerCaptureLevel=50%
EngineerDamage=25%
EngineerAlwaysCaptureTech=no
BaseUnit=VAN
RadarEventDurations=15,15,15,15,15,15,15
RadarEventVisibilityDurations=10,10,10,10,10,10,10
RadarEventSuppressionDistances=3,3,3,3,3,3,3
PrerequisitePower=DEPOT
PrerequisiteFactory=DEPOT
PrerequisiteBarracks=DEPOT
PrerequisiteRadar=DEPOT
PrerequisiteTech=DEPOT
PrerequisiteProc=DEPOT
[Civilian]
Side=Civilian
MultiplayPassive=yes
[Indigo]
Side=GDI
Multiplay=yes
[Ochre]
Side=Nod
Multiplay=yes
[Sides]
GDI=Indigo
Nod=Ochre
Civilian=Civilian
[Countries]
0=Indigo
1=Ochre
2=Civilian
[Colors]
${mpAllowedColors.map((name, i) => `${name}=${20 * i},220,200`).join("\n")}
[BuildingTypes]
0=DEPOT
[DEPOT]
Strength=200
Armor=steel
Capturable=yes
Owner=Indigo,Ochre
Sight=4
[InfantryTypes]
0=MECHANIC
[MECHANIC]
Strength=50
Speed=6
Sight=4
Engineer=yes
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
0=VAN
[VAN]
Strength=40
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CombatDamage]
C4Warhead=DAMAGE
[Warheads]
0=DAMAGE
[DAMAGE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[MultiplayerDialogSettings]
MinMoney=0
MaxMoney=9999
MinUnitCount=0
MaxUnitCount=1
TechLevel=10
[OverlayTypes]
${overlayTypes}
[Clear]
Foot=100%
Buildable=yes
${emptyRuleSections}
`);
const art = new IniFile("[DEPOT]\nFoundation=1x1\n[VAN]\nVoxel=yes\n[MECHANIC]\n");
// No overlays: 32 Format5 packets, each an 8192-byte Format80 fill followed by end-of-stream.
function solidOverlayPack(value: number) {
    const packet = [5, 0, 0, 32, 0xfe, 0, 32, value, 0x80];
    return uint8ArrayToBase64String(Array.from({ length: 32 }, () => packet).flat());
}
const scenario = (passive: boolean) => `[Basic]
Name=Depot capture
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
1=26026
[Structures]
0=${passive ? "Civilian" : "Amber"},DEPOT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0
1=${passive ? "Amber" : "Blue"},MECHANIC,256,20,21,1,Guard,0,None,0,0,0,0
2=Blue,MECHANIC,256,20,23,1,Guard,0,None,0,0,0,0
`;

function makeScenario({ passiveDepot = false, useYrMod = true } = {}) {
    const map = new MapFile().fromString(scenario(passiveDepot));
    const flatSnow = {
        getTileImage: () => ({ terrainType: TerrainType.Clear, rampType: 0, height: 0 }),
        isCliffTile: () => false, isHighBridgeBoundaryTile: () => false,
    };
    const authored = rules.clone();
    if (passiveDepot) authored.getSection("General")!.set("EngineerAlwaysCaptureTech", "yes");
    const ui = new IniFile(useYrMod ? "[UISettings]\nAllowMultiEngineer=no" : "[UISettings]");
    const policy = readMultiEngineerPolicy(useYrMod, undefined, ui.getSection("UISettings"));
    expect(policy).toBe(useYrMod ? "ares-authored" : "legacy");
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Depot scenario,local.ini,standard,yes"), () => authored);
    const players = ["Blue", "Amber"].map((name, i) => ({ name, countryId: i, colorId: i, startPos: i, teamId: i }));
    const game = GameFactory.create(map as any, flatSnow, authored, art, new IniFile(), new IniFile(), [],
        71, 1, {
            gameSpeed: 5, gameMode: 0, credits: 0, unitCount: 0, maxSlots: 2, shortGame: false,
            multiEngineer: false, cratesAppear: false, superWeapons: false, humanPlayers: players, aiPlayers: [],
        } as any, modes, true, {}, undefined, new BoxedVar(false),
        new BoxedVar(-1), undefined, policy);
    expect(game.gameOpts.multiEngineer).toBe(useYrMod);
    expect(game.campaignMode).toBe(false);
    const blue = game.getPlayerByName("Blue"), amber = game.getPlayerByName("Amber");
    game.init(blue);
    game.start();
    expect(game.alliances.areAllied(blue, amber)).toBe(false);
    const all = game.getWorld().getAllObjects();
    const depot = all.find((o): o is Building => o instanceof Building && o.name === "DEPOT")!;
    const team = all.filter((o): o is Infantry => o instanceof Infantry && o.name === "MECHANIC");
    const trace: { kind: "enter" | "capture"; tick: number; old: any; owner: any; unitId?: number }[] = [];
    game.events.subscribe(EventType.EnterObject, (e: any) => {
        if (e.target === depot) trace.push({ kind: "enter", tick: game.currentTick, old: depot.owner, owner: e.source.owner, unitId: e.source.id });
    });
    game.events.subscribe(EventType.BuildingCapture, (e: any) => {
        if (e.target === depot) trace.push({ kind: "capture", tick: game.currentTick, old: e.oldOwner, owner: e.target.owner });
    });
    function sendEngineer(engineer: Infantry, pointer: PointerType) {
        expect(engineer.isSpawned).toBe(true);
        expect(engineer.tile).not.toBe(depot.tile);
        const unitOwner = engineer.owner, previous = depot.owner, eventCount = trace.length;
        // Feed the normal desktop hover/click decision a picked game object; no GPU hit-test is needed.
        const selection = game.getUnitSelection();
        const selector = new UnitSelectionHandler(undefined, undefined, unitOwner, selection, undefined, 2);
        selector.selectSingleUnit(engineer);
        const selected = selection.getSelectedUnits();
        expect(selected).toEqual([engineer]);
        const mouse = DefaultActionHandler.factory(undefined, selection, selector, unitOwner, game.map, game, game.rules.audioVisual);
        const hover = { gameObject: depot, tile: depot.tile };
        mouse.update(hover, selected, false, {});
        expect(mouse.getPointerType(false)).toBe(pointer);
        const factory = new ActionFactory(), queue = new ActionQueue();
        new ActionFactoryReg().register(factory, game, unitOwner.name);
        const recorded: unknown[][] = [];
        const turns = new SoloPlayTurnManager(game, unitOwner, queue, undefined, {
            recordActions: (_tick, actions) => recorded.push(actions),
        });
        turns.init();
        const input = new ActionsApi(game as any, factory, queue, unitOwner);
        const clicked: OrderType[] = [];
        mouse.onOrder.subscribe(({ orderType, target }) => {
            clicked.push(orderType);
            expect(target.obj).toBe(depot);
            input.orderUnits(selected.map((unit: Infantry) => unit.id), orderType, target.obj.id);
        });
        expect(mouse.execute(hover, selected, ActionFilter.All, false, false, {})).toBe(true);
        expect(clicked).toEqual([OrderType.Capture]);
        const start = game.currentTick;
        // The skirmish turn manager, not the test, dispatches the commands and advances the game.
        try {
            turns.doGameTurn(start * turns.getTurnMillis());
            expect(recorded).toHaveLength(1);
            expect(recorded[0]).toHaveLength(2);
            expect(recorded[0][0]).toBeInstanceOf(SelectUnitsAction);
            expect(recorded[0][1]).toBeInstanceOf(OrderUnitsAction);
            expect(trace).toHaveLength(eventCount); // first tick accepted the order, not the capture
            for (let i = 1; i < 300 && engineer.isSpawned; i++) {
                turns.doGameTurn(game.currentTick * turns.getTurnMillis());
            }
        } finally {
            turns.dispose();
        }
        expect(engineer.isSpawned).toBe(false);
        expect(game.getWorld().hasObjectId(engineer.id)).toBe(false);
        expect(unitOwner.getOwnedObjectById(engineer.id)).toBeUndefined();
        const observed = trace.slice(eventCount);
        expect(observed.map(e => e.kind)).toEqual(pointer === PointerType.EngineerDamage ? ["enter"] : ["enter", "capture"]);
        expect(observed[0].tick).toBeGreaterThan(start);
        expect(observed[0].unitId).toBe(engineer.id);
        expect(observed[0].old).toBe(previous);
        expect(observed[0].owner).toBe(unitOwner);
        if (observed.length === 2) {
            expect(observed[1].tick).toBe(observed[0].tick);
            expect(observed[1].old).toBe(previous);
            expect(observed[1].owner).toBe(unitOwner);
        }
    }
    return { game, blue, amber, depot, team, trace, sendEngineer };
}

test("engineers walk to an enemy depot: damage, damage, capture exactly at the HP threshold", () => {
    const { game, blue, amber, depot, team, trace, sendEngineer } = makeScenario();
    expect(team).toHaveLength(3);
    expect(depot.healthTrait.getHitPoints()).toBe(200);
    expect(depot.owner).toBe(amber);
    for (let i = 0; i < team.length; i++) {
        const capture = i === 2;
        expect(team[i].owner).toBe(blue);
        expect(blue.buildingsCaptured).toBe(0);
        sendEngineer(team[i], capture ? PointerType.Occupy : PointerType.EngineerDamage);
        expect(depot.healthTrait.getHitPoints()).toBe(i === 0 ? 150 : 100);
        expect(depot.owner).toBe(capture ? blue : amber);
    }
    for (let i = 0; i < 15; i++) game.update();
    expect(trace.filter(e => e.kind === "capture")).toHaveLength(1);
    expect(blue.buildingsCaptured).toBe(1);
});

test("a full-health passive-country depot stays capturable for a second, hostile house", () => {
    const { blue, amber, depot, team, trace, sendEngineer } = makeScenario({ passiveDepot: true });
    const firstCountry = depot.initialFactoryOwnerId;
    expect(depot.owner.country.isMultiplayerPassive).toBe(true);
    expect(firstCountry?.toLowerCase()).toBe("civilian");
    for (const player of [blue, amber]) {
        const engineer = team.find(o => o.isSpawned && o.owner === player)!;
        expect(depot.healthTrait.getHitPoints()).toBe(200);
        sendEngineer(engineer, PointerType.Occupy);
        expect(depot.owner).toBe(player);
        expect(depot.healthTrait.getHitPoints()).toBe(200);
        expect(depot.initialFactoryOwnerId).toBe(firstCountry);
        expect(player.buildingsCaptured).toBe(1);
    }
    expect(trace.map(e => e.kind)).toEqual(["enter", "capture", "enter", "capture"]);
});

test("vanilla skirmish with the box off captures on the first healthy enemy entry", () => {
    const { blue, amber, depot, team, trace, sendEngineer } = makeScenario({ useYrMod: false });
    expect(depot.owner).toBe(amber);
    expect(depot.healthTrait.getHitPoints()).toBe(200);
    sendEngineer(team[0], PointerType.Occupy);
    expect(depot.owner).toBe(blue);
    expect(depot.healthTrait.getHitPoints()).toBe(200);
    expect(blue.buildingsCaptured).toBe(1);
    expect(trace.map(e => e.kind)).toEqual(["enter", "capture"]);
});
