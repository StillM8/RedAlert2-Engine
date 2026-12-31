import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { IniFile } from '@/data/IniFile';
import { MapFile } from '@/data/MapFile';
import { Coords } from '@/game/Coords';
import { IsoCoords } from '@/engine/IsoCoords';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { MapPanningHelper } from '@/engine/util/MapPanningHelper';
import { MapTileIntersectHelper } from '@/engine/util/MapTileIntersectHelper';
import { EntityIntersectHelper } from '@/engine/util/EntityIntersectHelper';
import { RaycastHelper } from '@/engine/util/RaycastHelper';
import { WorldViewportHelper } from '@/engine/util/WorldViewportHelper';
import { MapHoverHandler } from '@/gui/screen/game/worldInteraction/MapHoverHandler';
import { PlacementMode } from '@/gui/screen/game/worldInteraction/PlacementMode';
import { ActionFilter, DefaultActionHandler } from '@/gui/screen/game/worldInteraction/DefaultActionHandler';
import { UnitSelectionHandler } from '@/gui/screen/game/worldInteraction/UnitSelectionHandler';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { SelectionLevel } from '@/game/gameobject/selection/SelectionLevel';
import { rules, art, solidOverlayPack } from '@/test/helpers/AuthoredRelayContent';
import { startAuthoredNpatchSkirmish } from '@/test/helpers/AuthoredNpatchSkirmish';

