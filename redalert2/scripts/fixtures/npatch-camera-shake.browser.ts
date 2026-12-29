import {THREE} from "@/setupThreeGlobal";
import {startCameraShake,type ShakeSettings} from "@/test/helpers/NpatchCameraShakeScenario";

const gpu=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});const w=176,h=128;
gpu.setSize(w,h);gpu.autoClear=false;gpu.setClearColor(0);
function marker(color:string,clipSize:string){
    const geometry=new THREE.PlaneGeometry(2,2),material=new THREE.ShaderMaterial({depthWrite:false,depthTest:false,
        vertexShader:`void main(){vec4 c=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*vec2(${clipSize})*c.w;gl_Position=c;}`,
        fragmentShader:`void main(){gl_FragColor=vec4(${color},1.);}`});
    const m=new THREE.Mesh(geometry,material);m.frustumCulled=false;return m;
}
function collect(){const gl=gpu.getContext(),px=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
    if(gl.getError()!==gl.NO_ERROR)throw Error("Camera GPU readback failed");
    const sum=[[0,0,0],[0,0,0]];for(let i=0;i<px.length;i+=4){const n=px[i]>200&&px[i+1]<20?0:px[i+1]>200&&px[i]<20?1:-1;if(n<0)continue;
        sum[n][0]+=i/4%w;sum[n][1]+=h-1-Math.floor(i/4/w);sum[n][2]++;}
    return sum.map(([x,y,n])=>{if(!n)throw Error("Missing authored camera reference pixel");return [x/n,y/n,n];});
}
function run(o:ShakeSettings){
    let pixels:number[][]=[],release=()=>{};
    const a=startCameraShake(o,(world,engine)=>{
        const ui=engine.getScenes()[1],r=marker("1.,0.,0.",".045,.055"),g=marker("0.,1.,0.",".035,.045");
        const place=(mesh:THREE.Mesh,cam:THREE.Camera,scene:THREE.Scene,x:number,y:number)=>{mesh.position.copy(new THREE.Vector3(x,y,0).unproject(cam));mesh.layers.set(12);cam.layers.set(12);scene.add(mesh);mesh.updateMatrixWorld(true);};
        place(r,world.camera,world.scene,-.3,.2);place(g,ui.camera,ui.scene,.65,-.55);
        // Retain the normal engine renderer’s viewport, clear-depth and camera-frame hook.
        const normal=(engine as any).renderer;
        (engine as any).renderer={clear:()=>gpu.clear(),clearDepth:()=>gpu.clearDepth(),setViewport:(...v:any[])=>gpu.setViewport(v[0],v[1],v[2],v[3]),
            render:(s:THREE.Scene,c:THREE.Camera)=>{normal.render(s,c);gpu.render(s,c);if(s===ui.scene)pixels=collect();}};
        release=()=>{for(const m of [r,g]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}};
    });
    try{
        a.engine.render();const base=pixels.map(p=>p.slice());a.fire();const frames:any[]=[];
        for(let i=0;i<35;i++){const matrix=a.tickAndDraw()!;const red=[pixels[0][0]-base[0][0],pixels[0][1]-base[0][1]],green=[pixels[1][0]-base[1][0],pixels[1][1]-base[1][1]];
            if(red.some(x=>x)||matrix.some(x=>x)||green.some(x=>x))frames.push({i,red,green,matrix});}
        const expire=a.expire();return {frames,expire,initial:base,last:pixels,game:a.read(),visible:a.visibility};
    }finally{release();a.dispose();}
}
let args:ShakeSettings={},value:any;
Object.assign(window,{mountCameraShake:(p:ShakeSettings)=>{args=p;value=undefined;},readCameraShake:()=>value,disposeCameraShake:()=>gpu.dispose()});
const button=document.createElement("button");button.textContent="Activate selected ability";button.onclick=()=>value=run(args);document.body.append(button);
