import { expect, test } from "bun:test";
import { WorldInteraction } from "@/gui/screen/game/worldInteraction/WorldInteraction";
import { ActionFilter } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { EventDispatcher } from "@/util/event";

// Fast unit checks for input policy. The Chromium gate separately uses the real
// canvas, campaign, selection, order resolver, turn manager and moving units.
function harness(modern:boolean) {
    const callbacks=new Map<string,(e:any)=>void>(), frame=new EventDispatcher();
    const pointer={addEventListener:(_target:string,type:string,fn:any)=>callbacks.set(type,fn)};
    const inert={init(){},reset(){},update(){},cancel(){},setPointerType(){},getPosition(){return {x:0,y:0};}};
    const selection:any={getHash:()=>0,getSelectedUnits:()=>[],onUserSelectionChange:new EventDispatcher(),deselectAll:()=>{}};
    const boxes:string[]=[]; selection.startBoxSelect=()=>boxes.push("start"); selection.updateBoxSelect=()=>{};
    selection.finishBoxSelect=()=>{boxes.push("finish");return false;}; selection.cancelBoxSelect=()=>boxes.push("cancel");
    const orders:ActionFilter[]=[]; const actions={execute:(_h:any,_s:any[],filter:ActionFilter)=>orders.push(filter),
        update:()=>{},getPointerType:()=>0};
    const hover={onHoverChange:new EventDispatcher(),getCurrentHover:()=>({tile:{}}),update:()=>{},finish:()=>{}};
    const noopEvent=new EventDispatcher();
    new WorldInteraction({add(){},viewport:{x:0,y:0,width:300,height:300}},inert,pointer,{}, {...inert,isScrolling:()=>false,resetInput(){}},
        hover,inert,{},selection,actions,inert,inert,inert,
        {minimap:{onClick:noopEvent,onRightClick:noopEvent,onMouseOver:noopEvent,onMouseMove:noopEvent,onMouseOut:noopEvent}},
        {},{addEventListener(){}} as any,{onFrame:frame},{},{value:modern},{value:false},undefined).init();
    const send=(type:string,x:number,y:number,button=0,extra:object={})=>{
        callbacks.get(type)!({pointer:{x,y},button,timeStamp:10,shiftKey:false,ctrlKey:false,...extra});
    };
    return {boxes,orders,send,frame:()=>frame.dispatch(null,20)};
}
for(const modern of [false,true]){
    const mode=modern?"modern":"classic";
    test(mode+": left click dispatches only the configured action filter; small jitter stays a click",()=>{
        const h=harness(modern);
        h.send("mousedown",20,20); h.send("mousemove",27,27); h.send("mouseup",27,27);
        expect(h.boxes).toEqual([]);expect(h.orders).toEqual([modern?ActionFilter.SelectOnly:ActionFilter.All]);
        h.send("mousedown",30,30,2);h.send("mouseup",30,30,2);
        expect(h.orders).toEqual(modern?[ActionFilter.SelectOnly,ActionFilter.NoSelect]:[ActionFilter.All]);
    });
    test(mode+": no move event before release still completes a drag; empty box cannot order",()=>{
        const h=harness(modern);h.send("mousedown",20,20);h.send("mouseup",28,20);
        expect(h.boxes).toEqual(["start","finish"]);expect(h.orders).toEqual([]);
    });
    test(mode+": out-and-back drag between frames remains a drag",()=>{
        const h=harness(modern);h.send("mousedown",20,20);
        h.send("mousemove",30,25);h.send("mousemove",20,20);h.send("mouseup",20,20);h.frame();
        expect(h.boxes).toEqual(["start","finish"]);expect(h.orders).toEqual([]);
    });
    test(mode+": a pre-press hover cannot be consumed as a drag by the next frame",()=>{
        const h=harness(modern);h.send("mousemove",200,200);h.send("mousedown",20,20);h.frame();h.send("mouseup",20,20);
        expect(h.boxes).toEqual([]);expect(h.orders).toHaveLength(1);
    });
    test(mode+": cancelled gesture never issues a click or order",()=>{
        const h=harness(modern);h.send("mousedown",20,20);h.send("mousemove",30,30);
        h.send("mouseup",30,30,0,{isTouch:true,cancelled:true});h.frame();
        expect(h.boxes).toEqual(["start","cancel"]);expect(h.orders).toEqual([]);
    });
}
