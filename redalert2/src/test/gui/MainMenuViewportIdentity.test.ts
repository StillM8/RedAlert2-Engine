import { expect, test } from "bun:test";
import { MainMenu } from "@/gui/screen/mainMenu/component/MainMenu";

// Purely inspect the setViewport decision. The browser gate also uses the
// complete real menu, sidebar animations, React nodes and route callbacks.
function fixture(){
    const calls:string[]=[];
    const menu=Object.create(MainMenu.prototype) as any;
    Object.assign(menu,{
        viewport:{x:0,y:0,width:800,height:600},
        setPosition(x:number,y:number){calls.push("position:"+x+":"+y);},
        getImage(name:string){calls.push("image:"+name);return {width:168,height:160};},
        statusBar:{setPosition(){calls.push("status")}},
        sidebarContainer:{setPosition(){calls.push("sidebar")},remove(){calls.push("remove")}},
        sidebarObjects:[{destroy(){calls.push("destroy")}}],
        createSidebarButtons(){calls.push("create")},
        updateButtons(){calls.push("config")},
        showButtons(){calls.push("show")},
        sidebarCollapsed:false,
    });
    return {menu,calls};
}
test("menu translation and unchanged logical size preserve the existing sidebar children",()=>{
    const {menu,calls}=fixture(),old=menu.sidebarObjects;
    menu.setViewport({x:170,y:80,width:800,height:600});
    menu.setViewport({x:170,y:80,width:800,height:600});
    expect(calls).toEqual(["position:170:80","position:170:80"]);
    expect(menu.sidebarObjects).toBe(old);
    expect(menu.viewport).toEqual({x:170,y:80,width:800,height:600});
});
test("actual logical geometry changes still update the original shell and rebuild slots",()=>{
    const {menu,calls}=fixture();
    menu.setViewport({x:0,y:0,width:800,height:640});
    expect(calls).toEqual(["position:0:0","image:lwscrnl.shp","status","image:sdtp.shp","sidebar","remove","destroy","create","config","show"]);
});
