import "@/setupThreeGlobal";
import {weaponFilterScenario,type WeaponFilterConfig} from "@/test/helpers/PhobosWeaponFilterScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof weaponFilterScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
const windup:WeaponFilterConfig={duration:3,fireUp:5};
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
button("Begin",()=>{g?.dispose();g=weaponFilterScenario();});
button("Begin wind-up",()=>{g?.dispose();g=weaponFilterScenario(windup);});
button("Attack",()=>g!.shoot());button("Mark",()=>g!.mark());
for(const n of [1,3,5,10,22,31])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
button("Save",()=>{save.value=g!.snapshot();});
function restore(config:WeaponFilterConfig){const r=new Replay();r.unserialize(save.value);g?.dispose();g=weaponFilterScenario(config,r);g.step(r.finishedTick);out.textContent=JSON.stringify([g.state()]);}
button("Restore",()=>restore({}));button("Restore wind-up",()=>restore(windup));
document.body.append(out,save);
