import "@/setupThreeGlobal";
import { startNpatchLegacyEmpScenario } from "@/test/helpers/NpatchLegacyEmpScenario";
const w=window as any;
let g:ReturnType<typeof startNpatchLegacyEmpScenario>|undefined;
w.mountEmp=(args:Parameters<typeof startNpatchLegacyEmpScenario>)=>{
    g?.dispose();
    g=startNpatchLegacyEmpScenario(...args);
    return g.read();
};
w.readEmp=()=>g?.read();
function button(label:string,fn:(match:ReturnType<typeof startNpatchLegacyEmpScenario>)=>void){
    const b=document.createElement("button");
    b.textContent=label;
    b.onclick=()=>{if(!g)throw Error("Missing legacy EMP match");fn(g);};
    document.body.append(b);
}
button("Pulse target",match=>{
    match.attack();
    for(let i=0;i<80&&!match.read().shots.length;i++)match.stepBlue();
});
button("Attempt reply",match=>{
    match.reply();
    for(let i=0;i<10;i++)match.stepAmber();
});
button("Attempt move",match=>{
    match.move();
    for(let i=0;i<12;i++)match.stepAmber();
});
button("Wait for recovery",match=>{
    for(let i=0;i<100&&match.read().target.remaining>0;i++)match.stepAmber();
});
button("Reply after recovery",match=>{
    match.reply();
    for(let i=0;i<55&&match.read().shooterHealth===200;i++)match.stepAmber();
});
button("Move after recovery",match=>{
    match.move();
    for(let i=0;i<80;i++)match.stepAmber();
});
button("Advance flight",match=>{
    for(let i=0;i<65&&!match.read().target.destroyed;i++)match.stepBlue();
});
w.shutdownEmp=()=>{g?.dispose();g=undefined;};
