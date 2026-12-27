import "@/setupThreeGlobal";
import {hybridAttackCheckpoint} from "@/test/helpers/AuthoredHybridAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";

let run:ReturnType<typeof hybridAttackCheckpoint>|undefined;
const state=document.createElement("output"),save=document.createElement("textarea"),trace=document.createElement("pre");
save.setAttribute("aria-label","Saved shield battle");trace.id="ticks";
const button=(name:string,fn:()=>void)=>{const b=document.createElement("button");b.textContent=name;b.onclick=()=>{fn();state.textContent=JSON.stringify(run?.state());};document.body.append(b);};
button("Start shield battle",()=>{run?.dispose();run=hybridAttackCheckpoint();});
button("Issue one attack",()=>{run!.shoot();for(let i=0;i<20&&run!.state().shieldHp===30;i++)run!.step();});
button("Save active shield battle",()=>{save.value=run!.checkpoint();});
button("Load shield battle",()=>{const r=new Replay();r.unserialize(save.value);run?.dispose();run=hybridAttackCheckpoint(r);run.step(r.finishedTick);});
button("Continue without orders",()=>{const values=[];for(let i=0;i<145;i++){run!.step();values.push(run!.state());}trace.textContent=JSON.stringify(values);});
document.body.append(state,save,trace);
