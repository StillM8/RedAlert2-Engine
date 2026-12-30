import { expect, test } from "bun:test";
import { SidebarMenu } from "@/gui/screen/game/component/hud/SidebarMenu";
import { MenuButton } from "@/gui/component/MenuButton";

function withFixture(fn:(f:any)=>void) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,"document");
    const handlers=new Set<(e:any)=>void>();
    const doc={addEventListener(name:string,cb:any){if(name==="mouseup")handlers.add(cb);},
        removeEventListener(name:string,cb:any){if(name==="mouseup")handlers.delete(cb);}};
    Object.defineProperty(globalThis,"document",{configurable:true,writable:true,value:doc});
    let clicks=0;
    const menu=new SidebarMenu({buttonImg:{width:160,height:20},menuHeight:60,buttons:[{label:"Resume",onClick:()=>++clicks},{label:"Options",disabled:true,onClick:()=>++clicks}]});
    const frames:number[][]=[[],[]];
    const buttons=menu.defineChildren().map((node,i)=>{
        const [sprite,html]=node.props.children;
        sprite.ref.current={setFrame:(frame:number)=>frames[i].push(frame)};
        return new MenuButton(html.props.props);
    });
    try {fn({menu,buttons,frames,handlers,clicks:()=>clicks,release(button:number){for(const cb of [...handlers])cb({button});}});}
    finally {menu.onDispose();if(descriptor)Object.defineProperty(globalThis,"document",descriptor);else delete (globalThis as any).document;}
    expect(handlers.size).toBe(0);
}

test("sidebar menu shows primary press once, ignores unrelated release and leaves disabled art untouched",()=>{
    withFixture(f=>{
        const [resume,disabled]=f.buttons;
        resume.onMouseDown({button:2});expect(f.frames[0]).toEqual([]);expect(f.handlers.size).toBe(0);
        disabled.onMouseDown({button:0});disabled.onClick({button:0});expect(f.frames[1]).toEqual([]);expect(f.clicks()).toBe(0);
        resume.onMouseDown({button:0});resume.onMouseDown({button:0});expect(f.frames[0]).toEqual([1]);expect(f.handlers.size).toBe(1);
        f.release(2);expect(f.frames[0]).toEqual([1]);f.release(0);expect(f.frames[0]).toEqual([1,0]);expect(f.handlers.size).toBe(0);
        resume.onClick({button:0});expect(f.clicks()).toBe(1);
    });
});

test("destroying sidebar menu while pressed removes its exact release callback without touching another owner",()=>{
    withFixture(f=>{
        let other=0;const foreign=()=>other++;f.handlers.add(foreign);
        f.buttons[0].onMouseDown({button:0});expect(f.handlers.size).toBe(2);expect(f.frames[0]).toEqual([1]);
        f.menu.onDispose();expect(f.handlers.size).toBe(1);expect(f.handlers.has(foreign)).toBe(true);
        f.release(0);expect(other).toBe(1);expect(f.frames[0]).toEqual([1]);f.handlers.delete(foreign);
    });
});
