import "@/setupThreeGlobal";
import * as THREE from "three";
import {runMirroredSalvoOrigins,type MirroredSalvoCase} from "@/test/helpers/NpatchMirroredSalvoOrigins";
import type {WorldScene} from "@/engine/renderable/WorldScene";

function run(cfg:MirroredSalvoCase){
    const w=640,h=480,renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setPixelRatio(1);renderer.setSize(w,h,false);renderer.setClearColor(0x000000,1);
    const gl=renderer.getContext(),pixels=new Uint8Array(w*h*4);
    const draw=(world:WorldScene,root:THREE.Object3D)=>{
        // Isolate just the selected real factory-created projectile sprite
        // from still-travelling earlier sprites; its actual transform,
        // geometry, palette, shader, camera and scene remain untouched.
        const hidden:THREE.Object3D[]=[];
        world.scene.traverse(n=>{if(n!==root&&n.name.startsWith("projectile_")&&n.visible){hidden.push(n);n.visible=false;}});
        try{
            renderer.render(world.scene,world.camera);
            gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            if(gl.getError()!==gl.NO_ERROR)throw Error("Synthetic projectile sprite framebuffer read failed");
            let colored=0;
            for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>50&&pixels[i+1]>pixels[i]*2&&pixels[i+1]>pixels[i+2]*2)colored++;
            return colored;
        }finally{hidden.forEach(n=>n.visible=true);}
    };
    try{return [runMirroredSalvoOrigins(cfg,true,draw),runMirroredSalvoOrigins(cfg,false)];}
    finally{renderer.dispose();renderer.forceContextLoss();}
}
Object.assign(window,{runMirroredSalvoOrigins:run});
