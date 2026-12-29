import { expect, test } from 'bun:test';
import { PointerEvents } from '@/gui/PointerEvents';

type Point = [number, number];
function harness() {
    const canvas = new EventTarget(), document = new EventTarget();
    const pointer = new PointerEvents({getCanvas:()=>canvas,getScenes:()=>[]} as any,{x:0,y:0},document as any,{
        x:0,y:0,width:400,height:300,toCanvasClientPosition:(x:number,y:number)=>({x,y}),
    } as any);
    const out: {type:string;button:number;cancelled?:boolean;delta?:number}[] = [];
    for (const type of ['mousedown','mouseup','click','wheel']) pointer.addEventListener('canvas',type,e=>{
        out.push({type,button:e.button,...(e.cancelled?{cancelled:true}:{}),...(type==='wheel'?{delta:e.wheelDeltaY}:{})});
    });
    function touch(type:string, points:Point[], changed=points) {
        const convert = (positions:Point[])=>positions.map(([x,y],identifier)=>({identifier,clientX:x,clientY:y,pageX:x,pageY:y}));
        const e = new Event(type,{cancelable:true});
        Object.assign(e,{touches:convert(points),changedTouches:convert(changed)});
        canvas.dispatchEvent(e);
    }
    return {touch,out,dispose:()=>pointer.dispose()};
}
const p1:Point=[100,100],p2:Point=[140,100];
const waitDown=()=>new Promise(resolve=>setTimeout(resolve,70));
test('cancelled committed touch releases without a click and the next tap works', async()=>{
    const h=harness();
    try{
        h.touch('touchstart',[p1]); await waitDown();
        h.touch('touchcancel',[],[p1]);
        expect(h.out).toEqual([{type:'mousedown',button:0},{type:'mouseup',button:0,cancelled:true}]);
        h.touch('touchstart',[p1]);h.touch('touchend',[],[p1]);
        expect(h.out.slice(2)).toEqual([{type:'mousedown',button:0},{type:'mouseup',button:0},{type:'click',button:0}]);
    }finally{h.dispose();}
});
test('upgrading a committed touch to a centered pinch emits only cancelled left release and wheel',async()=>{
    const h=harness();
    try{
        h.touch('touchstart',[p1]);await waitDown();h.touch('touchstart',[p1,p2]);
        h.touch('touchmove',[[70,100],[170,100]]);
        h.touch('touchend',[[70,100]],[[170,100]]);h.touch('touchend',[],[[70,100]]);
        expect(h.out).toEqual([{type:'mousedown',button:0},{type:'mouseup',button:0,cancelled:true},{type:'wheel',button:0,delta:-120}]);
    }finally{h.dispose();}
});
test('stationary two-finger tap still dispatches exactly one intentional right click',()=>{
    const h=harness();
    try{
        h.touch('touchstart',[p1,p2]);
        h.touch('touchend',[p1],[p2]);h.touch('touchend',[],[p1]);
        expect(h.out).toEqual([{type:'mousedown',button:2},{type:'mouseup',button:2},{type:'click',button:2}]);
    }finally{h.dispose();}
});
test('rapid pan returning to its original position cannot turn into a click',()=>{
    const h=harness();
    try{
        h.touch('touchstart',[p1,p2]);
        h.touch('touchmove',[[110,125],[150,125]]);h.touch('touchmove',[p1,p2]);
        h.touch('touchend',[p1],[p2]);h.touch('touchend',[],[p1]);
        expect(h.out).toEqual([{type:'mousedown',button:2},{type:'mouseup',button:2,cancelled:true}]);
    }finally{h.dispose();}
});
test('third finger aborts a camera gesture and remaining fingers stay inert',()=>{
    const h=harness();
    try{
        h.touch('touchstart',[p1,p2]);
        h.touch('touchmove',[[110,125],[150,125]]);
        h.touch('touchstart',[p1,p2,[180,100]]);
        h.touch('touchend',[p1,p2],[[180,100]]);
        h.touch('touchmove',[[110,100],[150,100]]);
        h.touch('touchend',[p1],[p2]);h.touch('touchend',[],[p1]);
        expect(h.out).toEqual([{type:'mousedown',button:2},{type:'mouseup',button:2,cancelled:true}]);
    }finally{h.dispose();}
});