// Authored flat map/rules with a legal top-row preplaced structure. Use the
// shipping game map/occupation, camera pan limits (free camera disabled),
// tile picker, THREE raycaster, entity picker and hover event lifecycle.
// Plain authored cuboids represent visible structure/unit shapes; no art files.
function fixture(foundation = '2x2') {
    const cfg = rules.clone().mergeWith(new IniFile('[DEPOT]\nSelectable=yes\n[VAN]\nSelectable=yes'));
    const gameArt = art.clone().mergeWith(new IniFile(`[DEPOT]\nFoundation=${foundation}`));
    const file = new MapFile().fromString(`[Basic]
Name=Authored top-edge structure geometry
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,1,19,20
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=13014
1=26026
[Structures]
0=Blue,DEPOT,256,14,13,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,18,17,0,Guard,None,0,0,0,0,0,0`);
    const started = startAuthoredNpatchSkirmish(cfg, file, 'none', gameArt);
    const { game, local, turns } = started;
    const priorOrigin = (IsoCoords as any).worldOrigin;
    IsoCoords.init({ x: 0, y: game.map.mapBounds.getFullSize().width * Coords.getWorldTileSize() / 2 });
    const viewport = { x: 0, y: 0, width: 700, height: 450 };
    const world = WorldScene.factory(viewport, new BoxedVar(false), new BoxedVar(ShadowQuality.Off));
    const building = [...local.buildings].find((o: any) => o.name === 'DEPOT')! as any;
    const unit = local.getOwnedObjects().find((o: any) => o.name === 'VAN')! as any;
    if (!building?.isSpawned || !unit?.isSpawned) throw Error('Missing actual placed structure/unit');
    const size = game.map.mapBounds.getLocalSize();
    const leftTop = IsoCoords.screenTileToScreen(size.x, size.y);
    const rightBottom = IsoCoords.screenTileToScreen(size.x + size.width, size.y + size.height - 1);
    const bounds = { x: leftTop.x, y: leftTop.y, width: rightBottom.x - leftTop.x, height: rightBottom.y - leftTop.y };
    const panning = new MapPanningHelper(game.map);
    const limits = panning.computeCameraPanLimits(viewport, bounds);
    world.cameraPan.setPanLimits(limits);
    world.cameraPan.setPan(panning.computeCameraPanFromTile(building.tile.rx, building.tile.ry));
    world.updateCamera(world.cameraPan.getPan(), 1);

    const root = new THREE.Group();
    const selection = game.getUnitSelection();
    const shapeMaterial = new THREE.MeshBasicMaterial();
    const foundationSize = building.getFoundation();
    const height = Coords.tileHeightToWorld(7);
    const structureShape = new THREE.Mesh(new THREE.BoxGeometry(foundationSize.width * 256, height, foundationSize.height * 256), shapeMaterial);
    structureShape.position.set((building.tile.rx + foundationSize.width / 2) * 256, height / 2, (building.tile.ry + foundationSize.height / 2) * 256);
    const unitShape = new THREE.Mesh(new THREE.BoxGeometry(96, 110, 96), shapeMaterial);
    unitShape.position.set((unit.tile.rx + .5) * 256, 55, (unit.tile.ry + .5) * 256);
    const make = (gameObject: any, mesh: THREE.Mesh) => {
        mesh.userData.id = String(gameObject.id);
        root.add(mesh);
        return { gameObject, selectionModel: selection.getOrCreateSelectionModel(gameObject), getIntersectTarget: () => mesh };
    };
    const buildingEntity = make(building, structureShape), unitEntity = make(unit, unitShape);
    root.updateMatrixWorld(true);
    const manager = {
        getRenderableContainer: () => ({ get3DObject: () => root }),
        getRenderableById: (id: string) => [buildingEntity, unitEntity].find(r => String(r.gameObject.id) === id),
        getRenderableByGameObject: (o: any) => [buildingEntity, unitEntity].find(r => r.gameObject === o),
    };
    const tiles = new MapTileIntersectHelper(game.map, world);
    const raycast = new RaycastHelper(world);
    const entities = new EntityIntersectHelper(game.map, manager as any, tiles, raycast, world, new WorldViewportHelper(world));
    const frames = new EventDispatcher();
    const hover = new MapHoverHandler(entities, tiles, game.map, undefined, { onFrame: frames });
    const selectionHandler = new UnitSelectionHandler(world, undefined, local, selection, entities, game.rules.general.veteran.veteranCap, 'none', game);
    const defaultAction = DefaultActionHandler.factory(manager, selection, selectionHandler, local, game.map, game, game.rules.audioVisual);
    const clickSelect = () => {
        const h = hover.getCurrentHover();
        return h ? defaultAction.execute(h, selectionHandler.getSelectedUnits(), ActionFilter.SelectOnly, true, false, {}) : false;
    };
    const events: any[] = [];
    hover.onHoverChange.subscribe((h: any) => events.push(h ? { id: h.gameObject?.id ?? null, tile: [h.tile.rx, h.tile.ry] } : null));
    const project = (x: number, y: number, z: number) => {
        const p = new THREE.Vector3(x, y, z).project(world.camera);
        return { x: (p.x + 1) * viewport.width / 2, y: (1 - p.y) * viewport.height / 2 };
    };
    const inside = (p: {x:number;y:number}) => p.x >= 0 && p.y >= 0 && p.x < viewport.width && p.y < viewport.height;
    const hit = (p: {x:number;y:number}) => entities.getEntityAtScreenPoint(p);
    // Project physically located points along the visible authored structure,
    // not a predetermined ray hit or fake tile accessor. Require a real empty
    // ground pick and the same actual concrete building hit within the viewport.
    const edgePoint = () => {
        for (let i = 1; i <= 28; i++) {
            const p = project(structureShape.position.x, height * i / 28, structureShape.position.z);
            if (inside(p) && !tiles.getTileAtScreenPoint(p) && hit(p)?.renderable === buildingEntity) return p;
        }
        throw Error('No actual projected structure hit beyond the authored hard tile edge');
    };
    const projectGround = (p: {x:number;y:number}) => {
        const origin = IsoCoords.worldToScreen(0, 0), pan = world.cameraPan.getPan();
        return IsoCoords.screenToWorld(p.x - viewport.width / 2 + origin.x + pan.x, p.y - viewport.height / 2 + origin.y + pan.y);
    };
    const form = (t: any) => [t.rx, t.ry];
    const clickGround = (t: any) => tiles.getTileCenterScreenPoint(t);
    const foundationTiles = game.map.tileOccupation.calculateTilesForGameObject(building.tile, building);
    return { game, local, building, unit, foundationTiles, buildingEntity, unitEntity, viewport, bounds, world, limits, tiles, raycast, entities, hover, events, frames,
        edgePoint, hit, inside, form, clickGround, structureShape, unitShape, project, projectGround, selection, clickSelect,
        dispose() { hover.dispose(); selectionHandler.dispose(); world.dispose(); structureShape.geometry.dispose(); unitShape.geometry.dispose(); shapeMaterial.dispose(); turns.dispose(); game.dispose(); (IsoCoords as any).worldOrigin = priorOrigin; } };
}

