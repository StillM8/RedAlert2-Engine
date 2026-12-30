import {expect,test} from "bun:test";
import * as THREE from "three";
import {Minimap} from "@/gui/screen/game/component/Minimap";
import {EventDispatcher} from "@/util/event";

// Actual Minimap render lifecycle and event dispatch; only Canvas2D and
// pointer delivery stand in for browser devices, not gameplay or art.
function fixture(){
    const player={},tileChange=new EventDispatcher(),events=new EventDispatcher();
    const game={map:{tiles:{getMapSize:()=>({width:4,height:4})},tileOccupation:{onChange:tileChange.asEvent()}},
        mapShroudTrait:{getPlayerShroud:()=>undefined},alliances:{},rules:{general:{paradrop:{}}},speed:{value:1},
        events:{subscribe:(_type:any,_handler:any)=>()=>{}}};
    const radar={eventMinRadius:1,eventSpeed:1,eventRotationSpeed:1,eventColorSpeed:1,getEventVisibilityDuration:()=>1};
    const minimap=new Minimap(game,player,0xffffff,radar) as any;
    const handlers=new Map<any,Map<string,(event:any)=>void>>();
    minimap.setPointerEvents({addEventListener(mesh:any,name:string,fn:any){
        const map=handlers.get(mesh)??new Map();handlers.set(mesh,map);map.set(name,fn);
        return ()=>{map.delete(name);if(!map.size)handlers.delete(mesh);};
    }});
    minimap.renderMinimap=(size:any)=>{
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial()),texture=new THREE.Texture(),wrapperObj=new THREE.Object3D();
        wrapperObj.add(mesh);minimap.minimapRenderer={canvasToDxy:(x:number,y:number)=>({x,y}),dxyToCanvas:(x:number,y:number)=>({x,y})};
        return {mesh,texture,wrapperObj,canvasLayoutSize:size};
    };
    minimap.computeIntersectionTile=(uv:any)=>[uv.x,uv.y];
    minimap.setFitSize({width:20,height:20});minimap.create3DObject();
    const trace:any[]=[];
    for(const [ev,name] of [[minimap.onMouseOver,"over"],[minimap.onMouseOut,"out"],[minimap.onMouseMove,"move"],[minimap.onClick,"click"],[minimap.onRightClick,"right"]])
        ev.subscribe((data:any)=>trace.push([name,data??null]));
    const emit=(mesh:any,name:string,event:any={})=>handlers.get(mesh)?.get(name)?.(event);
    return {minimap,handlers,trace,emit};
}
const move=(x:number,y:number)=>({intersection:{uv:{x,y}}});

test("radar mouseout cancels queued movement before next frame, fresh entry works",()=>{
    const {minimap,trace,emit}=fixture();try{
        const mesh=minimap.mesh;emit(mesh,"mouseover");emit(mesh,"mousemove",move(.2,.4));
        emit(mesh,"mouseout");minimap.update(100);
        expect(trace).toEqual([["over",null],["out",null]]);
        emit(mesh,"mouseover");const event=move(.3,.5);emit(mesh,"mousemove",event);event.intersection.uv.x=.9;
        minimap.update(200);expect(trace).toEqual([["over",null],["out",null],["over",null],["move",[.3,.5]]]);
    }finally{minimap.destroy();}
});

test("radar replacement detaches only former mesh listeners, cancels old hover, preserves actual click/touch",()=>{
    const {minimap,handlers,trace,emit}=fixture();
    const first=minimap.mesh;
    try{
        expect(handlers.size).toBe(1);expect(handlers.get(first)?.size).toBe(4);
        emit(first,"mouseover");emit(first,"mousemove",move(.1,.2));
        minimap.setFitSize({width:40,height:30});const second=minimap.mesh;
        expect(second).not.toBe(first);expect(handlers.has(first)).toBe(false);expect(handlers.size).toBe(1);
        emit(first,"mousemove",move(.9,.9));minimap.update(100);
        expect(trace).toEqual([["over",null],["out",null]]);
        emit(second,"mouseover");emit(second,"mousemove",move(.4,.6));minimap.update(200);
        emit(second,"click",{...move(.2,.3),button:0,isTouch:false});
        emit(second,"click",{...move(.5,.6),button:2,isTouch:false});
        emit(second,"click",{...move(.7,.8),button:0,isTouch:true});
        expect(trace).toEqual([["over",null],["out",null],["over",null],["move",[.4,.6]],["click",[.2,.3]],["right",[.5,.6]],["right",[.7,.8]]]);
        minimap.setFitSize({width:40,height:30});expect(minimap.mesh).toBe(second);expect(handlers.size).toBe(1);
        minimap.setFitSize({width:30,height:20});expect(handlers.has(second)).toBe(false);expect(handlers.size).toBe(1);
    }finally{minimap.destroy();}
    expect(handlers.size).toBe(0);
});
