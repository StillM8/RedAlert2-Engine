import "@/setupThreeGlobal";
import * as THREE from "three";
import { Projectile as RenderProjectile } from "@/engine/renderable/entity/Projectile";
import { LaserFx } from "@/engine/renderable/fx/LaserFx";
import { setMeshLineViewportResolution } from "@/engine/renderable/fx/MeshLineResolution";
import { startNpatchAlternateFlhScenario,type EmittedOrigin } from "@/test/helpers/NpatchAlternateFlhScenario";

const width=640,height=420;
const canvas=document.createElement("canvas");
document.body.append(canvas);
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);
renderer.setSize(width,height,false);
renderer.setClearColor(0x000000,1);
const camera=new THREE.OrthographicCamera(-900,900,590,-590,1,8000);
setMeshLineViewportResolution(camera,width,height);
const scene=new THREE.Scene();
const pixels=new Uint8Array(width*height*4);
const w=window as any;
let g:ReturnType<typeof startNpatchAlternateFlhScenario>|undefined;
let visuals:any[]=[];

function observeProjectile(obj:any,game:any,sample:EmittedOrigin){
    // The real game projectile provides the renderable's origin and target.
    // Supply only a bare authored camera, scene and neutral lighting: no
    // retail graphics, no stand-in laser geometry, no simulation mutations.
    const midpoint=new THREE.Vector3(...sample.source as [number,number,number])
        .add(new THREE.Vector3(...sample.target as [number,number,number])).multiplyScalar(0.5);
    camera.position.copy(midpoint).add(new THREE.Vector3(0,1900,1400));
    camera.lookAt(midpoint);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const renderable=new RenderProjectile(obj,game.rules,undefined,undefined,undefined,undefined,
        undefined,undefined,camera,{value:1},{compute:()=>new THREE.Vector3(1,1,1)},undefined,undefined,false,false);
    const effects:LaserFx[]=[];
    try{
        renderable.setPosition(obj.position.worldPosition);
        renderable.create3DObject();
        renderable.onCreate({
            addEffect(fx:LaserFx){
                if(!(fx instanceof LaserFx))throw Error("Expected real LaserFx renderable");
                effects.push(fx);
                fx.create3DObject();
                scene.add(fx.get3DObject()!);
            },
        });
        if(effects.length!==1)throw Error("Expected one emitted laser");
        const mesh=effects[0].get3DObject()!;
        const positions=mesh.geometry.getAttribute("position");
        const start=[positions.getX(0),positions.getY(0),positions.getZ(0)];
        const endIndex=positions.count-1;
        const end=[positions.getX(endIndex),positions.getY(endIndex),positions.getZ(endIndex)];
        renderer.render(scene,camera);
        const gl=renderer.getContext();
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.getError()!==gl.NO_ERROR)throw Error("Laser GPU readback failed");
        const project=(xyz:number[])=>{
            const v=new THREE.Vector3(xyz[0],xyz[1],xyz[2]).project(camera);
            return [Math.round((v.x+1)*width*0.5),Math.round((v.y+1)*height*0.5)];
        };
        const startPixel=project(sample.origin),endPixel=project(sample.target);
        const midPixel=project(sample.origin.map((v,i)=>(v+sample.target[i])*0.5));
        const red=(i:number)=>pixels[i]>25&&pixels[i]>pixels[i+1]*2&&pixels[i]>pixels[i+2]*2;
        const countNear=(xy:number[],radius:number)=>{
            let count=0;
            for(let y=Math.max(0,xy[1]-radius);y<=Math.min(height-1,xy[1]+radius);y++)
                for(let x=Math.max(0,xy[0]-radius);x<=Math.min(width-1,xy[0]+radius);x++)
                    if(red((y*width+x)*4))count++;
            return count;
        };
        let redPixels=0;for(let i=0;i<pixels.length;i+=4)if(red(i))redPixels++;
        visuals.push({id:sample.id,start,end,startPixel,endPixel,midPixel,
            redPixels,redNearStart:countNear(startPixel,8),redNearMid:countNear(midPixel,8)});
    }finally{
        for(const fx of effects){scene.remove(fx.get3DObject()!);fx.dispose();}
        renderable.dispose();
    }
}
w.mountAlternateFlh=(args:any[])=>{
    g?.dispose();visuals=[];
    const [edition,flag,kind,slot,burst,rof,missing,facing]=args;
    g=startNpatchAlternateFlhScenario(edition,flag,kind,slot,burst,rof,missing,facing,observeProjectile);
    return g.read();
};
w.readAlternateFlh=()=>({...g?.read(),visuals:visuals.slice()});
const fly=document.createElement("button");
fly.textContent="Take off";
fly.onclick=()=>{if(!g)throw Error("Missing match");g.move();for(let i=0;i<120&&!g.read().air;i++)g.step();};
document.body.append(fly);
const fire=document.createElement("button");
fire.textContent="Attack target with burst";
fire.onclick=()=>{if(!g)throw Error("Missing match");g.attack();for(let i=0;i<400&&g.read().origins.length<9;i++)g.step();};
document.body.append(fire);
w.shutdownAlternateFlh=()=>{g?.dispose();g=undefined;renderer.dispose();};
