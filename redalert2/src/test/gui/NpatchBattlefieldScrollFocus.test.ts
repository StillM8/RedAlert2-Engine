import { expect, test } from "bun:test";
import { makeScrollFocusScene } from "../helpers/BattlefieldScrollFocus";

function setup() {
    class TrackedTarget extends EventTarget {
        private registered = new Map<string,Set<EventListenerOrEventListenerObject>>();
        override addEventListener(type:string, fn:EventListenerOrEventListenerObject, options?:boolean|AddEventListenerOptions) {
            super.addEventListener(type,fn,options);
            if(!this.registered.has(type))this.registered.set(type,new Set());
            this.registered.get(type)!.add(fn);
        }
        override removeEventListener(type:string, fn:EventListenerOrEventListenerObject, options?:boolean|EventListenerOptions) {
            super.removeEventListener(type,fn,options);
            this.registered.get(type)?.delete(fn);
        }
        count(type:string){return this.registered.get(type)?.size??0;}
    }
    const win = new TrackedTarget();
    const doc = Object.assign(new TrackedTarget(), {defaultView:win, hidden:false});
    const scene = makeScrollFocusScene(doc as unknown as Document, {clientWidth:300,clientHeight:300} as HTMLCanvasElement);
    const key = (type:string,key:string,repeat=false) => doc.dispatchEvent(Object.assign(new Event(type),{key,repeat}));
    return {doc,win,scene,down:(k:string,repeat=false)=>key("keydown",k,repeat),up:(k:string)=>key("keyup",k)};
}
test("B90: window blur stops a held diagonal without keyup; a fresh input pans only on its own axis",()=>{
    const h=setup(); h.down("ArrowRight");h.down("ArrowDown"); expect(h.scene.frame()).toEqual({x:30,y:30});
    h.win.dispatchEvent(new Event("blur")); expect(h.scene.frame(4)).toEqual({x:30,y:30});
    h.win.dispatchEvent(new Event("focus"));h.down("ArrowRight",true);
    expect(h.scene.frame(4)).toEqual({x:30,y:30});
    h.down("ArrowUp");expect(h.scene.frame(2)).toEqual({x:30,y:-30});
});
test("B90: hidden document stops camera even if no separate window blur arrives",()=>{
    const h=setup();h.down("ArrowLeft");expect(h.scene.frame()).toEqual({x:-30,y:0});
    h.doc.hidden=true;h.doc.dispatchEvent(new Event("visibilitychange"));expect(h.scene.frame(4)).toEqual({x:-30,y:0});
    h.doc.hidden=false;h.doc.dispatchEvent(new Event("visibilitychange"));expect(h.scene.frame(4)).toEqual({x:-30,y:0});
});
test("B90: hold through menu disable, release elsewhere, resume and move pointer without a stale camera step",()=>{
    const h=setup(); h.down("ArrowRight");h.down("ArrowDown");expect(h.scene.frame()).toEqual({x:30,y:30});
    // No keyup is delivered to the battlefield. The last *received* keyboard
    // event is intentionally a keyup so this case needs no Bun DOM polyfill.
    h.up("Shift");
    h.scene.enabled(false); expect(h.scene.frame(3)).toEqual({x:30,y:30});
    h.scene.enabled(true);h.scene.movePointer(150,150);expect(h.scene.frame(3)).toEqual({x:30,y:30});
    h.down("ArrowLeft");expect(h.scene.frame()).toEqual({x:0,y:30});
});
test("B90: queued edge movement from before loss cannot restart camera on a later frame",()=>{
    const h=setup();h.down("ArrowUp");expect(h.scene.frame()).toEqual({x:0,y:-30});
    h.scene.movePointer(0,150);h.win.dispatchEvent(new Event("blur"));expect(h.scene.frame(5)).toEqual({x:0,y:-30});
});
test("controls: a visible visibilitychange does not cancel held arrows; a short tap still pans once",()=>{
    const h=setup();h.down("ArrowRight");h.doc.dispatchEvent(new Event("visibilitychange"));expect(h.scene.frame(2)).toEqual({x:60,y:0});
    h.up("ArrowRight");const p=h.scene.frame(2);expect(h.scene.frame(3)).toEqual(p);
    h.down("ArrowLeft");h.up("ArrowLeft");expect(h.scene.frame(3)).toEqual({x:p.x-30,y:0});
});

test("control-loss listeners exist only once and only while this battlefield is enabled",()=>{
    const h=setup(), counts=()=>[h.win.count("blur"),h.doc.count("visibilitychange")];
    expect(counts()).toEqual([1,1]);h.scene.enabled(false);expect(counts()).toEqual([0,0]);
    h.scene.enabled(true);h.scene.enabled(true);expect(counts()).toEqual([1,1]);
    h.scene.dispose();expect(counts()).toEqual([0,0]);
});
