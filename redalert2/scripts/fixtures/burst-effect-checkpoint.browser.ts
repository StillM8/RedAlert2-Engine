import "@/setupThreeGlobal";
import {burstEffectCheckpoint} from "@/test/helpers/AuthoredBurstEffectCheckpoint";
import {Replay} from "@/network/gamestate/Replay";
let run:ReturnType<typeof burstEffectCheckpoint>|undefined;
const state=document.createElement("output"),save=document.createElement("textarea"),trace=document.createElement("pre"),shots=document.createElement("pre"),origins=document.createElement("pre");
save.setAttribute("aria-label","Saved burst battle");trace.id="trace";shots.id="shots";origins.id="origins";
function button(name:string,fn:()=>void){const element=document.createElement("button");element.textContent=name;element.onclick=()=>{fn();state.textContent=JSON.stringify(run?.state());shots.textContent=JSON.stringify(run?.shots);origins.textContent=JSON.stringify(run?.origins);};document.body.append(element);}
function start(radius:boolean,alternate=false){run?.dispose();run=burstEffectCheckpoint(undefined,radius,alternate);run.shoot();for(let i=0;i<(alternate?90:20)&&(alternate?run.origins.length<4:run.state().hp===4000);i++)run.step();}
button("Start authored burst",()=>start(true));button("Start precision control",()=>start(false));
button("Start alternate burst",()=>start(true,true));button("Start alternate precision control",()=>start(false,true));
button("Save burst",()=>{save.value=run!.checkpoint();});
button("Load burst",()=>{const r=new Replay();r.unserialize(save.value);run?.dispose();run=burstEffectCheckpoint(r);run.step(r.finishedTick);});
button("Load alternate burst",()=>{const r=new Replay();r.unserialize(save.value);run?.dispose();run=burstEffectCheckpoint(r,true,true);run.step(r.finishedTick);});
button("Continue alternate without orders",()=>{const rows=[];for(let i=0;i<60;i++){run!.step();rows.push(run!.state());}trace.textContent=JSON.stringify(rows);});
button("Continue without orders",()=>{const rows=[];for(let i=0;i<83;i++){run!.step();rows.push(run!.state());}trace.textContent=JSON.stringify(rows);});
document.body.append(state,save,trace,shots,origins);
