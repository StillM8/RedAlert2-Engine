import "@/setupThreeGlobal";
import { startNpatchImpactAirburstScenario } from "@/test/helpers/NpatchImpactAirburstScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchImpactAirburstScenario>|undefined;
w.mountImpactAirburst=(args:Parameters<typeof startNpatchImpactAirburstScenario>)=>{
    g?.dispose();g=startNpatchImpactAirburstScenario(...args);return g.read();
};
w.readImpactAirburst=()=>g?.read();
const attack=document.createElement("button");
attack.textContent="Fire at selected target";
attack.onclick=()=>{
    if(!g)throw Error("Missing impact match");
    g.attack();
    for(let i=0;i<180;i++){
        g.step();
        const s=g.read();
        if(s.trace.some(e=>e.kind==="impact")&&!s.liveProjectiles)break;
    }
};
document.body.append(attack);
w.shutdownImpactAirburst=()=>{g?.dispose();g=undefined;};
