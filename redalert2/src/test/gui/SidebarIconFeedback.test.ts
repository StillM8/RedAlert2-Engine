import { expect, test } from "bun:test";
import { SidebarIconButton } from "@/gui/screen/game/component/hud/SidebarIconButton";

function withFixture(toggle: boolean | undefined, fn:(f:any)=>void) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,"document");
    const listeners=new Map<string,Set<(e:any)=>void>>();
    const documentProbe={addEventListener(name:string,cb:(e:any)=>void){let handlers=listeners.get(name);if(!handlers)listeners.set(name,handlers=new Set());handlers.add(cb);},
        removeEventListener(name:string,cb:(e:any)=>void){const handlers=listeners.get(name);handlers?.delete(cb);if(handlers?.size===0)listeners.delete(name);}};
    Object.defineProperty(globalThis,"document",{configurable:true,writable:true,value:documentProbe});
    const frames:number[]=[];let clicks=0;
    const button=new SidebarIconButton({image:{},imageFrameOffset:10,toggle,onClick:()=>++clicks});
    const node=button.defineChildren();node.ref && typeof node.ref==="function" && node.ref({setFrame:(v:number)=>frames.push(v)});
    try {fn({button,node,frames,listeners,clicks:()=>clicks,release(name:string,button?:number){for(const cb of [...(listeners.get(name)??[])])cb({type:name,button});}});}
    finally {button.onDispose();if(descriptor)Object.defineProperty(globalThis,"document",descriptor);else delete (globalThis as any).document;}
    expect(listeners.size).toBe(0);
}

test("momentary sidebar release preserves disabled frame when availability changes while held",()=>{
    withFixture(undefined,f=>{
        expect(f.node.props.frame).toBe(10);
        f.node.props.onMouseDown({button:0});expect(f.frames).toEqual([11]);expect(f.listeners.size).toBe(3);
        f.button.setDisabled(true);expect(f.frames).toEqual([11,12]);
        f.release("mouseup",0);expect(f.frames).toEqual([11,12,12]);expect(f.listeners.size).toBe(0);
        f.node.props.onClick({button:0});expect(f.clicks()).toBe(0);
        f.button.setDisabled(false);expect(f.frames.at(-1)).toBe(10);
        f.node.props.onMouseDown({button:0});f.release("touchcancel");expect(f.frames.slice(-2)).toEqual([11,10]);expect(f.listeners.size).toBe(0);
    });
});

test("only primary sidebar activation affects pressed art; unrelated release cannot end it",()=>{
    withFixture(undefined,f=>{
        f.node.props.onMouseDown({button:2});f.node.props.onClick({button:2});expect(f.frames).toEqual([]);expect(f.clicks()).toBe(0);expect(f.listeners.size).toBe(0);
        f.node.props.onMouseDown({button:0});f.release("mouseup",2);expect(f.frames).toEqual([11]);expect(f.listeners.size).toBe(3);
        f.release("mouseup",0);f.node.props.onClick({button:0});expect(f.frames).toEqual([11,10]);expect(f.clicks()).toBe(1);
    });
});

test("toggle art is governed by toggle state, and disposal detaches only the held button",()=>{
    withFixture(false,f=>{
        f.node.props.onMouseDown({button:0});expect(f.frames).toEqual([]);
        f.button.setToggleState(true);f.release("touchend");expect(f.frames).toEqual([11]);
        f.node.props.onMouseDown({button:0});expect(f.listeners.size).toBe(3);f.button.onDispose();
        f.release("mouseup",0);expect(f.frames).toEqual([11]);expect(f.listeners.size).toBe(0);
    });
});
