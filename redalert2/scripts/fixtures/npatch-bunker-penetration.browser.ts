import "@/setupThreeGlobal";
import { startNpatchBunkerPenetrationScenario } from "@/test/helpers/NpatchBunkerPenetrationScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchBunkerPenetrationScenario>|undefined;
w.mountBunker=(args:Parameters<typeof startNpatchBunkerPenetrationScenario>)=>{
    g?.dispose();
    g=startNpatchBunkerPenetrationScenario(...args);
    return g.read();
};
w.readBunker=()=>g?.read();
const b=document.createElement("button");
b.textContent="Engage occupied building";
b.onclick=()=>{
    if(!g)throw Error("Missing bunker match");
    g.attack();
    for(let i=0;i<120&&!g.read().shots.length;i++)g.step();
};
document.body.append(b);
w.shutdownBunker=()=>{g?.dispose();g=undefined;};
