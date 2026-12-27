import "@/setupThreeGlobal";
import {externalScenario} from "@/test/helpers/PhobosExternalScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof externalScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Begin",()=>{g?.dispose();g=externalScenario();});
button("Mark",()=>g!.mark());button("Refresh",()=>g!.mark(1));button("Remove",()=>g!.clean());
for(const n of [5,7,10,35])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});button("Restore",()=>{const r=new Replay();r.unserialize(save.value);g?.dispose();g=externalScenario({},r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);});
document.body.append(out,save);
