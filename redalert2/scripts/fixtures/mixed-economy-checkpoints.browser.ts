import "@/setupThreeGlobal";
import {Replay} from "@/network/gamestate/Replay";
import {mixedEffectCheckpoint} from "@/test/helpers/AuthoredMixedEffectCheckpoint";
import {paidCashCheckpoint,primePaidCashCheckpoint} from "@/test/helpers/AuthoredPaidCashCheckpoint";
let mixed:ReturnType<typeof mixedEffectCheckpoint>|undefined,paid:ReturnType<typeof paidCashCheckpoint>|undefined;
const output=document.createElement("output"),trace=document.createElement("pre"),save=document.createElement("textarea"),proof=document.createElement("pre");
trace.id="trace";proof.id="proof";save.setAttribute("aria-label","Saved authored match");
function button(name:string,action:()=>void){const e=document.createElement("button");e.textContent=name;e.onclick=action;document.body.append(e);}
function fresh(){mixed?.dispose();paid?.dispose();mixed=undefined;paid=undefined;}
button("Start mixed effects",()=>{fresh();mixed=mixedEffectCheckpoint();mixed.shootPulse();for(let n=0;n<50&&!mixed.empEvents.length;n++)mixed.step();
    const pulse=mixed.state(),emp=mixed.empEvents.slice();mixed.shootOrdinary();for(let n=0;n<20&&mixed.state().target.body===200;n++)mixed.step();
    proof.textContent=JSON.stringify({pulse,emp,shots:mixed.shots});output.textContent=JSON.stringify(mixed.state());});
button("Save mixed effects",()=>{save.value=mixed!.checkpoint();});
button("Load mixed effects",()=>{fresh();const r=new Replay();r.unserialize(save.value);mixed=mixedEffectCheckpoint(r);mixed.step(r.finishedTick);output.textContent=JSON.stringify(mixed.state());});
button("Continue mixed effects",()=>{const rows=[];for(let n=0;n<40;n++){mixed!.step();rows.push(mixed!.state());}trace.textContent=JSON.stringify(rows);output.textContent=JSON.stringify(mixed!.state());});
button("Start paid cash",()=>{fresh();paid=paidCashCheckpoint();const refund=primePaidCashCheckpoint(paid);proof.textContent=JSON.stringify({refund,actions:paid.replay.actionRecords.length});output.textContent=JSON.stringify(paid.state());});
button("Save paid cash",()=>{save.value=paid!.snapshot();});
button("Load paid cash",()=>{fresh();const r=new Replay();r.unserialize(save.value);paid=paidCashCheckpoint(r);paid.step(r.finishedTick);output.textContent=JSON.stringify(paid.state());});
button("Continue paid cash",()=>{const rows=[];for(let n=0;n<1000&&paid!.state().scouts.length<2;n++){paid!.step();rows.push(paid!.state());}paid!.step(3);rows.push(paid!.state());trace.textContent=JSON.stringify(rows);output.textContent=JSON.stringify(paid!.state());});
document.body.append(output,save,proof,trace);
