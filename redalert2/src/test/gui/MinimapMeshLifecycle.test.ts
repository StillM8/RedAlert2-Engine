import {expect,test} from "bun:test";
import * as THREE from "three";
import {Minimap} from "@/gui/screen/game/component/Minimap";
import {EventDispatcher} from "@/util/event";
import {RadarEventType} from "@/game/rules/general/RadarRules";
import {EventType} from "@/game/event/EventType";
import {ObjectCloakChangeEvent} from "@/game/event/ObjectCloakChangeEvent";

// Actual Minimap render lifecycle and event dispatch; only Canvas2D and
// pointer delivery stand in for browser devices, not gameplay or art.
function fixture(){
    const player={},tileChange=new EventDispatcher(),eventHandlers=new Map<number,(ev:any)=>void>();
    const game={map:{tiles:{getMapSize:()=>({width:4,height:4})},tileOccupation:{onChange:tileChange.asEvent(),calculateTilesForGameObject:(tile:any)=>[tile]}},
        mapShroudTrait:{getPlayerShroud:()=>undefined},alliances:{},rules:{general:{paradrop:{}}},speed:{value:1},
        events:{subscribe:(type:number,handler:any)=>{eventHandlers.set(type,handler);return ()=>eventHandlers.delete(type);}}};
    const radar={eventMinRadius:1,eventSpeed:1,eventRotationSpeed:1,eventColorSpeed:1,getEventVisibilityDuration:()=>1};
    const minimap=new Minimap(game,player,0xffffff,radar) as any;
    const handlers=new Map<any,Map<string,(event:any)=>void>>();
    minimap.setPointerEvents({addEventListener(mesh:any,name:string,fn:any){
        const map=handlers.get(mesh)??new Map();handlers.set(mesh,map);map.set(name,fn);
        return ()=>{map.delete(name);if(!map.size)handlers.delete(mesh);};
    }});
    minimap.renderMinimap=(size:any)=>{
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial()),texture=new THREE.Texture(),wrapperObj=new THREE.Object3D();
        wrapperObj.position.set(size.width/10,size.height/10,0);wrapperObj.add(mesh);minimap.minimapRenderer={canvasToDxy:(x:number,y:number)=>({x,y}),dxyToCanvas:(x:number,y:number)=>({x:x*size.width/20,y:y*size.height/20})};
        return {mesh,texture,wrapperObj,canvasLayoutSize:size};
    };
    minimap.computeIntersectionTile=(uv:any)=>[uv.x,uv.y];
    minimap.setFitSize({width:20,height:20});minimap.create3DObject();
    const trace:any[]=[];
    for(const [ev,name] of [[minimap.onMouseOver,"over"],[minimap.onMouseOut,"out"],[minimap.onMouseMove,"move"],[minimap.onClick,"click"],[minimap.onRightClick,"right"]])
        ev.subscribe((data:any)=>trace.push([name,data??null]));
    const emit=(mesh:any,name:string,event:any={})=>handlers.get(mesh)?.get(name)?.(event);
    return {minimap,handlers,trace,emit,player,eventHandlers};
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

test("radar pings track the same map coordinate through resize, do not restart and expire together",()=>{
    const {minimap,player}=fixture();
    try{
        const tile={dx:3,dy:4};
        for(let i=0;i<2;i++)minimap.handleRadarEvent({target:player,tile,radarEventType:RadarEventType.GenericCombat});
        minimap.handleRadarEvent({target:{},tile,radarEventType:RadarEventType.GenericCombat});
        expect(minimap.pings.length).toBe(2);
        const [a,b]=minimap.pings;expect(a.obj.getPosition()).toEqual({x:5,y:6});
        tile.dx=99; // Event coordinate was captured, not tied to a mutable object.
        minimap.update(0);expect(a.startTime).toBe(0);expect(b.startTime).toBe(0);
        minimap.setFitSize({width:40,height:30});
        expect(a.obj.getPosition()).toEqual({x:10,y:9});expect(b.obj.getPosition()).toEqual({x:10,y:9});
        expect(a.startTime).toBe(0);expect(b.startTime).toBe(0);
        minimap.update(50);expect(minimap.pings.length).toBe(2);
        expect(a.startTime).toBe(0);expect(b.startTime).toBe(0);
        let disposed=0;
        for(const ping of [a,b])ping.obj.get3DObject().geometry.addEventListener("dispose",()=>disposed++);
        minimap.update(100);expect(minimap.pings.length).toBe(0);expect(disposed).toBe(2);
        expect(minimap.getRenderableContainer().getChildren().length).toBe(0);
    }finally{minimap.destroy();}
});

test("radar destroy disposes pending as well as already-added ping exactly once",()=>{
    const {minimap,player}=fixture();const event={target:player,tile:{dx:2,dy:2},radarEventType:RadarEventType.GenericCombat};
    minimap.handleRadarEvent(event);minimap.update(0);minimap.update(10);
    minimap.handleRadarEvent(event);const [active,pending]=minimap.pings;
    let disposed=0;
    for(const ping of [active,pending])ping.obj.get3DObject().geometry.addEventListener("dispose",()=>disposed++);
    minimap.destroy();expect(disposed).toBe(2);expect(minimap.pings.length).toBe(0);
});

test("stationary cloak change uses actual existing event and invalidates precisely the occupied radar tile",()=>{
    const {minimap,eventHandlers}=fixture();
    const recalc:any[]=[],redraw:any[]=[];
    try{
        minimap.minimapModel.updateColors=(tiles:any[])=>recalc.push(...tiles);
        minimap.minimapRenderer.renderIncremental=(tiles:any[])=>redraw.push(...tiles);
        const tile={rx:1,ry:2};const target={tile,isSpawned:true};
        const ev=new ObjectCloakChangeEvent(target);
        expect(eventHandlers.has(EventType.ObjectCloakChange)).toBe(true);
        eventHandlers.get(ev.type)?.(ev);minimap.update(100);
        expect(recalc).toEqual([tile]);expect(redraw).toEqual([tile]);
        eventHandlers.get(ev.type)?.(new ObjectCloakChangeEvent({...target,isSpawned:false}));minimap.update(200);
        expect(recalc).toEqual([tile]);expect(redraw).toEqual([tile]);
    }finally{minimap.destroy();}
    expect(eventHandlers.has(EventType.ObjectCloakChange)).toBe(false);
});
