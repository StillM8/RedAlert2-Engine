import "@/setupThreeGlobal";
import {poweredEffectScenario,type PoweredEffectConfig} from "@/test/helpers/PhobosPoweredEffectScenario";
import {Replay} from "@/network/gamestate/Replay";
const emp:PoweredEffectConfig={emp:true,duration:20};
let g:ReturnType<typeof poweredEffectScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Begin",()=>{g?.dispose();g=poweredEffectScenario();});button("Begin EMP",()=>{g?.dispose();g=poweredEffectScenario(emp);});
button("Attack",()=>g!.shoot());button("Capture provider",()=>g!.captureGrid());
button("Capture recipient",()=>{g!.stop();g!.captureDepot();});button("Force attack",()=>g!.shoot(true));
for(const n of [4,5,25,28,115,157,160,181])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});
function restore(config:PoweredEffectConfig){const r=new Replay();r.unserialize(save.value);g?.dispose();g=poweredEffectScenario(config,r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);}
button("Restore",()=>restore({}));button("Restore EMP",()=>restore(emp));
document.body.append(out,save);
