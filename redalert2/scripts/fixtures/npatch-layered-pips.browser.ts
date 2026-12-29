import "@/setupThreeGlobal";
import * as THREE from "three";
import {layeredPipBattle} from "@/test/helpers/NpatchLayeredPips";
import {pipLayerCases} from "@/test/helpers/NpatchLayeredPipCases";
const width=360,height=180;
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.setClearColor(0x000000,1);
const gl=renderer.getContext(),pixels=new Uint8Array(width*height*4);
function draw(mesh:THREE.Mesh,camera:THREE.OrthographicCamera,centers:THREE.Vector3[]){
    // Isolate the actual pip mesh, without covering it with health/selection
    // decorations. Retain its production geometry, atlas and material.
    const scene=new THREE.Scene(),node=mesh.clone();
    mesh.updateWorldMatrix(true,false);node.matrix.copy(mesh.matrixWorld);node.matrixAutoUpdate=false;
    scene.add(node);scene.updateMatrixWorld(true);
    const world=centers.map(p=>node.localToWorld(p.clone())),focus=new THREE.Vector3();
    for(const p of world)focus.add(p);
    focus.multiplyScalar(1/world.length);
    // Use a separate centered view with the same isometric rotation.
    // Do not alter the camera used by the actual PipOverlay.
    const view=camera.clone();
    view.position.copy(focus).add(new THREE.Vector3(0,0,1000).applyQuaternion(view.quaternion));
    view.updateMatrixWorld(true);view.updateProjectionMatrix();
    renderer.render(scene,view);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Pip framebuffer readback failed");
    return world.map(p=>{
        p.project(view);
        const x=Math.floor((p.x+1)*width/2),y=Math.floor((p.y+1)*height/2);
        if(x<0||x>=width||y<0||y>=height)throw Error("Pip center outside viewport");
        const i=(y*width+x)*4;
        return Array.from(pixels.slice(i,i+3));
    });
}
(window as any).runLayeredPips=()=>{
    try{return Object.fromEntries(pipLayerCases.map(c=>[c.name,{actual:layeredPipBattle(c,draw),silent:layeredPipBattle(c,undefined,false)}]));}
    finally{renderer.dispose();}
};
