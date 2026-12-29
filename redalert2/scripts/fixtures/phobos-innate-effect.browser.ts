import "@/setupThreeGlobal";
import {innateScenario} from "@/test/helpers/PhobosInnateScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof innateScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Play named effects",()=>{g?.dispose();g=innateScenario();g.shoot();});
button("Play fractional effects",()=>{g?.dispose();g=innateScenario("0.4.0.2",undefined,false,true);g.shoot();});
button("Play stock control",()=>{g?.dispose();g=innateScenario("none");g.shoot();});
for(const n of [9,68])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});button("Restore",()=>{const r=new Replay();r.unserialize(save.value);g=innateScenario("0.4.0.2",r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);});
document.body.append(out,save);
