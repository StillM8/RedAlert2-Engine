import {paidMovementBoundary,paidBuildHistoryBoundary,paidPostClearBoundary} from "../../src/test/helpers/PaidExitMovementBoundary";
Object.assign(window,{paidMovementBoundary,paidBuildHistoryBoundary,paidPostClearBoundary});
import "@/setupThreeGlobal";
import {paidExitScenario} from "@/test/helpers/PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");
data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof paidExitScenario>,birth=0;
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
button("Begin",()=>{b?.dispose();b=paidExitScenario();birth=0;});
button("First paid delivery",()=>{b.step(10);b.order();b.until(()=>b.units().length===1);birth=b.game.currentTick;out.textContent=JSON.stringify(b.view());});
button("Second paid delivery",()=>{b.advance(84);b.move(b.units()[0].id,21,24);b.until(()=>b.units()[0].tile.rx===21&&b.units()[0].tile.ry===24);b.step(20);b.order();b.until(()=>b.units().length===2);birth=b.game.currentTick;out.textContent=JSON.stringify(b.view());});
button("Save battle",()=>{data.value=b.save();});
button("Load battle",()=>{const r=new Replay();r.unserialize(data.value);b.dispose();b=paidExitScenario("infantry",r);b.step(r.finishedTick);
    birth=b.births.at(-1).tick+1;out.textContent=JSON.stringify({view:b.view(),redraws:b.repeat(r.worldState),repeat:b.view()});});
button("Read",()=>{out.textContent=JSON.stringify(b.view());});
button("Move delivered infantry",()=>b.move(b.units().at(-1).id,22,24));
for(const offset of [0,1,2,8,11,30,110])button("Offset "+offset,()=>{out.textContent=JSON.stringify(b.advance(birth+offset));});
document.body.append(data,out);