test('actual clamped authored map: legal multi-cell foundation and unit hover preserve concrete identity and tile', () => {
    const f = fixture();
    try {
        expect(f.foundationTiles).toHaveLength(4);
        expect(f.foundationTiles.every((t: any) => f.game.map.mapBounds.isWithinBounds(t) && f.game.map.tileOccupation.isTileOccupiedBy(t, f.building))).toBe(true);
        for (const tile of f.foundationTiles) {
            const point = f.clickGround(tile);
            expect(f.inside(point)).toBe(true);
            expect(f.tiles.getTileAtScreenPoint(point)).toBe(tile);
            expect(f.hit(point)?.renderable).toBe(f.buildingEntity);
            f.hover.update(point, true);
            expect(f.hover.getCurrentHover().gameObject).toBe(f.building);
            expect(f.hover.getCurrentHover().tile).toBe(tile);
            expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Hover);
        }
        expect(f.clickSelect()).toBe(true);
        expect(f.selection.getSelectedUnits()).toEqual([f.building]);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.SelectedHover);
        const unitPoint = f.project(f.unitShape.position.x, f.unitShape.position.y, f.unitShape.position.z);
        expect(f.inside(unitPoint)).toBe(true);
        expect(f.hit(unitPoint)?.renderable).toBe(f.unitEntity);
        f.hover.update(unitPoint, true);
        expect(f.hover.getCurrentHover().gameObject).toBe(f.unit);
        expect(f.hover.getCurrentHover().tile).toBe(f.unit.tile);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Selected);
        expect(f.unitEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Hover);
        expect(f.clickSelect()).toBe(true);
        expect(f.selection.getSelectedUnits()).toEqual([f.unit]);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.None);
        expect(f.unitEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.SelectedHover);
        const empty = f.game.map.tiles.getByMapCoords(17, 15)!;
        const emptyPoint = f.clickGround(empty);
        expect(f.tiles.getTileAtScreenPoint(emptyPoint)).toBe(empty);
        expect(f.hit(emptyPoint)).toBeUndefined();
        f.hover.update(emptyPoint, true);
        expect(f.hover.getCurrentHover().gameObject).toBeUndefined();
        expect(f.hover.getCurrentHover().tile).toBe(empty);
        expect(f.unitEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Selected);
        expect(f.selection.getSelectedUnits()).toEqual([f.unit]);
    } finally { f.dispose(); }
});

