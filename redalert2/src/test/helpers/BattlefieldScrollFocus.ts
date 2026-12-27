import { CameraPan } from "@/engine/renderable/CameraPan";
import { ArrowScrollHandler } from "@/gui/screen/game/worldInteraction/ArrowScrollHandler";
import { MapScrollHandler } from "@/gui/screen/game/worldInteraction/MapScrollHandler";
import { WorldInteraction } from "@/gui/screen/game/worldInteraction/WorldInteraction";
import { BoxedVar } from "@/util/BoxedVar";
import { EventDispatcher } from "@/util/event";

// Authored UI harness. Camera, scroll math and WorldInteraction input lifecycle
// are production classes. No mission, external content, or simulation commands.
export function makeScrollFocusScene(doc: Document, canvas: HTMLCanvasElement) {
    const camera = new CameraPan(new BoxedVar(false));
    camera.setPanLimits({x: -10000, y: -10000, width: 20000, height: 20000});
    const beforeCamera = new EventDispatcher(), frame = new EventDispatcher();
    const viewport = {x: 0, y: 0, width: 300, height: 300};
    const scene = {onBeforeCameraUpdate: beforeCamera, viewport, add(){}, remove(){}};
    const pointer = {setPointerType(){}, getPosition(){return {x:150,y:150};}};
    const mapScroll = new MapScrollHandler(canvas, camera, pointer, new BoxedVar(5), scene);
    const arrow = new ArrowScrollHandler(mapScroll);
    const callbacks = new Map<string, (e:any)=>void>();
    const pointerEvents = {
        addEventListener(_:string, name:string, cb:any){callbacks.set(name,cb);},
        removeEventListener(_:string, name:string){callbacks.delete(name);},
    };
    const hover = {onHoverChange:new EventDispatcher(),getCurrentHover(){},update(){},dispose(){}};
    const minimap = Object.fromEntries(["onClick","onRightClick","onMouseOver","onMouseMove","onMouseOut"].map(k=>[k,new EventDispatcher()]));
    const selection = {onUserSelectionChange:new EventDispatcher(),getHash:()=>1,getSelectedUnits:()=>[],cancelBoxSelect(){},dispose(){}};
    const wi = new WorldInteraction(scene, pointer, pointerEvents, {dispose(){}}, mapScroll, hover,
        {init(){},dispose(){},reset(){}}, {}, selection, {}, {handleKeyDown(){},handleKeyUp(){},dispose(){}}, arrow,
        {cancel:()=>mapScroll.cancelForceScroll()}, {minimap}, {}, doc, {onFrame:frame}, {}, {value:true}, {value:false}, undefined);
    wi.init();
    let time = 0;
    return {
        frame(count=1){while(count-->0){time+=20;frame.dispatch(null,time);beforeCamera.dispatch(null,time);}return camera.getPan();},
        movePointer(x:number,y:number){callbacks.get("mousemove")?.({pointer:{x,y}});},
        enabled(value:boolean){wi.setEnabled(value);},
        dispose(){wi.dispose();},
    };
}
