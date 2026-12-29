import * as THREE from "three";
import {EntityIntersectHelper} from "@/engine/util/EntityIntersectHelper";
import {RaycastHelper} from "@/engine/util/RaycastHelper";
import {WorldViewportHelper} from "@/engine/util/WorldViewportHelper";
import {MapHoverHandler} from "@/gui/screen/game/worldInteraction/MapHoverHandler";
import {ActionFilter,DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startFallImpactScenario} from "./NpatchFallImpact";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function runB46Selection(edition:NpatchEdition,lethal:boolean,preselected:boolean){
    const g=startFallImpactScenario(edition,"infantry",false,lethal?25:3);
    const game=g.game,flyer=game.world.getAllObjects().find(o=>o.name==="TESTFLYER")! as any;
    const worldSelection=game.getUnitSelection(),player=flyer.owner;
    const model=worldSelection.getOrCreateSelectionModel(flyer);
    // Use an authored geometric hit target for this actual game object. The
    // shipped raycaster and entity-intersection traversal, not a predetermined
    // hit list, decide which entities are under the pointer.
    const root=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(50,50,50),new THREE.MeshBasicMaterial());
    const renderable={gameObject:flyer,selectionModel:model,getIntersectTarget:()=>mesh};
    mesh.userData.id=String(flyer.id);root.add(mesh);
    const manager={getRenderableContainer:()=>({get3DObject:()=>root}),
        getRenderableById:(id:string)=>id===String(flyer.id)?renderable:undefined,
        getRenderableByGameObject:(o:any)=>o===flyer?renderable:undefined};
    const camera=new THREE.OrthographicCamera(-250,250,250,-250,0.1,5000);
    const scene={camera,viewport:{x:0,y:0,width:800,height:800},cameraPan:{getPan:()=>({x:0,y:0})}};
    const tilePicker={getTileAtScreenPoint:()=>flyer.tile,intersectTilesByScreenPos:()=>[flyer.tile]};
    const intersection=new EntityIntersectHelper(game.map as any,manager as any,tilePicker,new RaycastHelper(scene),scene,new WorldViewportHelper(scene));
    const hover=new MapHoverHandler(intersection,tilePicker,game.map,undefined,undefined);
    const handler=new UnitSelectionHandler(scene,undefined,player,worldSelection,intersection,game.rules.general.veteran.veteranCap,edition,game);
    const clickHandler=DefaultActionHandler.factory(manager,worldSelection,handler,player,game.map,game,game.rules.audioVisual);
    const pointer={x:400,y:400};
    const box=new THREE.Box2(new THREE.Vector2(375,375),new THREE.Vector2(425,425));
    const updateScene=()=>{
        const p=flyer.position.worldPosition;
        mesh.position.copy(p);root.updateMatrixWorld(true);
        camera.position.set(p.x,p.y+800,p.z+600);camera.lookAt(p);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    };
    const snapshot=()=>({selected:handler.getSelectedUnits().map((o:any)=>o.id),rawSelected:worldSelection.isSelected(flyer),
        modelSelected:model.isSelected(),hover: hover.getCurrentHover()?.gameObject?.id??null});
    const pick=()=>intersection.getEntityAtScreenPoint(pointer)?.renderable.gameObject.id??null;
    const boxPick=()=>intersection.getEntitiesAtScreenBox(box).map((r:any)=>r.gameObject.id);
    const click=()=>clickHandler.execute(hover.getCurrentHover(),handler.getSelectedUnits(),ActionFilter.SelectOnly,true,false,{});
    try{
        updateScene();hover.update(pointer,true);
        const alive={pick:pick(),box:boxPick(),state:snapshot()};
        if(preselected){if(!click())throw Error("Live selection unexpectedly rejected");handler.createGroup(2);}
        const before=snapshot();
        g.attack();
        for(let i=0;i<180;i++){
            const s=g.read();if(s.crashing||(!lethal&&s.hp<10))break;
            g.step();
        }
        const impact=g.read();
        if((lethal&&(!impact.crashing||impact.destroyed||impact.elevation<=0))||(!lethal&&(impact.hp!==7||impact.crashing)))throw Error("Fixture failed to reach actual impact lifecycle");
        // No pointer movement between the hit and this first read: stale
        // already-hovered entities must not become input targets while dying.
        const staleHover=snapshot();
        updateScene();
        hover.update(pointer,true);
        const afterHit={pick:pick(),box:boxPick(),state:snapshot()};
        const accepted=click();const afterClick=snapshot();
        if(lethal)for(let i=0;i<150&&!g.read().destroyed;i++)g.step();
        const settled=g.read(),afterDeath=snapshot();
        return {id:flyer.id,alive,before,impact:{hp:impact.hp,elevation:impact.elevation,crashing:impact.crashing,destroyed:impact.destroyed,present:impact.present},
            staleHover,afterHit,accepted,afterClick,afterDeath,settled:{destroyed:settled.destroyed,present:settled.present}};
    }finally{hover.dispose();handler.dispose();mesh.geometry.dispose();mesh.material.dispose();g.dispose();}
}
