import { expect, test } from "bun:test";
import { ArrowScrollHandler } from "@/gui/screen/game/worldInteraction/ArrowScrollHandler";
import { MapScrollHandler } from "@/gui/screen/game/worldInteraction/MapScrollHandler";
import { CameraPan } from "@/engine/renderable/CameraPan";
import { EventDispatcher } from "@/util/event";
import { BoxedVar } from "@/util/BoxedVar";
import { ChatTypingHandler } from "@/gui/screen/game/ChatTypingHandler";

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

test("actual chat typing pause releases held arrow immediately and typing key-up is not swallowed",()=>{
 const f=fixture();const keyboard={paused:false,pause(){this.paused=true},unpause(){this.paused=false}};
 const messages={isComposing:false},typing=new ChatTypingHandler(keyboard,f.arrow,messages,{});
 try{
  f.down("ArrowRight");expect(f.frame()).toEqual({x:30,y:0});typing.startTyping();
  expect(keyboard.paused).toBe(true);expect(messages.isComposing).toBe(true);expect(f.frame(3)).toEqual({x:30,y:0});
  expect(f.up("ArrowRight").prevented).toBe(0);expect(f.down("ArrowLeft").prevented).toBe(0);
  typing.endTyping();expect(f.frame(2)).toEqual({x:30,y:0});expect(f.up("ArrowLeft").prevented).toBe(0);
  f.down("ArrowLeft");expect(f.frame()).toEqual({x:0,y:0});
 }finally{typing.dispose();f.dispose();}
});

test("release at a blocked map edge cannot resurrect force-scroll on a later pointer update",()=>{
 const f=fixture();try{
  f.pan.setPan({x:100,y:0});f.down("ArrowRight");expect(f.frame()).toEqual({x:100,y:0});
  f.up("ArrowRight");f.pan.setPan({x:0,y:0});f.map.update({x:150,y:150});expect(f.frame(2)).toEqual({x:0,y:0});
  f.down("ArrowLeft");expect(f.frame()).toEqual({x:-30,y:0});
 }finally{f.dispose();}
});

test("normal quick arrow tap still moves once, explicit control cancellation clears stale edge feedback",()=>{
 const f=fixture();try{
  f.down("ArrowRight");f.up("ArrowRight");expect(f.frame(3)).toEqual({x:30,y:0});
  f.map.update({x:0,y:150});expect(f.frame()).toEqual({x:20,y:0});expect(f.map.isScrolling()).toBe(true);
  f.map.cancel();expect(f.map.isScrolling()).toBe(false);expect(f.frame(2)).toEqual({x:20,y:0});
  f.map.update({x:150,y:150});expect(f.frame(2)).toEqual({x:20,y:0});
 }finally{f.dispose();}
});
