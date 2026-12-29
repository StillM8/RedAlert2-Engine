import {THREE} from "@/setupThreeGlobal";
import {IsoCoords} from "@/engine/IsoCoords";
import {startCanopy} from "@/test/helpers/NpatchCanopyScenario";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {RenderableManager} from "@/engine/RenderableManager";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {ShpFile} from "@/data/ShpFile";
import {Palette} from "@/data/Palette";
import {shpScreen} from "@/test/helpers/AuthoredSkirmishBackdrop";

let gpu: THREE.WebGLRenderer | undefined;
// Read the shipped sprite material, sampled on the actual unit (not a colored test plane).
function sampleCanopyColor(root:any, focus:any, camera:THREE.OrthographicCamera) {
    if(!gpu){gpu=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});gpu.setSize(160,160);gpu.setClearColor(0);}
    const center=new THREE.Box3().setFromObject(focus).getCenter(new THREE.Vector3());
    const scene=new THREE.Scene();scene.add(root);
    camera.position.copy(center).add(new THREE.Vector3(1000,900,1000));camera.lookAt(center);camera.updateMatrixWorld();
    gpu.render(scene,camera);
    const gl=gpu.getContext(),rgba=new Uint8Array(160*160*4);
    gl.readPixels(0,0,160,160,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Failed canopy GPU readback");
    const hues=[0,0,0];
    for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)if(rgba[i+j]>40 && rgba[i+j]>2*Math.max(rgba[i+(j+1)%3],rgba[i+(j+2)%3])) hues[j]++;
    scene.remove(root);
    return hues;
}
// Exercise the shipped renderable classes on the *actual delivered unit*.
// Use original test SHPs, no copied art. Omit only selection-pip UI assets.
function renderDrop(set: Parameters<typeof startCanopy>){
    IsoCoords.init({x:0,y:0});
    const g=startCanopy(...set), game=g.game;
    const lookups:string[]=[];
    const images=new Map<string,ShpFile>(), colors:Record<string,number>={FOOTCANOPY:2,FREIGHTCANOPY:3,WRONGPARA:4};
    const bytes=new Uint8Array(768);
    bytes.set([55,3,4],6);bytes.set([3,55,4],9);bytes.set([3,4,55],12);
    const pal=new Palette(bytes);
    const finder={findByObjectArt:(a:any)=>{
        const id=a.imageName.toUpperCase();lookups.push(id);
        if (!images.has(id)) images.set(id,ShpFile.fromVirtualFile(VirtualFile.fromBytes(shpScreen(8,6,colors[id]??1),id+".shp")));
        return images.get(id);
    }};
    const cam=new THREE.OrthographicCamera(-80,80,80,-80,1,5000);
    cam.position.set(1000,900,1000);cam.lookAt(0,0,0);cam.updateMatrixWorld();
    const off={value:false}, clock={value:1};
    const lighting={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
    const theater={unitPalette:pal,animPalette:pal,isoPalette:pal,getPalette:()=>pal};
    const factory=new RenderableFactory({value:game.getPlayerByName("Blue")},{getOrCreateSelectionModel:()=>({})},game.alliances,game.rules as any,game.art as any,null,
        finder,new Map(),new Map(),new Map(),theater,cam,lighting,{},off,off,clock,null,new Map(),off,off,{}, {},false,false);
    const manager={renderableFactory:factory,createAnim:RenderableManager.prototype.createAnim};
    const renderers=new Map<number,any>(), observation:any[]=[], sampled=new Set<number>();
    try{
        g.step(30);g.activate();
        for(let i=0;i<210;i++){
            g.step();const state=g.read();
            for(const p of state.passengers){
                const unit=game.world.getObjectById(p.id) as any;
                let renderer=renderers.get(p.id);
                if(!renderer) {
                    renderer=factory.create(unit);
                    renderers.set(p.id,renderer);
                    renderer.pipOverlay=undefined;
                    renderer.create3DObject();renderer.onCreate(manager);
                }
                renderer.setPosition(unit.position.worldPosition);
                renderer.update(state.tick*20);
                const root=renderer.get3DObject(),canopies:any[]=[];
                root.updateMatrixWorld(true);
                root.traverse((o:any)=>{
                    if(!o.name.startsWith("anim_"))return;
                    let meshes=0,geometryPoints=0;
                    o.traverse((n:any)=>{if(n.isMesh) {meshes++;geometryPoints+=n.geometry.getAttribute("position")?.count??0;}});
                    const hues=sampled.has(p.id)?undefined:sampleCanopyColor(root,o,cam);
                    sampled.add(p.id);
                    canopies.push({id:o.name.slice(5),meshes,geometryPoints,height:o.position.y,hues});
                });
                observation.push({tick:state.tick,id:p.id,alt:p.alt,fall:p.fall,canopies});
            }
        }
        return {observation,state:g.read(),lookups};
    }finally{for(const renderer of renderers.values()){renderer.onRemove(manager);renderer.dispose();}g.dispose();}
}
let params:Parameters<typeof startCanopy>=[],out:any;
Object.assign(window,{disposeCanopy:()=>{gpu?.dispose();gpu=undefined;},mountCanopy:(p:Parameters<typeof startCanopy>)=>{params=p;out=undefined;},readCanopy:()=>out});
const b=document.createElement("button");b.textContent="Dispatch paradrop";b.onclick=()=>{out=renderDrop(params);};document.body.append(b);
