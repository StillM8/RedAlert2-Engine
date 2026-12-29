import "@/setupThreeGlobal";
import * as THREE from "three";
import {tractionBattle} from "@/test/helpers/NpatchTraction";
import {tractionCases} from "@/test/helpers/NpatchTractionCases";
import type {WorldScene} from "@/engine/renderable/WorldScene";
const width=320,height=240;
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,1);
const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
function draw(world:WorldScene){
    renderer.render(world.scene,world.camera);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Traction link framebuffer readback failed");
    let cyan=0;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]<30&&pixels[i+1]>60&&pixels[i+2]>60&&Math.abs(pixels[i+1]-pixels[i+2])<30)cyan++;
    return {cyan};
}
(window as any).runTractionCases=()=>{
    try{return Object.fromEntries(tractionCases.map(mode=>[mode,{actual:tractionBattle(mode,draw),silent:tractionBattle(mode,undefined,false)}]));}
    finally{renderer.dispose();}
};
