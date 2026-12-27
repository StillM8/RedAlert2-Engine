import * as THREE from "three";
import { runWaterArt, type WaterArtCase } from "../../src/test/helpers/NpatchWaterArt";
import type { NpatchEdition } from "../../src/extensions/npatch/Edition";
Object.assign(window,{runWaterArt: (edition:NpatchEdition,kind:WaterArtCase)=>{
    const renderer=new THREE.WebGLRenderer({antialias:false});
    renderer.setSize(16,16);
    const target=new THREE.WebGLRenderTarget(16,16);
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.set(0,0,4);camera.lookAt(0,0,0);
    const pixels:{label:string,rgba:number[]}[]=[];
    try{
        const result=runWaterArt(edition,kind,(object,label)=>{
            const scene=new THREE.Scene();scene.add(object);
            renderer.setRenderTarget(target);renderer.render(scene,camera);
            const sample=new Uint8Array(4);
            renderer.readRenderTargetPixels(target,8,8,1,1,sample);
            pixels.push({label,rgba:Array.from(sample)});
            scene.remove(object);
        });
        return {...result,pixels};
    }finally{target.dispose();renderer.dispose();}
}});
