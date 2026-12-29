import "@/setupThreeGlobal";
import { startNpatchScatterScenario } from "@/test/helpers/NpatchScatterScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchScatterScenario>|undefined;
let count=12;
w.mountScatter=(args:Parameters<typeof startNpatchScatterScenario>)=>{
    g?.dispose();
    g=startNpatchScatterScenario(...args);
    count=args[6]?24:12;
    return g.read();
};
w.readScatter=()=>g?.read();
const b=document.createElement("button");
b.textContent="Engage scatter target";
b.onclick=()=>{
    if(!g)throw Error("Missing scatter match");
    g.attack();
    for(let i=0;i<650&&g.read().impacts.length<count;i++)g.step();
};
document.body.append(b);
w.shutdownScatter=()=>{g?.dispose();g=undefined;};
