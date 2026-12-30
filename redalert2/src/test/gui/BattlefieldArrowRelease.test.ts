import { expect, test } from "bun:test";
import { ArrowScrollHandler } from "@/gui/screen/game/worldInteraction/ArrowScrollHandler";
import { MapScrollHandler } from "@/gui/screen/game/worldInteraction/MapScrollHandler";
import { CameraPan } from "@/engine/renderable/CameraPan";
import { EventDispatcher } from "@/util/event";
import { BoxedVar } from "@/util/BoxedVar";

function fixture(){
    const pan=new CameraPan(new BoxedVar(false));pan.setPanLimits({x:-100,y:-100,width:200,height:200});
    const before=new EventDispatcher(),cursor:any[]=[];
    const map=new MapScrollHandler({clientWidth:300,clientHeight:300} as HTMLCanvasElement,pan,
        {setPointerType:(...v:any[])=>cursor.push(v)},new BoxedVar(5),{onBeforeCameraUpdate:before});
    const arrow=new ArrowScrollHandler(map);let time=0;
    const key=(name:string,repeat=false)=>{const row={key:name,repeat,prevented:0,stopped:0,preventDefault(){this.prevented++},stopPropagation(){this.stopped++}};return row as typeof row&KeyboardEvent;};
    return {map,arrow,pan,cursor,key,frame(n=1){while(n-->0)before.dispatch(undefined,time+=20);return pan.getPan();},
        down(name:string,repeat=false){const e=key(name,repeat);arrow.handleKeyDown(e);return e;},
        up(name:string){const e=key(name);arrow.handleKeyUp(e);return e;},
        dispose(){arrow.cancel();map.dispose();}};
}

test("release one arrow from a held diagonal immediately continues only the remaining axis",()=>{
 const f=fixture();try{
  f.down("ArrowRight");f.down("ArrowDown");expect(f.frame()).toEqual({x:30,y:30});
  f.up("ArrowDown");expect(f.frame()).toEqual({x:60,y:30});
  f.down("ArrowUp");expect(f.frame()).toEqual({x:90,y:0});
  f.up("ArrowRight");expect(f.frame()).toEqual({x:90,y:-30});
 }finally{f.dispose();}
});

test("opposite held arrows cancel motion; releasing either reactivates the remaining actual key",()=>{
 const f=fixture();try{
  f.down("ArrowRight");f.down("ArrowLeft");expect(f.frame(2)).toEqual({x:0,y:0});
  f.up("ArrowLeft");expect(f.frame()).toEqual({x:30,y:0});
  f.down("ArrowLeft");expect(f.frame()).toEqual({x:30,y:0});
  f.up("ArrowRight");expect(f.frame()).toEqual({x:0,y:0});
 }finally{f.dispose();}
});
