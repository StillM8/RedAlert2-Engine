import "@/setupThreeGlobal";
import * as THREE from "three";
import {beamMetadataBattle} from "@/test/helpers/NpatchBeamMetadata";
import {beamCases} from "@/test/helpers/NpatchBeamMetadataCases";
const width=640,height=420;
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,1);
const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
function draw(scene:THREE.Scene,camera:THREE.OrthographicCamera,origin:number[],midpoint:number[]){
    renderer.render(scene,camera);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Beam origin framebuffer readback failed");
    const project=(v:number[])=>{
        const p=new THREE.Vector3(...v as [number,number,number]).project(camera);
        return [Math.round((p.x+1)*width/2),Math.round((p.y+1)*height/2)];
    };
    const start=project(origin),mid=project(midpoint),rgb=[0,0,0];
    let count=0,nearStart=0,nearMid=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=(y*width+x)*4;if(!pixels[i]&&!pixels[i+1]&&!pixels[i+2])continue;
        count++;
        if(Math.abs(x-start[0])<=12&&Math.abs(y-start[1])<=12)nearStart++;
        if(Math.abs(x-mid[0])<=12&&Math.abs(y-mid[1])<=12)nearMid++;
        for(let c=0;c<3;c++)rgb[c]=Math.max(rgb[c],pixels[i+c]);
    }
    return {rgb,count,nearStart,nearMid};
}
(window as any).runBeamMetadata=()=>{
    try{return Object.fromEntries(beamCases.map(c=>[c.name,{actual:beamMetadataBattle(c,draw),silent:beamMetadataBattle(c,undefined,false)}]));}
    finally{renderer.dispose();}
};
