import "@/setupThreeGlobal";
import {externalScenario,type ExternalConfig} from "@/test/helpers/PhobosExternalScenario";
import {Replay} from "@/network/gamestate/Replay";
const config:ExternalConfig={cumulative:{max:2,rof:5,duration:18,minRemove:2,maxRemove:1},groups:{listed:"Stress,Shared",remove:"Stress,Shared"}};
let g:ReturnType<typeof externalScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Begin",()=>{g?.dispose();g=externalScenario(config);});
button("First marker",()=>g!.mark());button("Second marker",()=>{g!.stop(0);g!.mark(1);});button("Group removal",()=>{g!.stop(1);g!.clean();});
for(const n of [15,20,42])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});button("Restore",()=>{const r=new Replay();r.unserialize(save.value);g?.dispose();g=externalScenario(config,r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);});
document.body.append(out,save);
