import {THREE} from "@/setupThreeGlobal";
import {factoryRoofBattle,roofCases} from "@/test/helpers/NpatchFactoryRoof";

const gpu=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
gpu.setSize(176,128);gpu.setClearColor(0);gpu.setPixelRatio(1);
const gl=gpu.getContext(),data=new Uint8Array(176*128*4);
(window as any).runFactoryRoofs=()=>{
    try{return Object.fromEntries(roofCases.map(mode=>[mode,factoryRoofBattle(mode,(world,tick)=>{
        // Sample actual WebGL output around both status edges and departures
        // without relying exclusively on logical animation frame counters.
        if(tick<99||tick>141)return;
        gpu.render(world.scene,world.camera);
        gl.readPixels(0,0,176,128,gl.RGBA,gl.UNSIGNED_BYTE,data);
        if(gl.getError()!==gl.NO_ERROR)throw Error("Factory roof WebGL readback failed");
        let checksum=2166136261;for(const v of data)checksum=Math.imul(checksum^v,16777619);
        return {checksum:checksum>>>0,calls:gpu.info.render.calls};
    })]));}finally{gpu.dispose();}
};
