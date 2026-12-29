import {neutralGrinderBoundary} from "../../src/test/helpers/NeutralGrinderBoundary";
Object.assign(window,{neutralGrinderBoundary});
import "@/setupThreeGlobal";
import {neutralCaptureScenario} from "@/test/helpers/PlayerNeutralCaptureScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");
data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof neutralCaptureScenario>,mode:"west"|"south"="west";
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
for(const choice of ["West","South"])button(choice,()=>{b?.dispose();mode=choice==="West"?"west":"south";b=neutralCaptureScenario(undefined,mode);});
button("Order engineer to capture",()=>b.begin());button("Save battle",()=>{data.value=b.save();});
button("Load battle",()=>{const r=new Replay();r.unserialize(data.value);b.dispose();b=neutralCaptureScenario(r,mode);b.step(r.finishedTick);out.textContent=JSON.stringify({view:b.view(),redraws:b.repeat(r.worldState),repeat:b.view(),entries:b.entries,captures:b.captures});});
for(const tick of [1,2,8,30,35,50,100])button("Tick "+tick,()=>{out.textContent=JSON.stringify(b.advance(tick));});
document.body.append(data,out);
