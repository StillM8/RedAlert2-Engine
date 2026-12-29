import "@/setupThreeGlobal";
import * as THREE from "three";
import {prismReadinessBattle} from "@/test/helpers/NpatchPrismReadiness";
import {prismReadinessCases} from "@/test/helpers/NpatchPrismReadinessCases";
const width=640,height=420;
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,1);
const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
function draw(scene:THREE.Scene,camera:THREE.OrthographicCamera,start:number[],end:number[]){
    renderer.render(scene,camera);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Prism support framebuffer readback failed");
    const project=(v:number[])=>{
        const p=new THREE.Vector3(...v as [number,number,number]).project(camera);
        return [Math.round((p.x+1)*width/2),Math.round((p.y+1)*height/2)];
    };
    const a=project(start),mid=project(start.map((v,i)=>(v+end[i])*.5));
    let count=0,nearStart=0,nearMid=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=(y*width+x)*4;
        if(pixels[i]<=40||pixels[i]<=2*pixels[i+1]||pixels[i]<=2*pixels[i+2])continue;
        count++;
        if(Math.abs(x-a[0])<=10&&Math.abs(y-a[1])<=10)nearStart++;
        if(Math.abs(x-mid[0])<=10&&Math.abs(y-mid[1])<=10)nearMid++;
    }
    return {count,nearStart,nearMid};
}
(window as any).runPrismReadiness=()=>{
    try{return Object.fromEntries(prismReadinessCases.map(mode=>[mode,{actual:prismReadinessBattle(mode,draw),silent:prismReadinessBattle(mode,undefined,false)}]));}
    finally{renderer.dispose();}
};