test('actual visible multi-cell structure over no ground tile clears hover without inventing a placement cell', () => {
    const f = fixture();
    try {
        const normal = f.clickGround(f.building.tile);
        f.hover.update(normal, true);
        expect(f.hover.getCurrentHover().gameObject).toBe(f.building);
        expect(f.hover.getCurrentHover().tile).toBe(f.building.tile);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Hover);
        expect(f.clickSelect()).toBe(true);
        expect(f.selection.getSelectedUnits()).toEqual([f.building]);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.SelectedHover);
        const edge = f.edgePoint();
        expect(f.inside(edge)).toBe(true);
        expect(f.tiles.getTileAtScreenPoint(edge)).toBeUndefined();
        const hit = f.hit(edge)!;
        expect(hit.renderable).toBe(f.buildingEntity);
        expect(f.raycast.intersect(edge, [f.structureShape], false)[0]?.object).toBe(f.structureShape);
        const pan = f.world.cameraPan.getPan(), groundProjection = f.projectGround(edge);
        expect(pan.y).toBe(f.limits.y);
        expect(pan.x).toBeWithin(f.limits.x, f.limits.x + f.limits.width + 1);
        expect(f.game.map.mapBounds.isWithinHardBounds(groundProjection)).toBe(false);
        expect(f.game.map.tiles.getByMapCoords(Math.floor(groundProjection.x / 256), Math.floor(groundProjection.y / 256))).toBeUndefined();
        console.log('AUTHORED_HARD_EDGE ' + JSON.stringify({ foundation: f.form(f.building.tile), size: f.building.getFoundation(), edge, limits: f.limits, pan,
            realHit: hit.renderable.gameObject.id, hitPoint: hit.point.toArray(), groundProjection, ground: null }));
        f.hover.update(edge, true);
        expect(f.hover.getCurrentHover()).toBeUndefined();
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.Selected);
        expect(f.clickSelect()).toBe(false);
        expect(f.selection.getSelectedUnits()).toEqual([f.building]);
        expect(f.events).toEqual([{ id: f.building.id, tile: f.form(f.building.tile) }, null]);
        f.frames.dispatch(undefined, 40);
        f.frames.dispatch(undefined, 260);
        expect(f.events).toHaveLength(2); // stationary genuine idle ray, no repeated clear
        expect(f.hover.getCurrentHover()).toBeUndefined();
        f.hover.update(normal, true);
        expect(f.hover.getCurrentHover().gameObject).toBe(f.building);
        expect(f.events).toHaveLength(3);
        expect(f.buildingEntity.selectionModel.getSelectionLevel()).toBe(SelectionLevel.SelectedHover);
    } finally { f.dispose(); }
});

test('actual one-cell structure sprite still uses its genuine anchor for the existing off-ground selection path', () => {
    const f = fixture('1x1');
    try {
        const edge = f.edgePoint();
        expect(f.tiles.getTileAtScreenPoint(edge)).toBeUndefined();
        expect(f.hit(edge)?.renderable).toBe(f.buildingEntity);
        f.hover.update(edge, true);
        expect(f.hover.getCurrentHover().gameObject).toBe(f.building);
        expect(f.hover.getCurrentHover().tile).toBe(f.building.tile);
        expect(f.hover.getCurrentHover().groundTile).toBeUndefined();
    } finally { f.dispose(); }
});


test('actual placement mode clears the previous preview and dispatches no placement when the multi-cell shape is outside the tile map', () => {
    const f = fixture();
    const placement = PlacementMode.factory(f.game, f.local, { onFrame: f.frames }, f.world, { play() {} });
    let requests = 0;
    placement.onBuildingPlaceRequest.subscribe(() => requests++);
    const receiveHover = (h: any) => placement.hover(h, false);
    f.hover.onHoverChange.subscribe(receiveHover);
    const model = (placement as any).placementGridModel;
    const credits = f.local.credits;
    try {
        placement.enter();
        placement.setBuilding(f.building.rules);
        const ground = f.game.map.tiles.getByMapCoords(17, 15)!;
        f.hover.update(f.clickGround(ground), true);
        f.frames.dispatch(undefined, 20);
        expect(model.visible).toBe(true);
        expect(model.tiles.length).toBeGreaterThan(0); // actual construction-worker preview
        const edge = f.edgePoint();
        expect(f.hit(edge)?.renderable).toBe(f.buildingEntity);
        expect(f.tiles.getTileAtScreenPoint(edge)).toBeUndefined();
        f.hover.update(edge, true);
        f.frames.dispatch(undefined, 40);
        expect(model.visible).toBe(false);
        expect(model.rangeIndicator).toBeUndefined();
        expect((placement as any).currentTile).toBeUndefined();
        expect(placement.execute(f.hover.getCurrentHover(), false)).toBe(false);
        expect(requests).toBe(0);
        expect(f.local.credits).toBe(credits);
        f.hover.update(f.clickGround(ground), true);
        f.frames.dispatch(undefined, 60);
        expect(model.visible).toBe(true);
        expect((placement as any).currentTile).toBe(ground);
    } finally {
        f.hover.onHoverChange.unsubscribe(receiveHover);
        placement.dispose();
        f.dispose();
    }
});
