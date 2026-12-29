import "@/setupThreeGlobal";
import {playerGroundGarrison} from "@/test/helpers/PlayerGroundGarrisonScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");
data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof playerGroundGarrison>,elite=false;
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
for(const rank of ["Regular","Elite"])button(rank,()=>{b?.dispose();elite=rank==="Elite";b=playerGroundGarrison(elite);});
button("Order infantry to garrison",()=>b.begin());button("Save battle",()=>{data.value=b.save();});
button("Load battle",()=>{const r=new Replay();r.unserialize(data.value);b.dispose();b=playerGroundGarrison(elite,r);b.step(r.finishedTick);out.textContent=JSON.stringify({view:b.view(),redraws:b.repeat(r.worldState),repeat:b.view(),entered:b.entered});});
button("Evacuate",()=>b.release());
for(const tick of [1,2,8,30,35,45,110])button("Tick "+tick,()=>{out.textContent=JSON.stringify(b.advance(tick));});
document.body.append(data,out);
