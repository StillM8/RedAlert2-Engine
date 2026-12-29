// Authored geometry-only resources; no original images, video or game data.
import { THREE } from "../../src/setupThreeGlobal";
import { Application } from "../../src/Application";
import { Engine } from "../../src/engine/Engine";
import { GAME_PROFILES } from "../../src/engine/GameProfile";
import { VirtualFile } from "../../src/data/vfs/VirtualFile";
import { MemArchive } from "../../src/data/vfs/MemArchive";
import { UiScene } from "../../src/gui/UiScene";
import { JsxRenderer } from "../../src/gui/jsx/JsxRenderer";
import { MainMenu } from "../../src/gui/screen/mainMenu/component/MainMenu";
import { MainMenuController } from "../../src/gui/screen/mainMenu/MainMenuController";
import { HomeScreen } from "../../src/gui/screen/mainMenu/main/HomeScreen";
import { ModSelScreen } from "../../src/gui/screen/mainMenu/modSel/ModSelScreen";
import { ModManager } from "../../src/gui/screen/mainMenu/modSel/ModManager";
import { MainMenuScreenType } from "../../src/gui/screen/ScreenType";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { inGameViewportActive } from "../../src/gui/inGameViewport";

const host=document.querySelector<HTMLElement>("#ra2web-root")!;
const root=await navigator.storage.getDirectory();
const rfs=await Engine.initRfs(root);
const vfs=await Engine.initVfs(rfs,console,GAME_PROFILES.yr);
Engine.setActiveEngine(GAME_PROFILES.yr.engine);Engine.setActiveMod(undefined);
const archive=new MemArchive();
// TS-format raw SHP frames, with a separate indexed color for each shell part.
function shp(w:number,h:number,n:number,color:number){
    const header=8+24*n,b=new Uint8Array(header+w*h*n),v=new DataView(b.buffer);
    v.setUint16(2,w,true);v.setUint16(4,h,true);v.setUint16(6,n,true);
    for(let i=0;i<n;i++){
        const p=8+24*i;v.setUint16(p+4,w,true);v.setUint16(p+6,h,true);v.setUint32(p+20,header+w*h*i,true);
        b.fill(color,header+w*h*i,header+w*h*(i+1));
    }
    return b;
}
const assets:[string,number,number,number,number][]=[
    ["mnscrnl.shp",632,568,1,1],["lwscrnl.shp",800,32,1,4],
    ["sdtp.shp",168,160,2,2],["sdwrnanm.shp",80,80,2,2],["sdwrntmp.shp",168,160,16,2],
    ["sdbtnbkgd.shp",168,30,1,2],["sdbtnanm.shp",146,30,17,3],["sdbtm.shp",168,30,1,2],
    ["sdmpbtn.shp",146,60,8,3],
];
for(const [name,w,h,n,c] of assets)archive.addFile(VirtualFile.fromBytes(shp(w,h,n,c),name));
const pal=new Uint8Array(768);pal.set([14,25,38, 6,56,11, 28,21,45, 55,11,7],3);
for(const name of ["shell.pal","shell2.pal","sdbtnanm.pal"])archive.addFile(VirtualFile.fromBytes(pal,name));
vfs.addArchive(archive,"fixture.mix");
const app=new Application() as any;
app.rootEl=host;
app.preferredViewportSize=null;
// A real fullscreen-sized display is supplied by the browser. Test callbacks
// call the same resize path the application uses, with the fullscreen state
// explicit for deterministic headless behavior.
app.updateViewportSize(true);
const current=()=>app.viewport.value;
const scene=UiScene.factory(current());
const jsxRenderer=new JsxRenderer(Engine.getImages(),Engine.getPalettes(),scene.getCamera());
const menu=new MainMenu(scene.menuViewport,Engine.getImages(),jsxRenderer,undefined);
scene.add(menu);scene.create3DObject();
const renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,preserveDrawingBuffer:true});
host.appendChild(renderer.domElement);
const html=scene.getHtmlContainer()!;html.render();host.appendChild(html.getElement()!);
const strings={get:(id:string)=>id.replace(/^GUI:/,"")};
const noOp=()=>{};
const errorHandler={handle(e:any,m:string){throw new Error(m+e)}};
const messages={show:noOp,confirm:async()=>true,alert:async()=>{},destroy:noOp,updateText:noOp};
const manager=new ModManager(location,new RealFileSystemDir((await Engine.getModDir())!),{loadText:async()=>"[General]"});
const home=new HomeScreen(strings as any,messages as any,"fixture",true,false,app.fullScreen);
const mods=new ModSelScreen({goToScreen:noOp},strings,jsxRenderer,errorHandler,messages,manager as any,"",undefined,{} as any,{showOpenFilePicker:async()=>[]},{captureException:e=>{throw e}});
const controller=new MainMenuController(menu);
home.setController(controller);mods.setController(controller);
controller.addScreen(MainMenuScreenType.Home,home);controller.addScreen(MainMenuScreenType.ModSelection,mods);
let time=0;
function frame(){
    try{
        time+=100;scene.update(time);controller.update(time);renderer.render(scene.getScene(),scene.getCamera());
        requestAnimationFrame(frame);
    }catch(e){document.body.dataset.error=String(e);console.error(e);}
}
function resize(fullscreen=true){
    app.updateViewportSize(fullscreen);
    scene.setViewport(current());const camera=UiScene.createCamera(current());
    scene.setCamera(camera);jsxRenderer.setCamera(camera);menu.setViewport(scene.menuViewport);
    renderer.setSize(current().width,current().height);
}
renderer.setSize(current().width,current().height);frame();
await controller.pushScreen(MainMenuScreenType.Home);
Object.assign(window,{
    menuResize:resize,
    // Read the actual route/UI state, not a mocked screen transition.
    menuState:()=>({logical:[current().width,current().height],display:[current().displayWidth,current().displayHeight],
        scale:current().scale,mobile:current().isMobileLayout,route:MainMenuScreenType[controller.getCurrentScreenType()!],
        sidebarAnimating:(menu as any).sidebarSlots.some((slot:any)=>!slot.getAnimationRunner().isStopped()),scene:[scene.menuViewport.width,scene.menuViewport.height],origin:[scene.menuViewport.x,scene.menuViewport.y],error:renderer.getContext().getError()}),
    gameSize:()=>{inGameViewportActive.value=true;app.updateViewportSize(true);const result=[current().width,current().height];inGameViewportActive.value=false;resize(true);return result;},
});
