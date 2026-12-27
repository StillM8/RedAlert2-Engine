import "@/setupThreeGlobal";
import {ordinaryMoveCheckpointScenario,type MoveCheckpointKind} from "@/test/helpers/OrdinaryMoveCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
let g:ReturnType<typeof ordinaryMoveCheckpointScenario>|undefined;
const out=document.createElement("output"),save=document.createElement("textarea");save.setAttribute("aria-label","Checkpoint");
function button(name:string,fn:()=>void){const b=document.createElement("button");b.textContent=name;b.onclick=fn;document.body.append(b);}
for(const kind of ["original","drive","foot","mech"] as MoveCheckpointKind[]){
 button("Begin "+kind,()=>{g?.dispose();g=ordinaryMoveCheckpointScenario(kind);});
 for(const rest of [false,true])button(`Restore ${kind}${rest?" rested":""}`,()=>{const r=new Replay();r.unserialize(save.value);g?.dispose();g=ordinaryMoveCheckpointScenario(kind,r);g.step(rest?100:r.finishedTick+5);const displaced=g.state();g.restore(r);out.textContent=JSON.stringify({displaced,restored:g.state()});});
}
button("Near",()=>g!.near());button("Far",()=>g!.far());button("Save",()=>{save.value=g!.snapshot();});
for(const n of [5,14,20,100,190])button("Advance to "+n,()=>{const rows=[];while(g!.game.currentTick<n){g!.step();rows.push(g!.state());}out.textContent=JSON.stringify(rows);});
document.body.append(out,save);
