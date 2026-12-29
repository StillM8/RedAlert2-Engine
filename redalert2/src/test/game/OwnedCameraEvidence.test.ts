import {expect,test} from "bun:test";
import * as THREE from "three";
import {BoxedVar} from "@/util/BoxedVar";
import {Coords} from "@/game/Coords";
import {IsoCoords} from "@/engine/IsoCoords";
import {MapBounds} from "@/game/map/MapBounds";
import {MapPanningHelper} from "@/engine/util/MapPanningHelper";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {ShadowQuality} from "@/engine/renderable/entity/unit/ShadowQuality";
import {projectUnclampedNdc,playwrightChordForBinding} from "@/test/helpers/OwnedCameraEvidence";

// Authored numeric layout, not a rendered retail match or owner asset. Use the
// shipping isometric map bounds, pan/camera math and projection, including a
// near-edge start similar to the named diagnostic's shape.
test("normal start pan frames an owned tile in the real camera math, while top-edge drift does not pass a clamped pointer coordinate",()=>{
    const bounds=new MapBounds().fromMapFile({fullSize:{width:65,height:65},localSize:{x:2,y:4,width:61,height:59}},{getCutoffTileHeight:()=>9});
    const oldOrigin=(IsoCoords as any).worldOrigin;
    IsoCoords.init({x:0,y:bounds.getFullSize().width*Coords.getWorldTileSize()/2});
    const size=bounds.getLocalSize(),tl=IsoCoords.screenTileToScreen(size.x,size.y),br=IsoCoords.screenTileToScreen(size.x+size.width,size.y+size.height-1);
    const screenBounds={x:tl.x,y:tl.y,width:br.x-tl.x,height:br.y-tl.y},viewport={x:0,y:0,width:1104,height:690};
    const scene=WorldScene.factory(viewport,new BoxedVar(false),new BoxedVar(ShadowQuality.Off));
    try {
    const helper=new MapPanningHelper({tiles:{getByMapCoords:()=>({z:0}),getPlaceholderTile:()=>({z:0})}});
    const limits=helper.computeCameraPanLimits(viewport,screenBounds);scene.cameraPan.setPanLimits(limits);
    const startPan=helper.computeCameraPanFromTile(38,86);scene.cameraPan.setPan(startPan);
    scene.updateCamera(scene.cameraPan.getPan(),1);
    const point=Coords.tile3dToWorld(38.5,86.5,0),project=()=>projectUnclampedNdc(new THREE.Vector3(point.x,point.y,point.z).project(scene.camera),viewport);
    const start=project()!;
    expect(start.inside).toBe(true);expect(Math.abs(start.centerOffset.y)).toBeLessThan(3);
    // The start is close to the left map boundary and may be clamped there;
    // it remains fully inside the world viewport, not incorrectly centered
    // on a hidden tile beyond the map.
    expect(start.x).toBeGreaterThan(200);expect(start.x).toBeLessThan(viewport.width-80);
    scene.cameraPan.setPan({x:limits.x,y:limits.y});scene.updateCamera(scene.cameraPan.getPan(),1);
    const drift=project()!;
    expect(drift.inside).toBe(false);expect(drift.y).toBeGreaterThan(viewport.height);
    expect(projectUnclampedNdc({x:0,y:0,z:2},viewport)?.inside).toBe(false);
    expect(projectUnclampedNdc({x:1.01,y:0,z:0},viewport)?.inside).toBe(false);
    expect(projectUnclampedNdc({x:0,y:0,z:NaN},viewport)).toBeUndefined();
    console.log("Authored camera geometry only",JSON.stringify({start,drift,limits}));
    } finally { scene.dispose(); (IsoCoords as any).worldOrigin=oldOrigin; }
});

test("actual configured physical key binding translation requires a recognized unmodified or modified key",()=>{
    expect(playwrightChordForBinding({keyCode:36})).toBe("Home");
    expect(playwrightChordForBinding({keyCode:78})).toBe("KeyN");
    expect(playwrightChordForBinding({keyCode:32})).toBe("Space");
    expect(playwrightChordForBinding({keyCode:78,ctrlKey:true,shiftKey:true})).toBe("Control+Shift+KeyN");
    expect(playwrightChordForBinding({keyCode:113})).toBe("F2");
    expect(playwrightChordForBinding({keyCode:0})).toBeUndefined();
});
