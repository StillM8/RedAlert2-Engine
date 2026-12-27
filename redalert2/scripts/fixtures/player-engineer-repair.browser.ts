import "@/setupThreeGlobal";
import {engineerRepairScenario} from "@/test/helpers/PlayerEngineerRepairScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");
data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof engineerRepairScenario>,mode:"ordinary"|"explicit"="ordinary";
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
for(const choice of ["Default","Explicit"])button(choice,()=>{b?.dispose();mode=choice==="Default"?"ordinary":"explicit";b=engineerRepairScenario(undefined,mode);});
button("Order engineer to repair",()=>b.begin());button("Save battle",()=>{data.value=b.save();});
button("Load battle",()=>{const r=new Replay();r.unserialize(data.value);b.dispose();b=engineerRepairScenario(r,mode);b.step(r.finishedTick);out.textContent=JSON.stringify({view:b.view(),redraws:b.repeat(r.worldState),repeat:b.view(),events:b.events});});
for(const tick of [1,2,8,30,35,50,100])button("Tick "+tick,()=>{out.textContent=JSON.stringify(b.advance(tick));});
document.body.append(data,out);
