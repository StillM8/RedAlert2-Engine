import "@/setupThreeGlobal";
import {armorScenario} from "@/test/helpers/PhobosArmorScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof armorScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
for(const wh of ["Pale","Ochre","Clear","Stock"] as const)button("Fire "+wh,()=>{g?.dispose();g=armorScenario(wh==="Stock"?"Pale":wh,wh==="Stock"?"none":"0.4.0.2");g.shoot();});
for(const n of [6,55])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});button("Restore",()=>{const r=new Replay();r.unserialize(save.value);g?.dispose();g=armorScenario("Pale","0.4.0.2",r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);});
document.body.append(out,save);
