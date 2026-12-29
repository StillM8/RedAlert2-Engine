import {THREE} from "@/setupThreeGlobal";
import {startRipple} from "@/test/helpers/NpatchRippleScenario";

// Procedural high-contrast backdrop makes displacement measurable. Comparing
// unwarped/warped frames proves this effect samples existing scene pixels:
// a fabricated colored ring would introduce colors not in the original frame.
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
const w=176,h=144;renderer.setSize(w,h);renderer.setClearColor(0x131313);
const camera=new THREE.OrthographicCamera(-350,350,300,-300,.01,3000),scene=new THREE.Scene();
const wall=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthWrite:false,depthTest:false,
    vertexShader:"void main(){gl_Position=vec4(position.xy,0.99,1.);}",
    fragmentShader:"void main(){float c=mod(floor(gl_FragCoord.x/3.)+floor(gl_FragCoord.y/3.),2.);gl_FragColor=vec4(mix(vec3(.12,.38,.72),vec3(.88,.61,.22),c),1.);}"
}));wall.frustumCulled=false;scene.add(wall);
const read=()=>{renderer.render(scene,camera);const gl=renderer.getContext(),p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);if(gl.getError()!==gl.NO_ERROR)throw Error("Ripple GPU readback");return p;};
const palette=(a:Uint8Array)=>{const colors=new Set<string>();for(let i=0;i<a.length;i+=4)colors.add(a.slice(i,i+4).join(","));return colors;};
function difference(a:Uint8Array,b:Uint8Array,c:[number,number]){const old=palette(a),count={changed:0,foreign:0,min:1e6,max:0,outside:0};for(let i=0;i<a.length;i+=4){
    if(b[i]===a[i]&&b[i+1]===a[i+1]&&b[i+2]===a[i+2]&&b[i+3]===a[i+3])continue;
    const x=i/4%w,y=Math.floor(i/4/w),r=Math.hypot(x+.5-c[0],y+.5-c[1]);count.changed++;count.min=Math.min(count.min,r);count.max=Math.max(count.max,r);
    if(x<12||y<10||x>=w-12||y>=h-10)count.outside++;if(!old.has(b.slice(i,i+4).join(",")))count.foreign++;
}return count;}
function probe(fx:any,edge:boolean){
    const root=fx.get3DObject();
    renderer.setViewport(12,10,w-24,h-20);
    const center=root.position.clone();
    camera.position.copy(center).add(new THREE.Vector3(edge?335:0,0,1000));camera.lookAt(camera.position.x,camera.position.y,center.z);camera.updateMatrixWorld();
    const ndc=center.clone().project(camera),px:[number,number]=[12+(ndc.x+1)*(w-24)/2,10+(ndc.y+1)*(h-20)/2];
    const untouched=read();let removed=0;
    fx.setContainer({remove(){scene.remove(root);removed++;}});
    scene.add(root);
    fx.update(1000);const early=difference(untouched,read(),px);
    fx.update(1290);const mid=difference(untouched,read(),px);
    fx.update(1651);const end=difference(untouched,read(),px);
    return {early,mid,end,removed,px};
}
let args:any[],result:any;
Object.assign(window,{mountImpactRipple:(p:any[])=>{args=p;result=undefined;},readImpactRipple:()=>result,disposeImpactRipple:()=>{renderer.dispose();wall.geometry.dispose();wall.material.dispose();}});
const button=document.createElement("button");button.textContent="Fire or release test cloud";button.onclick=()=>{
    const [edition,flag,mode,edge]=args,frames:any[]=[];
    const g=startRipple(edition,flag,mode,fx=>frames.push(probe(fx,edge)));
    try{mode==="particle"?g.cloud():g.fire();for(let i=0;i<65;i++)g.step();result={...g.read(),frames};}finally{g.dispose();}
};document.body.append(button);
