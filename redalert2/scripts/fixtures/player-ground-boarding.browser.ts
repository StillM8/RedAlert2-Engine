import "@/setupThreeGlobal";
import {playerGroundBoarding} from "@/test/helpers/PlayerGroundBoardingScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");
data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof playerGroundBoarding>,stock=true,replay:Replay;
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
for(const flavor of ["Stock","Extensions"])button(flavor,()=>{b?.dispose();stock=flavor==="Stock";b=playerGroundBoarding(stock);});
button("Order rider to board",()=>b.begin());
button("Save battle",()=>{data.value=b.snapshot();});
button("Load battle",()=>{replay=new Replay();replay.unserialize(data.value);b.dispose();b=playerGroundBoarding(stock,replay);b.step(replay.finishedTick);out.textContent=JSON.stringify({view:b.read(),redraws:b.repeat(replay.worldState),repeat:b.read(),boarded:b.boarded});});
button("Unload",()=>b.release());
for(const tick of [1,2,8,25,46,51,81])button("Tick "+tick,()=>{out.textContent=JSON.stringify(b.advance(tick));});
document.body.append(data,out);
