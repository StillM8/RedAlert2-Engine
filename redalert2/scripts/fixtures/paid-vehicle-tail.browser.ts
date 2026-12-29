import "@/setupThreeGlobal";
import {paidExitScenario} from "@/test/helpers/PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
const out=document.createElement("output"),data=document.createElement("textarea");data.setAttribute("aria-label","Saved battle");
let b:ReturnType<typeof paidExitScenario>,birth=0;
function button(label:string,fn:()=>void){const el=document.createElement("button");el.textContent=label;el.onclick=fn;document.body.append(el);}
button("Begin",()=>{b?.dispose();b=paidExitScenario("vehicle");birth=0;});
button("First paid delivery",()=>{b.step(10);b.order();b.until(()=>b.units().length===1);birth=b.game.currentTick;out.textContent=JSON.stringify(b.view());});
button("Second paid delivery",()=>{b.advance(90);b.move(b.units()[0].id,21,24);b.until(()=>b.units()[0].tile.rx===21&&b.units()[0].tile.ry===24);b.step(20);b.order();b.until(()=>b.units().length===2);birth=b.game.currentTick;out.textContent=JSON.stringify(b.view());});
button("Save battle",()=>{data.value=b.save();});
button("Load battle",()=>{const r=new Replay();r.unserialize(data.value);b.dispose();b=paidExitScenario("vehicle",r);b.step(r.finishedTick);
    birth=b.births.at(-1).tick+1;out.textContent=JSON.stringify({view:b.view(),redraws:b.repeat(r.worldState),repeat:b.view()});});
button("Read",()=>{out.textContent=JSON.stringify(b.view());});
for(const offset of [11,12,13,15,18,20,21])button("Offset "+offset,()=>{out.textContent=JSON.stringify(b.advance(birth+offset));});
button("Next paid ticket",()=>{
    const n=b.units().length,unit=b.units().at(-1),xy=n===1?[21,24]:[22,24],rows:ReturnType<typeof b.view>[]=[];
    const step=()=>{b.step();rows.push(b.view());};
    const until=(fn:()=>boolean)=>{for(let i=0;i<500&&!fn();i++)step();if(!fn())throw Error("Paid tail continuation timeout");};
    while(b.game.currentTick<birth+24)step();
    b.move(unit.id,xy[0],xy[1]);until(()=>unit.tile.rx===xy[0]&&unit.tile.ry===xy[1]);
    for(let i=0;i<20;i++)step();b.order();until(()=>b.units().length===n+1);
    const next=b.game.currentTick;while(b.game.currentTick<next+21)step();
    out.textContent=JSON.stringify({next,rows,final:b.view()});
});
document.body.append(data,out);
