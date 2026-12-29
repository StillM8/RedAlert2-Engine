import "@/setupThreeGlobal";
import { startNpatchExplosionGeometryScenario } from "@/test/helpers/NpatchExplosionGeometryScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchExplosionGeometryScenario>|undefined;
w.mountExplosion=(args:Parameters<typeof startNpatchExplosionGeometryScenario>)=>{
    g?.dispose();
    g=startNpatchExplosionGeometryScenario(...args);
    return g.read();
};
w.readExplosion=()=>g?.read();
const attack=document.createElement("button");
attack.textContent="Fire at selected target";
attack.onclick=()=>{
    if(!g)throw Error("Missing authored explosion match");
    g.attack();
    for(let i=0;i<150&&!g.read().impacts.length;i++)g.step();
};
document.body.append(attack);
w.shutdownExplosion=()=>{g?.dispose();g=undefined;};
