import "@/setupThreeGlobal";
import * as THREE from "three";
import {laserStyleBattle} from "@/test/helpers/NpatchLaserStyle";
import {laserStyleCases} from "@/test/helpers/NpatchLaserStyleCases";

const width=640,height=420;
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,1);
const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
function draw(scene:THREE.Scene,camera:THREE.OrthographicCamera,midpoint:THREE.Vector3){
    renderer.render(scene,camera);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Visual FX framebuffer readback failed");
    const center=midpoint.clone().project(camera),cx=Math.round((center.x+1)*width/2),cy=Math.round((center.y+1)*height/2);
    let count=0,near=0;const rgb=[0,0,0];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=(y*width+x)*4;
        if(!pixels[i]&&!pixels[i+1]&&!pixels[i+2])continue;
        count++;
        if(Math.abs(x-cx)<=8&&Math.abs(y-cy)<=8)near++;
        for(let c=0;c<3;c++)rgb[c]=Math.max(rgb[c],pixels[i+c]);
    }
    return {count,near,rgb};
}
(window as any).runLaserStyles=()=>{
    try{return Object.fromEntries(laserStyleCases.map(mode=>[mode,{actual:laserStyleBattle(mode,draw),silent:laserStyleBattle(mode,undefined,false)}]));}
    finally{renderer.dispose();}
};
