import { expect, spyOn, test } from "bun:test";
import * as THREE from "three";
import { TooltipHandler } from "@/gui/screen/game/worldInteraction/TooltipHandler";
import { EventDispatcher } from "@/util/event";

function fixture() {
    let now=100;
    const clock=spyOn(performance,"now").mockImplementation(()=>now);
    const root=new THREE.Object3D(),cell=new THREE.Object3D(),hit=new THREE.Object3D();
    root.add(cell);cell.add(hit);
    const visible:any[]=[];
    const events=new Map<string,(e:any)=>void>(),frame=new EventDispatcher();
    const uiScene={get3DObject:()=>root,viewport:{x:0,y:0,width:800,height:600},
        add:(o:any)=>visible.push(o),remove:(o:any)=>{const i=visible.indexOf(o);if(i!==-1)visible.splice(i,1);}};
    const pointer={pointerEvents:{addEventListener(_target:any,name:string,cb:any){events.set(name,cb);return ()=>events.delete(name);}}};
    const handler=new TooltipHandler({getCurrentHover:()=>undefined},"white",pointer,uiScene,{onFrame:frame.asEvent()},{},{value:false});
    handler.init();
    return {cell,hit,visible,events,move(isTouch=false){events.get("mousemove")!({intersection:{object:hit},isTouch});},
        at(time:number){now=time;frame.dispatch(undefined,undefined);},
        dispose(){handler.dispose();clock.mockRestore();}};
}

test("same UI cell's changed name or cost replaces visible tooltip after normal dwell",()=>{
    const f=fixture();try{
        f.cell.userData.tooltip="Tank\n$500";f.move();f.at(100);f.at(550);
        expect(f.visible.map(x=>x.text)).toEqual(["Tank\n$500"]);
        const first=f.visible[0];f.cell.userData.tooltip="Tank\n$550";f.at(630);
        expect(f.visible).toEqual([]);f.at(1050);
        expect(f.visible.map(x=>x.text)).toEqual(["Tank\n$550"]);expect(f.visible[0]).not.toBe(first);
        f.at(1150);expect(f.visible.length).toBe(1);
    }finally{f.dispose();}
    expect(f.visible.length).toBe(0);
});

test("same UI cell cleared or hidden immediately removes old tooltip and can become available again",()=>{
    const f=fixture();try{
        f.cell.userData.tooltip="Tank";f.move();f.at(100);f.at(550);expect(f.visible.length).toBe(1);
        f.cell.userData.tooltip="";f.at(630);expect(f.visible.length).toBe(0);
        f.cell.userData.tooltip="Infantry";f.at(730);f.at(1150);expect(f.visible.map(x=>x.text)).toEqual(["Infantry"]);
        f.cell.parent!.visible=false;f.at(1230);expect(f.visible.length).toBe(0);
        f.cell.parent!.visible=true;f.at(1330);f.at(1800);expect(f.visible.map(x=>x.text)).toEqual(["Infantry"]);
        const root=f.cell.parent!;root.remove(f.cell);f.at(1880);expect(f.visible.length).toBe(0);
        root.add(f.cell);f.at(1980);f.at(2400);expect(f.visible.map(x=>x.text)).toEqual(["Infantry"]);
    }finally{f.dispose();}
});

test("touch continues suppressing dynamic and unchanged hover tooltips",()=>{
    const f=fixture();try{
        f.cell.userData.tooltip="Tank";f.move(true);f.at(100);f.at(600);expect(f.visible.length).toBe(0);
        f.cell.userData.tooltip="Infantry";f.at(680);f.at(1200);expect(f.visible.length).toBe(0);
    }finally{f.dispose();}
});
