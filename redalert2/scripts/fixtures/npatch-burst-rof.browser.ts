import "@/setupThreeGlobal";
import { startNpatchBurstRofScenario } from "@/test/helpers/NpatchBurstRofScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchBurstRofScenario>|undefined;
w.mountBurst=(args:Parameters<typeof startNpatchBurstRofScenario>)=>{
    g?.dispose();
    g=startNpatchBurstRofScenario(...args);
    return g.read();
};
w.readBurst=()=>g?.read();
function button(label:string,fn:(game:ReturnType<typeof startNpatchBurstRofScenario>)=>void){
    const b=document.createElement("button");
    b.textContent=label;
    b.onclick=()=>{if(!g)throw Error("Missing burst match");fn(g);};
    document.body.append(b);
}
button("Take off",match=>{
    match.move();
    for(let i=0;i<120&&!match.read().air;i++)match.step();
});
button("Engage target",match=>{
    match.attack();
    for(let i=0;i<400&&match.read().shots.length<7;i++)match.step();
});
w.shutdownBurst=()=>{g?.dispose();g=undefined;};
