import * as THREE from "three";
import {runAresWaterImageVisual,type AresWaterImageCase} from "../../src/test/helpers/AresWaterImageVisual";
Object.assign(window,{runAresWaterImageVisual:(kind:AresWaterImageCase)=>{
    const renderer=new THREE.WebGLRenderer({antialias:false});renderer.setSize(16,16);
    const target=new THREE.WebGLRenderTarget(16,16),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.set(0,0,4);camera.lookAt(0,0,0);
    const pixels:{label:string;rgba:number[]}[]=[];
    try{
        const result=runAresWaterImageVisual(kind,(obj,label)=>{
            const scene=new THREE.Scene();scene.add(obj);renderer.setRenderTarget(target);renderer.render(scene,camera);
            const sample=new Uint8Array(4);renderer.readRenderTargetPixels(target,8,8,1,1,sample);
            pixels.push({label,rgba:Array.from(sample)});scene.remove(obj);
        });return {...result,pixels};
    }finally{target.dispose();renderer.dispose();}
}});
